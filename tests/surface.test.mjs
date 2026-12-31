import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sites } from '../src/model.ts';
import {
  assess,
  capacity,
  deposits,
  distance,
  extent,
  parseSurvey,
  relay,
  sample,
  slope,
  storageKey,
  suggest,
} from '../src/surface/terrain.ts';

test('terrain and ore repeat on return and differ across all landing sites', () => {
  const locations = [
    [-560, 250],
    [0, 0],
    [430, 770],
    [900, -310],
    [12000, 5200],
  ];
  const samples = (id) => locations.map(([x, z]) => sample(id, x, z));
  const terrain = new Set(),
    minerals = new Set(),
    keys = new Set();
  for (const id of sites.keys()) {
    const points = samples(id);
    for (const { y, rock, shade } of points) {
      assert.ok(Number.isFinite(y) && Number.isFinite(shade));
      assert.ok(rock >= 0 && rock <= 1);
    }
    assert.deepEqual(points, samples(id));
    assert.deepEqual(deposits(id), deposits(id));
    terrain.add(JSON.stringify(points));
    minerals.add(JSON.stringify(deposits(id)));
    keys.add(storageKey(id));
  }
  for (const set of [terrain, minerals, keys]) assert.equal(set.size, sites.length);
});

test('each scan finds five separate reserves inside the survey boundary', () => {
  for (const id of sites.keys()) {
    const nodes = deposits(id);
    assert.equal(nodes.length, 5);
    for (const [i, ore] of nodes.entries()) {
      assert.ok(Math.hypot(ore.x, ore.z) + ore.radius <= extent);
      assert.ok(ore.grade > 0 && ore.grade <= 100 && ore.depth > 0 && ore.radius > 0);
      assert.match(assess(id, ore, []), /mineral reserve/);
      for (const other of nodes.slice(i + 1))
        assert.ok(distance(ore, other) > ore.radius + other.radius);
    }
  }
});

test('placement rejects steep, occupied, out-of-range and invalid footprints', () => {
  const start = { x: 0, z: 0 };
  assert.equal(assess(0, start, []), '');
  assert.match(assess(0, { x: extent + 1, z: 0 }, []), /radius/);
  assert.match(assess(0, { x: NaN, z: 0 }, []), /radius/);
  assert.match(assess(0, relay, []), /relay/);
  assert.match(assess(0, { x: 12, z: -2 }, [{ ...start, name: 'A' }]), /apart/);
  const steep = { x: 0, z: 156 };
  assert.ok(slope(0, steep) > 16);
  assert.match(assess(0, steep, []), /Slope/);
});

test('every sector can fit a full set of safe settlements and restore them', () => {
  for (const id of sites.keys()) {
    const colonies = [];
    const nodes = deposits(id);
    for (let i = 0; i < capacity; i++) {
      const plot = suggest(id, colonies, nodes[i % nodes.length]);
      assert.ok(plot, sites[id].name);
      assert.equal(assess(id, plot, colonies), '');
      colonies.push({ ...plot, name: 'Station ' + i });
    }
    const survey = { scanned: true, colonies };
    assert.deepEqual(parseSurvey(id, JSON.stringify(survey)), survey);
    const extra = { ...suggest(id, colonies, nodes[0]), name: 'Overflow' };
    assert.equal(
      parseSurvey(id, JSON.stringify({ scanned: true, colonies: [...colonies, extra] })).colonies
        .length,
      capacity,
    );
  }
});

test('bad saves are ignored without discarding valid locations in the same survey', () => {
  for (const data of [
    null,
    '{',
    '[]',
    'null',
    '{"scanned":true}',
    '{"scanned":false,"colonies":[]}',
  ]) {
    assert.deepEqual(parseSurvey(0, data), { scanned: false, colonies: [] });
  }
  const good = { x: 0, z: 0, name: 'West' };
  const colonies = [
    null,
    {},
    { name: 'X', x: 9000, z: 9000 },
    good,
    { ...good, name: 'Second' },
    { ...suggest(0, [good], deposits(0)[1]), name: ' WEST ' },
  ];
  assert.deepEqual(parseSurvey(0, JSON.stringify({ scanned: true, colonies })), {
    scanned: true,
    colonies: [good],
  });
});
