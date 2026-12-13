// World coordinates are metres. North is -Z. The complete island shares one heightfield.
import { CatmullRomCurve3, Vector3 } from 'three';
export const span = 2048,
  step = 8,
  half = span / 2;
export const sites = [
  { name: 'Palm Pier', x: 0, z: 710, tag: '01' },
  { name: 'Sol City', x: 0, z: 300, tag: '02' },
  { name: 'Redstone', x: 540, z: 440, tag: '03' },
  { name: 'Windward', x: 740, z: -80, tag: '04' },
  { name: 'Beacon Point', x: 410, z: -670, tag: '05' },
  { name: 'Cloud Peak', x: -220, z: -540, tag: '06' },
  { name: 'Pine Valley', x: -680, z: -170, tag: '07' },
  { name: 'Coral Cove', x: -560, z: 400, tag: '08' },
  { name: 'Skyport', x: 110, z: -100, tag: '09' },
];
type Point = { x: number; z: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function road(...coords: (number | [number, number])[]) {
  const path = new CatmullRomCurve3(
    coords.map((p) =>
      typeof p === 'number'
        ? new Vector3(sites[p].x, 0, sites[p].z)
        : new Vector3(p[0], 0, p[1]),
    ),
  );
  return path.getSpacedPoints(Math.ceil(path.getLength() / 6));
}
export const routes = [
  road(0, [0, 500], 1, [0, 140], 8, [200, -350], 4),
  road(
    0,
    [240, 675],
    2,
    [705, 230],
    3,
    [675, -360],
    4,
    [115, -785],
    5,
    [-505, -485],
    6,
    [-745, 120],
    7,
    [-320, 640],
    0,
  ),
  road(7, [-320, 320], 1, [300, 290], 2),
  road(6, [-420, -245], [-260, -215], 8, [435, -155], 3),
  road(7, [-340, 80], [-315, -215], [-180, -395], 5),
  road(2, [410, 90], 8, [-65, -340], 5),
  road(3, [365, 95], 1, [-280, -10], 6),
];
export const highway = routes.flat();
export const nearest = (p: Point) => {
  let best = Infinity,
    closest = highway[0];
  for (const q of highway) {
    const dd = (p.x - q.x) ** 2 + (p.z - q.z) ** 2;
    if (dd < best) {
      best = dd;
      closest = q;
    }
  }
  return closest;
};
export const radial = (x: number, z: number) =>
  Math.hypot(x, z) +
  22 * Math.sin(z * 0.014) * Math.sin(x * 0.009) +
  14 * Math.cos(x * 0.018);
const hill = (x: number, z: number) =>
  72 * Math.exp(-(((x + 235) / 345) ** 2 + ((z + 525) / 290) ** 2)) +
  27 * Math.exp(-(((x - 620) / 225) ** 2 + ((z - 285) / 223) ** 2));
const elevation = (x: number, z: number) =>
  Math.max(
    -15,
    Math.min(
      7 +
        hill(x, z) +
        3 * Math.sin(x * 0.013) * Math.cos(z * 0.012) +
        1.2 * Math.sin(z * 0.024 + x * 0.008),
      (908 - radial(x, z)) * 0.19,
    ),
  );
export const heights = Array.from({ length: 257 }, (_, i) =>
  Array.from({ length: 257 }, (_, j) =>
    elevation(i * step - half, half - j * step),
  ),
);
// Match Cannon's lower-left/upper-right triangle split, including on hills.
export function ground(x: number, z: number) {
  const u = (half + x) / step,
    v = (half - z) / step,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j;
  if (i < 0 || j < 0 || i >= 256 || j >= 256) return -15;
  const l = heights[i],
    r = heights[i + 1];
  return a + b <= 1
    ? l[j] * (1 - a - b) + r[j] * a + l[j + 1] * b
    : r[j + 1] * (a + b - 1) + l[j + 1] * (1 - a) + r[j] * (1 - b);
}
export const stars = [
  { x: 0, z: 644 },
  { x: 0, z: 492 },
  { x: 0, z: 386 },
  ...routes
    .slice(1)
    .flatMap((path) =>
      [0.13, 0.39, 0.62, 0.86].map(
        (f) => path[Math.round(f * (path.length - 1))],
      ),
    ),
  { x: 260, z: 500 },
  { x: -440, z: 210 },
  { x: -520, z: -365 },
  { x: 275, z: -565 },
];
export const jobs = [
  { name: 'Downtown Dash', from: 0, to: 1, limit: 32 },
  { name: 'Last Flight', from: 1, to: 8, limit: 35 },
  { name: 'Salt & Pine', from: 7, to: 6, limit: 48 },
  { name: 'Beacon Express', from: 3, to: 4, limit: 53 },
  { name: 'Sunset Special', from: 2, to: 7, limit: 75 },
  { name: 'Summit Run', from: 0, to: 5, limit: 95 },
  { name: 'Grand Crossing', from: 6, to: 2, limit: 100 },
];
export const passportKey = 'arcade-o-rade:solstice-bay:v1';
export class Trip {
  visited = new Set([0]);
  found = new Set<number>();
  records: Record<number, number> = {};
  bestSlide = 0;
  target = 1;
  job = -1;
  seconds = 0;
  running = false;
  constructor(raw: string | null) {
    try {
      const data = JSON.parse(raw || '{}');
      if (Number.isSafeInteger(data.bestSlide) && data.bestSlide > 0)
        this.bestSlide = data.bestSlide;
      sites.forEach((_, i) => {
        if (data.visited?.includes(i)) this.visited.add(i);
      });
      stars.forEach((_, i) => {
        if (data.found?.includes(i)) this.found.add(i);
      });
      jobs.forEach((j, i) => {
        const t = data.records?.[i];
        if (typeof t === 'number' && t > 0 && t <= j.limit) this.records[i] = t;
      });
    } catch {
      /* A damaged passport doesn't affect garage saves. */
    }
  }
  serialize() {
    return JSON.stringify({
      bestSlide: this.bestSlide,
      visited: [...this.visited],
      found: [...this.found],
      records: this.records,
    });
  }
  select(i: number) {
    this.target = i;
    this.job = -1;
    this.running = false;
    this.seconds = 0;
  }
  contract(i: number) {
    this.select(jobs[i].from);
    this.job = i;
  }
  stop() {
    this.select(-1);
  }
  tick(p: Point, dt: number) {
    let message = '';
    if (this.running) {
      this.seconds += dt;
      if (this.seconds > jobs[this.job].limit) {
        this.running = false;
        this.target = jobs[this.job].from;
        this.seconds = 0;
        return 'Time up · Return to retry';
      }
    }
    for (let i = 0; i < stars.length; i++)
      if (!this.found.has(i) && dist(p, stars[i]) < 5.5) {
        this.found.add(i);
        message =
          this.found.size === stars.length
            ? 'All sunstones found!'
            : 'Sunstone   ' + this.found.size + ' / ' + stars.length;
      }
    for (const [i, s] of sites.entries())
      if (dist(p, s) < 24) {
        if (!this.visited.has(i)) {
          this.visited.add(i);
          message = s.name + ' · Fast travel unlocked';
        }
        if (i !== this.target) continue;
        if (this.job < 0) {
          this.stop();
          return message || 'Arrived · ' + s.name;
        }
        const j = jobs[this.job];
        if (!this.running) {
          this.running = true;
          this.target = j.to;
          return 'Go!  Deliver to ' + sites[j.to].name;
        }
        const best = this.records[this.job] ?? Infinity;
        this.records[this.job] = Math.min(this.seconds, best);
        message =
          (this.seconds < best ? 'New best' : 'Delivered') +
          ' · ' +
          this.seconds.toFixed(1) +
          ' s';
        this.stop();
      }
    return message;
  }
}
