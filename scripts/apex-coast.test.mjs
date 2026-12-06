import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as CANNON from 'cannon-es';
import { DrivingPhysics } from '../games/apex-coast/src/physics.ts';
import { jumps } from '../games/apex-coast/src/jump.ts';
import {
  PickupState,
  PowerSlot,
  pickupPads,
} from '../games/apex-coast/src/pickups.ts';
import { COLORS, VEHICLES } from '../games/apex-coast/src/vehicles.ts';
import { RaceState } from '../games/apex-coast/src/race.ts';
import { parseSave } from '../games/apex-coast/src/save.ts';
import {
  nearestTrack,
  trackLength,
  trackPose,
} from '../games/apex-coast/src/track.ts';

const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false };
function step(physics, seconds, input = idle) {
  for (let i = 0; i < seconds * 120; i++) physics.update(input, 1 / 120);
}
test('all cars settle on four suspension contacts without entering reverse while held for countdown', () => {
  for (const spec of VEHICLES) {
    const p = new DrivingPhysics(spec);
    step(p, 3, { ...idle, brake: 1, allowReverse: false });
    assert.equal(p.reverse, false);
    assert.equal(p.vehicle.numWheelsOnGround, 4);
    assert.ok(p.body.position.y > spec.radius);
    assert.ok(p.body.position.y < spec.radius + spec.suspension + 0.1);
    assert.ok(
      p.body.position.distanceTo(new CANNON.Vec3(0, p.body.position.y, 230)) <
        0.25,
    );
  }
});
test('drivetrain forces accelerate different vehicle masses, braking stops, and held brake reverses', () => {
  const speeds = [];
  for (const spec of VEHICLES) {
    const p = new DrivingPhysics(spec);
    step(p, 1);
    step(p, 2.5, { ...idle, throttle: 1 });
    speeds.push(p.signedSpeed);
    assert.ok(p.signedSpeed > 8);
    step(p, 2, { ...idle, brake: 1, allowReverse: false });
    assert.ok(p.speed < 0.5);
    step(p, 2.5, { ...idle, brake: 1 });
    assert.equal(p.reverse, true);
    assert.ok(p.signedSpeed < -3);
  }
  assert.ok(
    speeds[0] > speeds[2] + 2,
    'GT accelerates more quickly than the heavier truck',
  );
  assert.ok(
    speeds[1] > speeds[2] + 2,
    'AWD rally accelerates more quickly than the heavier truck',
  );
});
test('a physical barrier prevents driving through its collision shape', () => {
  const p = new DrivingPhysics(VEHICLES[0]);
  const pose = trackPose(0);
  p.addBarrier(
    pose.position.x + pose.tangent.x * 14,
    pose.position.z + pose.tangent.z * 14,
    22,
    pose.yaw + Math.PI / 2,
  );
  let furthest = 0;
  for (let i = 0; i < 720; i++) {
    p.update({ ...idle, throttle: 1 }, 1 / 120);
    furthest = Math.max(
      furthest,
      (p.body.position.x - pose.position.x) * pose.tangent.x +
        (p.body.position.z - pose.position.z) * pose.tangent.z,
    );
  }
  assert.ok(furthest < 13);
  assert.ok(furthest > 10);
  assert.ok(p.speed < 1);
});
test('every vehicle can physically complete a valid three-lap race using only steering and pedals', () => {
  for (const spec of VEHICLES) {
    const p = new DrivingPhysics(spec);
    const race = new RaceState('time-trial');
    p.reset(0.003);
    race.previousProgress = 0.003;
    step(p, 1, { ...idle, brake: 1, allowReverse: false });
    let maxDistance = 0;
    for (let i = 0; i < 120 * 330 && !race.finished; i++) {
      const n = nearestTrack(p.body.position.x, p.body.position.z);
      maxDistance = Math.max(maxDistance, n.distance);
      const ahead = trackPose(
        n.progress + (7 + p.speed * 0.5) / trackLength,
      ).position;
      const f = p.body.quaternion.vmult(new CANNON.Vec3(0, 0, -1));
      let error =
        Math.atan2(
          -(ahead.x - p.body.position.x),
          -(ahead.z - p.body.position.z),
        ) - Math.atan2(-f.x, -f.z);
      error = Math.atan2(Math.sin(error), Math.cos(error));
      const lock = spec.steering / (1 + p.speed * 0.045);
      const steer = Math.max(-1, Math.min(1, (error * 1.7) / lock));
      const target = 15 - Math.min(6, Math.abs(error) * 10);
      p.update(
        {
          ...idle,
          throttle: p.speed < target ? 0.65 : 0,
          brake: p.speed > target + 2 ? 0.2 : 0,
          steer,
        },
        1 / 120,
      );
      race.update(1 / 120, n.progress, n.distance < 8);
    }
    assert.equal(
      race.finished,
      true,
      JSON.stringify({
        id: spec.id,
        lap: race.lap,
        gate: race.nextCheckpoint,
        maxDistance,
        state: nearestTrack(p.body.position.x, p.body.position.z),
        speed: p.speed,
        position: p.body.position,
        up: p.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0)),
        wheels: p.vehicle.numWheelsOnGround,
      }),
    );
    assert.equal(race.times.length, 3);
    assert.ok(race.times.every((t) => Number.isFinite(t) && t > 50));
    assert.ok(maxDistance < 6.5);
  }
});
test('reverse driving, skipping gates, and recovering cannot create valid lap records', () => {
  const backwards = new RaceState('time-trial');
  for (let i = 1; i < 601; i++)
    backwards.update(1 / 60, (1 - i / 600) % 1, true);
  assert.equal(backwards.lap, 1);
  const shortcut = new RaceState('time-trial');
  shortcut.update(0.1, 0.5, true);
  shortcut.update(0.1, 0.98, true);
  shortcut.update(0.1, 0.001, true);
  assert.equal(shortcut.lap, 1);
  assert.equal(shortcut.valid, false);
  const recovered = new RaceState('practice');
  for (let i = 1; i < 601; i++) {
    if (i === 200) recovered.resetLap((i - 1) / 600);
    recovered.update(1 / 60, (i % 600) / 600, true);
  }
  assert.equal(recovered.lap, 2);
  assert.equal(recovered.times[0], Infinity);
  assert.equal(recovered.finished, false);
});
test('save parsing tolerates corruption and rejects impossible values', () => {
  assert.equal(parseSave('not json').vehicle, 0);
  assert.deepEqual(parseSave('{"version":99}').bests, {});
  const saved = parseSave(
    JSON.stringify({
      version: 1,
      vehicle: 2,
      color: 4,
      assists: false,
      quality: 'low',
      units: 'kmh',
      volume: 999,
      bests: {
        'summit-unassisted': 90,
        'vantage-assisted': -1,
        'other-game': 3,
      },
    }),
  );
  assert.equal(saved.vehicle, 2);
  assert.equal(saved.builds[2].paint, `#${COLORS[4].toString(16)}`);
  assert.equal(saved.volume, 100);
  assert.deepEqual(saved.bests, { 'summit-unassisted': 90 });
  assert.equal(saved.assists, false);
});

