// Giao diện màn chơi: bảng ghép, khay 1 mảnh, kéo-thả và chạm-xoay.
import * as G from './game.js';
import { TAB } from './image.js';

const DRAG_THRESHOLD = 8; // px

export class GameView {
  /**
   * @param {object} opts
   * @param {object} opts.state     state từ createGame()
   * @param {string[]} opts.urls    dataURL từng mảnh (theo correctIndex)
   * @param {string} opts.image     ảnh gốc (cho gợi ý)
   * @param {() => void} opts.onChange  gọi sau mỗi nước đi (để lưu)
   * @param {() => void} opts.onWin
   */
  constructor({ state, urls, image, onChange, onWin }) {
    this.state = state;
    this.urls = urls;
    this.image = image;
    this.onChange = onChange;
    this.onWin = onWin;

    this.boardEl = document.getElementById('board');
    this.hintEl = document.getElementById('board-hint');
    this.traySlot = document.getElementById('tray-slot');
    this.trayEl = document.getElementById('tray');
    this.drawBtn = document.getElementById('btn-draw');
    this.hintBtn = document.getElementById('btn-hint');

    this.cells = [];
    this.pieceEls = [];
    this.turns = []; // số độ xoay hiển thị cộng dồn (để animation luôn quay theo chiều kim đồng hồ)
    this.drag = null;
    this.timer = null;
    this.sessionStart = performance.now();

    this.build();
    this.bind();
    this.render();
    this.startTimer();
  }

  // ---------- dựng DOM ----------
  build() {
    const { size } = this.state;
    this.boardEl.querySelectorAll('.cell').forEach((c) => c.remove());
    this.boardEl.style.setProperty('--n', size);
    this.boardEl.style.setProperty('--pad', `${-TAB * 100}%`);
    this.hintEl.src = this.image;
    document.getElementById('hint-image').src = this.image;

    for (let i = 0; i < size * size; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.cell = i;
      this.boardEl.appendChild(cell);
      this.cells.push(cell);
    }

    for (const p of this.state.pieces) {
      const el = document.createElement('div');
      el.className = 'piece';
      el.dataset.piece = p.id;
      const img = document.createElement('img');
      img.src = this.urls[p.correctIndex];
      img.draggable = false;
      img.alt = '';
      el.appendChild(img);
      this.pieceEls[p.id] = el;
      this.turns[p.id] = p.rotation;
    }
    document.getElementById('tray-help').textContent = this.state.rotate
      ? 'Chạm mảnh để xoay · Kéo lên bảng để đặt'
      : 'Kéo mảnh lên bảng để đặt';
  }

  bind() {
    this.handlers = {
      down: (e) => this.onPointerDown(e),
      move: (e) => this.onPointerMove(e),
      up: (e) => this.onPointerUp(e),
      cancel: () => this.cancelDrag(),
      draw: () => {
        if (G.drawRandom(this.state)) {
          this.render();
          this.pop(this.traySlot);
          this.onChange();
        }
      },
      hint: () => document.getElementById('hint-overlay').classList.remove('hidden'),
    };
    this.boardEl.addEventListener('pointerdown', this.handlers.down);
    this.traySlot.addEventListener('pointerdown', this.handlers.down);
    window.addEventListener('pointermove', this.handlers.move);
    window.addEventListener('pointerup', this.handlers.up);
    window.addEventListener('pointercancel', this.handlers.cancel);
    this.drawBtn.addEventListener('click', this.handlers.draw);
    this.hintBtn.addEventListener('click', this.handlers.hint);
  }

  destroy() {
    clearInterval(this.timer);
    this.cancelDrag();
    this.boardEl.removeEventListener('pointerdown', this.handlers.down);
    this.traySlot.removeEventListener('pointerdown', this.handlers.down);
    window.removeEventListener('pointermove', this.handlers.move);
    window.removeEventListener('pointerup', this.handlers.up);
    window.removeEventListener('pointercancel', this.handlers.cancel);
    this.drawBtn.removeEventListener('click', this.handlers.draw);
    this.hintBtn.removeEventListener('click', this.handlers.hint);
    this.boardEl.querySelectorAll('.cell').forEach((c) => c.remove());
    this.traySlot.innerHTML = '';
  }

  // ---------- render ----------
  render() {
    const s = this.state;
    // Bảng
    s.board.forEach((id, c) => {
      const cell = this.cells[c];
      const want = id === null ? null : this.pieceEls[id];
      const have = cell.querySelector('.piece');
      if (have !== want) {
        if (have) have.remove();
        if (want) cell.appendChild(want);
      }
      cell.classList.toggle('filled', id !== null);
    });
    // Khay
    const cur = s.currentId === null ? null : this.pieceEls[s.currentId];
    const inTray = this.traySlot.querySelector('.piece');
    if (inTray !== cur) {
      if (inTray && G.cellOf(s, Number(inTray.dataset.piece)) === -1) inTray.remove();
      if (cur) this.traySlot.appendChild(cur);
    }
    this.traySlot.classList.toggle('empty', !cur);
    // Góc xoay
    for (const p of s.pieces) this.applyRotation(p.id);

    document.getElementById('pool-count').textContent = s.pool.length;
    this.drawBtn.disabled = s.pool.length < 2;
    this.updateStats();
  }

  applyRotation(id) {
    const want = this.state.pieces[id].rotation;
    if (((this.turns[id] % 360) + 360) % 360 !== want) {
      // đồng bộ lại theo hướng ngắn nhất theo chiều kim đồng hồ
      const cur = ((this.turns[id] % 360) + 360) % 360;
      this.turns[id] += (want - cur + 360) % 360;
    }
    this.pieceEls[id].style.setProperty('--rot', `${this.turns[id]}deg`);
  }

