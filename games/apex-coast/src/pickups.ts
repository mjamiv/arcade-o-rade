import { trackPose } from './track.ts';

export type Power = 'nitro' | 'grip';
export const powers = {
  nitro: { label: 'NITRO', color: 0x2ffaff, seconds: 2.8 },
  grip: { label: 'GRIP', color: 0xbcff49, seconds: 5 },
} as const;

const placements: [number, number, Power][] = [
  [0.014, 0, 'nitro'],
  [0.149, 2.9, 'grip'],
  [0.173, -3.1, 'nitro'],
  [0.298, -2.8, 'grip'],
  [0.451, 3.1, 'nitro'],
  [0.575, 2.7, 'grip'],
  [0.663, 3.3, 'nitro'],
  [0.842, -2.8, 'grip'],
];

export const pickupPads = placements.map(([progress, lane, power]) => {
  const pose = trackPose(progress);
  return {
    power,
    yaw: pose.yaw,
    position: pose.position.addScaledVector(pose.right, lane),
  };
});

export class PickupState {
  private cooldowns = pickupPads.map(() => 0);

  reset() {
    this.cooldowns.fill(0);
  }
  available(index: number) {
    return this.cooldowns[index] <= 0;
  }
  update(dt: number, x: number, y: number, z: number, forwardSpeed: number) {
    let collected: Power | undefined;
    pickupPads.forEach(({ position, power }, i) => {
      this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
      if (
        this.available(i) &&
        forwardSpeed > 2 &&
        y < 1.65 &&
        (x - position.x) ** 2 + (z - position.z) ** 2 < 1.7 ** 2
      ) {
        this.cooldowns[i] = 13;
        collected = power;
      }
    });
    return collected;
  }
}
