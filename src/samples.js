// Kho ảnh mẫu: vẽ bằng code (canvas) để nhiều chi tiết, mỗi vùng ảnh khác nhau → dễ nhận ra vị trí mảnh.
// Mọi hình vẽ dùng hệ toạ độ 1024×1024 và bộ sinh số ngẫu nhiên có seed, nên ảnh thu nhỏ và ảnh đầy đủ giống hệt nhau.

const U = 1024;
const TAU = Math.PI * 2;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tools(seed) {
  const r = mulberry32(seed);
  return {
    r,
    rand: (a, b) => a + (b - a) * r(),
    int: (a, b) => Math.floor(a + (b - a + 1) * r()),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
  };
}

const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;

function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  s /= 100;
  l /= 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r), 0, TAU);
  if (fill) ctx.fillStyle = fill;
  ctx.fill();
}

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.6);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  circle(ctx, x, y, r, color);
}

function cloud(ctx, T, x, y, w, color = 'rgba(255,255,255,0.92)') {
  ctx.fillStyle = color;
  const n = T.int(5, 8);
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.ellipse(
      x + T.rand(-w / 2, w / 2),
      y + T.rand(-w * 0.12, w * 0.06),
      T.rand(w * 0.16, w * 0.3),
      T.rand(w * 0.1, w * 0.18),
      0, 0, TAU
    );
    ctx.fill();
  }
}

/** Dãy đồi/núi; trả về hàm y(x) của đỉnh. */
function ridge(ctx, T, base, amp, fill) {
  const p1 = T.rand(0, 6), p2 = T.rand(0, 6), p3 = T.rand(0, 6);
  const f1 = T.rand(0.004, 0.008), f2 = T.rand(0.012, 0.02), f3 = T.rand(0.03, 0.05);
  const y = (x) =>
    base - (amp * (0.55 * Math.sin(x * f1 + p1) + 0.3 * Math.sin(x * f2 + p2) + 0.15 * Math.sin(x * f3 + p3) + 1)) / 2;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, U);
  for (let x = 0; x <= U; x += 8) ctx.lineTo(x, y(x));
  ctx.lineTo(U, U);
  ctx.fill();
  return y;
}

function house(ctx, T, x, y, s) {
  const wall = T.pick(['#fff4e0', '#ffe0b5', '#f6d7d7', '#e0ecff', '#fdf1a8']);
  const roof = T.pick(['#c0392b', '#a0522d', '#2e5e8c', '#7b3f61', '#d35400']);
  ctx.fillStyle = wall;
  ctx.fillRect(x - s / 2, y - s * 0.7, s, s * 0.7);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.62, y - s * 0.68);
  ctx.lineTo(x, y - s * 1.15);
  ctx.lineTo(x + s * 0.62, y - s * 0.68);
  ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(x - s * 0.1, y - s * 0.35, s * 0.2, s * 0.35);
  ctx.fillStyle = '#7fc8ff';
  ctx.fillRect(x - s * 0.38, y - s * 0.55, s * 0.18, s * 0.16);
  ctx.fillRect(x + s * 0.2, y - s * 0.55, s * 0.18, s * 0.16);
}

// =============== 1. Khinh khí cầu ===============
function balloon(ctx, T, x, y, r) {
  const palette = ['#e63946', '#f4a261', '#ffbe0b', '#2a9d8f', '#457b9d', '#ffffff', '#9b5de5', '#f15bb5', '#00bbf9', '#06d6a0', '#fb5607', '#3a0ca3'];
  const cols = [T.pick(palette), T.pick(palette), T.pick(palette)];
  if (cols[0] === cols[1]) cols[1] = '#ffffff';
  const env = new Path2D();
  env.moveTo(x, y + r * 1.35);
  env.bezierCurveTo(x - r * 0.5, y + r * 1.0, x - r * 1.05, y + r * 0.45, x - r, y);
  env.arc(x, y, r, Math.PI, 0);
  env.bezierCurveTo(x + r * 1.05, y + r * 0.45, x + r * 0.5, y + r * 1.0, x, y + r * 1.35);
  ctx.save();
  ctx.clip(env);
  // múi chạy theo đường kinh tuyến của thân khí cầu
  const half = (yy) =>
    yy <= y ? Math.sqrt(Math.max(0, r * r - (yy - y) ** 2)) : r * Math.pow(Math.max(0, 1 - (yy - y) / (1.35 * r)), 0.8);
  const n = T.int(6, 10);
  const steps = 18;
  for (let i = 0; i < n; i++) {
    const f0 = i / n - 0.5, f1 = (i + 1) / n - 0.5;
    ctx.fillStyle = cols[i % 2];
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const yy = y - r + (s / steps) * 2.35 * r;
      ctx.lineTo(x + f0 * 2.02 * half(yy), yy);
    }
    for (let s = steps; s >= 0; s--) {
      const yy = y - r + (s / steps) * 2.35 * r;
      ctx.lineTo(x + f1 * 2.02 * half(yy), yy);
    }
    ctx.fill();
  }
  ctx.fillStyle = cols[2];
  ctx.fillRect(x - r * 1.1, y + r * 0.28, r * 2.2, r * 0.2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 8; i++) circle(ctx, x - r + (i + 0.5) * (r / 4), y + r * 0.38, r * 0.04);
  const sg = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.35);
  sg.addColorStop(0, 'rgba(255,255,255,0.4)');
  sg.addColorStop(0.6, 'rgba(255,255,255,0)');
  sg.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sg;
  ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.7);
  ctx.restore();
  ctx.strokeStyle = '#4a2f17';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.22, y + r * 1.27);
  ctx.lineTo(x - r * 0.14, y + r * 1.6);
  ctx.moveTo(x + r * 0.22, y + r * 1.27);
  ctx.lineTo(x + r * 0.14, y + r * 1.6);
  ctx.stroke();
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(x - r * 0.17, y + r * 1.58, r * 0.34, r * 0.24);
  ctx.fillStyle = '#6b4220';
  ctx.fillRect(x - r * 0.17, y + r * 1.66, r * 0.34, r * 0.04);
}

