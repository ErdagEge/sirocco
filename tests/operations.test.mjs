import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sites } from '../src/model.ts';
import { distance, deposits, relay, suggest } from '../src/surface/terrain.ts';
import { along } from '../src/surface/routes.ts';
import {
  advance,
  deploy,
  newSector,
  left,
  position,
  recall,
  holdReason,
  contact,
  reserve,
  storm,
  restore,
  replan,
  serialize,
  capacityKg,
  keyFor,
  attract,
} from '../src/surface/operations.ts';

const survey = { scanned: true, colonies: [] };
const after = (s, seconds) => {
  for (let i = 0; i < Math.round(seconds * 30); i++) s = advance(s, 1 / 30);
  return s;
};
const start = () => deploy({ ...newSector(0), crossing: -28 }, 0, null, survey);
const mass = (f) => left(f) + f.delivered + (f.run?.cargo ?? 0);
test('all 30 supply paths run from a dock to the requested deposit with continuous travel', () => {
  for (const site of sites.keys()) {
    let s = newSector(site);
    for (let i = 0; i < s.fields.length; i++) {
      s = deploy(s, i, null, survey);
      const { run, ore } = s.fields[i];
      assert.ok(run.road.length > 0);
      assert.ok(distance(position(run), relay) >= 60);
      assert.ok(distance(along(run.road, run.road.length), ore) < 0.001);
      for (let j = 0; j < run.road.length; j += 4)
        assert.ok(distance(along(run.road, j), along(run.road, j + 4)) <= 4.001);
    }
  }
});

test('survey and depot requirements apply to dispatch, duplicate orders leave a crew intact', () => {
  const empty = newSector(0);
  assert.equal(deploy(empty, 1, null, { scanned: false, colonies: [] }), empty);
  assert.equal(deploy(empty, 1, 'Missing', survey), empty);
  const active = start();
  assert.equal(deploy(active, 0, null, survey), active);
  const site = { ...suggest(0, [], deposits(0)[0]), name: 'Rook' };
  const local = deploy(empty, 0, 'Rook', { ...survey, colonies: [site] });
  assert.equal(local.fields[0].run.home, 'Rook');
  assert.ok(local.fields[0].run.road.length < active.fields[0].run.road.length);
});
test('extraction fills a hold, credits stock only on unloading and starts a fresh trip', () => {
  let s = start();
  const before = s.fields[0].run;
  s = after(s, 5);
  assert.ok(distance(position(s.fields[0].run), position(before)) > 100);
  s = after(s, 10);
  assert.equal(s.fields[0].run.leg, 'Extracting');
  assert.ok(s.fields[0].run.cargo > 0);
  assert.equal(s.fields[0].delivered, 0);
  s = after(s, 7);
  assert.equal(s.fields[0].run.cargo, capacityKg);
  assert.equal(s.fields[0].run.leg, 'Inbound');
  assert.equal(mass(s.fields[0]), reserve(s.fields[0].ore));
  s = after(s, 12);
  assert.equal(holdReason(s, s.fields[0].run), 'Seismic hold');
  assert.equal(s.fields[0].run.cargo, capacityKg);
  assert.equal(s.fields[0].delivered, 0);
  s = after(s, 9);
  assert.equal(s.fields[0].delivered, capacityKg);
  assert.equal(s.fields[0].run.leg, 'Outbound');
});
test('recall banks a partial load exactly once and closes the supply route', () => {
  const loading = after(start(), 15);
  const { cargo } = loading.fields[0].run;
  const returned = after(recall(loading, 0), 60).fields[0];
  assert.equal(returned.run, undefined);
  assert.equal(returned.delivered, cargo);
  assert.equal(mass(returned), reserve(returned.ore));
});
test('last partial trip cannot overdraw a reserve or reopen an exhausted field', () => {
  let s = start();
  const total = reserve(s.fields[0].ore);
  s.fields[0].delivered = total - 257;
  s = after(s, 60);
  assert.equal(s.fields[0].delivered, total);
  assert.equal(left(s.fields[0]), 0);
  assert.equal(s.fields[0].run, undefined);
  assert.equal(deploy(s, 0, null, survey), s);
});
test('weather moves across the sector, locks vehicles, clears and returns on schedule', () => {
  const started = start();
  const event = { ...started, weather: 16 };
  const waiting = after(event, 11);
  assert.equal(waiting.fields[0].run.meters, 0);
  assert.equal(holdReason(waiting, waiting.fields[0].run), 'Storm hold');
  assert.ok(storm(waiting).front > storm(event).front);
  const clear = after(waiting, 7);
  assert.ok(clear.fields[0].run.meters > 0);
  assert.equal(storm(clear).strength, 0);
  assert.ok(storm(after(clear, 100)).hold);
});
test('burrowers respond to active drills and stop nearby rigs without affecting distant rigs', () => {
  const s = deploy(after(start(), 15), 1, null, survey);
  const crossing = { ...attract(s), crossing: 13 };
  const drill = s.fields[0].run;
  assert.ok(distance(contact(crossing), position(drill)) < 0.01);
  assert.equal(holdReason(crossing, drill), 'Seismic hold');
  const next = after(crossing, 1);
  assert.equal(next.fields[0].run.cargo, drill.cargo);
  assert.ok(next.fields[1].run.meters > 0);
  assert.ok(after(next, 4).fields[0].run.cargo > drill.cargo);
  assert.equal(contact(after(next, 14)).amplitude, 0);
});
test('state restores mid-run without storing road geometry or disturbing phase 2 data', () => {
  const s = after(start(), 15);
  const json = serialize(s);
  assert.ok(!json.includes('points'));
  assert.deepEqual(restore(0, survey, json), s);
  assert.deepEqual(restore(1, survey, json), newSector(1));
  assert.deepEqual(restore(0, survey, '{'), newSector(0));
  assert.deepEqual(restore(0, survey, null), newSector(0));
  assert.notEqual(keyFor(0), keyFor(1));
  const invalid = JSON.parse(json);
  invalid.fields[0].run.cargo = -50;
  invalid.fields[2].delivered = 1e10;
  const corrected = restore(0, survey, JSON.stringify(invalid));
  assert.equal(corrected.fields[0].run.cargo, 0);
  assert.equal(corrected.fields[2].delivered, 0);
  const changed = replan(s, [{ x: 0, z: 0, name: 'New' }]);
  assert.equal(changed.fields[0].run.cargo, s.fields[0].run.cargo);
  assert.ok(changed.fields[0].run.road.points.every((p) => Math.hypot(p.x, p.z) > 40));
});
