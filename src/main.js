import { createGame, autoSolve, edgesOf } from './game.js';
import { readFileAsDataURL, slice } from './image.js';
import { Cropper } from './cropper.js';
import { listImages, saveImage, deleteImage } from './gallery.js';
import { SAMPLES, renderSample } from './samples.js';
import { GameView, formatTime } from './ui.js';
import { Music } from './music.js';
import {
  computeScore, personalBest, submitScore, fetchTop, flushPending,
  getPlayer, setPlayerName, cleanName, isOnline,
} from './leaderboard.js';

const SAVE_KEY = 'ghephinh.save.v2';
const PREF_KEY = 'ghephinh.prefs.v1';

const $ = (id) => document.getElementById(id);

let selectedImage = null; // dataURL vuông đã chuẩn bị
// Nguồn ảnh đang chơi: 'sample' (kho có sẵn) | 'upload' (vừa tải lên) | 'saved' (kho của bạn)
let imageSource = { type: 'sample' };
const cropper = new Cropper($('crop-frame'), $('crop-img'), $('crop-zoom'));
let prefs = { size: 3, rotate: true, music: { on: true, volume: 0.6, source: 'default' }, ...loadJSON(PREF_KEY) };
const music = new Music(prefs.music);
let view = null;
let currentScreen = 'home';

// ---------- tiện ích lưu trữ ----------
function loadJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {}
}

// ---------- điều hướng ----------
function show(name) {
  currentScreen = name;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  if (name === 'home') {
    refreshContinue();
    renderMyImages();
  }
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

function confirmBox(text) {
  return new Promise((resolve) => {
    $('confirm-text').textContent = text;
    $('confirm-overlay').classList.remove('hidden');
    const done = (v) => {
      $('confirm-overlay').classList.add('hidden');
      $('confirm-yes').onclick = $('confirm-no').onclick = null;
      resolve(v);
    };
    $('confirm-yes').onclick = () => done(true);
    $('confirm-no').onclick = () => done(false);
  });
}

// ---------- trang chủ ----------
function buildSamples() {
  const grid = $('sample-grid');
  const thumbs = [];
  for (const s of SAMPLES) {
    const btn = document.createElement('button');
    btn.className = 'sample';
    const canvas = document.createElement('canvas');
    const label = document.createElement('span');
    label.textContent = s.name;
    btn.append(canvas, label);
    btn.addEventListener('click', () => chooseSample(s));
    grid.appendChild(btn);
    thumbs.push([s, canvas]);
  }
  // vẽ ảnh thu nhỏ lần lượt để không làm đứng giao diện
  const next = () => {
    const item = thumbs.shift();
    if (!item) return;
    renderSample(item[0], 360, item[1]);
    setTimeout(next, 0);
  };
  setTimeout(next, 0);
}

function chooseSample(sample) {
  toast('Đang chuẩn bị ảnh…');
  setTimeout(() => {
    const canvas = renderSample(sample, 1024);
    selectedImage = canvas.toDataURL('image/jpeg', 0.9);
    imageSource = { type: 'sample' };
    openSetup();
  }, 30);
}

function openSetup() {
  $('setup-preview').src = selectedImage;
  syncSetup();
  show('setup');
}

// ---------- ảnh của bạn ----------
async function renderMyImages() {
  const list = await listImages();
  const grid = $('my-grid');
  grid.innerHTML = '';
  $('my-images').classList.toggle('hidden', list.length === 0);
  for (const rec of list) {
    const btn = document.createElement('button');
    btn.className = 'sample';
    const img = document.createElement('img');
    img.className = 'thumb';
    img.src = rec.thumb;
    img.alt = '';
    const label = document.createElement('span');
    const d = new Date(rec.createdAt);
    label.textContent = `Lưu ngày ${d.getDate()}/${d.getMonth() + 1}`;
    const del = document.createElement('span');
    del.className = 'del';
    del.setAttribute('role', 'button');
    del.setAttribute('aria-label', 'Xoá ảnh khỏi kho');
    del.textContent = '✕';
    del.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!(await confirmBox('Xoá ảnh này khỏi "Ảnh của bạn"?'))) return;
      await deleteImage(rec.id);
      renderMyImages();
    });
    btn.append(img, label, del);
    btn.addEventListener('click', () => {
      selectedImage = rec.image;
      imageSource = { type: 'saved', id: rec.id };
      openSetup();
    });
    grid.appendChild(btn);
  }
}

