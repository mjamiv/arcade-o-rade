import * as THREE from 'three';
import { jumps, jumpFaces } from './jump.ts';
import { trackPose, TRACK_WIDTH } from './track.ts';

export function addNightDetails(scene: THREE.Scene) {
  const city = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x222c57, roughness: 0.85 }),
    72,
  );
  const windows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    72 * 20,
  );
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  let n = 0;
  for (let i = 0; i < city.count; i++) {
    const x = -310 + (i % 24) * 27;
    const z = -275 - Math.floor(i / 24) * 34;
    const h = 15 + ((i * 59) % 66);
    o.position.set(x, h / 2, z);
    o.scale.set(12 + (i % 4) * 3, h, 15);
    o.updateMatrix();
    city.setMatrixAt(i, o.matrix);
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < 4; col++) {
        o.position.set(x + (col - 1.5) * 2.4, (h * (row + 1)) / 6, z + 7.53);
        o.scale.set(1.35, 0.8, 1);
        o.updateMatrix();
        windows.setMatrixAt(n, o.matrix);
        windows.setColorAt(
          n++,
          color.setHex(
            (i * 13 + row * 7 + col * 11) % 5 < 2
              ? 0x263155
              : [0x70e5fd, 0xffb25c, 0xf682c0][i % 3],
          ),
        );
      }
  }
  scene.add(city, windows);

  const sign = document.createElement('canvas');
  sign.width = 1024;
  sign.height = 128;
  const ink = sign.getContext('2d')!;
  ink.fillStyle = '#160e2c';
  ink.fillRect(0, 0, 1024, 128);
  ink.strokeStyle = '#ff56bd';
  ink.lineWidth = 8;
  ink.strokeRect(8, 8, 1008, 112);
  ink.font = 'italic 900 78px system-ui';
  ink.textAlign = 'center';
  ink.fillStyle = '#a8faff';
  ink.shadowColor = '#3beaff';
  ink.shadowBlur = 18;
  ink.fillText('APEX AFTER DARK', 512, 93);
  const texture = new THREE.CanvasTexture(sign);
  texture.colorSpace = THREE.SRGBColorSpace;
  const gantry = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 1.875),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }),
  );
  const start = trackPose(0.017);
  gantry.position.copy(start.position);
  gantry.position.y = 5.15;
  gantry.rotation.y = start.yaw;
  scene.add(gantry);
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(0.29, 5.1, 0.29),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0x4aceff : 0xff4cac }),
    );
    pier.position
      .copy(start.position)
      .addScaledVector(start.right, side * 7.45);
    pier.position.y = 2.55;
    scene.add(pier);
  }

  const lights = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.19, 0.08, 2.3),
    new THREE.MeshBasicMaterial(),
    400,
  );
  const spill = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.5, 3.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.21,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    400,
  );
  o.scale.setScalar(1);
  for (let i = 0; i < 400; i++) {
    const side = i % 2 ? -1 : 1;
    const p = trackPose(Math.floor(i / 2) / 200);
    o.position
      .copy(p.position)
      .addScaledVector(p.right, side * (TRACK_WIDTH / 2 - 0.5));
    o.position.y = 0.068;
    o.rotation.y = p.yaw;
    o.updateMatrix();
    lights.setMatrixAt(i, o.matrix);
    color.setHex(side === 1 ? 0xff41ac : 0x52e5ff);
    lights.setColorAt(i, color);
    o.position.y = 0.048;
    o.updateMatrix();
    spill.setMatrixAt(i, o.matrix);
    spill.setColorAt(i, color);
  }
  scene.add(lights, spill);

  const steel = new THREE.MeshStandardMaterial({
    color: 0x444c62,
    metalness: 0.5,
    roughness: 0.36,
  });
  const marks = new THREE.MeshBasicMaterial({ color: 0xffbd48 });
  for (const jump of jumps) {
    const wedge = new THREE.BufferGeometry();
    wedge.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(jump.vertices.flat(), 3),
    );
    wedge.setIndex(
      jumpFaces.flatMap((f) =>
        f.length === 3 ? f : [f[0], f[1], f[2], f[0], f[2], f[3]],
      ),
    );
    const flatWedge = wedge.toNonIndexed();
    wedge.dispose();
    flatWedge.computeVertexNormals();
    const ramp = new THREE.Mesh(flatWedge, steel);
    ramp.position.copy(jump.position);
    ramp.rotation.y = jump.yaw;
    scene.add(ramp);
    for (let i = 1; i <= 4; i++) {
      const fraction = i * 0.23;
      const bar = new THREE.Mesh(
        new THREE.PlaneGeometry(jump.width - 0.42, 0.18),
        marks,
      );
      bar.rotation.x = -Math.PI / 2 + Math.atan2(jump.height, jump.length);
      bar.position.set(
        0,
        jump.height * fraction + 0.018,
        jump.length * (0.5 - fraction),
      );
      ramp.add(bar);
    }
  }
}