function drawBalloons(ctx, T) {
  ctx.fillStyle = vgrad(ctx, 0, 760, [[0, '#2f6fd6'], [0.5, '#86c1ff'], [1, '#ffd2a1']]);
  ctx.fillRect(0, 0, U, U);
  glow(ctx, T.rand(700, 900), 150, 60, 'rgba(255,243,176,1)');
  for (let i = 0; i < 14; i++) cloud(ctx, T, T.rand(0, U), T.rand(50, 620), T.rand(90, 230));
  ridge(ctx, T, 650, 200, '#8d9cc8');
  const hill = ridge(ctx, T, 720, 110, '#6d9b73');
  for (let x = 0; x < U; x += T.rand(14, 30)) {
    const y = hill(x);
    circle(ctx, x, y + 4, T.rand(8, 16), hsl(T.rand(100, 150), 40, T.rand(25, 38)));
  }
  // cánh đồng ô vuông
  let y = 740, h = 22;
  while (y < U) {
    let x = -T.rand(0, 80);
    while (x < U) {
      const w = T.rand(90, 230) * (h / 30);
      const hue = T.pick([70, 85, 95, 110, 45, 35, 130]);
      ctx.fillStyle = hsl(hue + T.rand(-8, 8), T.rand(45, 70), T.rand(38, 62));
      ctx.fillRect(x, y, w + 1, h + 1);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = Math.max(1, h / 18);
      const step = Math.max(4, h / 4);
      ctx.beginPath();
      if (T.chance(0.5)) for (let sy = y + step; sy < y + h; sy += step) { ctx.moveTo(x, sy); ctx.lineTo(x + w, sy); }
      else for (let sx = x + step; sx < x + w; sx += step) { ctx.moveTo(sx, y); ctx.lineTo(sx, y + h); }
      ctx.stroke();
      if (T.chance(0.12)) house(ctx, T, x + w / 2, y + h * 0.9, h * 0.9);
      x += w;
    }
    ctx.fillStyle = '#2f5d34';
    for (let hx = 0; hx < U; hx += T.rand(6, 14)) circle(ctx, hx, y, T.rand(2, 5) * (h / 30));
    y += h;
    h *= 1.38;
  }
  const bs = [];
  for (let i = 0; i < 15; i++) bs.push({ x: T.rand(50, 974), y: T.rand(90, 640), r: T.rand(26, 95) });
  bs.sort((a, b) => a.r - b.r).forEach((b) => balloon(ctx, T, b.x, b.y, b.r));
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const bx = T.rand(0, U), by = T.rand(60, 420), s = T.rand(5, 10);
    ctx.beginPath();
    ctx.moveTo(bx - s, by);
    ctx.quadraticCurveTo(bx - s / 2, by - s / 2, bx, by);
    ctx.quadraticCurveTo(bx + s / 2, by - s / 2, bx + s, by);
    ctx.stroke();
  }
}