function refreshContinue() {
  const save = loadJSON(SAVE_KEY);
  $('btn-continue').classList.toggle('hidden', !(save && !save.state.solved));
}

$('file-input').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const url = await readFileAsDataURL(file);
    show('crop'); // hiện khung trước để biết kích thước
    await cropper.open(url);
  } catch {
    show('home');
    toast('Không đọc được ảnh này, thử ảnh khác nhé');
  }
});

$('btn-crop-done').addEventListener('click', () => {
  selectedImage = cropper.result();
  imageSource = { type: 'upload' };
  openSetup();
});

// ---------- thiết lập ----------
function syncSetup() {
  document.querySelectorAll('#size-options .chip').forEach((c) => {
    c.classList.toggle('selected', Number(c.dataset.size) === prefs.size);
  });
  $('opt-rotate').checked = prefs.rotate;
}

$('size-options').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  prefs.size = Number(chip.dataset.size);
  syncSetup();
});

$('opt-rotate').addEventListener('change', (e) => {
  prefs.rotate = e.target.checked;
});

$('btn-start').addEventListener('click', () => {
  saveJSON(PREF_KEY, prefs);
  startGame(createGame(prefs.size, prefs.rotate), selectedImage);
});

// ---------- màn chơi ----------
async function startGame(state, image) {
  if (view) view.destroy();
  view = null;
  $('board').classList.remove('solved');
  const urls = await slice(image, state.size, (i) => edgesOf(state.size, state.shapes, i));
  selectedImage = image;
  show('game');
  view = new GameView({
    state,
    urls,
    image,
    onChange: () => persist(),
    onWin: () => showWin(),
  });
  persist();
  window.__game = { state, view, solve: (leave = 1) => { autoSolve(state, leave); view.render(); persist(); } };
}

function persist() {
  if (!view) return;
  view.flushTime();
  if (!saveJSON(SAVE_KEY, { state: view.state, image: selectedImage, source: imageSource })) {
    // ảnh quá lớn cho localStorage: bỏ qua, ván vẫn chơi bình thường
  }
}

async function leaveGame() {
  if (view && !view.state.solved) {
    const ok = await confirmBox('Về trang chủ? Ván chơi sẽ được lưu để chơi tiếp sau.');
    if (!ok) return;
    persist();
  }
  if (view) view.destroy();
  view = null;
  show('home');
}

$('btn-menu').addEventListener('click', leaveGame);

$('btn-continue').addEventListener('click', () => {
  const save = loadJSON(SAVE_KEY);
  if (!save) return refreshContinue();
  imageSource = save.source || { type: 'sample' };
  startGame(save.state, save.image);
});

// ---------- thắng ----------
function showWin() {
  const s = view.state;
  const time = s.elapsed;
  $('win-image').src = selectedImage;
  $('win-time').textContent = formatTime(time);
  $('win-moves').textContent = s.moves;
  $('win-swaps').textContent = s.swaps;

  const score = computeScore(s.size, s.rotate, time);
  const prevBest = personalBest(s.size, s.rotate);
  countUp($('win-score'), score);
  $('win-best').textContent =
    prevBest === 0 ? '' : score > prevBest ? '🎉 Kỷ lục cá nhân mới!' : `Kỷ lục của bạn: ${prevBest}`;

  const saveBtn = $('btn-save-image');
  saveBtn.classList.toggle('hidden', imageSource.type !== 'upload');
  saveBtn.classList.remove('saved');
  saveBtn.textContent = '⭐ Lưu ảnh vào kho để chơi lại';

  pendingWin = { size: s.size, rotate: s.rotate, timeMs: time, score };
  $('win-rank').textContent = '';
  $('win-rank').classList.remove('warn');
  if (getPlayer().name) {
    $('win-name-form').classList.add('hidden');
    sendWinScore();
  } else {
    $('win-name-form').classList.remove('hidden');
    $('win-name').value = '';
  }
  clearSave();
  $('win-overlay').classList.remove('hidden');
}

let pendingWin = null;

