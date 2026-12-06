import { trackPose } from './track.ts';

// On the opening straight. A single shared wedge feeds rendering and collision.
export const jump = { ...trackPose(0.033), length: 9, width: 10, height: 0.85 };
const w = jump.width / 2;
const l = jump.length / 2;
export const jumpVertices = [
  [-w, 0, l],
  [w, 0, l],
  [-w, 0, -l],
  [w, 0, -l],
  [-w, jump.height, -l],
  [w, jump.height, -l],
];
export const jumpFaces = [
  [0, 2, 3, 1],
  [0, 1, 5, 4],
  [2, 4, 5, 3],
  [0, 4, 2],
  [1, 3, 5],
];