// =============== 2. Kính màu (Voronoi) ===============
function drawStainedGlass(ctx, T, S) {
  const N = 85;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const x = T.r(), y = T.r();
    const h = x * 300 + y * 70 + T.rand(-25, 25);
    pts.push({ x: x * S, y: y * S, rgb: hslToRgb(h, T.rand(65, 92), T.rand(40, 64)) });
  }
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const lead = (2.4 * S) / U;
  const px = new Float64Array(N), py = new Float64Array(N);
  pts.forEach((p, i) => { px[i] = p.x; py[i] = p.y; });
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let b1 = Infinity, b2 = Infinity, i1 = 0;
      for (let k = 0; k < N; k++) {
        const dx = px[k] - x, dy = py[k] - y;
        const dd = dx * dx + dy * dy;
        if (dd < b1) { b2 = b1; b1 = dd; i1 = k; } else if (dd < b2) b2 = dd;
      }
      const o = (y * S + x) * 4;
      if (Math.sqrt(b2) - Math.sqrt(b1) < lead) {
        d[o] = 32; d[o + 1] = 26; d[o + 2] = 36;
      } else {
        const c = pts[i1].rgb;
        const noise = (((x * 73856093) ^ (y * 19349663)) & 255) / 255;
        const f = 1.18 - Math.min(0.5, (Math.sqrt(b1) / S) * 3) + (noise - 0.5) * 0.08;
        d[o] = Math.min(255, c[0] * f);
        d[o + 1] = Math.min(255, c[1] * f);
        d[o + 2] = Math.min(255, c[2] * f);
      }
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.scale(S / U, S / U);
  ctx.strokeStyle = 'rgb(32,26,36)';
  ctx.lineWidth = 7;
  const cx = T.rand(380, 640), cy = T.rand(380, 640);
  for (const r of [120, 260]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
    ctx.lineTo(cx + Math.cos(a) * 260, cy + Math.sin(a) * 260);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
  g.addColorStop(0, 'rgba(255,250,210,0.75)');
  g.addColorStop(1, 'rgba(255,220,120,0.15)');
  circle(ctx, cx, cy, 116, g);
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, U - 22, U - 22);
  ctx.restore();
}

// =============== 3. Rạn san hô ===============
function fish(ctx, T, x, y, s, dir) {
  const c1 = hsl(T.rand(0, 360), 85, 58);
  const c2 = T.pick(['#ffffff', '#111', hsl(T.rand(0, 360), 90, 50)]);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  const body = new Path2D();
  body.ellipse(0, 0, s, s * 0.55, 0, 0, TAU);
  ctx.fillStyle = c2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.85, 0);
  ctx.lineTo(-s * 1.55, -s * 0.5);
  ctx.lineTo(-s * 1.4, 0);
  ctx.lineTo(-s * 1.55, s * 0.5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, -s * 0.5);
  ctx.quadraticCurveTo(0, -s * 0.95, s * 0.35, -s * 0.5);
  ctx.fill();
  ctx.fillStyle = c1;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = c2;
  const stripes = T.int(1, 3);
  for (let i = 0; i < stripes; i++) ctx.fillRect(-s * 0.5 + i * s * 0.45, -s, s * 0.16, s * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-s, s * 0.15, s * 2, s);
  ctx.restore();
  circle(ctx, s * 0.55, -s * 0.12, s * 0.16, '#fff');
  circle(ctx, s * 0.58, -s * 0.12, s * 0.08, '#111');
  ctx.restore();
}

function coral(ctx, T, x, y, a, len, depth, w, col) {
  const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + x2) / 2 + T.rand(-12, 12), (y + y2) / 2, x2, y2);
  ctx.stroke();
  if (depth <= 0) {
    circle(ctx, x2, y2, w * 0.95, col);
    return;
  }
  const n = T.int(2, 3);
  for (let i = 0; i < n; i++) coral(ctx, T, x2, y2, a + T.rand(-0.75, 0.75), len * T.rand(0.6, 0.8), depth - 1, w * 0.72, col);
}

