// Xử lý ảnh: tải, cắt vuông, thu nhỏ và chia mảnh.

const MAX_SIZE = 1024;

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không tải được ảnh'));
    img.src = src;
  });
}

export function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/**
 * Cắt vùng vuông ở giữa ảnh và thu nhỏ về tối đa MAX_SIZE px.
 * Trả về dataURL JPEG (gọn để lưu localStorage).
 */
export async function prepareSquareImage(src) {
  const img = await loadImage(src);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const side = Math.min(w, h);
  const out = Math.min(MAX_SIZE, Math.max(side, 600));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
  return canvas.toDataURL('image/jpeg', 0.88);
}

/** Phần lề mỗi bên (tỉ lệ so với cạnh ô) dành cho tai lồi của mảnh ghép. */
export const TAB = 0.27;

// Hình tai mảnh ghép trên cạnh chuẩn hoá: t chạy dọc cạnh 0→1, n vuông góc hướng ra ngoài.
const TAB_START = 0.36;
const TAB_CURVES = [
  [0.42, 0, 0.44, 0.035, 0.4, 0.08],
  [0.28, 0.15, 0.34, 0.25, 0.5, 0.25],
  [0.66, 0.25, 0.72, 0.15, 0.6, 0.08],
  [0.56, 0.035, 0.58, 0, 0.64, 0],
];

function edge(path, ax, ay, bx, by, sign) {
  if (sign === 0) {
    path.lineTo(bx, by);
    return;
  }
  const dx = bx - ax;
  const dy = by - ay;
  // pháp tuyến hướng ra ngoài khi đi theo chiều kim đồng hồ (trục y hướng xuống)
  const nx = dy * sign;
  const ny = -dx * sign;
  const P = (t, n) => [ax + dx * t + nx * n, ay + dy * t + ny * n];
  path.lineTo(...P(TAB_START, 0));
  for (const [c1t, c1n, c2t, c2n, t, n] of TAB_CURVES) {
    path.bezierCurveTo(...P(c1t, c1n), ...P(c2t, c2n), ...P(t, n));
  }
  path.lineTo(bx, by);
}

/** Đường viền một mảnh ghép, ô vuông nằm ở (pad, pad) cạnh `cell`. */
export function piecePath(edges, pad, cell) {
  const p = new Path2D();
  const a = pad;
  const b = pad + cell;
  p.moveTo(a, a);
  edge(p, a, a, b, a, edges.top);
  edge(p, b, a, b, b, edges.right);
  edge(p, b, b, a, b, edges.bottom);
  edge(p, a, b, a, a, edges.left);
  p.closePath();
  return p;
}

let webpOK = null;
function encode(canvas) {
  if (webpOK === null) webpOK = canvas.toDataURL('image/webp').startsWith('data:image/webp');
  return webpOK ? canvas.toDataURL('image/webp', 0.9) : canvas.toDataURL('image/png');
}

/**
 * Chia ảnh vuông thành size×size mảnh hình răng cưa.
 * @param {(index:number)=>{top,right,bottom,left}} edgesFor  cạnh của mảnh tại từng ô
 * Trả về mảng dataURL (nền trong suốt) theo thứ tự ô; mỗi ảnh rộng cell·(1+2·TAB).
 */
export async function slice(src, size, edgesFor) {
  const img = await loadImage(src);
  const full = img.naturalWidth || img.width;
  const cell = full / size;
  const pad = cell * TAB;
  const W = Math.ceil(cell + 2 * pad);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext('2d');
  const urls = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const path = piecePath(edgesFor(r * size + c), pad, cell);
      ctx.clearRect(0, 0, W, W);
      ctx.save();
      ctx.clip(path);
      ctx.drawImage(img, pad - c * cell, pad - r * cell, full, full);
      // bóng đổ vào trong + viền sáng mảnh: tạo cảm giác nổi khối
      ctx.lineJoin = 'round';
      ctx.lineWidth = cell * 0.09;
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.stroke(path);
      ctx.lineWidth = cell * 0.03;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.stroke(path);
      ctx.restore();
      // nét viền đậm bên ngoài
      ctx.lineWidth = Math.max(1.5, cell * 0.016);
      ctx.strokeStyle = 'rgba(28,20,38,0.92)';
      ctx.stroke(path);
      urls.push(encode(canvas));
    }
  }
  return urls;
}
