import * as THREE from 'three';
import { trackPose } from './track.ts';
// A purpose-built hologram: one faceted coupe shell and one luminous outline.
// No second physics vehicle, textures, shadows or dynamic lights.
export function createRival() {
  const root = new THREE.Group();
  const vertices: number[] = [],
    indices: number[] = [];
  for (const [z, width, roof, height] of [
    [-2.35, 0.79, 0.64, 0.49],
    [-1.22, 1, 0.82, 0.66],
    [-0.22, 1, 0.65, 1.16],
    [0.63, 1, 0.68, 1.22],
    [1.38, 0.99, 0.81, 0.7],
    [2.05, 0.9, 0.78, 0.72],
  ]) {
    vertices.push(
      -width,
      0.28,
      z,
      -width,
      0.52,
      z,
      -roof,
      height,
      z,
      roof,
      height,
      z,
      width,
      0.52,
      z,
      width,
      0.28,
      z,
    );
  }
  for (let s = 0; s < 5; s++)
    for (let j = 0; j < 6; j++) {
      const a = s * 6 + j,
        b = s * 6 + ((j + 1) % 6);
      indices.push(a, b, b + 6, a, b + 6, a + 6);
    }
  for (const i of [0, 30])
    for (let j = 1; j < 5; j++) indices.push(i, i + j, i + j + 1);
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  shell.setIndex(indices);
  const outline = new THREE.LineBasicMaterial({ toneMapped: false });
  const glass = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  root.add(
    new THREE.Mesh(shell, glass),
    new THREE.LineSegments(new THREE.EdgesGeometry(shell, 18), outline),
  );
  root.visible = false;
  return {
    root,
    paint(color: string) {
      outline.color.set(color);
      glass.color.set(color).multiplyScalar(0.65);
    },
    place(progress: number) {
      const p = trackPose(progress);
      root.position.copy(p.position).addScaledVector(p.right, -2.5);
      root.position.y = 0.12;
      root.rotation.y = p.yaw;
    },
  };
}
