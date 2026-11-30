'use strict';
/* EMBERFALL sound: every effect is synthesised with WebAudio — oscillators
   and filtered noise, no audio files. AudioContext starts on the first user
   gesture, as browsers require, and M toggles mute. */

function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    crackleT: 0,

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
    },

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.32;
    },

    // One short oscillator note with a pitch slide and a fade.
    tone(freqA, freqB, dur, type, vol, when) {
      if (!this.ctx || this.muted) return;
      const t0 = this.ctx.currentTime + (when || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freqA, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t0 + dur);
      g.gain.setValueAtTime(vol || 0.5, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    },

    // A burst of filtered noise: thuds, chops, crunches.
    noise(dur, filterFreq, vol, when) {
      if (!this.ctx || this.muted) return;
      const t0 = this.ctx.currentTime + (when || 0);
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol || 0.5, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t0);
    },

    chop() { this.noise(0.09, 900, 0.7); this.tone(140, 70, 0.1, 'triangle', 0.5); },
    stone() { this.noise(0.06, 2400, 0.5); this.tone(620, 300, 0.07, 'square', 0.22); },
    pickup() { this.tone(660, 990, 0.09, 'sine', 0.4); },
    swing() { this.noise(0.12, 1400, 0.25); },
    craft() {
      this.tone(520, 520, 0.07, 'square', 0.3);
      this.tone(660, 660, 0.07, 'square', 0.3, 0.09);
      this.tone(780, 780, 0.12, 'square', 0.3, 0.18);
    },
    eat() { this.noise(0.08, 700, 0.5); this.noise(0.08, 700, 0.45, 0.12); },
    hurt() { this.tone(220, 90, 0.25, 'sawtooth', 0.5); this.noise(0.15, 500, 0.4); },
    growl() {
      this.tone(70, 55, 0.7, 'sawtooth', 0.32);
      this.tone(93, 70, 0.7, 'sawtooth', 0.2, 0.05);
    },
    wolfDie() { this.tone(520, 130, 0.4, 'sawtooth', 0.4); this.noise(0.2, 800, 0.3); },
    refuel() { this.noise(0.25, 500, 0.35); this.tone(300, 520, 0.2, 'sine', 0.3); },
    win() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((n, i) => this.tone(n, n, 0.28, 'triangle', 0.45, i * 0.16));
    },
    lose() {
      const notes = [392, 330, 262, 196];
      notes.forEach((n, i) => this.tone(n, n * 0.94, 0.4, 'triangle', 0.4, i * 0.2));
    },

    // Called every frame: a lit fire crackles with random tiny pops.
    update(dt, fireLit) {
      if (!this.ctx || this.muted || !fireLit) return;
      this.crackleT -= dt;
      if (this.crackleT <= 0) {
        this.crackleT = 0.12 + Math.random() * 0.5;
        this.noise(0.04, 1800 + Math.random() * 1200, 0.12 + Math.random() * 0.12);
      }
    },
  };
  return audio;
}
