import { trackPose } from './track.ts';

export type Power = keyof typeof powers;
export const powers = {
  nitro: {
    label: 'Nitro',
    color: 0x2ffaff,
    seconds: 2.8,
    hint: 'Extra acceleration under throttle',
  },
  grip: {
    label: 'Grip',
    color: 0xbcff49,
    seconds: 5,
    hint: 'More tire bite through corners',
  },
  air: {
    label: 'Air Assist',
    color: 0xff9a56,
    seconds: 6,
    hint: 'Helps level the car over jumps',
  },
} as const;

export function isPower(value: unknown): value is Power {
  return typeof value === 'string' && Object.hasOwn(powers, value);
}

export class PowerSlot {
  held?: Power;
  reset(initial?: Power) {
    this.held = initial;
  }
  store(power: Power) {
    if (this.held) return false;
    this.held = power;
    return true;
  }
  release(active?: Power) {
    if (active) return;
    const power = this.held;
    this.held = undefined;
    return power;
  }
}

const placements: [number, number, Power][] = [
  [0.009, 0, 'nitro'], // Reachable by driving straight from the starting grid.
  [0.061, 1.9, 'air'],
  [0.405, -2.8, 'air'],
  [0.739, 2.6, 'air'],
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
  update(
    dt: number,
    x: number,
    y: number,
    z: number,
    forwardSpeed: number,
    canCollect = true,
  ) {
    let collected: Power | undefined;
    pickupPads.forEach(({ position, power }, i) => {
      this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
      if (
        !collected &&
        canCollect &&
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