  updateStats() {
    const s = this.state;
    document.getElementById('stat-moves').textContent = s.moves;
    document.getElementById('stat-swaps').textContent = s.swaps;
    document.getElementById('stat-correct').textContent = `${G.countCorrect(s)}/${s.board.length}`;
    document.getElementById('stat-time').textContent = formatTime(this.elapsed());
  }

  elapsed() {
    return this.state.elapsed + (performance.now() - this.sessionStart);
  }

  /** Ghi thời gian chơi vào state (gọi trước khi lưu). */
  flushTime() {
    const now = performance.now();
    this.state.elapsed += now - this.sessionStart;
    this.sessionStart = now;
  }

  startTimer() {
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      document.getElementById('stat-time').textContent = formatTime(this.elapsed());
    }, 500);
  }

  pause() {
    this.flushTime();
    clearInterval(this.timer);
  }

  resume() {
    this.sessionStart = performance.now();
    this.startTimer();
  }

  pop(el) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  // ---------- tương tác ----------
  onPointerDown(e) {
    if (this.drag || this.state.solved) return;
    // Mảnh không nhận sự kiện (tai lồi chồng lên ô bên cạnh) → xác định mảnh theo ô được chạm
    let id = null;
    const cell = e.target.closest('.cell');
    if (cell && this.boardEl.contains(cell)) id = this.state.board[Number(cell.dataset.cell)];
    else if (e.target.closest('#tray-slot')) id = this.state.currentId;
    if (id === null || id === undefined) return;
    e.preventDefault();
    this.drag = {
      id,
      el: this.pieceEls[id],
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      ghost: null,
      target: null,
    };
  }

  onPointerMove(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.moved = true;
      this.startGhost(d);
    }
    e.preventDefault();
    this.moveGhost(d, e.clientX, e.clientY);
    this.updateTarget(d, e.clientX, e.clientY);
  }

  onPointerUp(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    this.drag = null;

    if (!d.moved) {
      // Chạm = xoay
      if (G.rotatePiece(this.state, d.id)) {
        this.turns[d.id] += 90;
        this.applyRotation(d.id);
        this.updateStats();
        this.afterMove();
      }
      return;
    }

    this.clearTarget(d);
    d.el.classList.remove('lifted');
    this.boardEl.classList.remove('dragging');
    const t = d.target;
    let changed = false;
    if (t && t.type === 'cell') changed = G.place(this.state, d.id, t.cell);
    else if (t && t.type === 'tray') changed = G.returnToTray(this.state, d.id);

    this.dropGhost(d, changed);
    if (changed) {
      this.render();
      if (t.type === 'cell') this.pop(this.cells[t.cell]);
      this.afterMove();
    }
  }

  cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.clearTarget(d);
    d.el.classList.remove('lifted');
    this.boardEl.classList.remove('dragging');
    if (d.ghost) d.ghost.remove();
  }

  afterMove() {
    this.onChange();
    if (this.state.solved) {
      this.pause();
      this.boardEl.classList.add('solved');
      setTimeout(() => this.onWin(), 700);
    }
  }

  startGhost(d) {
    const rect = d.el.getBoundingClientRect();
    // kích thước bóng = kích thước mảnh khi nằm trên bảng (gồm cả tai lồi)
    const cellW = this.cells[0].getBoundingClientRect().width;
    const size = cellW * (1 + 2 * TAB);
    const ghost = d.el.cloneNode(true);
    ghost.classList.add('ghost');
    ghost.style.width = ghost.style.height = `${size}px`;
    document.body.appendChild(ghost);
    d.ghost = ghost;
    d.size = size;
    d.offY = Math.max(cellW * 0.6, 36); // đặt bóng cao hơn ngón tay để không bị che
    d.originRect = rect;
    d.el.classList.add('lifted');
    this.boardEl.classList.add('dragging');
    if (navigator.vibrate) navigator.vibrate(10);
  }

  moveGhost(d, x, y) {
    d.ghost.style.transform = `translate(${x - d.size / 2}px, ${y - d.size / 2 - d.offY}px)`;
  }

  updateTarget(d, x, y) {
    // Dò ô theo tâm của bóng
    const cy = y - d.offY;
    const under = document.elementFromPoint(x, cy) || document.elementFromPoint(x, y);
    let target = null;
    const cell = under && under.closest('.cell');
    if (cell) target = { type: 'cell', cell: Number(cell.dataset.cell), el: cell };
    else if (under && under.closest('#tray') && G.cellOf(this.state, d.id) !== -1)
      target = { type: 'tray', el: this.trayEl };

    if (d.target && (!target || d.target.el !== target.el)) d.target.el.classList.remove('drop-target');
    if (target) target.el.classList.add('drop-target');
    d.target = target;
  }

  clearTarget(d) {
    if (d.target) d.target.el.classList.remove('drop-target');
  }

  dropGhost(d, changed) {
    const ghost = d.ghost;
    if (!ghost) return;
    if (changed) {
      ghost.remove();
      return;
    }
    // Không đặt được: bay về chỗ cũ
    const r = d.el.getBoundingClientRect();
    ghost.classList.add('returning');
    ghost.style.width = ghost.style.height = `${r.width}px`;
    ghost.style.transform = `translate(${r.left}px, ${r.top}px)`;
    setTimeout(() => ghost.remove(), 220);
  }
}

export function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
