import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sites } from '../src/model.ts';
import {
  advance,
  deploy,
  newSector,
  rescueDrill,
  restore,
  serialize,
  left,
  reserve,
  recall,
  replan,
  position,
} from '../src/surface/operations.ts';
import {
  autoRescue,
  breach,
  dispatch,
  flightPlan,
  launchDeadline,
  strike,
  touchdown,
} from '../src/surface/rescue.ts';
import { distance, elevation } from '../src/surface/terrain.ts';

const survey = { scanned: true, colonies: [] };
const pass = (s, seconds) => {
  for (let i = 0; i < Math.round(seconds * 30); i++) s = advance(s, 1 / 30);
  return s;
};
const size = (f) => left(f) + f.delivered + f.lost + (f.run?.cargo ?? 0);
test('a close pass over a loaded field triggers a live mission, but an idle or sheltered sector is safe', () => {
  const idle = newSector(0);
  assert.equal(pass(idle, 22).incident, undefined);
  const active = deploy(idle, 0, null, survey);
  const live = pass(active, 21);
  assert.equal(live.incident.index, 0);
  assert.ok(live.fields[0].run.cargo > 0);
  const exposed = { ...live, incident: undefined, weather: 3 };
  assert.equal(breach(exposed, 0), exposed);
  assert.equal(breach(active, 4), active);
  assert.equal(breach(live, 0), live);
  assert.equal(recall(live, 0), live);
  assert.equal(replan(live, []), live);
  assert.equal(deploy(live, 1, null, survey), live);
});
test('the exercise has an isolated rig and leaves existing saves untouched', () => {
  const real = pass(deploy(newSector(0), 2, null, survey), 3);
  const before = serialize(real);
  const drill = rescueDrill(0);
  const report = pass(drill, 29);
  assert.equal(report.report.cargo, 8400);
  assert.equal(report.recovered, 1);
  assert.equal(serialize(real), before);
});
test('automatic launch, manual launch and the last possible launch all clear the strike', () => {
  const fresh = rescueDrill(0);
  assert.equal(pass(fresh, 7.9).incident.launched, null);
  assert.equal(pass(fresh, 8.1).incident.launched, 8);
  const manual = dispatch(pass(fresh, 4));
  assert.equal(dispatch(manual), manual);
  const last = dispatch({
    ...fresh,
    incident: { ...fresh.incident, automatic: false, elapsed: launchDeadline },
  });
  for (const s of [manual, last, pass(fresh, 8.1)]) {
    const plan = flightPlan({ ...s, incident: { ...s.incident, elapsed: strike } });
    assert.ok(plan.raised);
    assert.ok(distance(plan.rig, plan.p) > 58);
    assert.ok(plan.rig.y - plan.base > 60);
    assert.equal(plan.destroyed, false);
  }
});
test('stopping auto-dispatch permits a loss and re-enabling it during the window launches immediately', () => {
  const off = autoRescue(rescueDrill(0));
  const delay = pass(off, 9);
  assert.equal(delay.incident.launched, null);
  assert.ok(autoRescue(delay).incident.launched >= 8.99);
  const late = pass(delay, 3);
  assert.equal(dispatch(late), late);
  assert.equal(flightPlan(pass(late, 6.3)).destroyed, true);
  const lost = pass(late, 12);
  assert.equal(lost.report.saved, false);
  assert.equal(lost.fields[0].delivered, 0);
  assert.equal(lost.fields[0].lost, 8400);
  assert.equal(lost.destroyed, 1);
  assert.equal(lost.fields[0].run, undefined);
  assert.equal(size(lost.fields[0]), reserve(lost.fields[0].ore));
  assert.equal(left(restore(0, survey, serialize(lost)).fields[0]), left(lost.fields[0]));
  assert.ok(deploy(lost, 0, null, survey).fields[0].run);
});
test('a lift physically attaches at the rig, clears terrain and sets down at the dock in all six regions', () => {
  for (const id of sites.keys()) {
    const s = rescueDrill(id);
    const at = (t) => flightPlan({ ...s, incident: { ...s.incident, elapsed: t, launched: 6 } });
    const rig = position(s.fields[0].run);
    assert.ok(distance(at(11.05).craft, rig) < 0.01);
    assert.ok(at(11.05).hoist > 0.999);
    for (let t = 11.1; t < touchdown; t += 0.15) {
      const f = at(t);
      assert.ok(f.rig.y >= elevation(id, f.rig) - 0.001);
      assert.ok(Math.abs(f.craft.y - f.rig.y - 42) < 0.001);
      assert.equal(distance(f.craft, f.rig), 0);
    }
    assert.equal(distance(at(touchdown).dock, at(touchdown).rig), 0);
    assert.equal(at(27.5).hoist, 0);
  }
});
test('save and resume preserve a live flight, settle the manifest once and resume the other crew', () => {
  const s = deploy(deploy(newSector(0), 0, null, survey), 1, null, survey);
  const live = pass(s, 21);
  const next = pass(dispatch(live), 8);
  assert.equal(next.fields[1].run.meters, live.fields[1].run.meters);
  const restored = restore(0, survey, serialize(next));
  assert.deepEqual(restored.incident, next.incident);
  const done = pass(restored, 20);
  assert.equal(done.report.saved, true);
  assert.equal(done.recovered, 1);
  assert.equal(done.fields[0].delivered, live.fields[0].run.cargo);
  assert.equal(done.fields[0].run, undefined);
  assert.equal(size(done.fields[0]), reserve(done.fields[0].ore));
  const resumed = pass(restore(0, survey, serialize(done)), 4);
  assert.equal(resumed.fields[0].delivered, done.fields[0].delivered);
  assert.notDeepEqual(resumed.fields[1].run, live.fields[1].run);
});
test('invalid mission data is dropped without compromising earlier saves', () => {
  const raw = JSON.parse(serialize(rescueDrill(0)));
  const older = { ...raw };
  delete older.incident;
  delete older.recovered;
  delete older.destroyed;
  older.fields.forEach((f) => delete f.lost);
  const legacy = restore(0, survey, JSON.stringify(older));
  assert.equal(legacy.recovered, 0);
  assert.equal(legacy.fields[0].lost, 0);
  assert.equal(legacy.fields[0].run.cargo, 8400);
  for (const broken of [
    { index: 3 },
    { elapsed: -4 },
    { elapsed: 35 },
    { launched: 12 },
    { launched: -1 },
    { automatic: 'yes' },
  ]) {
    const restored = restore(
      0,
      survey,
      JSON.stringify({ ...raw, incident: { ...raw.incident, ...broken } }),
    );
    assert.equal(restored.incident, undefined);
    assert.equal(restored.fields[0].run.cargo, 8400);
  }
});
