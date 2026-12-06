import { COLORS, VEHICLES } from './vehicles.ts';

export const finishes = ['Gloss', 'Metallic', 'Matte'] as const;
export const liveries = ['Clean', 'Race Number', 'Lightning'] as const;
export const rims = ['Alloy', 'Bronze Mesh', 'Black Five-Spoke'] as const;
export const kits = ['Factory', 'Street', 'Track'] as const;
export const glows = ['Off', 'Ice Blue', 'Hot Pink', 'Acid Green'] as const;
export const glowColors = [0, 0x39eaff, 0xff3fac, 0xa4ff2f];

export interface CarBuild {
  paint: string;
  finish: (typeof finishes)[number];
  livery: (typeof liveries)[number];
  rims: (typeof rims)[number];
  kit: (typeof kits)[number];
  glow: (typeof glows)[number];
}

export function stockBuild(index: number): CarBuild {
  return {
    paint: paintHex(VEHICLES[index].color),
    finish: 'Gloss',
    livery: 'Clean',
    rims: 'Alloy',
    kit: 'Factory',
    glow: 'Off',
  };
}
export function paintHex(color: number) {
  return `#${color.toString(16).padStart(6, '0')}`;
}
export function parseBuild(value: unknown, base: CarBuild): CarBuild {
  const v =
    value && typeof value === 'object'
      ? (value as Partial<Record<keyof CarBuild, unknown>>)
      : {};
  const choice = <T extends string>(
    values: readonly T[],
    value: unknown,
    fallback: T,
  ) => values.find((item) => item === value) ?? fallback;
  return {
    paint:
      typeof v.paint === 'string' && /^#[0-9a-f]{6}$/i.test(v.paint)
        ? v.paint.toLowerCase()
        : base.paint,
    finish: choice(finishes, v.finish, base.finish),
    livery: choice(liveries, v.livery, base.livery),
    rims: choice(rims, v.rims, base.rims),
    kit: choice(kits, v.kit, base.kit),
    glow: choice(glows, v.glow, base.glow),
  };
}
export function readBuilds(
  value: unknown,
  selected: number,
  legacyColor: unknown,
) {
  return VEHICLES.map((_, i) => {
    const base = stockBuild(i);
    if (
      i === selected &&
      typeof legacyColor === 'number' &&
      Number.isInteger(legacyColor) &&
      COLORS[legacyColor] !== undefined
    )
      base.paint = paintHex(COLORS[legacyColor]);
    return parseBuild(Array.isArray(value) ? value[i] : undefined, base);
  });
}
