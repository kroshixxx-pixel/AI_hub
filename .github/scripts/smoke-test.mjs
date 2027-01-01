import { chromium } from 'playwright';

const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) throw new Error('Missing published site URL');

const browser = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'
  ]
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const failed = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => failed.push({
    url: request.url(),
    error: request.failure()?.errorText
  }));

  const response = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (!response?.ok()) throw new Error(`Game page returned HTTP ${response?.status()}`);

  await page.waitForFunction(
    () => document.querySelector('#loading')?.textContent.includes('Dodge Challenger Hellcat загружен'),
    null,
    { timeout: 90000 }
  );

  const result = await page.evaluate(() => ({
    message: document.querySelector('#loading')?.textContent,
    canvas: !!document.querySelector('#scene'),
    canvasWidth: document.querySelector('#scene')?.width,
    canvasHeight: document.querySelector('#scene')?.height,
    speedDisplay: !!document.querySelector('#speed'),
    controls: ['left', 'right', 'gas', 'brake'].every(id => !!document.getElementById(id))
  }));

  if (!result.canvas || !result.controls || !result.canvasWidth || !result.canvasHeight) {
    throw new Error('Game UI or WebGL canvas did not initialize correctly');
  }
  if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
  if (failed.length) throw new Error('Failed network requests: ' + JSON.stringify(failed));

  console.log('HELLCAT_BROWSER_TEST_OK', JSON.stringify(result));
} finally {
  await browser.close();
}
