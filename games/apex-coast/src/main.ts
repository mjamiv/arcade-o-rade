import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './style.css';
import { openBay } from './bay.ts';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VEHICLES, COLORS } from './vehicles.ts';
import { createCar } from './car-model.ts';
import type { CarModel } from './car-model.ts';
import { createWorld } from './world.ts';
import { DrivingPhysics } from './physics.ts';
import type { DriveInput } from './physics.ts';
import { Controls } from './input.ts';
import { EngineAudio } from './audio.ts';
import { rivals, rivalProgress, gateGap, duelResult } from './duel.ts';
import { createRival } from './rival-view.ts';
import { RaceState } from './race.ts';
import type { RaceMode } from './race.ts';
import {
  trackPose,
  trackPoints,
  nearestTrack,
  trackLength,
  formatTime,
  TRACK_WIDTH,
} from './track.ts';
import { parseSave, SAVE_KEY } from './save.ts';
import {
  PickupState,
  PowerSlot,
  isPower,
  pickupPads,
  powers,
} from './pickups.ts';
import {
  finishes,
  glows,
  glowColors,
  kits,
  liveries,
  paintHex,
  rims,
  stockBuild,
} from './build.ts';
import type { CarBuild } from './build.ts';
import { createPickupViews } from './pickup-view.ts';
import { createShowroom } from './garage.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
let save = parseSave(null);
let storageAvailable = true;
try {
  save = parseSave(localStorage.getItem(SAVE_KEY));
} catch {
  storageAvailable = false;
}
function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    storageAvailable = false;
  }
  if (!storageAvailable)
    $('save-note').textContent =
      'Browser storage is unavailable. You can still play, but builds and best times will not persist.';
}
const visible = (id: string, show: boolean) =>
  $(id).classList.toggle('hidden', !show);
const settings = $<HTMLDialogElement>('settings');
const emptyInput: DriveInput = {
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
};

