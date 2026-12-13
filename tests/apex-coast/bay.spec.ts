import { test, expect } from '@playwright/test';
test('drive into Sol City, keep the delivery and travel back to Palm Pier', async ({
  page,
}, info) => {
  test.setTimeout(165000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      'arcade-o-rade:apex-coast:save:v1',
      JSON.stringify({
        version: 1,
        quality: 'low',
        autoAccelerate: false,
        volume: 0,
      }),
    );
  });
  await page.goto('games/apex-coast/?debug');
  await page.locator('#bay-launch').click({ timeout: 45000 });
  await page.locator('#chart').click({ timeout: 45000 });
  await expect(page.locator('[data-warp="1"]')).toHaveCount(0);
  await page.locator('[data-job="0"]').click();
  const touch = info.project.name === 'mobile-chromium';
  if (touch) {
    await page.locator('#break').tap();
    await page.locator('#automatic').tap();
    await page.locator('#back').tap();
  } else await page.keyboard.down('w');
  await expect(page.locator('#bay-progress')).toContainText('2/9', {
    timeout: 90000,
  });
  if (!touch) await page.keyboard.up('w');
  await page.locator('#break').click();
  await expect(page.locator('[data-job="0"]')).toContainText('✓');
  await page.reload();
  await page.locator('#chart').click({ timeout: 45000 });
  await expect(page.locator('[data-job="0"]')).toContainText('✓');
  await expect(page.locator('[data-warp="1"]')).toBeVisible();
  await page.locator('[data-warp="0"]').click();
  await expect(page.locator('#atlas')).toBeHidden();
  expect(errors).toEqual([]);
});
