import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'ipad-chromium');
  await page.addInitScript(() => {
    if (!localStorage.getItem('arcade-o-rade:apex-coast:save:v1'))
      localStorage.setItem(
        'arcade-o-rade:apex-coast:save:v1',
        JSON.stringify({
          version: 1,
          quality: 'low',
          volume: 0,
          bests: { 'vantage-assisted': 99 },
        }),
      );
  });
  await page.goto('games/apex-coast/?debug');
  await expect(page.locator('#garage')).toBeVisible({ timeout: 45000 });
});
const state = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        apexTelemetry: () => {
          phase: string;
          speed: number;
          valid: boolean;
          input: {
            throttle: number;
            brake: number;
            steer: number;
            handbrake: boolean;
          };
        };
      }
    ).apexTelemetry(),
  );
async function inFrame(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  expect(box).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
}

test('iPad auto-go, sliding steering, drift, brake priority and safe rotation', async ({
  page,
  context,
}) => {
  // Software-rendered WebGL on GitHub runners advances fewer frames per second.
  test.setTimeout(process.env.CI ? 240000 : 120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await inFrame(page, '#start');
  await page.locator('#start').tap();
  await expect(page.locator('#countdown')).toBeHidden({ timeout: 45000 });
  await expect
    .poll(async () => (await state(page)).speed, { timeout: 20000 })
    .toBeGreaterThan(2);
  for (const selector of [
    '.touch-steer',
    '.touch-pedals',
    '#pause-button',
    '#touch-auto',
    '.speedometer',
    '#touch-reset',
  ])
    await inFrame(page, selector);
  const cdp = await context.newCDPSession(page);
  const point = async (selector: string, id: number) => {
    const b = (await page.locator(selector).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
  };
  const left = await point('[data-control=left]', 1);
  const drift = await point('[data-control=drift]', 2);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [left, drift],
  });
  await expect
    .poll(async () => (await state(page)).input)
    .toMatchObject({ throttle: 0, steer: 1, handbrake: true });
  const right = await point('[data-control=right]', 1);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [right, drift],
  });
  await expect.poll(async () => (await state(page)).input.steer).toBe(-1);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await expect
    .poll(async () => (await state(page)).input)
    .toMatchObject({ throttle: 1, steer: 0, handbrake: false });
  const brake = await point('[data-control=brake]', 3);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [brake],
  });
  await expect
    .poll(async () => (await state(page)).input)
    .toMatchObject({ throttle: 0, brake: 1 });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchCancel',
    touchPoints: [],
  });
  await expect.poll(async () => (await state(page)).input.brake).toBe(0);
  // A two-finger pinch on the playfield must not zoom the viewport either.
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 480, y: 320, id: 5 },
      { x: 600, y: 320, id: 6 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: 360, y: 320, id: 5 },
      { x: 720, y: 320, id: 6 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  // Rapid taps must not zoom or pan the game out of view.
  for (let i = 0; i < 4; i++) await page.locator('[data-control=left]').tap();
  expect(
    await page.evaluate(() => ({
      scale: visualViewport!.scale,
      x: scrollX,
      y: scrollY,
    })),
  ).toEqual({ scale: 1, x: 0, y: 0 });
  await page.locator('#touch-auto').tap();
  await expect.poll(async () => (await state(page)).input.throttle).toBe(0);
  await expect(page.locator('[data-control=throttle]')).toBeVisible();
  const gas = await point('[data-control=throttle]', 4);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [gas, left],
  });
  await expect
    .poll(async () => (await state(page)).input)
    .toMatchObject({ throttle: 1, steer: 1 });
  await page.setViewportSize({ width: 810, height: 1080 });
  await expect(page.locator('#pause-screen')).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await page.locator('#resume').tap();
  await expect
    .poll(async () => (await state(page)).input)
    .toMatchObject({ throttle: 0, steer: 0 });
  await page.setViewportSize({ width: 1080, height: 690 });
  await page.locator('#resume').tap();
  await inFrame(page, '.touch-pedals');
  const canvas = (await page.locator('#scene canvas').boundingBox())!;
  expect(canvas.height).toBe(690);
  expect(canvas.width).toBe(1080);
  await page.locator('#touch-camera').tap();
  await expect(page.locator('#race-message')).toContainText('HOOD CAMERA');
  await page.locator('#touch-reset').tap();
  expect((await state(page)).valid).toBe(false);
  await page.screenshot({ path: 'test-results/ipad-landscape.png' });
  await page.reload();
  await expect(page.locator('#garage')).toBeVisible({ timeout: 45000 });
  const save = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('arcade-o-rade:apex-coast:save:v1')!),
  );
  expect(save.autoAccelerate).toBe(false);
  expect(save.bests['vantage-assisted']).toBe(99);
  expect(errors).toEqual([]);
});

test('iPad menus, settings and controls fit landscape sizes and short browser chrome', async ({
  page,
}) => {
  test.setTimeout(90000);
  for (const size of [
    { width: 1024, height: 660 },
    { width: 1180, height: 720 },
    { width: 1366, height: 900 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await inFrame(page, '#start');
    await page.locator('#build-open').tap();
    await inFrame(page, '#build-glow');
    await page.locator('#build-close').tap();
    await page.locator('#settings-open').tap();
    await inFrame(page, '#settings');
    await page.locator('#auto-accelerate').uncheck();
    await page.locator('#settings-close').click();
  }
});

test('tap a stored Free Drive power on an iPad and clear it on recovery', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.locator('#build-open').tap({ timeout: 45000 });
  await page.getByLabel('FREE DRIVE POWER').selectOption('air');
  await page.locator('#build-close').tap();
  await page.locator('#mode-practice').tap();
  await page.locator('#start').tap();
  const power = page.getByRole('button', { name: 'Use stored power' });
  await expect(power).toBeEnabled({ timeout: 45000 });
  await expect(power).toContainText('Air Assist ready');
  await power.tap();
  await expect(power).toHaveAttribute('data-active', 'true');
  await expect(power).toContainText(/Air Assist · [0-9]/);
  await page.getByRole('button', { name: 'Recover vehicle' }).tap();
  await expect(power).toHaveAttribute('data-active', 'false');
  await expect(power).toContainText('Power slot empty');
});
