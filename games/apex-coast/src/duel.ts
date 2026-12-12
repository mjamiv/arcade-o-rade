// Fixed pace, never rubber-banded. Slower launch and deliberate braking zones.
// Each entry gives the rival's elapsed fraction at the next checkpoint.
const splits = [
  0, 0.086, 0.144, 0.21, 0.264, 0.327, 0.382, 0.444, 0.51, 0.566, 0.624, 0.688,
  0.745, 0.813, 0.872, 0.938, 1,
];
export const rivals = [
  { name: 'Beacon', seconds: 115, color: '#42e8ec' },
  { name: 'Voltage', seconds: 88, color: '#fa65cb' },
  { name: 'Eclipse', seconds: 69, color: '#ffab48' },
] as const;
export const gridStart = 0.003;
export function rivalProgress(elapsed: number, target: number) {
  const t = Math.max(0, Math.min(1, elapsed / target));
  const gate = splits.findIndex((split, i) => i > 0 && split >= t);
  const start = gate === 1 ? gridStart : (gate - 1) / 16;
  const f = (t - splits[gate - 1]) / (splits[gate] - splits[gate - 1]);
  return start + (gate / 16 - start) * (gate === 1 ? f * f : f);
}
export function gateGap(elapsed: number, gate: number, target: number) {
  return elapsed - splits[gate] * target;
}
export function duelResult(time: number, target: number) {
  if (!Number.isFinite(time)) return 'UNRANKED';
  return time < target
    ? 'YOU WIN'
    : time === target
      ? 'DEAD HEAT'
      : 'RIVAL WINS';
}