function drawReef(ctx, T) {
  ctx.fillStyle = vgrad(ctx, 0, U, [[0, '#57dcf2'], [0.45, '#1679c9'], [1, '#08245c']]);
  ctx.fillRect(0, 0, U, U);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 8; i++) {
    const x = T.rand(0, U), w = T.rand(30, 90);
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w * 2.5 - 220, U); ctx.lineTo(x - 220, U);
    ctx.fill();
  }
  ridge(ctx, T, 800, 240, 'rgba(18,60,120,0.75)');
  ridge(ctx, T, 860, 120, 'rgba(14,48,100,0.85)');
  // cát
  ctx.fillStyle = '#e7c98b';
  ctx.beginPath();
  ctx.moveTo(0, U);
  for (let x = 0; x <= U; x += 16) ctx.lineTo(x, 900 + Math.sin(x * 0.012) * 18 + Math.sin(x * 0.031) * 8);
  ctx.lineTo(U, U);
  ctx.fill();
  for (let i = 0; i < 600; i++) circle(ctx, T.rand(0, U), T.rand(905, U), T.rand(1, 3), hsl(40, 50, T.rand(55, 85)));
  // rong biển
  for (let i = 0; i < 14; i++) {
    const x = T.rand(0, U), h = T.rand(150, 380);
    ctx.strokeStyle = hsl(T.rand(90, 150), 60, T.rand(30, 45));
    ctx.lineWidth = T.rand(7, 14);
    ctx.beginPath();
    ctx.moveTo(x, 930);
    for (let k = 1; k <= 6; k++) ctx.lineTo(x + Math.sin(k * 1.3 + i) * 22, 930 - (h * k) / 6);
    ctx.stroke();
  }
  // san hô
  const coralCols = ['#ff6b9a', '#ff9f43', '#c77dff', '#ffd166', '#ef476f', '#ff8fab', '#f15bb5', '#fb5607'];
  for (let i = 0; i < 11; i++) {
    const x = (i + 0.5) * (U / 11) + T.rand(-30, 30);
    coral(ctx, T, x, 935 + T.rand(0, 50), -Math.PI / 2 + T.rand(-0.3, 0.3), T.rand(55, 95), T.int(3, 4), T.rand(10, 16), coralCols[i % coralCols.length]);
  }
  for (let i = 0; i < 5; i++) {
    const x = T.rand(40, 984), y = T.rand(950, 1000), r = T.rand(35, 60);
    ctx.fillStyle = T.pick(['#a7c957', '#e9c46a', '#90be6d']);
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.65, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3;
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x, y, r * k / 4, r * 0.65 * k / 4, 0, Math.PI, 0); ctx.stroke(); }
  }
  for (let i = 0; i < 4; i++) {
    const x = T.rand(30, 990), y = T.rand(960, 1010), s = T.rand(14, 24);
    ctx.fillStyle = T.pick(['#ff7b54', '#ffb4a2', '#e63946']);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU - Math.PI / 2, rr = k % 2 ? s * 0.45 : s;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.fill();
  }
  // cá
  for (let i = 0; i < 24; i++) fish(ctx, T, T.rand(40, 984), T.rand(70, 820), T.rand(14, 60), T.chance(0.5) ? 1 : -1);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    ctx.beginPath(); ctx.arc(T.rand(0, U), T.rand(0, 880), T.rand(3, 11), 0, TAU); ctx.stroke();
  }
}

