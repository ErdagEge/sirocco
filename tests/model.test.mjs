import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project, sites, home, day, focus, wrap, sunAt, telemetry, clock } from '../src/model.ts';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

test('the camera center projects to the visible pole of a unit sphere', () => {
  for (const point of [home, ...sites]) {
    const { x, y, z } = project(point, point);
    near(x, 0);
    near(y, 0);
    near(z, 1);
    near(project({ lon: point.lon + 180, lat: -point.lat }, point).z, -1);
  }
});
test('arbitrary viewpoints preserve unit vectors and east is right', () => {
  for (const a of sites)
    for (const b of sites) {
      const { x, y, z } = project(a, b);
      near(x * x + y * y + z * z, 1);
    }
  near(project({ lon: 90, lat: 0 }, { lon: 0, lat: 0 }).x, 1);
});
test('the short path across the antimeridian does not cause a full revolution', () => {
  assert.equal(wrap(179 - -179), -2);
  assert.equal(wrap(-179 - 179), 2);
});
test('every site can be focused without falling behind the limb', () => {
  for (const site of sites) assert.ok(project(site, focus(site)).z > 0.95);
});
test('local solar noon, clock offset and day rollover agree', () => {
  for (const site of sites) {
    const noon = day / 2 - site.lon * 240;
    near(sunAt(noon).lon, site.lon);
    near(telemetry(site, noon).local, day / 2);
    assert.equal(telemetry(site, noon).daylit, true);
    assert.equal(telemetry(site, noon + day / 2).daylit, false);
  }
  assert.equal(clock(day - 1), '23:59:59');
  assert.equal(clock(day), '00:00:00');
});
test('readings are deterministic across sols', () => {
  for (const site of sites) {
    const a = telemetry(site, 4321),
      b = telemetry(site, 4321 + day);
    near(a.local, b.local);
    assert.equal(a.temperature, b.temperature);
    assert.equal(a.wind, b.wind);
  }
});
