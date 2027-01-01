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

  await page.waitForTimeout(1200);
  const beforeDrive = await page.evaluate(() => ({
    physics: window.__vehiclePhysics,
    camera: window.__cameraDebug
  }));
  if (!beforeDrive.physics || !beforeDrive.camera || !Number.isFinite(beforeDrive.camera.y) || beforeDrive.camera.y < 1.2) {
    throw new Error('Vehicle physics or safe camera follow did not initialize: ' + JSON.stringify(beforeDrive));
  }
  if (Math.abs(beforeDrive.physics.roadOffset) > 4.0) {
    throw new Error('Vehicle spawned outside the asphalt safety envelope: ' + JSON.stringify(beforeDrive.physics));
  }

  await page.locator('#camera').click();
  await page.waitForFunction(() => window.__cameraDebug?.mode === 1, null, { timeout: 3000 });
  const cameraModeOne = await page.evaluate(() => window.__cameraDebug?.mode);
  await page.locator('#camera').click();
  await page.waitForFunction(() => window.__cameraDebug?.mode === 2, null, { timeout: 3000 });
  const cameraModeTwo = await page.evaluate(() => window.__cameraDebug?.mode);
  if (cameraModeOne !== 1 || cameraModeTwo !== 2) throw new Error('Camera mode switching failed');

  await page.locator('#environment').click();
  const cityEnabled = await page.evaluate(() => window.__cityMode === true);
  await page.locator('#environment').click();
  if (!cityEnabled) throw new Error('City environment toggle failed');

  const gas = await page.locator('#gas').boundingBox();
  await page.mouse.move(gas.x + gas.width/2, gas.y + gas.height/2);
  await page.mouse.down();
  await page.waitForTimeout(1400);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const driven = await page.evaluate(() => ({
    speed: window.__vehiclePhysics?.speedKmh,
    roadOffset: window.__vehiclePhysics?.roadOffset,
    cameraY: window.__cameraDebug?.y
  }));
  if (!(driven.speed > 5)) throw new Error('Throttle did not accelerate the vehicle: ' + JSON.stringify(driven));
  if (Math.abs(driven.roadOffset) > 4.0) throw new Error('Vehicle escaped the asphalt boundary during straight acceleration: ' + JSON.stringify(driven));
  if (!(driven.cameraY >= 1.2)) throw new Error('Camera clipped below the road during acceleration: ' + JSON.stringify(driven));

  console.log('ENDLESS_DRIVE_FIX_TEST_OK', JSON.stringify({initial:result,beforeDrive,driven,cameraModes:[cameraModeOne,cameraModeTwo],cityEnabled}));
} finally {
  await browser.close();
}