// =============== 4. Phố đêm ===============
function drawCity(ctx, T, S) {
  const HZ = 720;
  ctx.fillStyle = vgrad(ctx, 0, HZ, [[0, '#0a0f2e'], [0.45, '#2b2370'], [0.78, '#8b3f8f'], [1, '#f2876b']]);
  ctx.fillRect(0, 0, U, HZ);
  for (let i = 0; i < 260; i++) circle(ctx, T.rand(0, U), T.rand(0, 480), T.rand(0.6, 2.2), T.pick(['#fff', '#fff6c2', '#bcd7ff']));
  const mx = T.rand(160, 860);
  glow(ctx, mx, 140, 55, 'rgba(255,248,220,1)');
  ctx.fillStyle = 'rgba(200,190,160,0.6)';
  for (let i = 0; i < 5; i++) circle(ctx, mx + T.rand(-30, 30), 140 + T.rand(-30, 30), T.rand(5, 11));
  for (let i = 0; i < 5; i++) cloud(ctx, T, T.rand(0, U), T.rand(220, 430), T.rand(150, 260), 'rgba(120,80,150,0.35)');
  const layers = [
    { hmin: 200, hmax: 430, l: 16, s: 0.65, lit: 0.3 },
    { hmin: 150, hmax: 380, l: 22, s: 0.85, lit: 0.45 },
    { hmin: 90, hmax: 300, l: 28, s: 1.1, lit: 0.55 },
  ];
  const winCols = ['#ffd166', '#ffe8a3', '#ff9f43', '#9be7ff', '#ffffff', '#ff8fab'];
  for (const L of layers) {
    let x = -T.rand(0, 40);
    while (x < U) {
      const w = T.rand(55, 130) * L.s, h = T.rand(L.hmin, L.hmax);
      const hue = T.rand(200, 300);
      ctx.fillStyle = hsl(hue, 30, L.l + T.rand(-4, 5));
      ctx.fillRect(x, HZ - h, w, h);
      if (T.chance(0.25)) {
        ctx.beginPath(); ctx.moveTo(x, HZ - h); ctx.lineTo(x + w / 2, HZ - h - w * 0.45); ctx.lineTo(x + w, HZ - h); ctx.fill();
      }
      if (T.chance(0.35)) {
        ctx.strokeStyle = '#444'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + w * 0.7, HZ - h); ctx.lineTo(x + w * 0.7, HZ - h - 40 * L.s); ctx.stroke();
        circle(ctx, x + w * 0.7, HZ - h - 40 * L.s, 3, '#ff3b3b');
      }
      const ww = 7 * L.s, wh = 10 * L.s, gap = 6 * L.s;
      const cols = Math.floor((w - gap) / (ww + gap));
      const ox = x + (w - cols * (ww + gap) + gap) / 2;
      const style = T.pick(winCols);
      for (let wy = HZ - h + 12 * L.s; wy < HZ - 14; wy += wh + gap) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = T.chance(L.lit) ? (T.chance(0.7) ? style : T.pick(winCols)) : 'rgba(0,0,0,0.3)';
          ctx.fillRect(ox + c * (ww + gap), wy, ww, wh);
        }
      }
      if (T.chance(0.18) && L.s > 0.8) {
        ctx.fillStyle = hsl(T.rand(0, 360), 100, 60);
        ctx.fillRect(x + w * 0.15, HZ - h + h * 0.3, w * 0.7, 14 * L.s);
      }
      x += w + T.rand(0, 12) * L.s;
    }
  }
  // bờ sông với đèn đường
  ctx.fillStyle = '#1a1430';
  ctx.fillRect(0, HZ - 6, U, 14);
  for (let x = 20; x < U; x += 64) {
    ctx.fillStyle = '#555'; ctx.fillRect(x, HZ - 40, 3, 36);
    glow(ctx, x + 1.5, HZ - 42, 5, 'rgba(255,220,140,1)');
  }
  // mặt sông phản chiếu
  ctx.fillStyle = '#070b22';
  ctx.fillRect(0, HZ + 8, U, U - HZ);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const k = S / U;
  ctx.beginPath(); ctx.rect(0, (HZ + 8) * k, S, S); ctx.clip();
  ctx.globalAlpha = 0.45;
  ctx.translate(0, (2 * HZ + 16) * k);
  ctx.scale(1, -1);
  ctx.drawImage(ctx.canvas, 0, 0, S, HZ * k, 0, 0, S, HZ * k);
  ctx.restore();
  for (let i = 0; i < 160; i++) {
    const y = T.rand(HZ + 12, U), w = T.rand(20, 90);
    ctx.fillStyle = T.chance(0.5) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,20,0.35)';
    ctx.fillRect(T.rand(-20, U), y, w, 2);
  }
  for (let i = 0; i < 2; i++) {
    const bx = T.rand(150, 870), by = T.rand(820, 960), s = T.rand(40, 70);
    ctx.fillStyle = T.pick(['#e63946', '#f4a261', '#ffffff']);
    ctx.beginPath(); ctx.moveTo(bx - s, by); ctx.lineTo(bx + s, by); ctx.lineTo(bx + s * 0.7, by + s * 0.3); ctx.lineTo(bx - s * 0.7, by + s * 0.3); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(bx - s * 0.4, by - s * 0.3, s * 0.8, s * 0.3);
  }
}

// =============== 5. Cánh đồng hoa ===============
function flower(ctx, T, x, y, s, color) {
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + T.rand(-s * 0.3, s * 0.3), y + s * 2.2); ctx.stroke();
  const n = T.int(5, 7);
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.55, s * 0.32, a, 0, TAU);
    ctx.fill();
  }
  circle(ctx, x, y, s * 0.32, T.pick(['#ffcc29', '#7a4a1e', '#ffe066']));
}