function countUp(el, target) {
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 900);
    el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function sendWinScore() {
  const win = pendingWin;
  if (!win) return;
  pendingWin = null; // chỉ gửi một lần cho mỗi ván
  const label = `${win.size}×${win.size}`;
  const el = $('win-rank');
  el.textContent = isOnline() ? 'Đang gửi điểm…' : '';
  const res = await submitScore(win);
  el.classList.toggle('warn', !!res.queued);
  if (res.queued) el.textContent = 'Chưa có mạng — điểm đã lưu và sẽ tự gửi sau';
  else if (res.rankSize) el.textContent = `Hạng #${res.rankSize} ở ${label} · #${res.rankAll} toàn bộ${res.online ? '' : ' (trên máy này)'}`;
  else el.textContent = 'Đã lưu điểm!';
}

$('win-name-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = cleanName($('win-name').value);
  if (!name) {
    $('win-name').focus();
    return;
  }
  setPlayerName(name);
  $('win-name').blur();
  $('win-name-form').classList.add('hidden');
  sendWinScore();
});

$('btn-save-image').addEventListener('click', async () => {
  const btn = $('btn-save-image');
  if (imageSource.type !== 'upload') return;
  try {
    const rec = await saveImage(selectedImage);
    imageSource = { type: 'saved', id: rec.id };
    btn.classList.add('saved');
    btn.textContent = '✓ Đã lưu vào "Ảnh của bạn"';
  } catch {
    toast('Không lưu được ảnh (bộ nhớ đầy?)');
  }
});

/** Rời màn thắng mà chưa nhập tên: vẫn lưu điểm trên máy, không gửi online. */
function finalizeWin() {
  if (pendingWin) submitScore({ ...pendingWin, localOnly: true });
  pendingWin = null;
}

$('btn-win-rank').addEventListener('click', () => {
  const size = view ? view.state.size : 'all';
  finalizeWin();
  $('win-overlay').classList.add('hidden');
  if (view) view.destroy();
  view = null;
  openRank(String(size));
});

// ---------- bảng xếp hạng ----------
let rankTab = 'all';
let rankRequest = 0;

function openRank(tab = 'all') {
  $('player-name').value = getPlayer().name;
  show('rank');
  loadRank(tab);
}

async function loadRank(tab) {
  rankTab = tab;
  document.querySelectorAll('#rank-tabs button').forEach((b) => b.classList.toggle('selected', b.dataset.tab === tab));
  const req = ++rankRequest;
  const list = $('rank-list');
  const status = $('rank-status');
  list.innerHTML = '';
  status.textContent = 'Đang tải…';
  const scope = tab === 'mine' ? 'mine' : 'online';
  const size = tab === 'all' || tab === 'mine' ? null : Number(tab);
  let rows;
  let note = '';
  try {
    rows = await fetchTop(size, scope);
    if (scope === 'online' && !isOnline()) note = 'Đang hiển thị điểm trên máy này (chưa kết nối bảng xếp hạng online).';
  } catch {
    rows = await fetchTop(size, 'mine');
    note = 'Không tải được bảng xếp hạng online — kiểm tra kết nối mạng. Đang hiện điểm của bạn.';
  }
  if (req !== rankRequest) return; // người dùng đã chuyển tab khác
  status.textContent = [note, rows.length ? '' : 'Chưa có điểm nào — hãy là người đầu tiên!'].filter(Boolean).join(' ');
  const me = getPlayer().id;
  rows.forEach((e, i) => {
    const li = document.createElement('li');
    li.className = 'rank-row' + (e.pid === me ? ' me' : '');
    const pos = document.createElement('span');
    pos.className = 'pos' + (i < 3 ? ' medal' : '');
    pos.textContent = i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1);
    const who = document.createElement('div');
    who.className = 'who';
    const name = document.createElement('b');
    name.textContent = e.name;
    const info = document.createElement('small');
    info.textContent = `${e.size}×${e.size}${e.rotate ? ' · có xoay' : ''} · ${formatTime(e.timeMs)}`;
    who.append(name, info);
    const pts = document.createElement('span');
    pts.className = 'pts';
    pts.textContent = e.score;
    li.append(pos, who, pts);
    list.appendChild(li);
  });
}

$('btn-rank').addEventListener('click', () => openRank('all'));
$('rank-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) loadRank(b.dataset.tab);
});
$('player-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = cleanName($('player-name').value);
  if (!name) return toast('Hãy nhập tên của bạn');
  setPlayerName(name);
  $('player-name').value = name;
  $('player-name').blur();
  toast('Đã lưu tên — áp dụng cho các ván tiếp theo');
});

