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
    () => !!window.__hellcatModel,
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

  await page.waitForFunction(
    () => window.__trafficDebug?.status === 'active' && window.__trafficDebug.count > 0,
    null,
    { timeout: 30000 }
  );


  const result = await page.evaluate(() => ({
    message: document.querySelector('#loading')?.textContent,
    canvas: !!document.querySelector('#scene'),
    canvasWidth: document.querySelector('#scene')?.width,
    canvasHeight: document.querySelector('#scene')?.height,
    speedDisplay: !!document.querySelector('#speed'),
    controls: ['left', 'right', 'gas', 'brake', 'camera', 'season', 'environment', 'pause'].every(id => !!document.getElementById(id)),
    traffic: window.__trafficDebug,
    snowbank: window.__snowbankDebug,
    physics: window.__vehiclePhysics
  }));

  if (!result.canvas || !result.controls || !result.canvasWidth || !result.canvasHeight) {
    throw new Error('Game UI or WebGL canvas did not initialize correctly');
  }
  if (result.snowbank?.status !== 'loaded' || result.snowbank.meshCount < 1 || result.snowbank.instanceCount < 2) {
    throw new Error('Imported snowbank GLB did not create visible scene instances: ' + JSON.stringify(result.snowbank));
  }
  if (result.snowbank.visibleModelCount < 1) {
    throw new Error('Imported snowbank model bounds are outside the camera frustum on a portrait viewport: ' + JSON.stringify(result.snowbank));
  }
  if (!result.traffic || result.traffic.status !== 'active' || result.traffic.count < 1) throw new Error('Traffic system did not initialize: ' + JSON.stringify(result.traffic));
  if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
  if (failed.length) throw new Error('Failed network requests: ' + JSON.stringify(failed));

  console.log('HELLCAT_BROWSER_TEST_OK', JSON.stringify(result));
} finally {
  await browser.close();
}
