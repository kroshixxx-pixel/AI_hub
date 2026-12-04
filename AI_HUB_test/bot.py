import os
import html
import hmac
import logging
import sqlite3
import time
import uuid
import asyncio
from datetime import datetime, timezone

import httpx
from dotenv import load_dotenv
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.constants import ParseMode
from telegram.ext import (
    Application, ApplicationHandlerStop, CommandHandler, CallbackQueryHandler,
    MessageHandler, ContextTypes, filters
)

load_dotenv()
BOT_TOKEN = os.getenv("BOT_TOKEN", "").strip()
GIGACHAT_AUTH_KEY = os.getenv("GIGACHAT_AUTH_KEY", "").strip()
GIGACHAT_SCOPE = os.getenv("GIGACHAT_SCOPE", "GIGACHAT_API_PERS").strip()
ACCESS_PASSWORD = os.getenv("ACCESS_PASSWORD", "")
DB_PATH = os.getenv("DB_PATH", "data/ai_hub.sqlite3")

GIGACHAT_API = "https://api.giga.chat/v1"
GIGACHAT_OAUTH = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
MAX_HISTORY = 24
MODEL_CACHE_SECONDS = 300

logging.basicConfig(
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    level=logging.INFO
)
log = logging.getLogger("ai-hub")

_token = None
_token_expires_at = 0
_token_lock = asyncio.Lock()
_models_cache = []
_models_cached_at = 0
_models_lock = asyncio.Lock()
_request_semaphore = asyncio.Semaphore(1)


