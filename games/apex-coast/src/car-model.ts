import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { glowColors, glows } from './build.ts';
import type { CarBuild } from './build.ts';
import type { VehicleSpec } from './vehicles.ts';

export interface CarModel {
  body: THREE.Group;
  wheels: THREE.Group[];
  paint: THREE.MeshPhysicalMaterial;
  brakeLights: THREE.MeshStandardMaterial;
  decal?: THREE.CanvasTexture;
}
const mat = (color: number, metalness = 0, roughness = 0.5) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  parent: THREE.Object3D,
  x = 0,
  y = 0,
  z = 0,
) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function box(
  parent: THREE.Object3D,
  material: THREE.Material,
  size: number[],
  position: number[],
  radius = 0.03,
) {
  return mesh(
    new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius),
    material,
    parent,
    position[0],
    position[1],
    position[2],
  );
}
function profile(sections: number[][]) {
  const vertices: number[] = [],
    indices: number[] = [];
  for (const [z, w, bottom, top] of sections) {
    const bevel = Math.min(0.1, (top - bottom) * 0.2);
    for (const [x, y] of [
      [-w * 0.9, bottom],
      [-w, bottom + bevel],
      [-w, top - bevel],
      [-w * 0.86, top],
      [w * 0.86, top],
      [w, top - bevel],
      [w, bottom + bevel],
      [w * 0.9, bottom],
    ])
      vertices.push(x, y, z);
  }
  for (let j = 0; j < sections.length - 1; j++)
    for (let i = 0; i < 8; i++) {
      const a = j * 8 + i,
        b = j * 8 + ((i + 1) % 8),
        c = (j + 1) * 8 + i,
        d = (j + 1) * 8 + ((i + 1) % 8);
      indices.push(a, b, c, b, d, c);
    }
  for (let i = 1; i < 7; i++) {
    indices.push(0, i + 1, i);
    const o = (sections.length - 1) * 8;
    indices.push(o, o + i, o + i + 1);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const b = indices[i + 1];
    indices[i + 1] = indices[i + 2];
    indices[i + 2] = b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
export function createCar(
  spec: VehicleSpec,
  build: CarBuild,
  studio: THREE.Texture,
): CarModel {
  const body = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: build.paint,
    metalness:
      build.finish === 'Metallic'
        ? 0.71
        : build.finish === 'Matte'
          ? 0.12
          : 0.36,
    roughness: build.finish === 'Matte' ? 0.69 : 0.22,
    envMap: studio,
    envMapIntensity: 0.93,
    clearcoat: build.finish === 'Matte' ? 0 : 1,
    clearcoatRoughness: 0.16,
  });
  const black = mat(0x13191b, 0.1, 0.56),
    rubber = mat(0x111314, 0, 0.86),
    chrome = mat(0xa3abb0, 0.85, 0.22),
    glass = new THREE.MeshPhysicalMaterial({
      color: 0x152834,
      metalness: 0.66,
      roughness: 0.17,
      envMap: studio,
      envMapIntensity: 0.66,
      clearcoat: 1,
    });
  const lights = new THREE.MeshStandardMaterial({
    color: 0xedf8ff,
    emissive: 0xaacfff,
    emissiveIntensity: 1.4,
  });
  const brakeLights = new THREE.MeshStandardMaterial({
    color: 0xd62015,
    emissive: 0xff1509,
    emissiveIntensity: 0.45,
  });
  chrome.envMap = studio;
  chrome.envMapIntensity = 0.8;
  const w = spec.width / 2;
  const l = spec.length / 2;
  const axle = spec.wheelbase / 2;
  const baja = spec.kind === 'truck';
  const twin = spec.kind === 'rally';
  const accent = mat(baja ? 0xffb344 : twin ? 0xc1e67a : 0xf9ece0, 0.27, 0.32);
  const lampHousing = mat(0x141923, 0.33, 0.32);
  const machined = mat(0x4e525c, 0.48, 0.36);
  machined.envMap = studio;

  const shell = (sections: number[][], material = paint as THREE.Material) =>
    mesh(profile(sections), material, body);
  // Intersect the rocker with a wheel-arch contour rather than drawing tires
  // through the body. The contour closes the fender in section at each axle.
  const arch = spec.radius + 0.09;
  const archSections = (center: number, crown: number) =>
    [-1, -0.84, -0.58, 0, 0.58, 0.84, 1].map((f) => [
      center + arch * f,
      w * (1.025 - 0.045 * Math.abs(f)),
      (baja ? 0.05 : -0.11) + Math.sqrt(1 - f * f) * (baja ? 0.35 : 0.34),
      crown - 0.09 * f * f,
    ]);

  if (baja) {
    shell([
      [-l, 0.81 * w, 0.1, 0.52],
      ...archSections(-axle, 0.67),
      [0, 0.89 * w, 0.01, 0.59],
      ...archSections(axle, 0.63),
      [l, 0.85 * w, 0.09, 0.48],
    ]);
    shell(
      [
        [-1.32, w * 0.69, 0.59, 0.61],
        [-0.66, w * 0.67, 0.62, 1.28],
        [0.34, w * 0.66, 0.6, 1.28],
        [0.58, w * 0.74, 0.58, 0.72],
      ],
      glass,
    );
    box(body, paint, [w * 1.31, 0.09, 1.07], [0, 1.26, -0.12]);
    box(body, black, [1.45, 0.04, 1.52], [0, 0.61, 1.42]);
    box(body, machined, [1.52, 0.19, 0.16], [0, 0.13, -l - 0.03]);
    box(body, machined, [1.52, 0.16, 0.16], [0, 0.16, l + 0.03]);
    for (const x of [-0.66, 0.66]) {
      const tube = mesh(
        new THREE.CylinderGeometry(0.043, 0.043, 1.26, 10),
        machined,
        body,
        x,
        0.95,
        0.86,
      );
      tube.rotation.x = 0.97;
    }
    box(body, machined, [1.56, 0.08, 0.13], [0, 1.36, -0.43]);
    for (const x of [-0.61, -0.31, 0, 0.31, 0.61]) {
      const pod = mesh(
        new THREE.CylinderGeometry(0.092, 0.092, 0.12, 16),
        lampHousing,
        body,
        x,
        1.45,
        -0.43,
      );
      pod.rotation.x = Math.PI / 2;
      const lens = mesh(
        new THREE.CylinderGeometry(0.073, 0.073, 0.009, 16),
        lights,
        body,
        x,
        1.45,
        -0.494,
      );
      lens.rotation.x = Math.PI / 2;
    }
  } else {
    shell([
      [-l, w * (twin ? 0.68 : 0.88), 0.0, twin ? 0.23 : 0.28],
      [-l + 0.25, 0.93 * w, -0.03, twin ? 0.36 : 0.4],
      ...archSections(-axle, twin ? 0.5 : 0.53),
      [-0.28, 0.9 * w, -0.1, twin ? 0.46 : 0.5],
      [0.38, 0.91 * w, -0.1, twin ? 0.47 : 0.49],
      ...archSections(axle, twin ? 0.6 : 0.53),
      [l - 0.19, 0.94 * w, -0.02, twin ? 0.49 : 0.41],
      [l, 0.86 * w, 0.03, twin ? 0.43 : 0.34],
    ]);
    const roof = twin ? 0.82 : 0.96;
    const base = twin ? 0.48 : 0.5;
    shell(
      [
        [twin ? -0.19 : -0.97, w * 0.79, base - 0.02, base + 0.01],
        [twin ? 0.24 : -0.4, w * 0.61, base, roof - 0.04],
        [twin ? 0.65 : 0.35, w * 0.61, base, roof],
        [twin ? 1.19 : 1.32, w * 0.78, base - 0.02, base + 0.01],
      ],
      glass,
    );
    shell([
      [twin ? 0.22 : -0.41, w * 0.56, roof - 0.075, roof - 0.028],
      [twin ? 0.42 : -0.17, w * 0.61, roof - 0.045, roof + 0.018],
      [twin ? 0.68 : 0.39, w * 0.6, roof - 0.04, roof + 0.005],
      [twin ? 0.76 : 0.59, w * 0.57, roof - 0.09, roof - 0.07],
    ]);
    if (twin) {
      // Two separate longitudinal V8s: ribbed valve covers, polished intake
      // stacks and four headers per side all have physical silhouette.
      for (const engineX of [-0.36, 0.36]) {
        box(body, black, [0.47, 0.12, 1.0], [engineX, 0.47, -0.81]);
        box(body, machined, [0.38, 0.17, 0.82], [engineX, 0.59, -0.82]);
        box(body, chrome, [0.3, 0.12, 0.5], [engineX, 0.74, -0.82]);
        for (const bank of [-1, 1]) {
          box(
            body,
            chrome,
            [0.105, 0.115, 0.69],
            [engineX + bank * 0.153, 0.68, -0.83],
          ).rotation.z = bank * -0.34;
          for (let j = 0; j < 4; j++) {
            const z = -1.09 + j * 0.17;
            box(
              body,
              black,
              [0.03, 0.02, 0.02],
              [engineX + bank * 0.15, 0.734, z],
              0.004,
            );
            const pipe = mesh(
              new THREE.CylinderGeometry(0.027, 0.027, 0.26, 10),
              chrome,
              body,
              engineX + bank * 0.2,
              0.55,
              z,
            );
            pipe.rotation.z = bank * 0.95;
          }
        }
        for (const z of [-0.97, -0.69]) {
          mesh(
            new THREE.CylinderGeometry(0.087, 0.06, 0.1, 18),
            chrome,
            body,
            engineX,
            0.84,
            z,
          );
          mesh(
            new THREE.CylinderGeometry(0.061, 0.061, 0.01, 18),
            black,
            body,
            engineX,
            0.892,
            z,
          );
        }
      }
      box(body, accent, [1.27, 0.03, 0.25], [0, 0.475, l - 0.28]);
    } else {
      for (const side of [-1, 1]) {
        if (build.kit === 'Factory') {
          box(
            body,
            black,
            [0.095, 0.34, 0.11],
            [side * w * 0.69, 0.6, l - 0.3],
          );
          const endplate = box(
            body,
            black,
            [0.054, 0.18, 0.35],
            [side * w * 0.99, 0.77, l - 0.25],
          );
          endplate.rotation.x = 0.18;
        }
        const stripe = box(
          body,
          accent,
          [0.079, 0.021, 0.78],
          [side * 0.085, 0.402, -l + 0.59],
        );
        stripe.rotation.x = -0.16;
      }
      if (build.kit === 'Factory')
        box(body, paint, [2 * w, 0.067, 0.33], [0, 0.79, l - 0.27]).rotation.x =
          -0.13;
      box(body, black, [w * 1.8, 0.055, 0.26], [0, -0.015, -l + 0.03]);
    }
  }

  const lightWidth = w * (baja ? 0.46 : twin ? 0.23 : 0.61);
  for (const sign of [-1, 1]) {
    const lampX = sign * w * (twin ? 0.55 : 0.61);
    const lampY = baja ? 0.42 : twin ? 0.184 : 0.227;
    const log = box(
      body,
      lampHousing,
      [lightWidth + 0.08, 0.13, 0.1],
      [lampX, lampY, -l - 0.006],
    );
    const led = box(
      body,
      lights,
      [lightWidth, baja || twin ? 0.078 : 0.027, 0.037],
      [lampX, lampY, -l - 0.064],
      0.013,
    );
    log.rotation.z = led.rotation.z = baja ? 0 : sign * 0.1;
    if (!baja && !twin)
      box(
        body,
        lights,
        [0.025, 0.06, 0.034],
        [lampX + sign * 0.16, lampY + 0.026, -l - 0.064],
        0.006,
      );
    box(
      body,
      lampHousing,
      [w * 0.7, 0.11, 0.07],
      [sign * w * 0.56, baja ? 0.38 : 0.28, l + 0.012],
    );
    for (const dy of [-0.023, 0.023])
      box(
        body,
        brakeLights,
        [w * 0.61, 0.018, 0.028],
        [sign * w * 0.56, (baja ? 0.38 : 0.28) + dy, l + 0.055],
        0.007,
      );
    const mirrorZ = baja ? -0.66 : twin ? 0.27 : -0.46;
    const mirrorY = baja ? 0.89 : twin ? 0.68 : 0.7;
    box(
      body,
      machined,
      [0.3, 0.04, 0.076],
      [sign * w * 0.83, mirrorY - 0.037, mirrorZ],
    );
    box(body, paint, [0.22, 0.112, 0.15], [sign * w * 0.99, mirrorY, mirrorZ]);
    box(
      body,
      chrome,
      [0.15, 0.061, 0.016],
      [sign * w * 0.99, mirrorY, mirrorZ + 0.078],
    );
    const sill = box(
      body,
      baja ? machined : accent,
      [0.09, 0.06, spec.wheelbase - arch * 2 - 0.06],
      [sign * w * 0.94, baja ? 0.065 : -0.057, 0],
    );
    sill.rotation.y = sign * 0.007;
    box(
      body,
      black,
      [0.024, 0.036, 0.16],
      [sign * w * 0.916, 0.391, 0.29],
      0.01,
    );
    if (!baja) {
      for (const offset of [-0.05, 0.05]) {
        const exhaust = mesh(
          new THREE.CylinderGeometry(0.043, 0.044, 0.16, 16),
          chrome,
          body,
          sign * w * 0.59 + offset,
          0.07,
          l + 0.027,
        );
        exhaust.rotation.x = Math.PI / 2;
        mesh(
          new THREE.CircleGeometry(0.033, 16),
          black,
          body,
          exhaust.position.x,
          0.07,
          l + 0.109,
        );
      }
    }
  }
  box(
    body,
    black,
    [w * 0.73, 0.15, 0.08],
    [0, baja ? 0.39 : 0.115, -l - 0.023],
  );
  for (let k = 0; k < 3; k++) {
    box(
      body,
      machined,
      [w * 0.62, 0.012, 0.018],
      [0, (baja ? 0.39 : 0.113) + (k - 1) * 0.033, -l - 0.067],
      0.004,
    );
  }
  box(body, black, [w * 1.46, 0.107, 0.08], [0, 0.068, l + 0.019]);
  box(body, machined, [0.32, 0.086, 0.019], [0, 0.19, l + 0.021]);
  const decal = createDecal(build.livery, baja ? '03' : twin ? '02' : '01');
  if (decal) {
    const vinyl = new THREE.MeshBasicMaterial({
      map: decal,
      transparent: true,
      alphaTest: 0.5,
      toneMapped: false,
    });
    for (const sign of [-1, 1]) {
      const graphic = mesh(
        new THREE.PlaneGeometry(baja ? 1.1 : 0.8, baja ? 0.39 : 0.34),
        vinyl,
        body,
        sign * w * (baja ? 0.905 : 0.925),
        baja ? 0.38 : 0.275,
        -0.17,
      );
      graphic.rotation.y = (sign * Math.PI) / 2;
    }
  }
  if (build.kit !== 'Factory') {
    const guard = build.kit === 'Track' ? black : machined;
    // Low-profile bolt-ons are cosmetic; they do not change contact geometry.
    for (const sign of [-1, 1]) {
      box(
        body,
        guard,
        [0.14, 0.075, spec.wheelbase - arch * 2],
        [sign * w, baja ? 0.12 : -0.02, 0],
      );
      if (build.kit === 'Track') {
        const canard = box(
          body,
          guard,
          [0.26, 0.035, 0.31],
          [sign * w * 0.84, baja ? 0.26 : 0.11, -l + 0.12],
        );
        canard.rotation.z = sign * 0.25;
        canard.rotation.x = 0.11;
        box(
          body,
          guard,
          [0.037, 0.16, 0.26],
          [sign * 0.4, baja ? 0.13 : 0.044, l + 0.07],
        );
      }
    }
    if (baja) {
      box(body, guard, [1.64, 0.14, 0.15], [0, 0.25, -l - 0.17]);
      const spare = mesh(
        new THREE.TorusGeometry(0.34, 0.094, 10, 28),
        rubber,
        body,
        0,
        0.75,
        1.66,
      );
      spare.rotation.x = -Math.PI / 2;
      mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.1, 24),
        guard,
        body,
        0,
        0.76,
        1.66,
      );
    } else if (build.kit === 'Track') {
      const deck = twin ? 0.73 : 0.95;
      for (const sign of [-1, 1]) {
        box(
          body,
          guard,
          [0.045, 0.27, 0.16],
          [sign * w * 0.67, deck - 0.13, l - 0.22],
        );
        box(body, guard, [0.045, 0.15, 0.4], [sign * w * 0.99, deck, l - 0.25]);
      }
      box(body, guard, [w * 1.95, 0.05, 0.36], [0, deck, l - 0.25]).rotation.x =
        -0.12;
    } else {
      box(
        body,
        guard,
        [w * 1.5, 0.073, 0.15],
        [0, twin ? 0.51 : 0.44, l - 0.12],
      );
    }
  }
  const glow = glowColors[glows.indexOf(build.glow)];
  if (glow) {
    const emitter = new THREE.MeshBasicMaterial({
      color: glow,
      toneMapped: false,
    });
    for (const sign of [-1, 1])
      box(
        body,
        emitter,
        [0.034, 0.023, spec.wheelbase - arch * 2 - 0.1],
        [sign * w * 0.95, baja ? 0.066 : -0.078, 0],
      );
    box(
      body,
      emitter,
      [w * 1.48, 0.023, 0.038],
      [0, baja ? 0.136 : 0.036, l + 0.067],
    );
  }
  const rimStyle =
    build.rims === 'Bronze Mesh'
      ? 10
      : build.rims === 'Black Five-Spoke'
        ? 5
        : 7;
  const wheelMetal =
    build.rims === 'Alloy'
      ? chrome
      : mat(build.rims === 'Bronze Mesh' ? 0xcb8c4a : 0x272938, 0.68, 0.3);
  wheelMetal.envMap = studio;
  const wheels: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const wheel = new THREE.Group();
    const tire = mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, -0.127),
          new THREE.Vector2(spec.radius * 0.85, -0.127),
          new THREE.Vector2(spec.radius * 0.96, -0.118),
          new THREE.Vector2(spec.radius, -0.081),
          new THREE.Vector2(spec.radius, 0.081),
          new THREE.Vector2(spec.radius * 0.96, 0.118),
          new THREE.Vector2(spec.radius * 0.85, 0.127),
          new THREE.Vector2(0, 0.127),
        ],
        36,
      ),
      rubber,
      wheel,
    );
    tire.rotation.z = Math.PI / 2;
    if (baja) {
      for (let j = 0; j < 20; j++) {
        const a = (j * Math.PI * 2) / 20;
        for (const sign of [-1, 1]) {
          const b = a + sign * 0.06;
          const lug = mesh(
            new THREE.BoxGeometry(0.105, 0.027, 0.078),
            rubber,
            wheel,
            sign * 0.071,
            Math.cos(b) * spec.radius,
            Math.sin(b) * spec.radius,
          );
          lug.rotation.x = b;
          lug.rotateY(sign * 0.32);
        }
      }
    }
    for (const side of [-1, 1]) {
      const rim = mesh(
        new THREE.TorusGeometry(spec.radius * 0.7, 0.018, 5, 32),
        wheelMetal,
        wheel,
        side * 0.127,
      );
      rim.rotation.y = Math.PI / 2;
      const disc = mesh(
        new THREE.CylinderGeometry(
          spec.radius * 0.5,
          spec.radius * 0.5,
          0.024,
          24,
        ),
        machined,
        wheel,
        side * 0.11,
      );
      disc.rotation.z = Math.PI / 2;
      for (let j = 0; j < rimStyle; j++) {
        const a = (j * Math.PI * 2) / rimStyle;
        const spoke = box(
          wheel,
          wheelMetal,
          [0.027, spec.radius * 0.55, rimStyle === 5 ? 0.066 : 0.038],
          [
            side * 0.15,
            Math.cos(a) * spec.radius * 0.34,
            Math.sin(a) * spec.radius * 0.34,
          ],
          0.008,
        );
        spoke.rotation.x = a + (rimStyle === 10 ? 0.2 * (j % 2 ? -1 : 1) : 0);
      }
      const hub = mesh(
        new THREE.CylinderGeometry(0.066, 0.066, 0.036, 12),
        wheelMetal,
        wheel,
        side * 0.15,
      );
      hub.rotation.z = Math.PI / 2;
      const ring = mesh(
        new THREE.TorusGeometry(spec.radius * 0.83, 0.012, 4, 32),
        rubber,
        wheel,
        side * 0.128,
      );
      ring.rotation.y = Math.PI / 2;
    }
    wheels.push(wheel);
  }
  for (const group of [body, ...wheels]) consolidate(group);
  return { body, wheels, paint, brakeLights, decal };
}

