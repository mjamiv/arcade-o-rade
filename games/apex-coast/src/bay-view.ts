import * as T from 'three';
import {
  dist,
  ground,
  heights,
  nearest,
  routes,
  sites,
  stars,
  span,
  half,
} from './island.ts';

function landscape(low: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = low ? 2048 : 4096;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / span, canvas.width / span);
  ctx.translate(half, half);
  const grad = ctx.createLinearGradient(-700, -300, 700, 450);
  for (const [a, c] of [
    [0, '#337b65'],
    [0.32, '#6ba35d'],
    [0.64, '#b9bf64'],
    [1, '#e4935d'],
  ] as const)
    grad.addColorStop(a, c);
  ctx.fillStyle = grad;
  ctx.fillRect(-half, -half, span, span);
  let seed = 91;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 12000; i++) {
    const x = rand() * span - half,
      z = rand() * span - half;
    ctx.fillStyle =
      ground(x, z) < 4 ? '#ffda90aa' : i % 2 ? '#1a635413' : '#fff0a315';
    ctx.beginPath();
    ctx.arc(x, z, 4 + rand() * 19, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [width, col] of [
    [21, '#c09673'],
    [18, '#474660'],
    [16.5, '#fff2c5'],
    [15.6, '#45435a'],
    [0.55, '#ffcb6a'],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = width;
    if (width < 1) ctx.setLineDash([5, 5]);
    for (const line of routes) {
      ctx.beginPath();
      line.forEach((q) => ctx.lineTo(q.x, q.z));
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  // Boulevard lane paint, crosswalks, and the airstrip
  for (const z of [342, 473, 584, 670]) {
    ctx.fillStyle = '#fff5d6';
    for (let x = -7; x <= 7; x += 2) ctx.fillRect(x, z, 1, 4);
  }
  for (let i = 0; i < 75; i++) {
    ctx.fillStyle = i % 2 ? '#ff8664' : '#faf7ed';
    for (const x of [-9, 8]) ctx.fillRect(x, 330 + 5 * i, 1, 5);
  }
  ctx.fillStyle = '#6e6265';
  ctx.fillRect(131, -304, 24, 184);
  ctx.fillStyle = '#f6e9c8';
  for (let i = 0; i < 16; i++) ctx.fillRect(142, -295 + i * 10, 1, 6);
  for (let i = 0; i < 8; i++) ctx.fillRect(132 + i * 3, -134, 2, 10);

  for (const s of sites) {
    ctx.fillStyle = '#45435a';
    ctx.beginPath();
    ctx.arc(s.x, s.z, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e3daac';
    ctx.lineWidth = 0.55;
    ctx.setLineDash([2, 2]);
    ctx.stroke();
  }
  for (let i = 0; i < 130000; i++) {
    ctx.fillStyle = i % 2 ? '#00002815' : '#fff4bb14';
    ctx.fillRect(rand() * span - half, rand() * span - half, 0.65, 0.65);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = low ? 2 : 8;
  const g = new T.PlaneGeometry(span, span, 256, 256).rotateX(-Math.PI / 2);
  for (let j = 0; j <= 256; j++)
    for (let i = 0; i <= 256; i++)
      g.attributes.position.setY(j * 257 + i, heights[i][256 - j]);
  // Flip the quad diagonal to match the rotated Cannon heightfield.
  const indices = [];
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 256; i++) {
      const a = j * 257 + i;
      indices.push(a, a + 257, a + 258, a, a + 258, a + 1);
    }
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({ map: texture });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
 vec2 cell=floor(vMapUv*23500.);
 float grain=fract(52.982*fract(dot(cell,vec2(0.06711056,0.00583715))));
 diffuseColor.rgb*=1.+(grain-.5)*.24*(1.-smoothstep(8.,55.,length(vViewPosition)));`,
    );
  };
  const mesh = new T.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}
const colors = [0xff8c6a, 0xffcc72, 0x71d9df, 0xffebce, 0xf3a7bb];
export function bayView(scene: T.Scene, low: boolean) {
  let seed = 57;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  scene.fog = new T.FogExp2(0xffbb99, 0.00195);
  scene.add(landscape(low));
  const sky = new T.Mesh(
    new T.SphereGeometry(2800, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;void main(){
 vec3 d=normalize(dir);float h=max(0.,d.y);
 vec3 c=mix(vec3(1.,.74,.56),vec3(.95,.47,.55),smoothstep(.0,.16,h));
 c=mix(c,vec3(.34,.37,.7),smoothstep(.10,.49,h));
 c=mix(c,vec3(.045,.13,.35),smoothstep(.44,1.,h));
 float r=length(d-normalize(vec3(-.32,.165,-1.)));
 c+=vec3(.36,.23,.045)*exp(-5.*r);
 vec2 p=d.xz/(h+.01);
 float wave=sin(p.x*3.+p.y*.6)+sin(p.y*4.+p.x*.65)+sin(p.x*6.+p.y*2.);
 c=mix(c,vec3(1.,.78,.66),.38*smoothstep(1.35,2.55,wave)*smoothstep(.01,.18,h)*(1.-smoothstep(.2,.5,h)));
 c=mix(c,vec3(1.,1.,.79),1.-smoothstep(.077,.079,r));
 gl_FragColor=vec4(c,1.);}`,
    }),
  );
  sky.renderOrder = -100;
  scene.add(sky);
  const time = { value: 0 };
  const sea = new T.Mesh(
    new T.PlaneGeometry(6400, 6400).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      fragmentShader: `uniform float time;varying vec3 pos;void main(){
 vec3 v=normalize(pos-cameraPosition);vec2 p=pos.xz;float w=sin(p.y*2.1+sin(p.x*.42+time)+time)+sin(p.x*.23+p.y*3.2-time);
 float glint=pow(max(dot(v.xz,normalize(vec2(-.32,-1.))),0.),15.);
 vec3 water=mix(vec3(.08,.7,.72),vec3(.075,.33,.55),smoothstep(0.,280.,distance(cameraPosition,pos)));
 water+=vec3(.12,.1,.1)*smoothstep(1.45,1.99,w)+glint*vec3(.95,.46,.25)*smoothstep(-1.,1.6,w);
 gl_FragColor=vec4(mix(water,vec3(1.,.74,.56),smoothstep(370.,1500.,distance(cameraPosition,pos))),1.);}`,
    }),
  );
  scene.add(sea);
  const sun = new T.DirectionalLight(0xffd3a1, 2.15);
  sun.position.set(-64, 71, -39);
  scene.add(new T.HemisphereLight(0xfff1ff, 0x9c93c9, 1.68), sun, sun.target);
  if (!low) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -47,
      right: 47,
      top: 47,
      bottom: -47,
      near: 2,
      far: 210,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.09;
  }
  const props: { x: number; z: number; w: number; h: number; d: number }[] = [];
  const batches = new Map<
    T.BufferGeometry,
    { mat: T.Matrix4; col: T.Color }[]
  >();
  const box = new T.BoxGeometry(),
    cone = new T.ConeGeometry(0.5, 1, 7),
    pole = new T.CylinderGeometry(0.47, 0.5, 1, 8),
    orb = new T.IcosahedronGeometry(0.5, 1);
  const blade = new T.BufferGeometry();
  blade.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, 0, -0.17, 0.15, 0.46, 0, 0.23, 0.44, 0.17, 0.15, 0.46, 0, -0.08,
        1,
      ],
      3,
    ),
  );
  blade.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
  blade.computeVertexNormals();
  const obj = new T.Object3D();
  function add(
    g: T.BufferGeometry,
    col: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    roll = 0,
  ) {
    obj.position.set(x, y, z);
    obj.rotation.set(0, yaw, roll);
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    if (!batches.has(g)) batches.set(g, []);
    batches.get(g)!.push({ mat: obj.matrix.clone(), col: new T.Color(col) });
  }
  function solid(x: number, z: number, w: number, h: number, d: number) {
    props.push({ x, z, w, h, d });
  }
  const moving: T.Group[] = [];
  function palm(x: number, z: number, h: number) {
    const y = ground(x, z);
    add(pole, 0x985442, x, y + h * 0.46, z, 0.48, h * 1.12, 0.48, 0, 0.09);
    for (let i = 0; i < 9; i++)
      add(
        blade,
        i % 2 ? 0x167368 : 0x269650,
        x - h * 0.05,
        y + h,
        z,
        5.2,
        i % 3 ? 5 : 10,
        3 + rand() * 2,
        i * 2.4,
      );
  }
  // The central avenue frames the skyline.
  for (let i = 0; i < 16; i++)
    for (const side of [-1, 1])
      palm(side * (12 + rand() * 2), 690 - i * 22, 8 + rand() * 5);
  for (let i = 0; i < 55; i++) {
    const x = (i % 2 ? 1 : -1) * (35 + rand() * 182),
      z = 155 + rand() * 236;
    if (
      dist({ x, z }, nearest({ x, z })) < 32 ||
      props.some((p) => Math.abs(x - p.x) < 30 && Math.abs(z - p.z) < 30)
    )
      continue;
    const y = ground(x, z),
      h = 16 + rand() ** 2 * 74,
      w = 17 + rand() * 10;
    add(box, colors[i % 5], x, y + h / 2 - 2, z, w, h + 4, w);
    solid(x, z, w, h, w);
    add(box, 0x404360, x, y + h + 1, z, w * 0.65, 2, w * 0.65);
    for (let k = 4; k < h - 2; k += 4) {
      add(
        box,
        i % 3 ? 0x325773 : 0x496586,
        x,
        y + k,
        z,
        w + 0.1,
        2.45,
        w + 0.1,
      );
      add(box, 0xfee7ae, x, y + k + 1.36, z, w + 0.6, 0.32, w + 0.6);
    }
    for (let k = -2; k <= 2; k++) {
      add(box, 0xfce0bd, x + w * k * 0.18, y + h * 0.5, z, 0.43, h, w + 0.48);
      add(box, 0xfce0bd, x, y + h * 0.5, z + w * k * 0.18, w + 0.48, h, 0.43);
    }
    add(box, 0xff8769, x, y + h + 4, z, 0.4, 7, 0.4);
  }
  for (let i = 0; i < 1500; i++) {
    const x = (rand() - 0.5) * 1760,
      z = (rand() - 0.5) * 1760,
      y = ground(x, z);
    if (
      y < 2 ||
      dist({ x, z }, nearest({ x, z })) < 15 ||
      (Math.abs(x) < 16 && z > 300)
    )
      continue;
    if (x < 0 && z < 250) {
      const h = 5 + rand() * 12;
      add(pole, 0x79514c, x, y + 1, z, 0.6, 5, 0.6);
      for (let k = 0; k < 3; k++)
        add(
          cone,
          k === 0 ? 0x194955 : k === 1 ? 0x21675f : 0x32906e,
          x,
          y + h * (0.4 + k * 0.21),
          z,
          h * (0.64 - 0.12 * k),
          h * 0.65,
          h * (0.64 - 0.12 * k),
        );
    } else if (x > 380 && z > 130) {
      const h = rand() ** 3 * 18 + 2;
      add(orb, 0xc86246, x, y, z, h * 1.3, h * 1.8, h);
    } else if (i % 4 === 0) palm(x, z, 6 + rand() * 6);
    else add(orb, 0x638649, x, y, z, 3, 2, 3);
  }
  for (let i = 0; i < 48; i++) {
    const a = i * 0.131,
      r = 1250 + rand() * 470,
      h = 110 + rand() * 420;
    add(
      cone,
      0x696492,
      Math.cos(a) * r,
      0,
      Math.sin(a) * r,
      640,
      h * 1.52,
      700,
      a,
    );
  }
  // Beacon Point, observatory and airfield tower.
  for (const [x, z] of [
    [434, -701],
    [-253, -554],
    [154, -80],
  ]) {
    const y = ground(x, z);
    solid(x, z, 12, 39, 12);
    for (let i = 0; i < 6; i++)
      add(
        pole,
        i % 2 && x > 400 ? 0xf64e43 : 0xffedcc,
        x,
        y + i * 6 + 2,
        z,
        15 - i,
        6.1,
        15 - i,
      );
    add(pole, 0x244159, x, y + 36, z, 18, 3, 18);
    if (x < 0) add(orb, 0xc7e4f8, x, y + 38, z, 24, 24, 24);
    else {
      add(pole, x > 400 ? 0xffdd4a : 0x329fbe, x, y + 40, z, 13, 5, 13);
      add(cone, 0xea5d49, x, y + 45, z, 18, 6, 18);
    }
  }
  function spin(x: number, y: number, z: number, wheel = false) {
    const hub = new T.Group();
    hub.position.set(x, y, z);
    scene.add(hub);
    moving.push(hub);
    const material = new T.MeshLambertMaterial({ color: 0xfff4d1 });
    const n = wheel ? 12 : 3,
      r = wheel ? 27 : 21;
    for (let i = 0; i < n; i++) {
      const arm = new T.Group();
      arm.rotation.z = (i * Math.PI * 2) / n;
      hub.add(arm);
      const bar = new T.Mesh(box, material);
      bar.scale.set(wheel ? 0.34 : 1.45, r, 0.44);
      bar.position.y = r / 2;
      arm.add(bar);
      if (wheel) {
        const pod = new T.Mesh(
          orb,
          new T.MeshLambertMaterial({ color: colors[i % 5] }),
        );
        pod.scale.set(4, 4, 4);
        pod.position.y = r;
        arm.add(pod);
      }
    }
    if (wheel)
      hub.add(new T.Mesh(new T.TorusGeometry(r, 0.8, 6, 64), material));
  }
  for (let i = 0; i < 7; i++) {
    const x = 606 + rand() * 190,
      z = -290 + i * 60,
      y = ground(x, z);
    if (dist({ x, z }, nearest({ x, z })) < 18) continue;
    add(pole, 0xffffec, x, y + 25, z, 2.6, 52, 2.6);
    spin(x, y + 51, z + 2);
  }
  const fy = ground(-63, 564);
  spin(-63, fy + 32, 564, true);
  for (const side of [-1, 1])
    add(
      box,
      0x8d4166,
      -63 + side * 7,
      fy + 15,
      564,
      1.9,
      37,
      2,
      0,
      side * 0.415,
    );
  for (let i = 0; i < 6; i++) {
    const x = 490 + i * 20,
      z = 404 - i * 24,
      y = ground(x, z);
    if (dist({ x, z }, nearest({ x, z })) < 31) continue;
    for (const side of [-1, 1])
      add(orb, 0xce613c, x + side * 10, y + 9, z, 13, 30, 16);
    add(orb, 0xf59052, x, y + 21, z, 36, 12, 18);
  }
  for (let i = 0; i < 7; i++) {
    const x = 268 + i * 45,
      z = 700 - i * 21,
      y = ground(x, z);
    if (dist({ x, z }, nearest({ x, z })) < 22) continue;
    add(box, 0xffefe6, x, y + 3, z, 19, 8, 14);
    solid(x, z, 19, 8, 14);
    add(box, colors[i % 5], x, y + 7.5, z, 21, 1.3, 16);
    add(box, 0x355577, x, y + 4, z, 16, 3, 14.1);
  }
  // A boardwalk midway, roadside parasols, and the pier's striped marquees.
  for (let i = 0; i < 10; i++) {
    const x = i % 2 ? -33 : 36,
      z = 426 + Math.floor(i / 2) * 36,
      y = ground(x, z);
    if (dist({ x, z }, nearest({ x, z })) < 16) continue;
    add(box, 0xffe0b2, x, y + 1.65, z, 10, 5, 19);
    solid(x, z, 10, 5, 19);
    add(box, 0x244769, x, y + 2, z, 10.1, 2.7, 18);
    add(box, colors[(i + 1) % 5], x, y + 4.4, z, 12, 0.7, 21);
    for (let j = 0; j < 15; j++)
      add(
        box,
        j % 2 ? colors[(i + 1) % 5] : 0xfff1e4,
        x - Math.sign(x) * 6,
        y + 3.65,
        z - 8.4 + j * 1.2,
        3,
        0.42,
        1.2,
        0,
        Math.sign(x) * 0.2,
      );
  }
  for (let i = 0; i < 28; i++) {
    const x = (i % 2 ? 1 : -1) * (17 + 4 * Math.sin(i)),
      z = 385 + i * 11,
      y = ground(x, z);
    if (dist({ x, z }, nearest({ x, z })) < 13) continue;
    add(pole, 0xe9d6af, x, y + 1.55, z, 0.15, 3.6, 0.15);
    add(cone, colors[i % 5], x, y + 3.4, z, 5.4, 1.4, 5.4);
    add(box, 0xfff1da, x, y + 0.6, z, 2, 0.2, 2);
  }
  // A distant moving balloon convoy.
  const balloons: T.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const group = new T.Group();
    group.position.set(88 + i * 64, 47 + (i % 3) * 21, 308 - i * 143);
    for (let k = 0; k < 12; k++) {
      const panel = new T.Mesh(
        new T.SphereGeometry(1, 3, 10, (k * Math.PI) / 6, Math.PI / 6),
        new T.MeshLambertMaterial({ color: k % 2 ? 0xffe5a5 : colors[i] }),
      );
      panel.scale.set(11, 14, 11);
      group.add(panel);
    }
    const basket = new T.Mesh(
      box,
      new T.MeshLambertMaterial({ color: 0x844037 }),
    );
    basket.position.y = -15;
    basket.scale.set(4, 4, 4);
    group.add(basket);
    scene.add(group);
    balloons.push(group);
  }
  // Roadside festival pennants and alternating turquoise railings.
  for (let i = 0; i < 12; i++)
    for (const side of [-1, 1]) {
      const x = side * 10.8,
        z = 685 - i * 30,
        y = ground(x, z);
      add(pole, 0x284455, x, y + 3.7, z, 0.18, 8, 0.18);
      add(
        box,
        i % 2 ? 0x00b8c7 : 0xff5441,
        x + side * 0.95,
        y + 5.4,
        z,
        1.9,
        4.5,
        0.1,
      );
      add(
        box,
        0xffeed9,
        x + side * 0.95,
        y + 4.5,
        z,
        1.93,
        0.45,
        0.13,
        0,
        side * 0.32,
      );
    }
  for (const [g, items] of batches) {
    const mesh = new T.InstancedMesh(
      g,
      new T.MeshLambertMaterial({
        side: g === blade ? T.DoubleSide : T.FrontSide,
      }),
      items.length,
    );
    items.forEach((it, i) => {
      mesh.setMatrixAt(i, it.mat);
      mesh.setColorAt(i, it.col);
    });
    mesh.castShadow = !low;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const gems = stars.map(({ x, z }) => {
    const group = new T.Group();
    group.position.set(x, ground(x, z) + 1.6, z);
    const ring = new T.Mesh(
      new T.TorusGeometry(1.25, 0.105, 7, 28),
      new T.MeshBasicMaterial({ color: 0xfff391 }),
    );
    const gem = new T.Mesh(
      new T.OctahedronGeometry(0.84),
      new T.MeshStandardMaterial({
        color: 0xffc12a,
        emissive: 0xd64605,
        flatShading: true,
      }),
    );
    gem.scale.y = 1.38;
    group.add(ring, gem);
    scene.add(group);
    return group;
  });
  const posts = sites.map((s) => {
    const hub = new T.Group();
    hub.position.set(s.x, ground(s.x, s.z), s.z);
    const mat = new T.MeshBasicMaterial({ color: 0x54ffff });
    const ring = new T.Mesh(new T.TorusGeometry(8, 0.21, 6, 48), mat);
    ring.position.y = 1.2;
    hub.add(ring);
    const arrow = new T.Mesh(new T.ConeGeometry(1.8, 2.7, 4), mat);
    arrow.rotation.x = Math.PI;
    arrow.position.y = 12;
    hub.add(arrow);
    scene.add(hub);
    return hub;
  });
  function update(
    t: number,
    p: T.Vector3,
    cam: T.Camera,
    target: number,
    found: Set<number>,
  ) {
    sky.position.copy(cam.position);
    time.value = t;
    sun.target.position.copy(p);
    sun.position.set(p.x - 64, p.y + 71, p.z - 39);
    balloons.forEach((b, i) => {
      b.position.y = 47 + (i % 3) * 21 + Math.sin(t * 0.33 + i) * 3;
      b.position.x = 88 + i * 64 + Math.sin(t * 0.03 + i) * 48;
    });
    moving.forEach((m) => (m.rotation.z = t * (m.position.x < 0 ? 0.14 : 0.7)));
    gems.forEach((g, i) => {
      g.visible = !found.has(i) && dist(g.position, p) < 240;
      g.rotation.y = t * 1.9;
      g.children[0].rotation.y =
        -t * 1.9 + Math.atan2(p.x - g.position.x, p.z - g.position.z);
      g.children[1].position.y = 0.23 * Math.sin(3 * t + i);
    });
    posts.forEach((g, i) => {
      g.visible = dist(g.position, p) > 23;
      g.rotation.y = Math.atan2(p.x - g.position.x, p.z - g.position.z);
      g.children[1].position.y = 12 + Math.sin(t * 3);
      (
        g.children[0] as T.Mesh<T.TorusGeometry, T.MeshBasicMaterial>
      ).material.color.setHex(target === i ? 0xffed63 : 0x5afcef);
    });
  }
  return { props, update };
}