def db():
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS chats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            model_id TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )""")
        con.execute("""CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id INTEGER NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(chat_id) REFERENCES chats(id)
        )""")
        con.execute("""CREATE TABLE IF NOT EXISTS authorized_users (
            user_id INTEGER PRIMARY KEY,
            authorized_at TEXT NOT NULL
        )""")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def is_authorized(user_id):
    with db() as con:
        row = con.execute(
            "SELECT 1 FROM authorized_users WHERE user_id=?",
            (user_id,)
        ).fetchone()
    return row is not None


def get_chats(user_id):
    with db() as con:
        return con.execute(
            "SELECT * FROM chats WHERE user_id=? ORDER BY updated_at DESC",
            (user_id,)
        ).fetchall()


def get_chat(chat_id, user_id):
    with db() as con:
        return con.execute(
            "SELECT * FROM chats WHERE id=? AND user_id=?",
            (chat_id, user_id)
        ).fetchone()


def create_chat(user_id, title="Новый диалог", model_id=None):
    stamp = now()
    with db() as con:
        cur = con.execute(
            "INSERT INTO chats(user_id,title,model_id,created_at,updated_at) VALUES(?,?,?,?,?)",
            (user_id, title[:60], model_id, stamp, stamp)
        )
        return cur.lastrowid


def set_model(chat_id, user_id, model_id):
    with db() as con:
        con.execute(
            "UPDATE chats SET model_id=?, updated_at=? WHERE id=? AND user_id=?",
            (model_id, now(), chat_id, user_id)
        )


def rename_chat(chat_id, user_id, title):
    with db() as con:
        con.execute(
            "UPDATE chats SET title=?, updated_at=? WHERE id=? AND user_id=?",
            (title[:60], now(), chat_id, user_id)
        )


def add_message(chat_id, role, content):
    with db() as con:
        con.execute(
            "INSERT INTO messages(chat_id,role,content,created_at) VALUES(?,?,?,?)",
            (chat_id, role, content, now())
        )
        con.execute("UPDATE chats SET updated_at=? WHERE id=?", (now(), chat_id))


def get_history(chat_id):
    with db() as con:
        rows = con.execute(
            "SELECT role,content FROM messages WHERE chat_id=? ORDER BY id DESC LIMIT ?",
            (chat_id, MAX_HISTORY)
        ).fetchall()
    return [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]


async def get_access_token(force_refresh=False):
    global _token, _token_expires_at
    if not force_refresh and _token and time.time() < _token_expires_at - 60:
        return _token

    async with _token_lock:
        if not force_refresh and _token and time.time() < _token_expires_at - 60:
            return _token

        headers = {
            "Authorization": f"Basic {GIGACHAT_AUTH_KEY}",
            "RqUID": str(uuid.uuid4()),
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        }
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                GIGACHAT_OAUTH,
                headers=headers,
                data={"scope": GIGACHAT_SCOPE},
            )
            if response.status_code >= 400:
                raise RuntimeError(
                    f"Ошибка авторизации GigaChat ({response.status_code}): "
                    f"{response.text[:350]}"
                )
            payload = response.json()

        _token = payload["access_token"]
        _token_expires_at = float(payload.get("expires_at", time.time() + 1800))
        return _token


async def giga_request(method, path, **kwargs):
    token = await get_access_token()
    headers = kwargs.pop("headers", {})
    headers["Authorization"] = f"Bearer {token}"
    headers.setdefault("Accept", "application/json")

    async with httpx.AsyncClient(timeout=90) as client:
        response = await client.request(
            method,
            f"{GIGACHAT_API}{path}",
            headers=headers,
            **kwargs
        )
        if response.status_code == 401:
            token = await get_access_token(force_refresh=True)
            headers["Authorization"] = f"Bearer {token}"
            response = await client.request(
                method,
                f"{GIGACHAT_API}{path}",
                headers=headers,
                **kwargs
            )
        if response.status_code >= 400:
            try:
                payload = response.json()
                detail = payload.get("message") or payload.get("error_description") or str(payload)
            except ValueError:
                detail = response.text
            raise RuntimeError(f"GigaChat API HTTP {response.status_code}: {str(detail)[:500]}")
        return response.json()


async def get_models(force_refresh=False):
    global _models_cache, _models_cached_at
    if (not force_refresh and _models_cache
            and time.time() - _models_cached_at < MODEL_CACHE_SECONDS):
        return _models_cache

    async with _models_lock:
        if (not force_refresh and _models_cache
                and time.time() - _models_cached_at < MODEL_CACHE_SECONDS):
            return _models_cache

        payload = await giga_request("GET", "/models")
        models = []
        for item in payload.get("data", []):
            model_id = str(item.get("id", "")).strip()
            if not model_id:
                continue
            low = model_id.lower()
            # The endpoint can also return embedding models. They cannot be
            # selected for ordinary chat completions, so show chat models only.
            if "embedding" in low or "embed" in low:
                continue
            models.append({
                "id": model_id,
                "name": item.get("name") or model_id,
            })

        if not models:
            raise RuntimeError("GigaChat API не вернул доступных чат-моделей.")
        models.sort(key=lambda m: m["id"].lower())
        _models_cache = models
        _models_cached_at = time.time()
        return models


def main_keyboard():
    return InlineKeyboardMarkup([
        [InlineKeyboardButton("🧠 Выбрать модель", callback_data="models")],
        [InlineKeyboardButton("💬 Мои чаты", callback_data="chats"),
         InlineKeyboardButton("➕ Новый чат", callback_data="new")],
        [InlineKeyboardButton("ℹ️ Помощь", callback_data="help")]
    ])


def model_keyboard(models, chat_id):
    rows = []
    for model in models:
        label = model["name"][:55]
        rows.append([InlineKeyboardButton(
            label,
            callback_data=f"setmodel:{chat_id}:{model['id']}"
        )])
    rows.append([InlineKeyboardButton("⬅️ Назад", callback_data="home")])
    return InlineKeyboardMarkup(rows)


def chats_keyboard(chats):
    rows = []
    for chat in chats[:30]:
        rows.append([InlineKeyboardButton(
            f"💬 {chat['title'][:45]}",
            callback_data=f"openchat:{chat['id']}"
        )])
    rows.append([
        InlineKeyboardButton("➕ Новый чат", callback_data="new"),
        InlineKeyboardButton("⬅️ Меню", callback_data="home")
    ])
    return InlineKeyboardMarkup(rows)


async def auth_message_gate(update: Update, context: ContextTypes.DEFAULT_TYPE):
    user = update.effective_user
    message = update.effective_message
    if not user or not message:
        return
    if is_authorized(user.id):
        return

    incoming = (message.text or "").strip()
    command = incoming.split(maxsplit=1)[0].split("@")[0].lower() if incoming else ""

    if command == "/start":
        context.user_data["awaiting_access_password"] = True
        await message.reply_text("🔐 Для доступа к AI HUB введи пароль:")
        raise ApplicationHandlerStop

    if context.user_data.get("awaiting_access_password"):
        if hmac.compare_digest(incoming.encode("utf-8"), ACCESS_PASSWORD.encode("utf-8")):
            with db() as con:
                con.execute(
                    "INSERT OR IGNORE INTO authorized_users(user_id, authorized_at) VALUES(?,?)",
                    (user.id, now())
                )
            context.user_data.pop("awaiting_access_password", None)
            await message.reply_text("✅ Пароль верный. Доступ открыт и сохранён.")
            await start(update, context)
        else:
            await message.reply_text("❌ Неверный пароль. Попробуй ещё раз:")
        raise ApplicationHandlerStop

    await message.reply_text("🔒 Доступ закрыт. Отправь /start, чтобы ввести пароль.")
    raise ApplicationHandlerStop


async def auth_callback_gate(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    if query and not is_authorized(query.from_user.id):
        await query.answer("Сначала отправь /start и введи пароль.", show_alert=True)
        raise ApplicationHandlerStop


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    uid = update.effective_user.id
    chats = get_chats(uid)
    if not chats:
        cid = create_chat(uid)
        context.user_data["chat_id"] = cid
    else:
        context.user_data["chat_id"] = chats[0]["id"]
    await update.message.reply_text(
        "🌐 <b>AI HUB — GigaChat</b>\n\n"
        "Бот получает список доступных чат-моделей прямо из GigaChat API. "
        "Выбирай модель, создавай отдельные диалоги и возвращайся к ним позже.\n"
        "Переписка автоматически сохраняется на этом компьютере.",
        parse_mode=ParseMode.HTML,
        reply_markup=main_keyboard()
    )


async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        "Команды:\n/start — главное меню\n/new — новый диалог\n"
        "/chats — список диалогов\n/models — обновить список моделей\n"
        "Список моделей загружается из GigaChat API. В него не входят модели для эмбеддингов.\n"
        "Чаты и сообщения сохраняются в локальной базе SQLite."
    )


async def new_chat(update: Update, context: ContextTypes.DEFAULT_TYPE):
    uid = update.effective_user.id
    cid = create_chat(uid)
    context.user_data["chat_id"] = cid
    await update.message.reply_text(
        f"Создан новый диалог №{cid}. Теперь выбери модель.",
        reply_markup=main_keyboard()
    )


async def list_chats(update: Update, context: ContextTypes.DEFAULT_TYPE):
    chats = get_chats(update.effective_user.id)
    if not chats:
        await update.message.reply_text("Пока нет диалогов.", reply_markup=main_keyboard())
        return
    await update.message.reply_text(
        "📚 <b>Твои диалоги</b>",
        parse_mode=ParseMode.HTML,
        reply_markup=chats_keyboard(chats)
    )


async def show_models(target, chat_id):
    try:
        models = await get_models(force_refresh=True)
    except Exception as error:
        log.exception("Could not load GigaChat models")
        await target.reply_text(
            "Не удалось получить список моделей GigaChat.\n"
            f"<code>{html.escape(str(error)[:700])}</code>",
            parse_mode=ParseMode.HTML
        )
        return
    await target.reply_text(
        f"🧠 <b>Доступные чат-модели GigaChat</b>\nНайдено: {len(models)}",
        parse_mode=ParseMode.HTML,
        reply_markup=model_keyboard(models, chat_id)
    )


async def models_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    uid = update.effective_user.id
    cid = context.user_data.get("chat_id")
    if not cid or not get_chat(cid, uid):
        cid = create_chat(uid)
        context.user_data["chat_id"] = cid
    await show_models(update.message, cid)


async def callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    uid = query.from_user.id
    data = query.data or ""

    if data == "home":
        await query.edit_message_text(
            "🌐 <b>AI HUB</b>\nВыбери действие:",
            parse_mode=ParseMode.HTML,
            reply_markup=main_keyboard()
        )
    elif data == "help":
        await query.edit_message_text(
            "Выбери модель, создай чат или открой сохранённый диалог.\n"
            "Список моделей загружается из GigaChat API.",
            reply_markup=InlineKeyboardMarkup([
                [InlineKeyboardButton("⬅️ Меню", callback_data="home")]
            ])
        )
    elif data == "new":
        cid = create_chat(uid)
        context.user_data["chat_id"] = cid
        await query.edit_message_text(
            f"Создан диалог №{cid}. Теперь выбери модель:",
            reply_markup=InlineKeyboardMarkup([
                [InlineKeyboardButton("🧠 Выбрать модель", callback_data="models")],
                [InlineKeyboardButton("⬅️ Меню", callback_data="home")]
            ])
        )
    elif data == "models":
        cid = context.user_data.get("chat_id")
        if not cid or not get_chat(cid, uid):
            cid = create_chat(uid)
            context.user_data["chat_id"] = cid
        try:
            models = await get_models(force_refresh=True)
        except Exception as error:
            log.exception("Model list error")
            await query.edit_message_text(
                f"Ошибка загрузки моделей:\n{str(error)[:700]}"
            )
            return
        await query.edit_message_text(
            f"🧠 Доступные чат-модели GigaChat (найдено {len(models)}):",
            reply_markup=model_keyboard(models, cid)
        )
    elif data == "chats":
        chats = get_chats(uid)
        if not chats:
            await query.edit_message_text("Пока нет чатов.", reply_markup=main_keyboard())
        else:
            await query.edit_message_text(
                "📚 Твои сохранённые диалоги:",
                reply_markup=chats_keyboard(chats)
            )
    elif data.startswith("openchat:"):
        cid = int(data.split(":", 1)[1])
        chat = get_chat(cid, uid)
        if not chat:
            await query.edit_message_text("Диалог не найден.")
            return
        context.user_data["chat_id"] = cid
        await query.edit_message_text(
            f"Открыт диалог: <b>{html.escape(chat['title'])}</b>\n"
            f"Модель: <code>{html.escape(chat['model_id'] or 'не выбрана')}</code>\n\n"
            "Отправь сообщение, чтобы продолжить.",
            parse_mode=ParseMode.HTML,
            reply_markup=InlineKeyboardMarkup([
                [InlineKeyboardButton("🧠 Сменить модель", callback_data="models")],
                [InlineKeyboardButton("📚 Все чаты", callback_data="chats"),
                 InlineKeyboardButton("⬅️ Меню", callback_data="home")]
            ])
        )
    elif data.startswith("setmodel:"):
        _, cid_text, model_id = data.split(":", 2)
        cid = int(cid_text)
        chat = get_chat(cid, uid)
        if not chat:
            await query.edit_message_text("Диалог не найден.")
            return
        # Validate that the selected model is still returned by this API key.
        models = await get_models()
        if model_id not in {model["id"] for model in models}:
            await query.edit_message_text(
                "Эта модель больше не доступна для твоего ключа. Обнови список моделей командой /models."
            )
            return
        set_model(cid, uid, model_id)
        context.user_data["chat_id"] = cid
        await query.edit_message_text(
            f"✅ Выбрана модель:\n<code>{html.escape(model_id)}</code>\n\nТеперь отправь сообщение.",
            parse_mode=ParseMode.HTML,
            reply_markup=InlineKeyboardMarkup([
                [InlineKeyboardButton("🧠 Сменить модель", callback_data="models")],
                [InlineKeyboardButton("📚 Мои чаты", callback_data="chats"),
                 InlineKeyboardButton("⬅️ Меню", callback_data="home")]
            ])
        )


async def ask_model(model_id, messages):
    body = {
        "model": model_id,
        "messages": messages,
        "temperature": 0.7,
    }
    # Keep requests sequential by default to avoid bursts against personal
    # Freemium access limits. The semaphore also protects simultaneous chats.
    async with _request_semaphore:
        payload = await giga_request(
            "POST",
            "/chat/completions",
            json=body,
            headers={"Content-Type": "application/json"},
        )
    choices = payload.get("choices") or []
    if not choices:
        raise RuntimeError("GigaChat API вернул пустой ответ.")
    message = choices[0].get("message") or {}
    return message.get("content", "")


async def send_long_answer(message, text):
    # Telegram allows up to 4096 characters in a message.
    chunks = [text[i:i + 4000] for i in range(0, len(text), 4000)] or [""]
    await message.edit_text(chunks[0])
    for chunk in chunks[1:]:
        await message.reply_text(chunk)


async def handle_text(update: Update, context: ContextTypes.DEFAULT_TYPE):
    uid = update.effective_user.id
    user_text = (update.message.text or "").strip()
    if not user_text:
        return

    cid = context.user_data.get("chat_id")
    chat = get_chat(cid, uid) if cid else None
    if not chat:
        cid = create_chat(uid)
        context.user_data["chat_id"] = cid
        chat = get_chat(cid, uid)

    model_id = chat["model_id"]
    if not model_id:
        await update.message.reply_text(
            "Сначала выбери модель кнопкой «Выбрать модель».",
            reply_markup=main_keyboard()
        )
        return

    add_message(cid, "user", user_text)
    status = await update.message.reply_text("⏳ GigaChat думает...")
    try:
        answer = await ask_model(model_id, get_history(cid))
        if not answer:
            answer = "(Модель вернула пустой ответ.)"
        add_message(cid, "assistant", answer)
        await send_long_answer(status, answer)
        if chat["title"] == "Новый диалог":
            rename_chat(cid, uid, user_text[:48])
    except Exception as error:
        log.exception("GigaChat request failed")
        await status.edit_text(
            "Не удалось получить ответ от GigaChat.\n"
            f"<code>{html.escape(str(error)[:1000])}</code>\n\n"
            "Проверь ключ, доступность выбранной модели и лимиты API.",
            parse_mode=ParseMode.HTML
        )


async def post_init(app):
    init_db()
    log.info("AI HUB started")


def main():
    if not BOT_TOKEN:
        raise SystemExit("Не заполнен BOT_TOKEN в файле .env")
    if not GIGACHAT_AUTH_KEY:
        raise SystemExit("Не заполнен GIGACHAT_AUTH_KEY в файле .env")
    if not ACCESS_PASSWORD:
        raise SystemExit("Не заполнен ACCESS_PASSWORD в файле .env")

    app = Application.builder().token(BOT_TOKEN).post_init(post_init).build()
    app.add_handler(MessageHandler(filters.ALL, auth_message_gate), group=-1)
    app.add_handler(CallbackQueryHandler(auth_callback_gate), group=-1)
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("help", help_cmd))
    app.add_handler(CommandHandler("new", new_chat))
    app.add_handler(CommandHandler("chats", list_chats))
    app.add_handler(CommandHandler("models", models_cmd))
    app.add_handler(CallbackQueryHandler(callback))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_text))
    log.info("Starting polling...")
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
