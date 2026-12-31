import * as T from 'three';
import { carryall } from './carryall';
import { leviathan } from './leviathan';
import { eruption } from './eruption';
import { ease, type Plan } from './rescue';
import { elevation } from './terrain';

export function rescueView(site: number, scene: T.Scene) {
  const animal = leviathan(site),
    ship = carryall(),
    dust = eruption(site);
  const stage = new T.Group();
  stage.add(animal.group, ship.group, dust.plume);
  scene.add(stage);
  return (plan: Plan | undefined, height: number) => {
    stage.visible = !!plan;
    if (!plan) return;
    animal.update(plan);
    ship.update(plan);
    dust.update(plan, height);
  };
}

export function frameRescue(
  site: number,
  camera: T.PerspectiveCamera,
  plan: Plan,
  wide: boolean,
  reduced: boolean,
) {
  const { p, base, t, craft, transfer, success } = plan;
  const portrait = camera.aspect < 0.87;
  const pull = reduced ? 1 : ease(t, 0, 5.6);
  const rise = ease(t, 7, 15.5);
  const exit = success ? ease(t, 17.1, 21.2) : 0;
  const impact = ease(t, 15, 18.6);
  const span = portrait ? Math.max(1.45, 1.08 / camera.aspect) : Math.max(1, 1.29 / camera.aspect);
  const pan = reduced ? 0 : 30 * Math.sin(t * 0.26 - 0.6);
  const target = new T.Vector3(
    p.x - 22 - 30 * pull + 47 * rise,
    base +
      21 +
      51 * pull +
      11 * rise -
      36 * impact +
      Math.max(0, elevation(site, { x: p.x - 154, z: p.z - 80 }) - base) * pull * 0.54,
    p.z - 13 - 21 * pull + 26 * rise,
  );
  if (wide) target.set(p.x - 45, base + 42, p.z - 28);
  target.lerp(
    new T.Vector3(
      craft.x - 135 * plan.release,
      craft.y - 21 - 110 * plan.release,
      craft.z + 90 * plan.release,
    ),
    exit,
  );
  const boom = wide
    ? 535 * Math.max(1, 0.82 / camera.aspect)
    : (139 + 153 * pull + 24 * rise - 155 * exit + 10 * plan.descent) * span;
  const angle = wide ? 0.96 : 0.14 - 0.096 * pull + 0.21 * impact + 0.033 * exit;
  const yaw = wide ? 0.43 : 0.19 + pan * 0.004 + 0.35 * transfer;
  camera.position.set(
    target.x + boom * Math.sin(yaw) * Math.cos(angle),
    target.y + boom * Math.sin(angle),
    target.z + boom * Math.cos(yaw) * Math.cos(angle),
  );
  // Lift the camera above local ridges during the rescue pass.
  for (const fraction of [0.45, 0.7, 0.9, 1]) {
    const x = target.x + (camera.position.x - target.x) * fraction,
      z = target.z + (camera.position.z - target.z) * fraction;
    camera.position.y = Math.max(
      camera.position.y,
      target.y + (elevation(site, { x, z }) + 14 - target.y) / fraction,
    );
  }
  camera.lookAt(target);
  if (!reduced)
    camera.rotateZ(-0.035 * Math.sin(t * 0.41) * pull + 0.035 * Math.sin(transfer * Math.PI));
  if (portrait)
    camera.setViewOffset(1000 * camera.aspect, 1000, 0, 105, 1000 * camera.aspect, 1000);
  else if (camera.view?.enabled) camera.clearViewOffset();
}

export function rescueMap(
  ctx: CanvasRenderingContext2D,
  plan: Plan,
  project: (p: { x: number; z: number }) => number[],
  scale: number,
) {
  const { p, craft, t, rig, success, destroyed, dock } = plan;
  const from = project(p),
    to = project(dock);
  const x = p.x - 154 + 154 * ease(t, 3, 17.98);
  const z = p.z - 80 + 80 * ease(t, 3, 17.98);
  const head = project({ x, z });
  const beacon = (point: number[], size: number, color: string, label: string) => {
    const [x, y] = point;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, size + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 12px monospace';
    const textWidth = ctx.measureText(label).width;
    const tx = Math.min(ctx.canvas.width - textWidth - 6, Math.max(6, x - textWidth / 2));
    const ty = label === 'Rig' ? y + size + 21 : y - size - 11;
    ctx.fillStyle = '#150d0bc9';
    ctx.fillRect(tx - 4, ty - 12, textWidth + 8, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, tx, ty);
  };
  ctx.strokeStyle = '#84feda';
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(to[0], to[1]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (t < 22.6) {
    for (let i = 0; i < 10; i++) {
      const f = i / 10;
      const tail = project({ x: x - (x - p.x + 154) * f, z: z - (z - p.z + 80) * f });
      ctx.fillStyle = i % 2 ? '#80371c' : '#aa4520';
      ctx.beginPath();
      ctx.arc(tail[0], tail[1], Math.max(7, scale * 29), 0, Math.PI * 2);
      ctx.fill();
    }
    beacon(head, Math.max(9, scale * 35), '#ff8655', 'Breach');
  }
  if (!destroyed) beacon(project(rig), 6, '#ffeea9', 'Rig');
  if (success) {
    const marker = project(craft);
    beacon([marker[0], marker[1] - 28], 8, '#a1ffdc', 'Carryall');
  }
}
