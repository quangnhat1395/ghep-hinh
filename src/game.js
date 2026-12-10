// Logic thuần của game ghép hình (không đụng tới DOM).

export const ROTATIONS = [0, 90, 180, 270];

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Tạo ván mới.
 * @param {number} size  số hàng/cột (N×N)
 * @param {boolean} rotate  có xoay ngẫu nhiên các mảnh hay không
 */
export function createGame(size, rotate) {
  const total = size * size;
  const pieces = [];
  for (let i = 0; i < total; i++) {
    pieces.push({
      id: i,
      correctIndex: i,
      rotation: rotate ? ROTATIONS[Math.floor(Math.random() * 4)] : 0,
    });
  }
  // Đảm bảo khi bật xoay thì có ít nhất vài mảnh bị xoay
  if (rotate && pieces.every((p) => p.rotation === 0)) pieces[0].rotation = 90;

  const pool = shuffle(pieces.map((p) => p.id));
  const sign = () => (Math.random() < 0.5 ? 1 : -1);
  return {
    size,
    rotate,
    pieces,
    // Hình răng cưa: h = cạnh ngang giữa hàng r và r+1; v = cạnh dọc giữa cột c và c+1
    shapes: {
      h: Array.from({ length: (size - 1) * size }, sign),
      v: Array.from({ length: size * (size - 1) }, sign),
    },
    board: new Array(total).fill(null),
    pool,
    currentId: pool[0] ?? null,
    moves: 0,
    swaps: 0,
    elapsed: 0, // ms đã chơi (cộng dồn khi lưu/khôi phục)
    solved: false,
  };
}

/**
 * Cạnh của mảnh tại ô `index`: 0 = phẳng, 1 = tai lồi ra, -1 = hõm vào.
 * Hai mảnh kề nhau luôn có giá trị ngược dấu nên khớp nhau.
 */
export function edgesOf(size, shapes, index) {
  const r = Math.floor(index / size);
  const c = index % size;
  const H = (rr, cc) => shapes.h[rr * size + cc];
  const V = (rr, cc) => shapes.v[rr * (size - 1) + cc];
  return {
    top: r === 0 ? 0 : -H(r - 1, c),
    right: c === size - 1 ? 0 : V(r, c),
    bottom: r === size - 1 ? 0 : H(r, c),
    left: c === 0 ? 0 : -V(r, c - 1),
  };
}

export function piece(state, id) {
  return state.pieces[id];
}

/** Đổi sang một mảnh ngẫu nhiên khác trong kho. */
export function drawRandom(state) {
  const others = state.pool.filter((id) => id !== state.currentId);
  if (others.length === 0) return false;
  state.currentId = others[Math.floor(Math.random() * others.length)];
  state.swaps++;
  return true;
}

/** Xoay mảnh 90° theo chiều kim đồng hồ. */
export function rotatePiece(state, id) {
  if (!state.rotate) return false;
  const p = state.pieces[id];
  p.rotation = (p.rotation + 90) % 360;
  state.moves++;
  checkSolved(state);
  return true;
}

export function cellOf(state, id) {
  return state.board.indexOf(id);
}

function removeFromPool(state, id) {
  const i = state.pool.indexOf(id);
  if (i >= 0) state.pool.splice(i, 1);
}

function addToPool(state, id) {
  if (!state.pool.includes(id)) state.pool.push(id);
}

function ensureCurrent(state) {
  if (state.currentId !== null && state.pool.includes(state.currentId)) return;
  state.currentId = state.pool.length
    ? state.pool[Math.floor(Math.random() * state.pool.length)]
    : null;
}

/**
 * Đặt mảnh `id` vào ô `cell`.
 * - Mảnh từ khay: ô trống -> đặt; ô có mảnh -> mảnh cũ quay về kho và trở thành mảnh hiện tại.
 * - Mảnh trên bảng: ô trống -> di chuyển; ô có mảnh -> đổi chỗ hai mảnh.
 */
export function place(state, id, cell) {
  if (cell < 0 || cell >= state.board.length) return false;
  const from = cellOf(state, id);
  if (from === cell) return false;
  const occupant = state.board[cell];

  if (from === -1) {
    // từ khay
    removeFromPool(state, id);
    state.board[cell] = id;
    if (occupant !== null) {
      addToPool(state, occupant);
      state.currentId = occupant;
    } else {
      state.currentId = null;
      ensureCurrent(state);
    }
  } else {
    // từ bảng
    state.board[from] = occupant; // null nếu ô đích trống
    state.board[cell] = id;
  }
  state.moves++;
  checkSolved(state);
  return true;
}

/** Nhấc mảnh từ bảng về khay; nó trở thành mảnh đang hiển thị. */
export function returnToTray(state, id) {
  const from = cellOf(state, id);
  if (from === -1) return false;
  state.board[from] = null;
  addToPool(state, id);
  state.currentId = id;
  state.moves++;
  return true;
}

export function isCorrect(state, cell) {
  const id = state.board[cell];
  if (id === null) return false;
  const p = state.pieces[id];
  return p.correctIndex === cell && p.rotation === 0;
}

export function countCorrect(state) {
  let n = 0;
  for (let c = 0; c < state.board.length; c++) if (isCorrect(state, c)) n++;
  return n;
}

function checkSolved(state) {
  state.solved = countCorrect(state) === state.board.length;
  return state.solved;
}

/** Dùng để debug: tự xếp đúng tất cả (trừ `leave` mảnh cuối). */
export function autoSolve(state, leave = 0) {
  const total = state.board.length;
  state.board.fill(null);
  state.pool = [];
  for (let i = 0; i < total; i++) {
    state.pieces[i].rotation = 0;
    if (i < total - leave) state.board[i] = i;
    else state.pool.push(i);
  }
  state.currentId = state.pool[0] ?? null;
  checkSolved(state);
}
