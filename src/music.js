// Nhạc nền: nhạc mặc định tự soạn bằng Web Audio (hộp nhạc + hợp âm nền), hoặc file nhạc người dùng chọn.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Vòng hợp âm: Cmaj7 – Am7 – Fmaj7 – G6, mỗi hợp âm 8 phách
const CHORDS = [
  { root: 48, notes: [60, 64, 67, 71] },
  { root: 45, notes: [57, 60, 64, 67] },
  { root: 41, notes: [57, 60, 65, 69] },
  { root: 43, notes: [55, 59, 62, 64] },
];
// Âm giai ngũ cung Đô (cao) cho giai điệu hộp nhạc
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88, 91];
const BEAT = 60 / 64; // giây mỗi phách (64 bpm)

// ---------- lưu file nhạc của người dùng (IndexedDB) ----------
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('ghephinh', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbPut(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function dbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('files').objectStore('files').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class Music {
  constructor({ on = true, volume = 0.6, source = 'default' } = {}) {
    this.on = on;
    this.volume = volume;
    this.source = source;
    this.ctx = null;
    this.timer = null;
    this.playing = false;
    this.audio = null;
    this.customName = null;
    this.melodyIdx = 3;
  }

  /** Nạp bài nhạc riêng đã lưu (nếu có). */
  async load() {
    try {
      const saved = await dbGet('music');
      if (saved && saved.blob) this.useBlob(saved.blob, saved.name);
    } catch {
      /* trình duyệt không hỗ trợ IndexedDB: bỏ qua */
    }
  }

  useBlob(blob, name) {
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
    }
    if (this.audio.src) URL.revokeObjectURL(this.audio.src);
    this.audio.src = URL.createObjectURL(blob);
    this.audio.volume = this.volume;
    this.customName = name;
  }

  async setCustomFile(file) {
    this.useBlob(file, file.name);
    try {
      await dbPut('music', { blob: file, name: file.name });
    } catch {
      /* không lưu được thì vẫn phát trong phiên này */
    }
  }

  get hasCustom() {
    return !!this.customName;
  }

  // ---------- điều khiển ----------
  /** Gọi trong một thao tác chạm của người dùng (trình duyệt chỉ cho phát âm thanh sau khi chạm). */
  unlock() {
    if (this.on && !this.playing) this.play();
  }

  setOn(on) {
    this.on = on;
    on ? this.play() : this.stop();
  }

  setVolume(v) {
    this.volume = v;
    if (this.audio) this.audio.volume = v;
    if (this.ctx && this.playing && this.source === 'default') this.fadeTo(v * 0.55, 0.15);
  }

  setSource(source) {
    const was = this.playing;
    this.stop(true);
    this.source = source;
    if (was || this.on) this.play();
  }

  play() {
    if (!this.on) return;
    this.playing = true;
    if (this.source === 'custom' && this.audio) {
      this.stopGenerated(true);
      this.audio.volume = this.volume;
      this.audio.play().catch(() => {
        this.playing = false;
      });
      return;
    }
    if (this.audio) this.audio.pause();
    this.startGenerated();
  }

  stop(immediate = false) {
    this.playing = false;
    if (this.audio) this.audio.pause();
    this.stopGenerated(immediate);
  }

  /** Tạm dừng khi app bị ẩn, phát lại khi quay lại. */
  pause() {
    if (!this.playing) return;
    this.stop(true);
    this.resumeOnShow = true;
  }

  resume() {
    if (this.resumeOnShow) {
      this.resumeOnShow = false;
      this.play();
    }
  }

  // ---------- nhạc mặc định (Web Audio) ----------
  setupGraph() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 5200;
    this.master.connect(tone).connect(ctx.destination);

    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    // tiếng vang (delay có hồi tiếp, lọc bớt âm cao)
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    const delay = ctx.createDelay(2);
    delay.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2200;
    this.wet.connect(delay);
    delay.connect(damp).connect(fb).connect(delay);
    damp.connect(this.master);
    return true;
  }

  fadeTo(value, time) {
    const g = this.master.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(value, now + time);
  }

  startGenerated() {
    if (!this.ctx && !this.setupGraph()) return;
    clearTimeout(this.suspendTimer);
    this.ctx.resume();
    this.fadeTo(this.volume * 0.55, 1.5);
    if (this.timer) return;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  stopGenerated(immediate) {
    if (!this.ctx) return;
    clearInterval(this.timer);
    this.timer = null;
    this.fadeTo(0, immediate ? 0.05 : 0.6);
    clearTimeout(this.suspendTimer);
    this.suspendTimer = setTimeout(() => this.ctx.suspend(), immediate ? 100 : 700);
  }

  schedule() {
    while (this.next < this.ctx.currentTime + 1.2) {
      this.beat(this.step, this.next);
      this.next += BEAT;
      this.step++;
    }
  }

  beat(step, t) {
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    const pos = step % 8;
    if (pos === 0) {
      this.pad(chord.notes, t, BEAT * 8);
      this.bass(chord.root, t, BEAT * 8);
    }
    // giai điệu: đi bộ ngẫu nhiên trên âm giai, đôi khi nghỉ hoặc thêm nốt móc
    if (pos === 0 || Math.random() < 0.55) {
      this.melodyIdx = Math.max(0, Math.min(SCALE.length - 1, this.melodyIdx + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
      this.pluck(midi(SCALE[this.melodyIdx]), t, pos === 0 ? 0.16 : 0.11);
      if (Math.random() < 0.22) {
        const j = Math.max(0, Math.min(SCALE.length - 1, this.melodyIdx + (Math.random() < 0.5 ? 1 : -1)));
        this.pluck(midi(SCALE[j]), t + BEAT / 2, 0.08);
      }
    }
  }

  /** Nốt hộp nhạc: sóng sine + bồi âm, tắt dần. */
  pluck(freq, t, vel) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    g.connect(this.dry);
    g.connect(this.wet);
    for (const [mult, amp] of [[1, 1], [2, 0.18], [3.01, 0.06]]) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 2.5);
    }
  }

  /** Hợp âm nền mềm: lên chậm, xuống chậm. */
  pad(notes, t, dur) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 850;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 1.8);
    g.gain.setValueAtTime(0.035, t + dur - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.6);
    filter.connect(g);
    g.connect(this.dry);
    const w = ctx.createGain();
    w.gain.value = 0.3;
    g.connect(w).connect(this.wet);
    for (const n of notes) {
      for (const detune of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = midi(n);
        o.detune.value = detune;
        o.connect(filter);
        o.start(t);
        o.stop(t + dur + 1.7);
      }
    }
  }

  bass(note, t, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = midi(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    o.connect(g).connect(this.dry);
    o.start(t);
    o.stop(t + dur + 0.6);
  }
}
