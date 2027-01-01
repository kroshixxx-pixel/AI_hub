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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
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

  await page.waitForFunction(
    () => ['loaded', 'error'].includes(window.__snowbankDebug?.status),
    null,
    { timeout: 60000 }
  );

  await page.waitForFunction(
    () => (window.__snowbankDebug?.visibleModelCount || 0) > 0,
    null,
    { timeout: 30000 }
  );

  // Exercise the actual touch-style throttle and verify highway speed bands.
  const press = selector => page.locator(selector).evaluate(el => {
    el.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, pointerType: 'touch',
      pointerId: 7, isPrimary: true, button: 0, buttons: 1
    }));
  });
  const release = selector => page.locator(selector).evaluate(el => {
    el.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerType: 'touch',
      pointerId: 7, isPrimary: true, button: 0, buttons: 0
    }));
  });
  await press('#gas');
  const speedBands = [];
  try {
    for (const target of [100, 180, 250]) {
      await page.waitForFunction(
        threshold => Number(document.querySelector('#speed')?.textContent || 0) >= threshold,
        target,
        { timeout: target === 250 ? 30000 : 18000 }
      );
      speedBands.push(await page.evaluate(() => ({
        speedKmh: Number(document.querySelector('#speed')?.textContent || 0),
        physics: window.__vehiclePhysics
      })));
    }

    // A brief lane-change input at highway speed must stay finite and within tire/yaw limits.
    await release('#gas');
    await press('#left');
    await page.waitForTimeout(220);
    const laneChange = await page.evaluate(() => window.__vehiclePhysics);
    await release('#left');
    await page.waitForTimeout(1200);
    const settled = await page.evaluate(() => window.__vehiclePhysics);
    if (!laneChange || !Number.isFinite(laneChange.yawRate) || !Number.isFinite(laneChange.lateralSpeed)) {
      throw new Error('High-speed lane-change produced invalid physics values: ' + JSON.stringify(laneChange));
    }
    if (Math.abs(laneChange.yawRate) > 1.151 || Math.abs(laneChange.lateralSpeed) > laneChange.speedKmh / 3.6 * .101) {
      throw new Error('High-speed lane-change exceeded stability limits: ' + JSON.stringify(laneChange));
    }
    if (!settled || !Number.isFinite(settled.speedKmh) || !Number.isFinite(settled.steeringAngle)) {
      throw new Error('Vehicle did not settle after steering input: ' + JSON.stringify(settled));
    }
  } finally {
    await release('#gas').catch(() => {});
    await release('#left').catch(() => {});
  }

  const result = await page.evaluate(() => ({
    message: document.querySelector('#loading')?.textContent,
    canvas: !!document.querySelector('#scene'),
    canvasWidth: document.querySelector('#scene')?.width,
    canvasHeight: document.querySelector('#scene')?.height,
    speedDisplay: !!document.querySelector('#speed'),
    controls: ['left', 'right', 'gas', 'brake'].every(id => !!document.getElementById(id)),
    snowbank: window.__snowbankDebug,
    physics: window.__vehiclePhysics
  }));
  result.speedBands = speedBands;

  if (!result.canvas || !result.controls || !result.canvasWidth || !result.canvasHeight) {
    throw new Error('Game UI or WebGL canvas did not initialize correctly');
  }
  if (result.snowbank?.status !== 'loaded' || result.snowbank.meshCount < 1 || result.snowbank.instanceCount < 2) {
    throw new Error('Imported snowbank GLB did not create visible scene instances: ' + JSON.stringify(result.snowbank));
  }
  if (result.snowbank.visibleModelCount < 1) {
    throw new Error('Imported snowbank model bounds are outside the camera frustum on a portrait viewport: ' + JSON.stringify(result.snowbank));
  }
  if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
  if (failed.length) throw new Error('Failed network requests: ' + JSON.stringify(failed));

  console.log('HELLCAT_BROWSER_TEST_OK', JSON.stringify(result));
} finally {
  await browser.close();
}
