import * as THREE from 'three';
import { pickupPads, powers } from './pickups.ts';

export function createPickupViews(scene: THREE.Scene) {
  const base = new THREE.BoxGeometry(2.5, 0.04, 2.8);
  const arrow = new THREE.Shape();
  arrow.moveTo(-0.83, 0.1);
  arrow.lineTo(0, 0.61);
  arrow.lineTo(0.83, 0.1);
  arrow.lineTo(0.83, -0.19);
  arrow.lineTo(0, 0.28);
  arrow.lineTo(-0.83, -0.19);
  arrow.closePath();
  const glyph = new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2);
  const casing = new THREE.MeshStandardMaterial({
    color: 0x172135,
    metalness: 0.45,
  });
  const tokens = {
    nitro: new THREE.OctahedronGeometry(0.34),
    grip: new THREE.BoxGeometry(0.46, 0.46, 0.46).rotateZ(Math.PI / 4),
    air: new THREE.TetrahedronGeometry(0.43),
  };
  const materials = {
    nitro: new THREE.MeshBasicMaterial({ color: powers.nitro.color }),
    grip: new THREE.MeshBasicMaterial({ color: powers.grip.color }),
    air: new THREE.MeshBasicMaterial({ color: powers.air.color }),
  };
  return pickupPads.map(({ position, yaw, power }) => {
    const group = new THREE.Group();
    group.position.copy(position);
    group.rotation.y = yaw;
    const platform = new THREE.Mesh(base, casing);
    platform.position.y = 0.047;
    group.add(platform);
    for (const z of [-0.7, 0, 0.7]) {
      const chevron = new THREE.Mesh(glyph, materials[power]);
      chevron.position.set(0, 0.07, z);
      group.add(chevron);
    }
    const token = new THREE.Mesh(tokens[power], materials[power]);
    token.position.y = 0.88;
    group.add(token);
    scene.add(group);
    return { group, token };
  });
}