function createDecal(livery: CarBuild['livery'], number: string) {
  if (livery === 'Clean') return;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  if (livery === 'Race Number') {
    ctx.fillStyle = '#f1f3e9';
    ctx.fillRect(70, 7, 116, 98);
    ctx.fillStyle = '#131828';
    ctx.fillRect(70, 7, 116, 12);
    ctx.fillRect(70, 93, 116, 12);
    ctx.font = '900 63px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, 128, 57);
  } else {
    const bolt = (color: string, x: number, y: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + 0, y + 66);
      ctx.lineTo(x + 131, y + 7);
      ctx.lineTo(x + 117, y + 45);
      ctx.lineTo(x + 215, y + 29);
      ctx.lineTo(x + 75, y + 97);
      ctx.lineTo(x + 86, y + 65);
      ctx.closePath();
      ctx.fill();
    };
    bolt('#10203e', 25, 7);
    bolt('#faff93', 15, 0);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function consolidate(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
      const g = obj.geometry.index
        ? obj.geometry.toNonIndexed()
        : obj.geometry.clone();
      if (!g.getAttribute('uv'))
        g.setAttribute(
          'uv',
          new THREE.Float32BufferAttribute(
            new Float32Array(g.getAttribute('position').count * 2),
            2,
          ),
        );
      g.applyMatrix4(obj.matrixWorld);
      const list = batches.get(obj.material) ?? [];
      list.push(g);
      batches.set(obj.material, list);
      obj.geometry.dispose();
    }
  });
  group.clear();
  for (const [material, geometries] of batches) {
    const geo = mergeGeometries(geometries);
    if (geo) {
      const m = new THREE.Mesh(geo, material);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    for (const g of geometries) g.dispose();
  }
}