function drawMeadow(ctx, T) {
  ctx.fillStyle = vgrad(ctx, 0, 560, [[0, '#4aa8ff'], [1, '#d4f0ff']]);
  ctx.fillRect(0, 0, U, U);
  glow(ctx, T.rand(80, 300), 120, 55, 'rgba(255,240,150,1)');
  const rx = T.rand(350, 680);
  const bands = ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#4267ac', '#6a4c93'];
  ctx.globalAlpha = 0.45;
  bands.forEach((c, i) => {
    ctx.strokeStyle = c; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.arc(rx, 620, 440 - i * 16, Math.PI, 0); ctx.stroke();
  });
  ctx.globalAlpha = 1;
  for (let i = 0; i < 9; i++) cloud(ctx, T, T.rand(0, U), T.rand(40, 380), T.rand(90, 200));
  const far = ridge(ctx, T, 500, 150, '#86b6a0');
  const mid = ridge(ctx, T, 580, 110, '#6fae62');
  for (let x = 0; x < U; x += T.rand(16, 34)) {
    const y = mid(x);
    ctx.fillStyle = '#5b3a1e'; ctx.fillRect(x - 2, y - 4, 4, 14);
    circle(ctx, x, y - 12, T.rand(9, 18), hsl(T.rand(95, 140), 45, T.rand(25, 40)));
  }
  // cối xay gió
  const wx = T.rand(120, 900), wy = far(wx) + 10;
  ctx.fillStyle = '#f1e3c8';
  ctx.beginPath(); ctx.moveTo(wx - 18, wy + 40); ctx.lineTo(wx - 10, wy - 60); ctx.lineTo(wx + 10, wy - 60); ctx.lineTo(wx + 18, wy + 40); ctx.fill();
  ctx.fillStyle = '#b5523b';
  ctx.beginPath(); ctx.moveTo(wx - 14, wy - 58); ctx.lineTo(wx, wy - 78); ctx.lineTo(wx + 14, wy - 58); ctx.fill();
  ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 5;
  const ra = T.rand(0, 1);
  for (let i = 0; i < 4; i++) {
    const a = ra + (i * Math.PI) / 2;
    ctx.beginPath(); ctx.moveTo(wx, wy - 64); ctx.lineTo(wx + Math.cos(a) * 60, wy - 64 + Math.sin(a) * 60); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const hx = T.rand(30, 990);
    house(ctx, T, hx, mid(hx) + 18, T.rand(26, 40));
  }
  ctx.fillStyle = vgrad(ctx, 600, U, [[0, '#5aa845'], [1, '#2c6a26']]);
  ctx.beginPath(); ctx.moveTo(0, U);
  for (let x = 0; x <= U; x += 16) ctx.lineTo(x, 620 + Math.sin(x * 0.01) * 12);
  ctx.lineTo(U, U); ctx.fill();
  // luống hoa theo dải màu (mỗi vùng ngang một màu chủ đạo)
  const palettes = [
    ['#e63946', '#ff4d6d', '#d00000'],
    ['#ff9f1c', '#ffbf69', '#f77f00'],
    ['#ffd60a', '#ffee32', '#fff3b0'],
    ['#ffffff', '#ffc8dd', '#ffafcc'],
    ['#9d4edd', '#c77dff', '#7b2cbf'],
    ['#4cc9f0', '#4895ef', '#3a86ff'],
  ];
  const items = [];
  for (let i = 0; i < 900; i++) {
    const y = 625 + Math.pow(T.r(), 1.4) * 420;
    const x = T.rand(-10, U + 10);
    const band = Math.min(5, Math.max(0, Math.floor(((x + (y - 620) * 0.6) / (U + 240)) * 6)));
    const pal = T.chance(0.85) ? palettes[band] : T.pick(palettes);
    items.push({ x, y, s: 3 + ((y - 620) / 400) * 22, c: T.pick(pal) });
  }
  items.sort((a, b) => a.y - b.y);
  for (const f of items) {
    if (T.chance(0.4)) {
      ctx.strokeStyle = hsl(T.rand(90, 130), 55, T.rand(25, 45)); ctx.lineWidth = Math.max(1, f.s * 0.12);
      ctx.beginPath(); ctx.moveTo(f.x + f.s, f.y + f.s * 2); ctx.lineTo(f.x + f.s * 1.4, f.y - f.s * 0.5); ctx.stroke();
    }
    flower(ctx, T, f.x, f.y, f.s, f.c);
  }
  for (let i = 0; i < 6; i++) {
    const bx = T.rand(60, 960), by = T.rand(450, 760), s = T.rand(10, 18), c = T.pick(['#ff6b6b', '#ffd93d', '#6bcBef', '#c77dff']);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(bx - s * 0.6, by, s * 0.7, s, -0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx + s * 0.6, by, s * 0.7, s, 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#222'; ctx.fillRect(bx - 1.5, by - s * 0.8, 3, s * 1.6);
  }
}

// =============== 6. Vũ trụ ===============
function drawSpace(ctx, T) {
  ctx.fillStyle = '#05030f';
  ctx.fillRect(0, 0, U, U);
  ctx.globalCompositeOperation = 'lighter';
  const neb = ['155,93,229', '0,187,249', '241,91,181', '0,245,212', '255,140,40'];
  for (let i = 0; i < 11; i++) {
    const x = T.rand(0, U), y = T.rand(0, U), r = T.rand(150, 380);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${neb[i % neb.length]},0.4)`);
    g.addColorStop(1, `rgba(${neb[i % neb.length]},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 800; i++) circle(ctx, T.rand(0, U), T.rand(0, U), T.rand(0.4, 1.8), T.pick(['#fff', '#cfe3ff', '#ffe9c4', '#ffd1f0']));
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 22; i++) {
    const x = T.rand(0, U), y = T.rand(0, U), s = T.rand(5, 14);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke();
    circle(ctx, x, y, 2.2, '#fff');
  }
  // thiên hà xoắn ốc
  const gx = T.rand(180, 420), gy = T.rand(620, 860);
  for (let i = 0; i < 900; i++) {
    const arm = i % 2, t = T.r() * 4.2;
    const a = t * 1.5 + arm * Math.PI + T.rand(-0.3, 0.3);
    const rr = t * 32 + T.rand(-8, 8);
    circle(ctx, gx + Math.cos(a) * rr * 1.3, gy + Math.sin(a) * rr * 0.6, T.rand(0.6, 2), `rgba(${T.pick(['220,230,255', '255,220,250', '200,255,250'])},${T.rand(0.4, 0.9)})`);
  }
  glow(ctx, gx, gy, 12, 'rgba(255,245,220,1)');
  // hành tinh có vành đai
  const px = T.rand(560, 760), py = T.rand(260, 420), pr = 150;
  const ringBack = () => { ctx.beginPath(); ctx.ellipse(px, py, pr * 1.8, pr * 0.42, -0.35, Math.PI, TAU); };
  const ringFront = () => { ctx.beginPath(); ctx.ellipse(px, py, pr * 1.8, pr * 0.42, -0.35, 0, Math.PI); };
  ctx.lineWidth = 18;
  ctx.strokeStyle = 'rgba(240,210,160,0.75)'; ringBack(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.clip();
  const bandCols = ['#f4a261', '#e9c46a', '#e76f51', '#f6d6a8', '#c8553d', '#ffcb77'];
  let by = py - pr;
  ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35); ctx.translate(-px, -py);
  while (by < py + pr) {
    const h = T.rand(12, 40);
    ctx.fillStyle = T.pick(bandCols);
    ctx.beginPath(); ctx.moveTo(px - pr * 1.2, by);
    for (let x = px - pr * 1.2; x <= px + pr * 1.2; x += 20) ctx.lineTo(x, by + Math.sin(x * 0.05 + by) * 4);
    ctx.lineTo(px + pr * 1.2, by + h + 4); ctx.lineTo(px - pr * 1.2, by + h + 4); ctx.fill();
    by += h;
  }
  ctx.fillStyle = 'rgba(190,70,50,0.85)';
  ctx.beginPath(); ctx.ellipse(px + 40, py + 40, 36, 20, 0, 0, TAU); ctx.fill();
  ctx.restore();
  const sh = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.2, px, py, pr * 1.1);
  sh.addColorStop(0, 'rgba(255,255,255,0.2)'); sh.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = sh; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(240,210,160,0.85)'; ringFront(); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(160,120,90,0.8)';
  ctx.beginPath(); ctx.ellipse(px, py, pr * 1.55, pr * 0.34, -0.35, 0, Math.PI); ctx.stroke();
  // hành tinh nhỏ
  const smalls = [
    { x: T.rand(80, 260), y: T.rand(90, 300), r: 60, c: '#4cc9f0' },
    { x: T.rand(820, 960), y: T.rand(700, 900), r: 75, c: '#90be6d' },
    { x: T.rand(560, 720), y: T.rand(800, 950), r: 38, c: '#c77dff' },
  ];
  for (const p of smalls) {
    circle(ctx, p.x, p.y, p.r, p.c);
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.clip();
    for (let i = 0; i < 7; i++) circle(ctx, p.x + T.rand(-p.r, p.r), p.y + T.rand(-p.r, p.r), T.rand(p.r * 0.08, p.r * 0.25), 'rgba(0,0,0,0.18)');
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(p.x - p.r, p.y - p.r * 0.2, p.r * 2, p.r * 0.12);
    const s2 = ctx.createRadialGradient(p.x - p.r * 0.4, p.y - p.r * 0.4, 1, p.x, p.y, p.r * 1.1);
    s2.addColorStop(0, 'rgba(255,255,255,0.3)'); s2.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = s2; ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    ctx.restore();
  }
  // sao chổi
  const cx = T.rand(250, 450), cy = T.rand(120, 260);
  const tail = ctx.createLinearGradient(cx, cy, cx - 260, cy - 120);
  tail.addColorStop(0, 'rgba(180,240,255,0.9)'); tail.addColorStop(1, 'rgba(180,240,255,0)');
  ctx.fillStyle = tail;
  ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx - 260, cy - 120); ctx.lineTo(cx, cy + 8); ctx.fill();
  glow(ctx, cx, cy, 7, 'rgba(255,255,255,1)');
  // tên lửa
  const rx = T.rand(820, 940), ry = T.rand(480, 600);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(0.5);
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath(); ctx.moveTo(-14, 50); ctx.lineTo(0, 100 + T.rand(0, 20)); ctx.lineTo(14, 50); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(-8, 50); ctx.lineTo(0, 80); ctx.lineTo(8, 50); ctx.fill();
  ctx.fillStyle = '#e9ecef';
  ctx.beginPath(); ctx.moveTo(0, -60); ctx.quadraticCurveTo(26, -20, 20, 50); ctx.lineTo(-20, 50); ctx.quadraticCurveTo(-26, -20, 0, -60); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(0, -60); ctx.quadraticCurveTo(14, -42, 17, -28); ctx.lineTo(-17, -28); ctx.quadraticCurveTo(-14, -42, 0, -60); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-20, 20); ctx.lineTo(-38, 56); ctx.lineTo(-20, 50); ctx.fill();
  ctx.beginPath(); ctx.moveTo(20, 20); ctx.lineTo(38, 56); ctx.lineTo(20, 50); ctx.fill();
  circle(ctx, 0, -2, 11, '#3a86ff');
  circle(ctx, -3, -5, 4, 'rgba(255,255,255,0.7)');
  ctx.restore();
}

