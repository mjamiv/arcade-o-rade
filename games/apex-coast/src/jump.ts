import { trackPose } from './track.ts';

export const jumps = [
  // Opening jump plus three optional side ramps on fast sections.
  { progress: 0.033, lane: 0, length: 9, width: 10, height: 0.85 },
  { progress: 0.186, lane: -3.1, length: 11, width: 4.6, height: 1.25 },
  { progress: 0.464, lane: 3.1, length: 11, width: 4.6, height: 1.15 },
  { progress: 0.676, lane: 3.3, length: 12, width: 4.6, height: 1.35 },
].map((spec) => {
  const pose = trackPose(spec.progress);
  pose.position.addScaledVector(pose.right, spec.lane);
  pose.position.y = 0.02;
  const w = spec.width / 2;
  const l = spec.length / 2;
  return {
    ...spec,
    ...pose,
    vertices: [
      [-w, 0, l],
      [w, 0, l],
      [-w, 0, -l],
      [w, 0, -l],
      [-w, spec.height, -l],
      [w, spec.height, -l],
    ],
  };
});
export const jumpFaces = [
  [0, 2, 3, 1],
  [0, 1, 5, 4],
  [2, 4, 5, 3],
  [0, 4, 2],
  [1, 3, 5],
];
