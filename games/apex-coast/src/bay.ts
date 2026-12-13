import * as T from 'three';
import * as C from 'cannon-es';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCar } from './car-model.ts';
import { EngineAudio } from './audio.ts';
import { Controls } from './input.ts';
import { VEHICLES } from './vehicles.ts';
import type { SaveData } from './save.ts';
import { DrivingPhysics } from './physics.ts';
import {
  sites,
  stars,
  jobs,
  Trip,
  ground,
  heights,
  step,
  half,
  dist,
  nearest,
  passportKey,
  routes,
} from './island.ts';
import { bayView } from './bay-view.ts';
import './bay.css';

const el = (id: string) => document.getElementById(id)!;
const canvas = (id: string) => el(id) as HTMLCanvasElement;
export function openBay(save: SaveData) {
  const touch = save.touch || navigator.maxTouchPoints > 0;
  const low = save.quality === 'low' || (touch && save.quality === 'auto');
  const renderer = new T.WebGLRenderer({
    antialias: !low,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.97;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(61, 1, 0.14, 3800);
  const view = bayView(scene, low);
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  const studio = pmrem.fromScene(room, 0.055);
  room.dispose();
  pmrem.dispose();
  const spec = VEHICLES[save.vehicle];
  const car = createCar(spec, save.builds[save.vehicle], studio.texture);
  scene.add(car.body, ...car.wheels);
  const physics = new DrivingPhysics(spec, {
    heights,
    step,
    x: -half,
    z: half,
    road: (x, z) => dist({ x, z }, nearest({ x, z })) < 9,
  });
  physics.assists = save.assists;
  for (const p of view.props) {
    const body = new C.Body({
      mass: 0,
      shape: new C.Box(new C.Vec3(p.w / 2, p.h / 2 + 2, p.d / 2)),
      position: new C.Vec3(p.x, ground(p.x, p.z) + p.h / 2, p.z),
    });
    physics.world.addBody(body);
  }
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ink = shade.getContext('2d')!,
    grad = ink.createRadialGradient(32, 32, 9, 32, 32, 32);
  grad.addColorStop(0, '#110d2acc');
  grad.addColorStop(1, '#14091c00');
  ink.fillStyle = grad;
  ink.fillRect(0, 0, 64, 64);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.8, 6.5).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shade),
      transparent: true,
      depthWrite: false,
    }),
  );
  scene.add(shadow);
  let raw = null;
  try {
    raw = localStorage.getItem(passportKey);
  } catch {
    /* session-only */
  }
  const trip = new Trip(raw);
  const audio = new EngineAudio();
  audio.volume = save.volume / 100;
  const root = document.createElement('div');
  root.id = 'bay';
  root.classList.toggle('fingers', touch);
  root.innerHTML = `
 <div id="bay-top"><button id="chart"><canvas id="radar" width="320" height="320"></canvas><b>MAP</b></button>
 <div id="legend"><small id="zone"></small><strong id="guide"></strong><span id="bay-progress"></span></div>
 <div id="tools"><button id="change" aria-label="Camera">CAM</button><button id="rescue" aria-label="Return to road">↻</button><button id="break" aria-label="Pause">Ⅱ</button></div></div>
 <div id="combo"></div><div id="notice" role="status"></div>
 <div id="dash"><strong id="velocity">0</strong> <b id="gear"></b><div id="charge"><i></i></div></div>
 <div id="tip">WASD / ARROWS · DRIVE   SPACE · DRIFT   X · BOOST   TAB · MAP   R · RECOVER</div>
 <button id="boost">BOOST</button>
 <div class="thumbs"><div><button data-control="left" aria-label="Steer left">◀</button><button data-control="right" aria-label="Steer right">▶</button></div>
 <div><button data-control="drift">DRIFT</button><button data-control="brake">BRAKE</button><button data-control="throttle">GAS</button></div></div>
 <section id="atlas" hidden><div class="sheet"><header><div><small>APEX COAST  /  OPEN WORLD</small><h2>SOLSTICE BAY</h2></div><button id="back">DRIVE ↗</button></header>
 <div id="atlas-body"><div><canvas id="bigmap" width="800" height="800"></canvas><div id="legend-key">◆ Sunstone   ● Discovered   ▲ You</div></div><div id="choices"></div></div>
 <footer><button id="home">GARAGE</button><button id="volume">SOUND</button><button id="automatic">AUTO GO</button><button id="clear-route">FREE ROAM</button></footer></div></section>`;
  el('scene').append(renderer.domElement);
  document.querySelector('#touch-controls')?.remove();
  document.body.append(root);
  document.body.classList.add('in-bay');
  el('loading').classList.add('hidden');
  const controls = new Controls();
  let slide = 0,
    grace = 0,
    streak = 0;
  let paused = false,
    auto = save.autoAccelerate,
    clock = 0,
    cam = 0,
    flash = 0,
    charge = 100,
    acc = 0,
    last = performance.now(),
    turnOver = 0;
  const pos = physics.body.position;
  function announce(s: string) {
    el('notice').textContent = s;
    flash = 2.6;
  }
  function cue() {
    const ctx = audio.context;
    if (!ctx || audio.muted) return;
    for (const [i, hz] of [660, 988, 1320].entries()) {
      const node = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = ctx.currentTime + i * 0.075;
      node.frequency.value = hz;
      gain.gain.setValueAtTime(audio.volume * 0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      node.connect(gain);
      gain.connect(ctx.destination);
      node.start(t);
      node.stop(t + 0.31);
    }
  }
  function spawn(x: number, z: number, yaw = 0) {
    physics.reset(0);
    pos.set(x, ground(x, z) + spec.radius + spec.suspension + 0.22, z);
    physics.body.quaternion.setFromEuler(0, yaw, 0);
    physics.body.aabbNeedsUpdate = true;
    for (let i = 0; i < 85; i++)
      physics.update(
        {
          throttle: 0,
          steer: 0,
          brake: 1,
          handbrake: false,
          allowReverse: false,
        },
        1 / 120,
      );
    acc = 0;
    turnOver = 0;
    slide = 0;
    grace = 0;
    streak = 0;
    controls.clear();
    snap = true;
  }
  let snap = true;
  spawn(0, 710);
  function rescue() {
    const p = nearest(pos);
    const path = routes.find((r) => r.includes(p))!,
      i = path.indexOf(p),
      q = path[Math.min(i + 1, path.length - 1)],
      a = path[Math.max(0, i - 1)];
    let yaw = Math.atan2(a.x - q.x, a.z - q.z);
    const front = physics.body.quaternion.vmult(new C.Vec3(0, 0, -1));
    if ((q.x - a.x) * front.x + (q.z - a.z) * front.z < 0) yaw += Math.PI;
    if (trip.running) trip.contract(trip.job);
    spawn(p.x, p.z, yaw);
    announce('Back on the road');
  }
  function chart(big: boolean) {
    const c = canvas(big ? 'bigmap' : 'radar'),
      g = c.getContext('2d')!,
      w = c.width,
      s = w / (big ? 2000 : 695);
    g.fillStyle = '#10334c';
    g.fillRect(0, 0, w, w);
    g.save();
    g.translate(w / 2, w / 2);
    g.scale(s, s);
    if (!big) g.translate(-pos.x, -pos.z);
    g.beginPath();
    g.arc(0, 0, 895, 0, 7);
    g.fillStyle = '#295456';
    g.fill();
    g.strokeStyle = '#eec988';
    g.lineWidth = 12;
    g.stroke();
    g.lineJoin = 'round';
    for (const path of routes) {
      g.strokeStyle = '#172438';
      g.lineWidth = 23;
      g.beginPath();
      path.forEach((q) => g.lineTo(q.x, q.z));
      g.stroke();
      g.lineWidth = 9;
      g.strokeStyle = '#e6e3cc';
      g.stroke();
    }
    if (trip.target >= 0) {
      const target = sites[trip.target];
      g.strokeStyle = '#fff175';
      g.lineWidth = 4;
      g.setLineDash([11, 10]);
      g.beginPath();
      g.moveTo(pos.x, pos.z);
      g.lineTo(target.x, target.z);
      g.stroke();
      g.setLineDash([]);
    }
    stars.forEach((p, i) => {
      if (trip.found.has(i)) return;
      g.save();
      g.translate(p.x, p.z);
      g.rotate(0.785);
      g.fillStyle = '#ffb531';
      g.fillRect(-8, -8, 16, 16);
      g.restore();
    });
    sites.forEach((q, i) => {
      g.beginPath();
      g.arc(q.x, q.z, big ? 31 : 18, 0, 7);
      g.fillStyle =
        trip.target === i
          ? '#fff175'
          : trip.visited.has(i)
            ? '#70fff0'
            : '#15263e';
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.stroke();
      if (big) {
        g.font = 'bold 32px Arial';
        g.fillStyle =
          !trip.visited.has(i) && trip.target !== i ? 'white' : '#15263e';
        g.textAlign = 'center';
        g.fillText(q.tag, q.x, q.z + 11);
      }
    });
    const front = physics.body.quaternion.vmult(new C.Vec3(0, 0, -1));
    g.translate(pos.x, pos.z);
    g.rotate(Math.atan2(front.x, -front.z));
    g.scale(1 / s, 1 / s);
    g.fillStyle = '#ff5744';
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -22);
    g.lineTo(15, 16);
    g.lineTo(0, 9);
    g.lineTo(-15, 16);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
  function setPause(value: boolean) {
    paused = value;
    el('atlas').hidden = !paused;
    controls.clear();
    acc = 0;
    controls.autoAccelerate = touch && auto && !paused;
    if (!paused) {
      audio.start();
      last = performance.now();
      return;
    }
    audio.update(0, 0, 0, false);
    chart(true);
    el('choices').innerHTML =
      '<h3>DRIFT BEST · ' +
      trip.bestSlide +
      '   /   JOBS ' +
      Object.keys(trip.records).length +
      ' OF ' +
      jobs.length +
      '</h3>' +
      jobs
        .map(
          (j, i) =>
            `<button data-job="${i}">${j.name} · ${trip.records[i] ? '✓ ' + trip.records[i].toFixed(1) : j.limit}s<small>${sites[j.from].name} → ${sites[j.to].name}</small></button>`,
        )
        .join('') +
      '<h3>PIN A PLACE · TRAVEL TO VISITED</h3>' +
      sites
        .map(
          (s, i) =>
            `<div><button data-pin="${i}">${s.tag}  ${s.name}</button>${trip.visited.has(i) && !trip.running ? '<button data-warp="' + i + '">GO ↗</button>' : ''}</div>`,
        )
        .join('');
    el('automatic').textContent = auto ? 'AUTO GO · ON' : 'AUTO GO · OFF';
    el('automatic').hidden = !touch;
    el('volume').textContent = audio.muted ? 'SOUND OFF' : 'SOUND ON';
  }
  el('choices').onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.job) {
      const i = Number(b.dataset.job);
      trip.contract(i);
      announce('Pick up · ' + sites[jobs[i].from].name);
    }
    if (b.dataset.pin) trip.select(Number(b.dataset.pin));
    if (b.dataset.warp && !trip.running) {
      const i = Number(b.dataset.warp);
      if (!trip.visited.has(i)) return;
      const q = sites[i];
      spawn(q.x, q.z);
      announce(q.name);
    }
    setPause(false);
  };
  canvas('bigmap').onclick = (e) => {
    const rect = canvas('bigmap').getBoundingClientRect(),
      point = {
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 2000,
        z: ((e.clientY - rect.top) / rect.height - 0.5) * 2000,
      };
    const i = sites.findIndex((q) => dist(q, point) < 96);
    if (i !== -1) {
      trip.select(i);
      setPause(false);
    }
  };
  el('volume').onclick = () => {
    audio.muted = !audio.muted;
    setPause(true);
  };
  el('automatic').onclick = () => {
    auto = !auto;
    setPause(true);
  };
  el('clear-route').onclick = () => {
    trip.stop();
    setPause(false);
  };
  el('home').onclick = () => {
    location.hash = '';
    location.reload();
  };
  function action(a: string) {
    if (a === 'pause') {
      setPause(!paused);
      return;
    }
    if (paused) return;
    if (a === 'mute') audio.muted = !audio.muted;
    if (a === 'recover') rescue();
    if (a === 'camera') {
      cam = (cam + 1) % 3;
      snap = true;
    }
    if (a === 'power' && charge >= 35 && !physics.power) {
      charge -= 35;
      physics.activatePower('nitro');
      announce('Nitro!');
    }
  }
  controls.onAction = action;
  for (const [id, a] of [
    ['change', 'camera'],
    ['rescue', 'recover'],
    ['boost', 'power'],
    ['chart', 'pause'],
    ['back', 'pause'],
    ['break', 'pause'],
  ])
    el(id).onclick = () => action(a);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' && !paused) {
      e.preventDefault();
      setPause(true);
    }
    if (!paused) audio.start();
  });
  window.addEventListener('pointerdown', () => {
    if (!paused) audio.start();
  });
  window.addEventListener('blur', () => setPause(true));
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#bay') location.reload();
  });
  let landscape = innerWidth > innerHeight;
  function resize() {
    const w = window.visualViewport?.width ?? innerWidth,
      h = window.visualViewport?.height ?? innerHeight;
    if (landscape !== w > h) setPause(true);
    landscape = w > h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(
        low ? 1 : 1.6,
        devicePixelRatio,
        Math.sqrt((low ? 780000 : 1900000) / (w * h)),
      ),
    );
    renderer.setSize(w, h, false);
    root.style.height = h + 'px';
    root.style.width = w + 'px';
  }
  resize();
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  controls.autoAccelerate = touch && auto;
  function stepGame(dt: number, input: ReturnType<Controls['read']>) {
    clock += dt;
    flash -= dt;
    charge = Math.min(100, charge + dt * (physics.drift > 0.45 ? 13 : 2.2));
    physics.update(input, dt);
    const up = physics.body.quaternion.vmult(new C.Vec3(0, 1, 0));
    turnOver = up.y < 0.25 ? turnOver + dt : 0;
    if (pos.y < 0.5 || turnOver > 2) {
      rescue();
      return;
    }
    let note = trip.tick(pos, dt);
    if (
      physics.drift > 0.32 &&
      physics.slip > 1.4 &&
      physics.vehicle.numWheelsOnGround >= 3
    ) {
      streak += dt;
      grace = 1.25;
      slide += physics.slip * dt * 12 * Math.min(4, 1 + Math.floor(streak));
    } else if (slide > 0 && (grace -= dt) <= 0) {
      if (Math.floor(slide) > trip.bestSlide) {
        trip.bestSlide = Math.floor(slide);
        note = 'Drift best · ' + trip.bestSlide;
      }
      slide = 0;
      streak = 0;
    }

    if (note) {
      announce(note);
      cue();
      charge = Math.min(100, charge + 18);
      try {
        localStorage.setItem(passportKey, trip.serialize());
      } catch {
        /* session-only */
      }
    }
  }
  const dust = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    }),
    28,
  );
  dust.frustumCulled = false;
  scene.add(dust);
  const particles = Array.from({ length: 28 }, () => ({
      p: new T.Vector3(),
      life: 0,
      blue: false,
    })),
    sprite = new T.Object3D();
  let next = 0;
  function effects(dt: number) {
    const nitro = !!physics.power;
    if (
      (nitro || slide > 0 || !physics.onRoad) &&
      physics.speed > 5 &&
      physics.vehicle.numWheelsOnGround > 1
    ) {
      for (let i = 2; i < 4; i++) {
        const puff = particles[next++ % particles.length];
        puff.p.copy(car.wheels[i].position);
        puff.p.y += 0.08;
        puff.life = 1;
        puff.blue = nitro;
      }
    }
    particles.forEach((p, i) => {
      p.life = Math.max(0, p.life - dt * (p.blue ? 4 : 1.8));
      p.p.y += dt * 0.92;
      sprite.position.copy(p.p);
      sprite.scale.setScalar(p.life * (p.blue ? 0.28 : 1.6 * (1.15 - p.life)));
      sprite.updateMatrix();
      dust.setMatrixAt(i, sprite.matrix);
      dust.setColorAt(
        i,
        new T.Color(p.blue ? 0x63fff9 : physics.onRoad ? 0xf0edf7 : 0xffc688),
      );
    });
    dust.instanceMatrix.needsUpdate = true;
    if (dust.instanceColor) dust.instanceColor.needsUpdate = true;
  }
  const f = new T.Vector3(),
    eye = new T.Vector3(),
    aim = new T.Vector3();
  function draw(dt: number) {
    car.body.position.copy(pos);
    car.body.quaternion.copy(physics.body.quaternion);
    car.wheels.forEach((w, i) => {
      const info = physics.vehicle.wheelInfos[i],
        contact = info.isInContact;
      physics.vehicle.updateWheelTransform(i);
      info.isInContact = contact;
      w.position.copy(info.worldTransform.position);
      w.quaternion.copy(info.worldTransform.quaternion);
    });
    f.set(0, 0, -1).applyQuaternion(car.body.quaternion);
    f.y = 0;
    f.normalize();
    const yaw = Math.atan2(-f.x, -f.z);
    shadow.position.set(pos.x, ground(pos.x, pos.z) + 0.075, pos.z);
    shadow.rotation.y = yaw;
    const tall = camera.aspect < 0.85;
    const boost = !!physics.power;
    eye
      .copy(car.body.position)
      .addScaledVector(
        f,
        cam === 2 ? 0.48 : cam === 1 ? -13 : tall ? -10 : -7.5,
      );
    eye.y = Math.max(
      ground(eye.x, eye.z) + 1.35,
      eye.y + (cam === 1 ? 7 : cam === 2 ? 1.18 : tall ? 4.2 : 2.65),
    );
    camera.position.lerp(eye, snap ? 1 : 1 - Math.exp(-dt * 11));
    aim.copy(car.body.position).addScaledVector(f, cam === 2 ? 26 : 7);
    aim.y = ground(aim.x, aim.z) + (cam === 2 ? 1.6 : 1.28);
    camera.lookAt(aim);
    camera.fov +=
      (Math.min(81, (tall ? 69 : 57) + physics.speed * 0.22 + (boost ? 6 : 0)) -
        camera.fov) *
      (snap ? 1 : 1 - Math.exp(-dt * 5));
    camera.updateProjectionMatrix();
    snap = false;
    effects(dt);
    view.update(clock, car.body.position, camera, trip.target, trip.found);
    renderer.render(scene, camera);
  }
  function hud() {
    chart(false);
    const s = sites[trip.target];
    const local = sites.reduce((a, b) => (dist(a, pos) < dist(b, pos) ? a : b));
    el('zone').textContent =
      (physics.onRoad ? local.name : 'Off road') +
      '  /  ' +
      (trip.running
        ? (jobs[trip.job].limit - trip.seconds).toFixed(1) + ' s'
        : trip.job >= 0
          ? 'PICKUP'
          : 'EXPLORE');
    const bearing = s
      ? Math.atan2(s.x - pos.x, pos.z - s.z) - Math.atan2(f.x, -f.z)
      : 0;
    el('guide').textContent = s
      ? ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
          (Math.round((bearing * 4) / Math.PI) + 16) % 8
        ] +
        ' ' +
        s.name +
        ' · ' +
        Math.round(dist(pos, s)) +
        ' m'
      : 'Solstice Bay';
    el('bay-progress').textContent =
      '◆ ' +
      trip.found.size +
      '/' +
      stars.length +
      '   •  ' +
      trip.visited.size +
      '/9 PLACES';
    el('combo').textContent =
      slide > 0
        ? 'DRIFT  ' +
          Math.floor(slide) +
          ' ×' +
          Math.min(4, 1 + Math.floor(streak))
        : '';
    el('notice').hidden = flash <= 0;
    el('velocity').textContent = String(
      Math.round(physics.speed * (save.units === 'mph' ? 2.237 : 3.6)),
    );
    el('gear').textContent =
      (save.units === 'mph' ? 'MPH' : 'KM/H') +
      '  /  ' +
      (physics.reverse ? 'R' : physics.gear);
    el('boost').classList.toggle('ready', charge >= 35 && !physics.power);
    el('charge').firstElementChild!.setAttribute(
      'style',
      'width:' + charge + '%',
    );
    el('tip').hidden = clock > 11;
  }
  let ui = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const input = controls.read();
    if (paused) return;
    acc += dt;
    while (acc >= 1 / 120) {
      acc -= 1 / 120;
      stepGame(1 / 120, input);
    }
    car.brakeLights.emissiveIntensity = input.brake ? 4 : 1;
    audio.update(physics.rpm, input.throttle, physics.slip, true);
    draw(dt);
    ui -= dt;
    if (ui <= 0) {
      hud();
      ui = 0.08;
    }
  }
  if (location.search.includes('debug'))
    Object.defineProperty(window, 'bayTelemetry', {
      value: () => ({
        x: pos.x,
        z: pos.z,
        speed: physics.speed,
        paused,
        stars: trip.found.size,
        places: trip.visited.size,
        running: trip.running,
        records: { ...trip.records },
        cam,
        charge,
        steering: physics.steering,
      }),
    });
  draw(0);
  hud();
  requestAnimationFrame(frame);
}