// =============== 7. Chăn ghép hoa văn ===============
function drawQuilt(ctx, T) {
  const n = 8, c = U / n;
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) {
      const x = k * c, y = r * c;
      const hue = k * 38 + r * 14 + T.rand(-10, 10);
      const A = hsl(hue, 68, 55), B = hsl(hue + 45, 75, 76), D = hsl(hue - 25, 60, 32);
      ctx.fillStyle = B;
      ctx.fillRect(x, y, c, c);
      const p = T.int(0, 6);
      ctx.fillStyle = A;
      if (p === 0) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + c, y); ctx.lineTo(x, y + c); ctx.fill();
        ctx.fillStyle = D; ctx.beginPath(); ctx.moveTo(x + c, y + c); ctx.lineTo(x + c * 0.5, y + c); ctx.lineTo(x + c, y + c * 0.5); ctx.fill();
      } else if (p === 1) {
        for (let i = 4; i > 0; i--) circle(ctx, x + c / 2, y + c / 2, (c * 0.46 * i) / 4, i % 2 ? A : D);
      } else if (p === 2) {
        circle(ctx, x, y, c * 0.5, A); circle(ctx, x + c, y + c, c * 0.5, A);
        circle(ctx, x, y, c * 0.25, D); circle(ctx, x + c, y + c, c * 0.25, D);
      } else if (p === 3) {
        ctx.fillRect(x, y, c / 2, c / 2); ctx.fillRect(x + c / 2, y + c / 2, c / 2, c / 2);
        ctx.fillStyle = D;
        ctx.beginPath(); ctx.moveTo(x + c / 2, y + c * 0.2); ctx.lineTo(x + c * 0.8, y + c / 2); ctx.lineTo(x + c / 2, y + c * 0.8); ctx.lineTo(x + c * 0.2, y + c / 2); ctx.fill();
      } else if (p === 4) {
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU, rr = i % 2 ? c * 0.2 : c * 0.45;
          ctx.lineTo(x + c / 2 + Math.cos(a) * rr, y + c / 2 + Math.sin(a) * rr);
        }
        ctx.fill(); circle(ctx, x + c / 2, y + c / 2, c * 0.1, D);
      } else if (p === 5) {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, c, c); ctx.clip();
        ctx.strokeStyle = A; ctx.lineWidth = c * 0.09;
        for (let s = -c; s < c * 2; s += c * 0.22) { ctx.beginPath(); ctx.moveTo(x + s, y); ctx.lineTo(x + s - c, y + c); ctx.stroke(); }
        ctx.restore();
      } else {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + Math.PI / 4;
          ctx.beginPath(); ctx.ellipse(x + c / 2 + Math.cos(a) * c * 0.2, y + c / 2 + Math.sin(a) * c * 0.2, c * 0.22, c * 0.12, a, 0, TAU); ctx.fill();
        }
        circle(ctx, x + c / 2, y + c / 2, c * 0.1, D);
      }
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 6, y + 6, c - 12, c - 12);
      ctx.setLineDash([]);
    }
  }
}

export const SAMPLES = [
  { id: 'balloons', name: 'Khinh khí cầu', seed: 11, draw: drawBalloons },
  { id: 'reef', name: 'Rạn san hô', seed: 23, draw: drawReef },
  { id: 'meadow', name: 'Cánh đồng hoa', seed: 37, draw: drawMeadow },
  { id: 'city', name: 'Phố đêm', seed: 41, draw: drawCity },
  { id: 'space', name: 'Vũ trụ', seed: 53, draw: drawSpace },
  { id: 'glass', name: 'Kính màu', seed: 67, draw: drawStainedGlass, pixel: true },
  { id: 'quilt', name: 'Chăn hoa văn', seed: 79, draw: drawQuilt },
];

/** Vẽ ảnh mẫu ra canvas kích thước S×S. */
export function renderSample(sample, S, canvas = document.createElement('canvas')) {
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const T = tools(sample.seed);
  if (sample.pixel) {
    sample.draw(ctx, T, S);
  } else {
    ctx.save();
    ctx.scale(S / U, S / U);
    sample.draw(ctx, T, S);
    ctx.restore();
  }
  return canvas;
}
