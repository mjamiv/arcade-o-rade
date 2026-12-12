import { readBuilds } from './build.ts';
import type { CarBuild } from './build.ts';
import { isPower } from './pickups.ts';
import type { Power } from './pickups.ts';

export interface SaveData {
  version: 1;
  vehicle: number;
  builds: CarBuild[];
  practicePower?: Power;
  assists: boolean;
  quality: 'auto' | 'high' | 'low';
  units: 'mph' | 'kmh';
  volume: number;
  touch: boolean;
  autoAccelerate: boolean;
  bests: Record<string, number>;
}
export const SAVE_KEY = 'arcade-o-rade:apex-coast:save:v1';
export const defaults: SaveData = {
  version: 1,
  vehicle: 0,
  builds: readBuilds(undefined, 0, undefined),
  assists: true,
  quality: 'auto',
  units: 'mph',
  volume: 45,
  touch: false,
  autoAccelerate: true,
  bests: {},
};
export function parseSave(text: string | null): SaveData {
  const out: SaveData = {
    ...defaults,
    builds: readBuilds(undefined, 0, undefined),
    bests: {},
  };
  try {
    const v = JSON.parse(text ?? 'null');
    if (!v || v.version !== 1) return out;
    if (Number.isInteger(v.vehicle) && v.vehicle >= 0 && v.vehicle < 3)
      out.vehicle = v.vehicle;
    out.builds = readBuilds(v.builds, out.vehicle, v.color);
    if (isPower(v.practicePower)) out.practicePower = v.practicePower;
    if (typeof v.assists === 'boolean') out.assists = v.assists;
    if (['auto', 'high', 'low'].includes(v.quality)) out.quality = v.quality;
    if (['mph', 'kmh'].includes(v.units)) out.units = v.units;
    if (Number.isFinite(v.volume))
      out.volume = Math.max(0, Math.min(100, v.volume));
    if (typeof v.touch === 'boolean') out.touch = v.touch;
    if (typeof v.autoAccelerate === 'boolean')
      out.autoAccelerate = v.autoAccelerate;
    if (v.bests && typeof v.bests === 'object')
      for (const [key, value] of Object.entries(v.bests)) {
        if (
          /^(?:(?:neon-)?(?:vantage|rally|summit)|(?:stunt|custom|duel)-(?:gt-scortcher|twin-mill|baja-blaster))-(?:assisted|unassisted)$/.test(
            key,
          ) &&
          typeof value === 'number' &&
          Number.isFinite(value) &&
          value > 10
        )
          out.bests[key] = value;
      }
  } catch {
    /* Corrupt or unavailable saves never prevent playing. */
  }
  return out;
}
