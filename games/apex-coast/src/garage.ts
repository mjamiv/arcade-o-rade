import * as THREE from 'three';
import { trackPose } from './track.ts';

export function createShowroom() {
  const stage = new THREE.Group();
  const spawn = trackPose(0);
  stage.position.copy(spawn.position);
  stage.rotation.y = spawn.yaw;

  const standard = (color: number, roughness: number, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const bar = (color: number) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const put = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    stage.add(object);
    return object;
  };

  const graphite = standard(0x171d29, 0.42, 0.24);
  const wall = standard(0x111624, 0.8);
  const panel = standard(0x20283a, 0.46, 0.24);
  const cyan = bar(0x57f9ff);
  const violet = bar(0xa16dff);
  const warm = bar(0xffbc73);
  put(new THREE.BoxGeometry(65, 0.24, 62), graphite, 0, -0.126, -5);
  put(new THREE.BoxGeometry(45, 8, 0.6), wall, -2, 4, 8.4);
  put(new THREE.BoxGeometry(0.6, 8, 26), wall, -10.2, 4, -3.8);
  const seams = standard(0x141924, 0.7);
  for (let i = -6; i <= 6; i++) {
    put(new THREE.BoxGeometry(0.018, 0.004, 35), seams, i * 2.4, -0.003, -6);
    put(new THREE.BoxGeometry(33, 0.004, 0.018), seams, 0, -0.003, i * 2.4);
  }
  for (let i = -3; i <= 4; i++) {
    put(new THREE.BoxGeometry(2.37, 3.6, 0.12), panel, i * 2.5, 2.08, 8);
    put(
      new THREE.BoxGeometry(0.021, 3.4, 0.1),
      i % 3 ? cyan : violet,
      i * 2.5 - 1.15,
      2.12,
      7.92,
    );
  }
  put(new THREE.BoxGeometry(36, 0.042, 0.075), warm, 0, 0.35, 7.9);
  for (const x of [-4.1, 4.1]) {
    put(new THREE.BoxGeometry(0.048, 0.012, 8), cyan, x, 0.004, 0);
    put(new THREE.BoxGeometry(0.26, 0.012, 8), panel, x * 1.06, 0.004, 0);
    put(new THREE.BoxGeometry(0.31, 0.08, 9), bar(0xd6ecff), x, 5.35, 0);
  }

  const key = new THREE.DirectionalLight(0xcfeaff, 1.6);
  key.position.set(4, 5, -4);
  const rim = new THREE.DirectionalLight(0xffaa72, 1.2);
  rim.position.set(-4, 3.5, 4);
  // Group translations and rotation must apply to both emitter and target.
  stage.add(key, key.target, rim, rim.target);
  return stage;
}
