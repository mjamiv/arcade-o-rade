import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Heightfield } from 'cannon-es';
import {
  Trip,
  ground,
  heights,
  step,
  half,
  dist,
  nearest,
  jobs,
  sites,
  stars,
} from '../games/apex-coast/src/island.ts';
import { DrivingPhysics } from '../games/apex-coast/src/physics.ts';
import { VEHICLES } from '../games/apex-coast/src/vehicles.ts';
test('bay surface follows both triangles of the suspension heightfield', () => {
  const terrain = new Heightfield(heights, { elementSize: step });
  for (const { x, z } of [...sites, ...stars])
    for (const [dx, dz] of [
      [0.4, 0.7],
      [5.6, 3.4],
    ]) {
      assert.ok(
        Math.abs(
          ground(x + dx, z + dz) -
            terrain.getHeightAt(x + dx + half, half - z - dz, true),
        ) < 1e-6,
      );
      assert.ok(ground(x, z) > 1);
    }
});
test('a job needs a pickup, times out, then can be retried without overwriting a faster record', () => {
  const t = new Trip('not-json');
  t.contract(0);
  t.tick(sites[1], 1);
  assert.equal(t.running, false);
  t.tick(sites[0], 1);
  assert.ok(t.running);
  t.tick(sites[1], jobs[0].limit + 1);
  assert.equal(t.records[0], undefined);
  for (const seconds of [15, 21]) {
    t.contract(0);
    t.tick(sites[0], 1);
    t.tick(sites[1], seconds);
  }
  t.tick(stars[0], 1);
  t.tick(stars[0], 1);
  const saved = new Trip(t.serialize());
  assert.equal(saved.records[0], 15);
  assert.equal(saved.found.size, 1);
  assert.ok(saved.visited.has(1));
  assert.equal(saved.running, false);
});
for (const spec of VEHICLES)
  test(spec.id + ' can complete Downtown Dash on straight throttle', () => {
    const p = new DrivingPhysics(spec, {
      heights,
      step,
      x: -half,
      z: half,
      road: (x, z) => dist({ x, z }, nearest({ x, z })) < 9,
    });
    p.body.position.set(
      0,
      ground(0, 710) + spec.radius + spec.suspension + 0.22,
      710,
    );
    p.body.quaternion.setFromEuler(0, 0, 0);
    p.body.aabbNeedsUpdate = true;
    const trip = new Trip(null);
    trip.contract(0);
    for (let i = -85; i < 32 * 120 && !trip.records[0]; i++) {
      p.update(
        {
          steer: 0,
          handbrake: false,
          throttle: i < 0 ? 0 : 1,
          brake: i < 0 ? 1 : 0,
          allowReverse: false,
        },
        1 / 120,
      );
      if (i >= 0) trip.tick(p.body.position, 1 / 120);
    }
    assert.ok(trip.records[0], JSON.stringify(p.body.position));
    assert.ok(trip.found.has(0));
  });