test('touch auto-go defaults on and preserves explicit preferences and existing lap records', () => {
  assert.equal(parseSave(null).autoAccelerate, true);
  const saved = parseSave(
    JSON.stringify({
      version: 1,
      autoAccelerate: false,
      bests: { 'vantage-assisted': 99 },
    }),
  );
  assert.equal(saved.autoAccelerate, false);
  assert.deepEqual(saved.bests, { 'vantage-assisted': 99 });
  assert.equal(
    parseSave(JSON.stringify({ version: 1, autoAccelerate: 'false' }))
      .autoAccelerate,
    true,
  );
});

test('the drift pedal ramps in without grabbing at parking speeds and restores rear grip on release', () => {
  const p = new DrivingPhysics(VEHICLES[0]);
  step(p, 1, { ...idle, handbrake: true });
  assert.equal(p.drift, 0);
  p.body.velocity.set(0, 0, -15);
  step(p, 0.1, { ...idle, handbrake: true });
  assert.ok(p.drift > 0.15 && p.drift < 0.4);
  assert.ok(p.vehicle.wheelInfos[2].frictionSlip > p.spec.grip * 0.9);
  step(p, 0.5);
  assert.ok(p.drift < 0.01);
});

test('all cars clear and land from each of the four ramps', () => {
  for (const jump of jumps) {
    for (const spec of VEHICLES) {
      const p = new DrivingPhysics(spec);
      const approach = jump.length / 2 + 5;
      // Set a controlled initial line and speed, then let the suspension both
      // launch and land the car without touching its position again.
      p.reset(jump.progress - approach / trackLength);
      p.body.position.x = jump.position.x - jump.tangent.x * approach;
      p.body.position.z = jump.position.z - jump.tangent.z * approach;
      p.body.quaternion.setFromEuler(0, jump.yaw, 0);
      step(p, 1);
      p.body.velocity.set(jump.tangent.x * 21, 0, jump.tangent.z * 21);
      let air = 0;
      let landed = false;
      for (let i = 0; i < 250; i++) {
        p.update({ ...idle, throttle: 0.65 }, 1 / 120);
        if (p.vehicle.numWheelsOnGround === 0 && p.body.position.y > 1) air++;
        if (air > 15 && p.vehicle.numWheelsOnGround === 4) landed = true;
      }
      assert.ok(air > 15 && landed, `${spec.id} @ ${jump.progress}`);
    }
  }
});

test('pickup pads require a forward ground-level pass and cannot be farmed by standing on them', () => {
  const items = new PickupState();
  for (const [
    index,
    {
      power,
      position: { x, z },
    },
  ] of pickupPads.entries()) {
    assert.equal(items.update(0.01, x, 2, z, 20), undefined);
    assert.equal(items.update(0.01, x, 1, z, -8), undefined);
    assert.equal(items.update(0.01, x, 1, z, 0), undefined);
    assert.equal(items.update(0.01, x, 1, z, 8, false), undefined);
    assert.equal(items.available(index), true);
    assert.equal(items.update(0.01, x, 1, z, 8), power);
    assert.equal(items.available(index), false);
    assert.equal(items.update(0.01, x, 1, z, 8), undefined);
    items.update(13, x, 1, z, 0);
    assert.equal(items.available(index), true);
  }
});

