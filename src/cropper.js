// Màn căn chỉnh ảnh: kéo để di chuyển, chụm 2 ngón / lăn chuột / thanh trượt để phóng to.
// Ảnh luôn phủ kín khung vuông; kết quả là ảnh vuông đúng vùng người chơi chọn.
import { loadImage } from './image.js';

const MAX_ZOOM = 5;
const MAX_OUT = 1024;

export class Cropper {
  constructor(frame, imgEl, zoomEl) {
    this.frame = frame;
    this.imgEl = imgEl;
    this.zoomEl = zoomEl;
    this.pointers = new Map();
    this.img = null;

    frame.addEventListener('pointerdown', (e) => this.down(e));
    frame.addEventListener('pointermove', (e) => this.move(e));
    frame.addEventListener('pointerup', (e) => this.up(e));
    frame.addEventListener('pointercancel', (e) => this.up(e));
    frame.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    zoomEl.addEventListener('input', () => {
      const V = this.size();
      this.zoomAt(Number(zoomEl.value), V / 2, V / 2);
    });
    window.addEventListener('resize', () => this.img && this.layout(true));
  }

  async open(src) {
    this.img = await loadImage(src);
    this.w = this.img.naturalWidth || this.img.width;
    this.h = this.img.naturalHeight || this.img.height;
    this.imgEl.src = src;
    this.zoom = 1;
    this.zoomEl.value = 1;
    this.zoomEl.max = MAX_ZOOM;
    this.x = null; // căn giữa ở lần layout đầu
    this.layout();
  }

  size() {
    return this.frame.getBoundingClientRect().width;
  }

  /** Tỉ lệ hiển thị hiện tại (px màn hình / px ảnh). */
  scale() {
    return (this.size() / Math.min(this.w, this.h)) * this.zoom;
  }

  layout(keepCenter = false) {
    const V = this.size();
    if (!V) return;
    if (keepCenter && this.lastV) {
      // giữ nguyên vùng đang chọn khi khung đổi kích thước
      this.x *= V / this.lastV;
      this.y *= V / this.lastV;
    }
    this.lastV = V;
    const s = this.scale();
    const W = this.w * s, H = this.h * s;
    if (this.x === null) {
      this.x = (V - W) / 2;
      this.y = (V - H) / 2;
    }
    this.clamp();
    this.imgEl.style.width = `${W}px`;
    this.imgEl.style.height = `${H}px`;
    this.imgEl.style.transform = `translate(${this.x}px, ${this.y}px)`;
  }

  clamp() {
    const V = this.size();
    const s = this.scale();
    const W = this.w * s, H = this.h * s;
    this.x = Math.min(0, Math.max(V - W, this.x));
    this.y = Math.min(0, Math.max(V - H, this.y));
  }

  /** Phóng to/thu nhỏ quanh điểm (px, py) trong khung, giữ điểm đó đứng yên. */
  zoomAt(zoom, px, py) {
    zoom = Math.min(MAX_ZOOM, Math.max(1, zoom));
    const s0 = this.scale();
    const ix = (px - this.x) / s0;
    const iy = (py - this.y) / s0;
    this.zoom = zoom;
    const s1 = this.scale();
    this.x = px - ix * s1;
    this.y = py - iy * s1;
    this.zoomEl.value = zoom;
    this.layout();
  }

  local(e) {
    const r = this.frame.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  down(e) {
    if (!this.img) return;
    e.preventDefault();
    try {
      this.frame.setPointerCapture(e.pointerId);
    } catch {
      /* một số trình duyệt không cho bắt con trỏ: vẫn xử lý bình thường */
    }
    this.pointers.set(e.pointerId, this.local(e));
    this.frame.classList.add('dragging');
    this.startGesture();
  }

  startGesture() {
    const pts = [...this.pointers.values()];
    this.g = { x: this.x, y: this.y, zoom: this.zoom, pts };
    if (pts.length >= 2) {
      const [a, b] = pts;
      this.g.dist = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      this.g.mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
  }

  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    e.preventDefault();
    this.pointers.set(e.pointerId, this.local(e));
    const pts = [...this.pointers.values()];
    if (pts.length === 1) {
      const [p] = pts;
      const [p0] = this.g.pts;
      this.x = this.g.x + (p[0] - p0[0]);
      this.y = this.g.y + (p[1] - p0[1]);
      this.layout();
    } else {
      const [a, b] = pts;
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      // khôi phục trạng thái đầu cử chỉ rồi áp dụng chụm + dịch theo điểm giữa
      this.x = this.g.x + (mid[0] - this.g.mid[0]);
      this.y = this.g.y + (mid[1] - this.g.mid[1]);
      this.zoom = this.g.zoom;
      this.zoomAt(this.g.zoom * (dist / this.g.dist), mid[0], mid[1]);
    }
  }

  up(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size === 0) this.frame.classList.remove('dragging');
    else this.startGesture();
  }

  wheel(e) {
    if (!this.img) return;
    e.preventDefault();
    const [px, py] = this.local(e);
    this.zoomAt(this.zoom * Math.exp(-e.deltaY * 0.0015), px, py);
  }

  /** Xuất vùng đang chọn thành ảnh vuông (dataURL JPEG). */
  result() {
    const s = this.scale();
    const side = this.size() / s; // cạnh vùng chọn tính bằng px ảnh gốc
    const sx = -this.x / s;
    const sy = -this.y / s;
    const out = Math.round(Math.min(MAX_OUT, Math.max(600, side)));
    const c = document.createElement('canvas');
    c.width = c.height = out;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.img, sx, sy, side, side, 0, 0, out, out);
    return c.toDataURL('image/jpeg', 0.9);
  }
}