$('btn-again').addEventListener('click', () => {
  finalizeWin();
  $('win-overlay').classList.add('hidden');
  const s = view.state;
  startGame(createGame(s.size, s.rotate), selectedImage);
});

$('btn-other').addEventListener('click', () => {
  finalizeWin();
  $('win-overlay').classList.add('hidden');
  if (view) view.destroy();
  view = null;
  show('home');
});

$('hint-overlay').addEventListener('click', () => $('hint-overlay').classList.add('hidden'));

// ---------- nhạc nền ----------
function saveMusicPrefs() {
  prefs.music = { on: music.on, volume: music.volume, source: music.source };
  saveJSON(PREF_KEY, prefs);
  syncMusicUI();
}

function syncMusicUI() {
  document.querySelectorAll('.music-btn').forEach((b) => {
    b.textContent = music.on ? '🔊' : '🔇';
    b.classList.toggle('off', !music.on);
  });
  $('music-on').checked = music.on;
  $('music-volume').value = music.volume;
  document.querySelectorAll('[data-source]').forEach((c) => c.classList.toggle('selected', c.dataset.source === music.source));
  $('music-name').textContent = music.customName || 'Chưa chọn bài';
}

document.querySelectorAll('.music-btn').forEach((b) =>
  b.addEventListener('click', () => {
    syncMusicUI();
    $('music-overlay').classList.remove('hidden');
  })
);
$('music-close').addEventListener('click', () => $('music-overlay').classList.add('hidden'));
$('music-overlay').addEventListener('click', (e) => {
  if (e.target.id === 'music-overlay') $('music-overlay').classList.add('hidden');
});
$('music-on').addEventListener('change', (e) => {
  music.setOn(e.target.checked);
  saveMusicPrefs();
});
$('music-volume').addEventListener('input', (e) => {
  music.setVolume(Number(e.target.value));
  saveMusicPrefs();
});
document.querySelectorAll('[data-source]').forEach((c) =>
  c.addEventListener('click', () => {
    if (c.dataset.source === 'custom' && !music.hasCustom) {
      $('music-file').click();
      return;
    }
    music.setSource(c.dataset.source);
    saveMusicPrefs();
  })
);
$('music-file').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  await music.setCustomFile(file);
  music.on = true;
  music.setSource('custom');
  saveMusicPrefs();
  toast(`Đang phát: ${file.name}`);
});

// Trình duyệt chỉ cho phát âm thanh sau lần chạm đầu tiên
document.addEventListener('pointerdown', () => music.unlock(), true);

document.querySelectorAll('[data-nav]').forEach((b) =>
  b.addEventListener('click', () => show(b.dataset.nav))
);

// Tạm dừng đồng hồ khi app bị ẩn
document.addEventListener('visibilitychange', () => {
  document.hidden ? music.pause() : music.resume();
  if (!view || view.state.solved) return;
  if (document.hidden) {
    view.pause();
    persist();
  } else view.resume();
});

// ---------- nút Back Android (Capacitor) ----------
async function setupNative() {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { App } = await import('@capacitor/app');
    App.addListener('backButton', async () => {
      if (!$('music-overlay').classList.contains('hidden')) {
        $('music-overlay').classList.add('hidden');
      } else if (!$('hint-overlay').classList.contains('hidden')) {
        $('hint-overlay').classList.add('hidden');
      } else if (!$('confirm-overlay').classList.contains('hidden')) {
        $('confirm-no').click();
      } else if (!$('win-overlay').classList.contains('hidden')) {
        $('btn-other').click();
      } else if (currentScreen === 'game') {
        leaveGame();
      } else if (currentScreen === 'setup' || currentScreen === 'rank' || currentScreen === 'crop') {
        show('home');
      } else {
        App.exitApp();
      }
    });
  } catch {
    // chạy trên web: bỏ qua
  }
}

buildSamples();
refreshContinue();
renderMyImages();
setupNative();
syncMusicUI();
music.load().then(() => {
  if (music.source === 'custom' && !music.hasCustom) music.source = 'default';
  syncMusicUI();
});
window.__music = music;
flushPending().catch(() => {}); // gửi các điểm còn chờ từ lần mất mạng trước
window.addEventListener('online', () => flushPending().catch(() => {}));
