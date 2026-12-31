// A fixed seed keeps the sky stationary across renders and view changes.
export function paintSky(canvas: HTMLCanvasElement) {
  let seed = 97;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const ctx = canvas.getContext('2d')!;
  const width = (canvas.width = 2000),
    height = (canvas.height = 1280);
  const dust = document.createElement('canvas');
  dust.width = 1000;
  dust.height = 640;
  const pen = dust.getContext('2d')!;
  const field = pen.createImageData(1000, 640);
  const grid = Float32Array.from({ length: 65536 }, random);
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j;
    const a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v);
    const k = (i & 255) + 256 * (j & 255);
    return (
      ((1 - a) * grid[k] + a * grid[(k + 1) & 65535]) * (1 - b) +
      ((1 - a) * grid[(k + 256) & 65535] + a * grid[(k + 257) & 65535]) * b
    );
  }
  for (let y = 0; y < 640; y++)
    for (let x = 0; x < 1000; x++) {
      const r = noise(x / 120, y / 120);
      const t = y - x * 0.34 - 93 + 65 * r;
      let n = 0;
      for (let i = 0; i < 7; i++) {
        const scale = 2 ** i;
        n += noise((x * scale) / 160, (t * scale) / 93 + 3 * i) * 0.69 ** i;
      }
      const glow = Math.exp(-((x - 307) ** 2 + (y - 186) ** 2) / 48500);
      const band = Math.exp(-(t * t) / 8400);
      const light = Math.max(0, n - 0.63) ** 2 * (band * 0.66 + glow * 0.56 + 0.08);
      const p = 4 * (y * 1000 + x);
      field.data[p] = 9 + light * 29 + glow * 18;
      field.data[p + 1] = 10 + light * 18 + glow * 8;
      field.data[p + 2] = 12 + light * 10 + glow * 2;
      field.data[p + 3] = 255;
    }
  pen.putImageData(field, 0, 0);
  ctx.drawImage(dust, 0, 0, width, height);
  for (let i = 0; i < 3700; i++) {
    const x = random() * width,
      y = random() * height,
      brightness = random() ** 4;
    ctx.fillStyle = 'rgba(255,238,210,' + (0.08 + 0.76 * brightness) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 0.35 + random() ** 4 * 1.05, 0, 2 * Math.PI);
    ctx.fill();
    if (i < 40) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 5);
      g.addColorStop(0, 'rgba(255,225,185,.38)');
      g.addColorStop(1, 'rgba(255,211,167,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 9, y - 9, 18, 18);
    }
  }
}
