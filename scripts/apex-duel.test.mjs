import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rivals,
  rivalProgress,
  gateGap,
  duelResult,
} from '../games/apex-coast/src/duel.ts';
import { RaceState } from '../games/apex-coast/src/race.ts';
import { parseSave } from '../games/apex-coast/src/save.ts';
test('each challenger runs a fixed monotonic lap and splits agree with its position', () => {
  for (const { seconds } of rivals) {
    let last = 0;
    for (let t = 0; t <= seconds; t += 0.1) {
      let p = rivalProgress(t, seconds);
      assert.ok(p >= last && p <= 1);
      last = p;
    }
    for (let g = 1; g <= 16; g++) {
      const arrival = -gateGap(0, g, seconds);
      assert.ok(Math.abs(rivalProgress(arrival, seconds) - g / 16) < 1e-8);
    }
    assert.equal(rivalProgress(seconds + 100, seconds), 1);
  }
});
test('duels end in one lap; recovery cannot win; duel and trial records coexist', () => {
  for (const recovered of [false, true]) {
    const race = new RaceState('duel');
    if (recovered) race.resetLap(0.003);
    for (let i = 1; i <= 600; i++) race.update(0.15, (i % 600) / 600, true);
    assert.equal(race.finished, true);
    assert.equal(
      duelResult(race.times[0], 115),
      recovered ? 'UNRANKED' : 'YOU WIN',
    );
  }
  assert.equal(duelResult(116, 115), 'RIVAL WINS');
  const bests = {
    'custom-gt-scortcher-assisted': 95,
    'duel-gt-scortcher-assisted': 89,
  };
  assert.deepEqual(
    parseSave(JSON.stringify({ version: 1, bests })).bests,
    bests,
  );
});