test('nitro raises acceleration, grip increases tire bite, and effects expire or reset', () => {
  const p = new DrivingPhysics(VEHICLES[0]);
  const normal = new DrivingPhysics(VEHICLES[0]);
  const throttle = { ...idle, throttle: 1 };
  step(p, 1);
  step(normal, 1);
  p.activatePower('nitro');
  step(p, 1.25, throttle);
  step(normal, 1.25, throttle);
  assert.ok(p.speed > normal.speed * 1.2);
  step(p, 1.7);
  assert.equal(p.power, undefined);
  p.reset(0);
  step(p, 1);
  p.activatePower('grip');
  step(p, 0.1);
  assert.ok(p.vehicle.wheelInfos[2].frictionSlip > p.spec.grip * 1.2);
  p.reset(0);
  assert.equal(p.power, undefined);
  assert.equal(p.powerTime, 0);
});

test('original, night, stunt and Custom Garage records survive together', () => {
  const bests = {
    'vantage-assisted': 99,
    'neon-vantage-assisted': 103,
    'stunt-gt-scortcher-assisted': 95,
    'stunt-baja-blaster-unassisted': 102,
    'stunt-twin-mill-assisted': 98,
    'custom-twin-mill-assisted': 97,
  };
  assert.deepEqual(
    parseSave(JSON.stringify({ version: 1, bests })).bests,
    bests,
  );
});

test('separate car builds survive reload while malformed options fall back independently', () => {
  const stock = parseSave(null);
  const builds = [
    {
      paint: '#F29BD0',
      finish: 'Metallic',
      kit: 'Track',
      rims: 'Bronze Mesh',
      glow: 'Ice Blue',
      livery: 'Lightning',
    },
    { paint: 'url(evil)', kit: 'unknown', finish: [], livery: 'Race Number' },
    { paint: '#990033', finish: 'Matte' },
  ];
  const save = parseSave(
    JSON.stringify({ version: 1, builds, practicePower: 'air' }),
  );
  assert.deepEqual(save.builds[0], { ...builds[0], paint: '#f29bd0' });
  assert.deepEqual(save.builds[1], {
    ...stock.builds[1],
    livery: 'Race Number',
  });
  assert.deepEqual(save.builds[2], {
    ...stock.builds[2],
    paint: '#990033',
    finish: 'Matte',
  });
  assert.equal(save.practicePower, 'air');
  assert.equal(
    parseSave('{"version":1,"practicePower":"constructor"}').practicePower,
    undefined,
  );
  assert.deepEqual(parseSave(JSON.stringify(save)), save);
});

test('powers are held until used; a full slot or active effect cannot be overwritten', () => {
  const slot = new PowerSlot();
  assert.equal(slot.store('nitro'), true);
  assert.equal(slot.store('air'), false);
  assert.equal(slot.held, 'nitro');
  assert.equal(slot.release(), 'nitro');
  assert.equal(slot.release(), undefined);
  assert.equal(slot.store('grip'), true);
  assert.equal(slot.release('nitro'), undefined);
  assert.equal(slot.held, 'grip');
  assert.equal(slot.release(), 'grip');
  slot.reset('air');
  assert.equal(slot.held, 'air');
  slot.reset();
  assert.equal(slot.held, undefined);
});

test('Air Assist reduces the tilt of an airborne car without adding forward thrust', () => {
  const ones = ['normal', 'powered'].map((kind) => {
    const p = new DrivingPhysics(VEHICLES[0]);
    p.body.position.y += 10;
    p.body.quaternion.setFromEuler(0.42, 0, -0.25);
    p.body.velocity.set(0, 0, -14);
    p.body.angularVelocity.set(0.26, 0, -0.14);
    if (kind === 'powered') p.activatePower('air');
    step(p, 0.32);
    assert.equal(p.vehicle.numWheelsOnGround, 0);
    return {
      tilt: p.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0)).y,
      forward: p.body.velocity.z,
    };
  });
  assert.ok(ones[1].tilt > ones[0].tilt + 0.025, JSON.stringify(ones));
  assert.ok(Math.abs(ones[1].forward - ones[0].forward) < 0.01);
});

test('all three cars can collect the first Nitro by accelerating straight from the grid', () => {
  for (const spec of VEHICLES) {
    const physics = new DrivingPhysics(spec);
    const pads = new PickupState();
    physics.reset(0.003);
    step(physics, 3.3, { ...idle, brake: 1, allowReverse: false });
    let power;
    for (let i = 0; i < 450 && !power; i++) {
      physics.update({ ...idle, throttle: 1 }, 1 / 120);
      const { x, y, z } = physics.body.position;
      power = pads.update(1 / 120, x, y, z, physics.signedSpeed);
    }
    assert.equal(power, 'nitro', spec.id);
  }
});
