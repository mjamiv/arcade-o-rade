import { test, expect } from '@playwright/test';
import { trackPoints, trackLength } from '../../games/apex-coast/src/track.ts';
test('drive a ranked Night Duel on normal gamepad input and keep its own record', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium');
  test.setTimeout(480000);
  await page.setViewportSize({ width: 800, height: 500 });
  await page.addInitScript(
    ({ points, length }) => {
      const key = 'arcade-o-rade:apex-coast:save:v1';
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({ version: 1, quality: 'low', volume: 0 }),
        );
      Object.defineProperty(navigator, 'getGamepads', {
        value: () => {
          const state = (
            window as unknown as {
              apexTelemetry?: () => {
                progress: number;
                position: { x: number; z: number };
                forward: number[];
                speed: number;
              };
            }
          ).apexTelemetry?.();
          if (!state) return [];
          const { speed, position, forward, progress } = state;
          const ahead =
            points[
              Math.round(
                (progress + (7 + speed * 0.5) / length) * points.length,
              ) % points.length
            ];
          let e =
            Math.atan2(position.x - ahead[0], position.z - ahead[1]) -
            Math.atan2(-forward[0], -forward[2]);
          e = Math.atan2(Math.sin(e), Math.cos(e));
          const s = Math.max(
            -1,
            Math.min(1, (e * 1.7 * (1 + speed * 0.045)) / 0.52),
          );
          const target = 15 - Math.min(6, Math.abs(e) * 10);
          return [
            {
              connected: true,
              axes: [-Math.sign(s) * (0.12 + 0.88 * Math.abs(s))],
              buttons: Array.from({ length: 10 }, (_, i) => ({
                value:
                  i === 7 && speed < target
                    ? 0.65
                    : i === 6 && speed > target + 2
                      ? 0.2
                      : 0,
                pressed: false,
              })),
            },
          ];
        },
      });
    },
    { points: trackPoints.map((p) => [p.x, p.z]), length: trackLength },
  );
  await page.goto('games/apex-coast/?debug');
  await page.locator('#mode-duel').click();
  await page.locator('#start').click();
  await expect(page.locator('#lap-label')).toHaveText('BEACON');
  await expect(page.locator('#results')).toBeVisible({ timeout: 450000 });
  await expect(page.locator('#result-title')).toHaveText('YOU WIN');
  await page.reload();
  const best = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('arcade-o-rade:apex-coast:save:v1')!)
        .bests,
  );
  expect(best['duel-gt-scortcher-assisted']).toBeGreaterThan(50);
  expect(best['custom-gt-scortcher-assisted']).toBeUndefined();
});