async function boot() {
  await new Promise((resolve) => requestAnimationFrame(resolve));
  if (location.hash === '#bay') return openBay(save);
  $('bay-launch').onclick = () => {
    location.hash = 'bay';
    location.reload();
  };
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  $('scene').append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    48,
    innerWidth / innerHeight,
    0.12,
    6000,
  );
  const world = createWorld(scene, renderer);
  const room = new RoomEnvironment();
  const reflections = new THREE.PMREMGenerator(renderer);
  const studio = reflections.fromScene(room, 0.055);
  room.dispose();
  reflections.dispose();
  const pickups = new PickupState();
  const powerSlot = new PowerSlot();
  const pickupViews = createPickupViews(scene);
  const circuit = new THREE.Group();
  circuit.add(...scene.children.slice());
  scene.add(circuit);
  const ghost = createRival();
  circuit.add(ghost.root);
  let rival: (typeof rivals)[number] = rivals[0];
  const showroom = createShowroom();
  scene.add(showroom);
  const coastSky = scene.background;
  const showroomSky = new THREE.Color(0x121829);
  const coastFog = scene.fog;
  function showRoom(active: boolean) {
    circuit.visible = !active;
    showroom.visible = active;
    scene.background = active ? showroomSky : coastSky;
    scene.fog = active ? null : coastFog;
  }
  showRoom(true);
  // A soft contact shadow avoids a second scene pass on tablet GPUs.
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 64;
  const shadowInk = shadowCanvas.getContext('2d')!;
  const shadowGradient = shadowInk.createRadialGradient(32, 32, 6, 32, 32, 32);
  shadowGradient.addColorStop(0, 'rgba(4, 5, 18, 0.85)');
  shadowGradient.addColorStop(1, 'rgba(4, 5, 18, 0)');
  shadowInk.fillStyle = shadowGradient;
  shadowInk.fillRect(0, 0, 64, 64);
  const shadowYaw = new THREE.Euler();
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.7, 6.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  scene.add(contactShadow);
  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 5.7).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: contactShadow.material.map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.44,
    }),
  );
  // Share the falloff alpha; replace the shadow RGB with neutral white.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 64;
  const glowInk = glowCanvas.getContext('2d')!;
  const falloff = glowInk.createRadialGradient(32, 32, 0, 32, 32, 32);
  falloff.addColorStop(0, 'rgba(255,255,255,0.88)');
  falloff.addColorStop(1, 'rgba(255,255,255,0)');
  glowInk.fillStyle = falloff;
  glowInk.fillRect(0, 0, 64, 64);
  underglow.material.map = new THREE.CanvasTexture(glowCanvas);
  scene.add(underglow);
  const controls = new Controls();
  const sound = new EngineAudio();
  sound.volume = save.volume / 100;
  let phase: 'garage' | 'driving' | 'paused' | 'results' = 'garage';
  let customizing = false;
  let buildAngle = 0;
  let physics: DrivingPhysics;
  let car: CarModel;
  let mode: RaceMode = 'time-trial';
  let race = new RaceState(mode);
  let countdown = 0,
    cameraMode = 0,
    accumulator = 0,
    lastTime = performance.now(),
    messageTime = 0,
    uiTime = 0,
    garageTime = 0;
  let lastInput: DriveInput = emptyInput;
  let newRecord = false;
  let autoRecoverTime = 0;
  let fps = 60,
    frameCount = 0,
    frameTime = 0;
  let trackInfo = nearestTrack(0, 230);
  let lastBrake = 0;
  let lowFrameTime = 0;
  let adaptiveScale = 1;
  const position = new THREE.Vector3(),
    forward = new THREE.Vector3(),
    right = new THREE.Vector3(),
    cameraGoal = new THREE.Vector3(),
    lookGoal = new THREE.Vector3(),
    look = new THREE.Vector3();
  const makePose = () =>
    Array.from({ length: 5 }, () => ({
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
    }));
  let previous = makePose();
  let current = makePose();
  const vertical = new THREE.Vector3();
  const fixedStep = 1 / 120;
  const up = new THREE.Vector3(0, 1, 0),
    q = new THREE.Quaternion();
  const map = $<HTMLCanvasElement>('minimap'),
    ctx = map.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function key() {
    return `${mode === 'duel' ? 'duel' : 'custom'}-${VEHICLES[save.vehicle].id}-${save.assists ? 'assisted' : 'unassisted'}`;
  }
  function message(text: string, seconds = 3) {
    $('race-message').textContent = text;
    messageTime = seconds;
  }
  function applyGraphics() {
    const quality = save.quality;
    const mobile = matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        quality === 'high' ? 1.5 : quality === 'low' ? 0.8 : mobile ? 1 : 1.25,
      ) * adaptiveScale,
    );
    resizeViewport();
  }
  function resizeViewport() {
    const viewport = window.visualViewport;
    // Browser chrome changes the visible height; pinch scale must not resize the world.
    const width = Math.round(
      viewport ? viewport.width * viewport.scale : innerWidth,
    );
    const height = Math.round(
      viewport ? viewport.height * viewport.scale : innerHeight,
    );
    document.documentElement.style.setProperty('--play-width', `${width}px`);
    document.documentElement.style.setProperty('--play-height', `${height}px`);
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  function applyTouch() {
    const touch = save.touch || matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('touch', touch);
    $('touch-controls').classList.toggle('show', touch);
    document.body.classList.toggle('auto-go', touch && save.autoAccelerate);
    $('touch-auto').setAttribute('aria-pressed', String(save.autoAccelerate));
    $('touch-auto').textContent = save.autoAccelerate
      ? 'AUTO GO · ON'
      : 'AUTO GO · OFF';
    $<HTMLInputElement>('auto-accelerate').checked = save.autoAccelerate;
  }
  function renderBuild() {
    if (car) {
      scene.remove(car.body, ...car.wheels);
      const materials = new Set<THREE.Material>();
      for (const obj of [car.body, ...car.wheels])
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            const mats = Array.isArray(child.material)
              ? child.material
              : [child.material];
            for (const m of mats) materials.add(m);
          }
        });
      for (const mat of materials) mat.dispose();
      car.decal?.dispose();
    }
    car = createCar(
      VEHICLES[save.vehicle],
      save.builds[save.vehicle],
      studio.texture,
    );
    scene.add(car.body, ...car.wheels);
    snapCar();
  }
  function setCar(index: number) {
    save.vehicle = index;
    const spec = VEHICLES[index];
    physics = new DrivingPhysics(spec);
    physics.assists = save.assists;
    for (const b of world.barriers)
      physics.addBarrier(b.x, b.z, b.length, b.yaw);
    for (let i = 0; i < 120; i++)
      physics.update({ ...emptyInput, brake: 1, allowReverse: false }, 1 / 120);
    $('floating-car-name').textContent = spec.name;
    $('floating-drive').textContent =
      spec.drive === 'RWD'
        ? 'REAR-WHEEL DRIVE'
        : spec.drive === 'AWD'
          ? 'ALL-WHEEL DRIVE'
          : 'FOUR-WHEEL DRIVE';
    $('hud-car').textContent = spec.name;
    document
      .querySelectorAll<HTMLButtonElement>('.vehicle-card')
      .forEach((el, i) => {
        el.classList.toggle('active', i === index);
        el.setAttribute('aria-pressed', String(i === index));
      });
    renderBuild();
    updateCamera(1, true);
    refreshBuild();
    persist();
  }
  function capturePose() {
    const old = previous;
    previous = current;
    current = old;
    current[0].position.copy(physics.body.position);
    current[0].quaternion.copy(physics.body.quaternion);
    for (let i = 0; i < 4; i++) {
      const wheel = physics.vehicle.wheelInfos[i];
      // cannon-es clears the contact flag while recalculating the visual pose.
      const contact = wheel.isInContact;
      physics.vehicle.updateWheelTransform(i);
      wheel.isInContact = contact;
      const transform = wheel.worldTransform;
      current[i + 1].position.copy(transform.position);
      current[i + 1].quaternion.copy(transform.quaternion);
    }
  }
  function snapCar() {
    capturePose();
    for (let i = 0; i < current.length; i++) {
      previous[i].position.copy(current[i].position);
      previous[i].quaternion.copy(current[i].quaternion);
    }
    syncCar(1);
  }
  function syncCar(alpha: number) {
    for (let i = 0; i < current.length; i++) {
      const target = i === 0 ? car.body : car.wheels[i - 1];
      target.position.lerpVectors(
        previous[i].position,
        current[i].position,
        alpha,
      );
      target.quaternion.slerpQuaternions(
        previous[i].quaternion,
        current[i].quaternion,
        alpha,
      );
    }
    contactShadow.position.set(car.body.position.x, 0.038, car.body.position.z);
    contactShadow.rotation.y = shadowYaw.setFromQuaternion(
      car.body.quaternion,
      'YXZ',
    ).y;
    contactShadow.visible = physics.onRoad;
    contactShadow.material.opacity = Math.min(
      0.8,
      0.72 / Math.max(0.8, physics.body.position.y),
    );
    underglow.position.copy(contactShadow.position);
    underglow.position.y += 0.003;
    underglow.rotation.y = contactShadow.rotation.y;
    car.brakeLights.emissiveIntensity = lastBrake > 0.1 ? 3 : 0.45;
  }
  function updateCamera(dt: number, snap = false) {
    position.copy(car.body.position);
    q.copy(car.body.quaternion);
    forward.set(0, 0, -1).applyQuaternion(q);
    forward.y = 0;
    forward.normalize();
    right.set(-forward.z, 0, forward.x);
    if ((!customizing || phase !== 'garage') && camera.view?.enabled)
      camera.clearViewOffset();
    if (phase === 'garage') {
      const portraitBuild = customizing && innerHeight >= innerWidth;
      const angle = customizing
        ? [0.7, Math.PI / 2, 2.55][buildAngle]
        : reduced
          ? 0.65
          : 0.65 + Math.sin(garageTime * 0.1) * 0.12;
      const distance = customizing ? 8.4 : innerWidth < 760 ? 9.1 : 8.4;
      cameraGoal
        .copy(position)
        .addScaledVector(forward, Math.cos(angle) * distance)
        .addScaledVector(right, Math.sin(angle) * distance);
      cameraGoal.y = position.y + (customizing ? 2.05 : 2.45);
      lookGoal.copy(position);
      if (customizing) {
        lookGoal.y += 0.28;
        // A consistent horizontal car framing leaves space for the editor,
        // even on a tall phone or a short split-screen window.
        const horizontal = portraitBuild ? 45 : 65;
        camera.fov = THREE.MathUtils.radToDeg(
          2 *
            Math.atan(
              Math.tan(THREE.MathUtils.degToRad(horizontal / 2)) /
                camera.aspect,
            ),
        );
        const w = renderer.domElement.clientWidth,
          h = renderer.domElement.clientHeight;
        const previewCenter =
          (Math.min(360, Math.max(220, h * 0.39)) + 56) * 0.53;
        const offsetY = portraitBuild ? h * 0.5 - previewCenter : 0;
        const offsetX = portraitBuild ? 0 : -w * 0.155;
        const shifted = camera.view;
        if (
          w > 0 &&
          h > 0 &&
          (!shifted?.enabled ||
            shifted.offsetX !== offsetX ||
            shifted.offsetY !== offsetY ||
            shifted.fullWidth !== w ||
            shifted.fullHeight !== h)
        ) {
          camera.setViewOffset(w, h, offsetX, offsetY, w, h);
        }
      } else {
        const dir = position.clone().sub(cameraGoal).normalize();
        const screenRight = new THREE.Vector3()
          .crossVectors(dir, up)
          .normalize();
        lookGoal.addScaledVector(screenRight, innerWidth < 760 ? -0.1 : -1.65);
        lookGoal.y += innerWidth < 760 ? 0.1 : -0.2;
        camera.fov = innerWidth < 760 ? 48 : 43;
      }
    } else if (cameraMode === 1) {
      cameraGoal.copy(position).addScaledVector(forward, 1.24);
      cameraGoal.y += 0.87;
      lookGoal.copy(cameraGoal).addScaledVector(forward, 30);
      lookGoal.y -= 0.18;
      camera.fov = 70;
    } else if (cameraMode === 2) {
      cameraGoal.copy(position).addScaledVector(forward, -13);
      cameraGoal.y += 12;
      lookGoal.copy(position).addScaledVector(forward, 5);
      camera.fov = 57;
    } else {
      const portrait = innerHeight > innerWidth;
      cameraGoal
        .copy(position)
        .addScaledVector(
          forward,
          -(portrait ? 9.3 : 7.5) - physics.speed * 0.025,
        );
      cameraGoal.y += portrait ? 5 : 3.25;
      lookGoal.copy(position).addScaledVector(forward, portrait ? 4.6 : 7);
      lookGoal.y += portrait ? 0.4 : 0.7;
      camera.fov = 57 + Math.min(9, physics.speed * 0.17);
    }
    if (snap || cameraMode === 1) camera.position.copy(cameraGoal);
    else
      camera.position.lerp(
        cameraGoal,
        1 - Math.exp(-dt * (phase === 'garage' ? 3 : 6)),
      );
    if (snap || cameraMode === 1) look.copy(lookGoal);
    else look.lerp(lookGoal, 1 - Math.exp(-dt * 8));
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    world.light.position.copy(position).addScaledVector(world.sun, 180);
    world.light.target.position.copy(position);
    world.light.target.updateMatrixWorld();
  }
  function drawMap() {
    ctx.clearRect(0, 0, map.width, map.height);
    const scale = 0.57,
      offsetX = 180,
      offsetY = 151;
    const draw = (x: number, z: number) => [
      x * scale + offsetX,
      z * scale + offsetY,
    ];
    ctx.beginPath();
    trackPoints.forEach((p, i) => {
      const [x, y] = draw(p.x, p.z);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = '#0d201e';
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.strokeStyle = '#b1c4b966';
    ctx.lineWidth = 6;
    ctx.stroke();
    const gate = trackPose(race.nextCheckpoint / race.checkpointCount).position;
    const [gx, gy] = draw(gate.x, gate.z);
    ctx.fillStyle = '#d6f588';
    ctx.fillRect(gx - 3, gy - 3, 6, 6);
    const [x, y] = draw(physics.body.position.x, physics.body.position.z);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(car.body.quaternion);
    pickupPads.forEach(({ position: pad, power }, i) => {
      if (!pickups.available(i)) return;
      const [x, y] = draw(pad.x, pad.z);
      ctx.fillStyle = `#${powers[power].color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
    });
    if (ghost.root.visible) {
      const [rx, ry] = draw(ghost.root.position.x, ghost.root.position.z);
      ctx.fillStyle = rival.color;
      ctx.beginPath();
      ctx.arc(rx, ry, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(f.x, -f.z));
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fillStyle = '#f3f9e5';
    ctx.shadowColor = '#122b20';
    ctx.shadowBlur = 7;
    ctx.fill();
    ctx.restore();
  }
  function updateHUD() {
    const displayed = Math.round(
      physics.speed * (save.units === 'mph' ? 2.23694 : 3.6),
    );
    $('speed').textContent = String(displayed).padStart(3, '0');
    $('units').textContent = save.units === 'mph' ? 'MPH' : 'KM/H';
    $('gear').textContent = physics.reverse ? 'R' : String(physics.gear);
    $('rpm-fill').style.width =
      `${Math.min(100, (physics.rpm / physics.spec.redline) * 100)}%`;
    $('lap-label').textContent = mode === 'practice' ? 'FREE DRIVE' : 'LAP';
    $('lap').innerHTML =
      `${String(Math.min(race.lap, mode === 'practice' ? 99 : 3)).padStart(2, '0')} <i>/ ${mode === 'practice' ? '∞' : '03'}</i>`;
    if (mode === 'duel') {
      const gap =
        (rivalProgress(race.elapsed, rival.seconds) -
          Math.min(
            race.nextCheckpoint / 16,
            Math.max((race.nextCheckpoint - 1) / 16, trackInfo.progress),
          )) *
        trackLength;
      $('lap-label').textContent = rival.name.toUpperCase();
      $('lap').textContent =
        countdown > 0
          ? 'GRID'
          : Math.abs(gap) < 2
            ? 'EVEN'
            : Math.round(Math.abs(gap)) + 'm ' + (gap > 0 ? 'BACK' : 'LEAD');
    }
    $('lap-time').textContent = formatTime(race.lapTime);
    $('lap-time').style.color = race.valid ? '' : '#f1a177';
    $('best-time').textContent = formatTime(save.bests[key()] ?? Infinity);
    updatePowerHUD();
    $('assist-status').textContent = save.assists ? 'ASSISTS ON' : 'UNASSISTED';
    $('throttle-fill').style.width = `${lastInput.throttle * 100}%`;
    $('brake-fill').style.width = `${lastInput.brake * 100}%`;
    $('checkpoint').textContent =
      `GATE ${String(race.nextCheckpoint).padStart(2, '0')}/16`;
    const p = trackPose(race.nextCheckpoint / race.checkpointCount);
    world.gate.position.copy(p.position);
    world.gate.rotation.y = p.yaw;
    world.gate.visible = phase === 'driving';
    drawMap();
  }
  function updatePowerHUD() {
    const active = physics.power;
    const held = powerSlot.held;
    const power = active ?? held;
    const button = $('power-button');
    const status = active
      ? `${powers[active].label} · ${physics.powerTime.toFixed(1)}s`
      : held
        ? `${powers[held].label} ready`
        : 'Power slot empty';
    const hint = active
      ? held
        ? `${powers[held].label} queued`
        : powers[active].hint
      : held
        ? 'Tap to use · X / □'
        : 'Drive over a glowing pad';
    if ($('power-status').textContent !== status)
      $('power-status').textContent = status;
    if ($('power-hint').textContent !== hint)
      $('power-hint').textContent = hint;
    const icon =
      power === 'nitro'
        ? 'ϟ'
        : power === 'grip'
          ? '⬢'
          : power === 'air'
            ? '▲'
            : '◇';
    if ($('power-icon').textContent !== icon)
      $('power-icon').textContent = icon;
    button.dataset.power = power ?? '';
    button.dataset.active = String(!!active);
    button.setAttribute(
      'aria-disabled',
      String(!held || !!active || phase !== 'driving' || countdown > 0),
    );
    $('power-meter').style.transform =
      `scaleX(${active ? physics.powerTime / powers[active].seconds : held ? 1 : 0})`;
  }
  function usePower() {
    if (phase !== 'driving' || countdown > 0) return;
    const power = powerSlot.release(physics.power);
    if (!power) return;
    physics.activatePower(power);
    updatePowerHUD();
    message(`${powers[power].label.toUpperCase()} · ${powers[power].hint}`, 2);
  }
  function start() {
    settings.close();
    controls.clear();
    sound.start();
    phase = 'driving';
    showRoom(false);
    physics.reset(0.003);
    pickups.reset();
    powerSlot.reset(mode === 'practice' ? save.practicePower : undefined);
    physics.assists = save.assists;
    race = new RaceState(mode);
    race.previousProgress = 0.003;
    rival =
      rivals[$<HTMLSelectElement>('rival-tier').selectedIndex] ?? rivals[0];
    ghost.root.visible = mode === 'duel';
    if (ghost.root.visible) {
      ghost.paint(rival.color);
      ghost.place(rivalProgress(0, rival.seconds));
    }
    newRecord = false;
    countdown = 3.3;
    accumulator = 0;
    cameraMode = 0;
    lastInput = emptyInput;
    autoRecoverTime = 0;
    document.body.classList.add('driving');
    visible('garage', false);
    visible('pause-screen', false);
    visible('results', false);
    visible('hud', true);
    visible('countdown', true);
    message(
      mode === 'practice'
        ? 'Take your time. Learn the road.'
        : mode === 'duel'
          ? 'One clean lap. Beat ' + rival.name + ' to the stripe.'
          : 'Three laps. Brake early, steer smoothly.',
      5,
    );
    snapCar();
    updateCamera(1, true);
    updateHUD();
  }
  function pause() {
    if (phase === 'driving') {
      phase = 'paused';
      sound.update(physics.rpm, 0, 0, false);
      controls.clear();
      lastInput = emptyInput;
      visible('pause-screen', true);
      visible('countdown', false);
      $('resume').focus();
    } else if (phase === 'paused' && !settings.open) {
      resume();
    }
  }
  function resume() {
    if (phase !== 'paused') return;
    phase = 'driving';
    lastTime = performance.now();
    accumulator = 0;
    controls.clear();
    sound.start();
    visible('pause-screen', false);
    visible('countdown', countdown > 0);
  }
  function garage() {
    phase = 'garage';
    showRoom(true);
    sound.update(physics.rpm, 0, 0, false);
    controls.clear();
    settings.close();
    document.body.classList.remove('driving');
    visible('garage', true);
    visible('hud', false);
    visible('pause-screen', false);
    visible('results', false);
    visible('countdown', false);
    world.gate.visible = false;
    physics.reset(0);
    for (let i = 0; i < 120; i++)
      physics.update({ ...emptyInput, brake: 1, allowReverse: false }, 1 / 120);
    snapCar();
    updateCamera(1, true);
    $('start').focus();
  }
  function recover() {
    if (phase !== 'driving' || countdown > 0) return;
    const recoveryProgress =
      (race.nextCheckpoint - 1) / race.checkpointCount + 0.002;
    physics.reset(recoveryProgress);
    powerSlot.reset();
    race.resetLap(recoveryProgress);
    autoRecoverTime = 0;
    message('Back on track. This lap will not count for a record.', 5);
    snapCar();
    updateCamera(1, true);
  }
  function finish() {
    phase = 'results';
    sound.update(physics.rpm, 0, 0, false);
    controls.clear();
    lastInput = emptyInput;
    visible('results', true);
    visible('hud', false);
    world.gate.visible = false;
    const best = Math.min(...race.times);
    const medal = !Number.isFinite(best)
      ? 'FINISHER'
      : best < trackLength / 24
        ? 'GOLD'
        : best < trackLength / 19
          ? 'SILVER'
          : best < trackLength / 14
            ? 'BRONZE'
            : 'FINISHER';
    $('medal').textContent =
      medal === 'GOLD'
        ? '★'
        : medal === 'SILVER'
          ? '✦'
          : medal === 'BRONZE'
            ? '◆'
            : '✓';
    $('result-title').innerHTML = 'COAST<br />CONQUERED.';
    $('result-subtitle').textContent = `${medal} RUN · ${physics.spec.name}`;
    if (mode === 'duel') {
      $('result-title').textContent = duelResult(best, rival.seconds);
      $('result-subtitle').textContent = Number.isFinite(best)
        ? rival.name.toUpperCase() +
          ' · ' +
          Math.abs(best - rival.seconds).toFixed(2) +
          's margin · target ' +
          formatTime(rival.seconds)
        : 'Recovery lap · retry for a ranked duel';
    }
    $('result-times').replaceChildren();
    race.times.forEach((time, i) => {
      const row = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = `LAP ${i + 1}`;
      const value = document.createElement('strong');
      value.textContent = Number.isFinite(time)
        ? formatTime(time)
        : 'RECOVERY / INVALID';
      row.append(label, value);
      $('result-times').append(row);
    });
    $('record-message').textContent = newRecord
      ? 'NEW PERSONAL BEST. THAT ONE FELT GOOD.'
      : 'Every lap teaches you something. Go again?';
    $('race-again').focus();
  }
  function action(name: string) {
    if (name === 'pause') {
      pause();
      return;
    }
    if (name === 'mute') {
      sound.muted = !sound.muted;
      $('sound-button').textContent = sound.muted ? 'SOUND OFF' : 'SOUND ON';
      $('sound-button').setAttribute(
        'aria-label',
        sound.muted ? 'Unmute sound' : 'Mute sound',
      );
      return;
    }
    if (name === 'fullscreen') {
      if (document.fullscreenElement) void document.exitFullscreen?.();
      else void document.documentElement.requestFullscreen?.().catch(() => {});
      return;
    }
    if (phase !== 'driving') return;
    if (name === 'power') usePower();
    if (name === 'camera') {
      cameraMode = (cameraMode + 1) % 3;
      updateCamera(1, true);
      message(['CHASE CAMERA', 'HOOD CAMERA', 'WIDE CAMERA'][cameraMode], 1.7);
    }
    if (name === 'recover') recover();
  }
  controls.onAction = action;
  $('power-button').onclick = usePower;
  const cards = $('vehicle-options');
  VEHICLES.forEach((v, i) => {
    const card = document.createElement('button');
    card.className = 'vehicle-card';
    card.setAttribute('aria-label', `Select ${v.name}`);
    card.innerHTML = `<span class="vehicle-number">0${i + 1} / ${['GT', 'TWIN V8', 'OFF-ROAD'][i]}</span><span class="drivetrain">${v.drive}</span><h3>${v.name}</h3><p>${v.subtitle}</p><div class="vehicle-stats"><div>${v.power}<small>HP</small></div><div>${v.mass.toLocaleString()}<small>KG</small></div><div>${v.torque}<small>NM</small></div></div>`;
    card.title = v.description;
    card.addEventListener('click', () => setCar(i));
    cards.append(card);
  });
  const paintNames = [
    'Sunset orange',
    'Glacier white',
    'Acid green',
    'Atlantic blue',
    'Crimson red',
  ];
  function currentBuild() {
    return save.builds[save.vehicle];
  }
  function updatePaint(value: string) {
    currentBuild().paint = value;
    car.paint.color.set(value);
    refreshBuild();
    persist();
  }
  COLORS.forEach((color, i) => {
    const button = document.createElement('button');
    button.className = 'paint';
    button.style.background = paintHex(color);
    button.setAttribute('aria-label', paintNames[i]);
    button.title = paintNames[i];
    button.addEventListener('click', () => updatePaint(paintHex(color)));
    $('paint-options').append(button);
  });
  const colorInput = $<HTMLInputElement>('custom-paint');
  colorInput.oninput = () => updatePaint(colorInput.value);
  const fields = {
    finish: finishes,
    livery: liveries,
    rims,
    kit: kits,
    glow: glows,
  } as const;
  function bindField<K extends keyof typeof fields>(
    name: K,
    options: readonly CarBuild[K][],
  ) {
    const select = $<HTMLSelectElement>(`build-${name}`);
    options.forEach((value) => select.add(new Option(value, value)));
    select.onchange = () => {
      const chosen = options.find((value) => value === select.value);
      if (!chosen) return;
      currentBuild()[name] = chosen;
      renderBuild();
      persist();
    };
  }
  bindField('finish', finishes);
  bindField('livery', liveries);
  bindField('rims', rims);
  bindField('kit', kits);
  bindField('glow', glows);
  const starter = $<HTMLSelectElement>('build-power');
  starter.add(new Option('None', ''));
  for (const [id, power] of Object.entries(powers))
    starter.add(new Option(power.label, id));
  starter.onchange = () => {
    save.practicePower = isPower(starter.value) ? starter.value : undefined;
    persist();
  };
  function refreshBuild() {
    const build = currentBuild();
    $('build-name').textContent = VEHICLES[save.vehicle].name;
    for (const key of Object.keys(fields) as (keyof typeof fields)[])
      $<HTMLSelectElement>(`build-${key}`).value = build[key];
    colorInput.value = build.paint;
    starter.value = save.practicePower ?? '';
    document.querySelectorAll<HTMLButtonElement>('.paint').forEach((el, i) => {
      const active = paintHex(COLORS[i]) === build.paint;
      el.classList.toggle('active', active);
      el.setAttribute('aria-pressed', String(active));
    });
  }
  function openBuilder(open: boolean) {
    customizing = open;
    $('garage').classList.toggle('is-customizing', open);
    visible('builder', open);
    visible('build-angles', open);
    $('garage').scrollTop = 0;
    updateCamera(1, true);
    $(open ? 'build-close' : 'build-open').focus();
  }
  $('build-open').onclick = () => openBuilder(true);
  $('build-close').onclick = () => openBuilder(false);
  $('build-reset').onclick = () => {
    save.builds[save.vehicle] = stockBuild(save.vehicle);
    refreshBuild();
    renderBuild();
    persist();
  };
  const views = ['view-front', 'view-side', 'view-rear'];
  views.forEach((id, index) => {
    $(id).onclick = () => {
      buildAngle = index;
      views.forEach((view, j) =>
        $(view).setAttribute('aria-pressed', String(j === index)),
      );
      if (reduced) updateCamera(1, true);
    };
  });
  function chooseMode(value: RaceMode) {
    mode = value;
    visible('rival-picker', mode === 'duel');
    for (const [id, m] of [
      ['mode-duel', 'duel'],
      ['mode-trial', 'time-trial'],
      ['mode-practice', 'practice'],
    ]) {
      $(id).classList.toggle('active', m === mode);
      $(id).setAttribute('aria-pressed', String(m === mode));
    }
  }
  $('mode-duel').onclick = () => chooseMode('duel');
  $('mode-trial').onclick = () => chooseMode('time-trial');
  $('mode-practice').onclick = () => chooseMode('practice');
  $('start').onclick = start;
  $('restart').onclick = start;
  $('race-again').onclick = start;
  $('pause-button').onclick = pause;
  $('resume').onclick = resume;
  $('exit').onclick = garage;
  $('results-garage').onclick = garage;
  $('sound-button').onclick = () => action('mute');
  $('touch-camera').onclick = () => action('camera');
  $('touch-reset').onclick = recover;
  function setAutoAccelerate(enabled: boolean) {
    save.autoAccelerate = enabled;
    controls.clear();
    applyTouch();
    persist();
  }
  $('touch-auto').onclick = () => setAutoAccelerate(!save.autoAccelerate);
  $('auto-accelerate').onchange = () =>
    setAutoAccelerate($<HTMLInputElement>('auto-accelerate').checked);
  function openSettings() {
    if (phase === 'driving') pause();
    controls.clear();
    settings.showModal();
  }
  $('settings-open').onclick = openSettings;
  $('controls-open').onclick = openSettings;
  $('pause-settings').onclick = openSettings;
  $('settings-close').onclick = () => settings.close();
  $<HTMLInputElement>('assists').checked = save.assists;
  $<HTMLSelectElement>('quality').value = save.quality;
  $<HTMLSelectElement>('unit-select').value = save.units;
  $<HTMLInputElement>('volume').value = String(save.volume);
  $<HTMLInputElement>('touch-toggle').checked = save.touch;
  $('assists').onchange = () => {
    save.assists = $<HTMLInputElement>('assists').checked;
    physics.assists = save.assists;
    if (phase === 'paused') {
      race.valid = false;
      message('Assist setting changed. Current lap record invalidated.', 5);
    }
    persist();
  };
  $('quality').onchange = () => {
    save.quality = $<HTMLSelectElement>('quality').value as typeof save.quality;
    adaptiveScale = 1;
    lowFrameTime = 0;
    applyGraphics();
    persist();
  };
  $('unit-select').onchange = () => {
    save.units = $<HTMLSelectElement>('unit-select').value as typeof save.units;
    persist();
  };
  $('volume').oninput = () => {
    save.volume = Number($<HTMLInputElement>('volume').value);
    sound.volume = save.volume / 100;
    persist();
  };
  $('touch-toggle').onchange = () => {
    save.touch = $<HTMLInputElement>('touch-toggle').checked;
    applyTouch();
    persist();
  };
  let portrait = innerHeight > innerWidth;
  const onResize = () => {
    resizeViewport();
    applyTouch();
    const nextPortrait = innerHeight > innerWidth;
    if (portrait !== nextPortrait) {
      controls.clear();
      if (phase === 'driving') pause();
      portrait = nextPortrait;
    }
  };
  window.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  // Safari gesture events complement touch-action without disabling menu zoom.
  for (const name of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(
      name,
      (event) => {
        if (phase === 'driving') event.preventDefault();
      },
      { passive: false },
    );
  }
  window.addEventListener('blur', () => {
    if (phase === 'driving') pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'driving') pause();
  });
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (phase === 'driving') pause();
    $('error-message').textContent =
      'The graphics connection was interrupted. Reload this page to restart. Your saved best laps are safe.';
    visible('error', true);
  });
  $('circuit-length').textContent = (trackLength / 1000).toFixed(2);
  applyGraphics();
  applyTouch();
  setCar(save.vehicle);
  world.gate.visible = false;
  visible('loading', false);
  visible('garage', true);
  function frame(now: number) {
    requestAnimationFrame(frame);
    const wallDt = (now - lastTime) / 1000;
    const dt = Math.min(0.1, wallDt);
    lastTime = now;
    garageTime += dt;
    frameCount++;
    frameTime += wallDt;
    if (frameTime > 1) {
      fps = frameCount / frameTime;
      frameCount = 0;
      frameTime = 0;
      if (save.quality === 'auto' && fps < 27) lowFrameTime++;
      else lowFrameTime = 0;
      if (lowFrameTime >= 4 && adaptiveScale > 0.66) {
        adaptiveScale = Math.max(0.65, adaptiveScale - 0.15);
        applyGraphics();
        lowFrameTime = 0;
      }
    }
    controls.autoAccelerate =
      phase === 'driving' &&
      countdown <= 0 &&
      save.autoAccelerate &&
      document.body.classList.contains('touch');
    const input = controls.read();
    if (phase === 'driving') {
      if (countdown > 0) {
        countdown -= dt;
        const n = Math.ceil(countdown);
        $('countdown').querySelector('strong')!.textContent =
          n > 0 ? String(Math.min(3, n)) : 'GO';
        $('countdown').querySelector('span')!.textContent = 'FIND YOUR LINE';
        lastInput = { ...emptyInput, brake: 1, allowReverse: false };
        if (countdown <= 0) {
          visible('countdown', false);
          message('GO! Make this one count.', 2);
        }
      } else lastInput = input;
      accumulator += dt;
      let steps = 0;
      while (accumulator >= fixedStep && steps < 12) {
        physics.update(lastInput, fixedStep);
        capturePose();
        accumulator -= fixedStep;
        steps++;
        if (countdown <= 0) {
          const { x, y, z } = physics.body.position;
          const collected = pickups.update(
            fixedStep,
            x,
            y,
            z,
            physics.signedSpeed,
            !powerSlot.held,
          );
          if (collected && powerSlot.store(collected)) {
            updatePowerHUD();
            message(
              `${powers[collected].label.toUpperCase()} STORED · Use POWER when ready`,
              2,
            );
          }
          trackInfo = nearestTrack(
            physics.body.position.x,
            physics.body.position.z,
          );
          const beforeGate = race.nextCheckpoint;
          const lapCompleted = race.update(
            1 / 120,
            trackInfo.progress,
            trackInfo.distance < TRACK_WIDTH / 2 + 1.5,
          );
          if (
            mode === 'duel' &&
            !lapCompleted &&
            race.nextCheckpoint !== beforeGate &&
            beforeGate % 4 === 0
          ) {
            const gap = gateGap(race.elapsed, beforeGate, rival.seconds);
            message(
              'SECTOR ' +
                beforeGate / 4 +
                ' · ' +
                Math.abs(gap).toFixed(1) +
                's ' +
                (gap > 0 ? 'BEHIND' : 'AHEAD'),
              3,
            );
          }
          if (lapCompleted) {
            const time = race.times.at(-1)!;
            if (
              Number.isFinite(time) &&
              time < (save.bests[key()] ?? Infinity)
            ) {
              save.bests[key()] = time;
              newRecord = true;
              persist();
              message(`PERSONAL BEST · ${formatTime(time)}`, 5);
            } else
              message(
                Number.isFinite(time)
                  ? `LAP ${race.lap - 1} · ${formatTime(time)}`
                  : 'Lap complete · recovery lap not ranked',
                4,
              );
            if (race.finished) {
              finish();
              break;
            }
          }
        }
      }
      if (accumulator > 0.1) accumulator = 0;
      if (ghost.root.visible)
        ghost.place(rivalProgress(race.elapsed, rival.seconds));
      lastBrake = lastInput.brake;
      syncCar(Math.min(1, accumulator / fixedStep));
      updateCamera(dt);
      const upsideDown =
        vertical.set(0, 1, 0).applyQuaternion(car.body.quaternion).y < 0.25;
      autoRecoverTime =
        upsideDown || trackInfo.distance > 90 ? autoRecoverTime + dt : 0;
      if (autoRecoverTime > 3) recover();
      if (messageTime > 0) {
        messageTime -= dt;
        if (messageTime <= 0) $('race-message').textContent = '';
      }
      if (!messageTime && countdown <= 0) {
        const t = trackPose(trackInfo.progress).tangent;
        const f = new THREE.Vector3(0, 0, -1).applyQuaternion(
          car.body.quaternion,
        );
        if (physics.speed > 3 && f.dot(t) < -0.5)
          message('WRONG WAY · follow the circuit map', 1.5);
        else if (trackInfo.distance > TRACK_WIDTH / 2 + 2)
          message('OFF TRACK · reduced grip. Ease back onto the road.', 1.4);
      }
    } else if (phase === 'garage') {
      updateCamera(dt);
    }
    uiTime += dt;
    if (uiTime > 0.08) {
      updateHUD();
      uiTime = 0;
    }
    sound.update(
      physics.rpm,
      lastInput.throttle,
      physics.slip,
      phase === 'driving',
    );
    pickupViews.forEach(({ group, token }, i) => {
      group.visible = pickups.available(i);
      if (!reduced && phase !== 'paused') {
        token.rotation.y = garageTime * 2.1;
        token.position.y = 0.94 + Math.sin(garageTime * 3.8 + i) * 0.13;
      }
    });
    const effect = phase !== 'garage' && physics.power;
    const color = effect
      ? powers[effect].color
      : glowColors[glows.indexOf(currentBuild().glow)];
    underglow.visible = !!color && contactShadow.visible;
    if (color) underglow.material.color.setHex(color);
    underglow.material.opacity =
      effect && !reduced ? 0.55 + Math.sin(garageTime * 13) * 0.15 : 0.47;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  // Read-only diagnostics; no cheats or state mutation, available only on explicit debug URLs.
  if (new URLSearchParams(location.search).has('debug')) {
    Object.defineProperty(window, 'apexTelemetry', {
      value: () => ({
        phase,
        speed: physics.speed,
        signedSpeed: physics.signedSpeed,
        gear: physics.gear,
        rpm: physics.rpm,
        position: {
          x: physics.body.position.x,
          y: physics.body.position.y,
          z: physics.body.position.z,
        },
        forward: new THREE.Vector3(0, 0, -1)
          .applyQuaternion(car.body.quaternion)
          .toArray(),
        progress: trackInfo.progress,
        nextCheckpoint: race.nextCheckpoint,
        lap: race.lap,
        lapTime: race.lapTime,
        countdown,
        valid: race.valid,
        finished: race.finished,
        vehicle: physics.spec.id,
        steering: physics.steering,
        onRoad: physics.onRoad,
        slip: physics.slip,
        power: physics.power,
        heldPower: powerSlot.held,
        powerTime: physics.powerTime,
        wheelContacts: physics.vehicle.numWheelsOnGround,
        fps,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        mode,
        assists: save.assists,
        input: lastInput,
      }),
      writable: false,
    });
  }
}
void boot().catch((error) => {
  visible('loading', false);
  visible('error', true);
  $('error-message').textContent =
    'This game needs WebGL 2 graphics. Try an up-to-date Chrome, Edge, Firefox, or Safari with hardware acceleration enabled. If it still will not load, try another device.';
  console.error('Apex Coast initialization failed:', error);
});
