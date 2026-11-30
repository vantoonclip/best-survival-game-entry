// Synthesized sound, no audio files: every effect is a small WebAudio patch built when it
// plays, so the game ships no samples and works offline. Created on the first user gesture
// (browsers block audio before one); M toggles mute.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let crackleTimer = 0;

  function ensure() {
    if (ctx !== null) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ac.createGain();
    amp.gain.value = gain;
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ac.destination);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    chop() {
      noise(0.08, 0.25, 900);
      tone(140, 0.09, 'sine', 0.3, 70);
    },
    stone() {
      noise(0.05, 0.2, 2400);
      tone(520, 0.06, 'triangle', 0.18, 300);
    },
    pickup() {
      tone(660, 0.08, 'sine', 0.2);
      setTimeout(() => tone(880, 0.1, 'sine', 0.2), 70);
    },
    eat() {
      noise(0.07, 0.2, 500);
      setTimeout(() => noise(0.07, 0.18, 420), 110);
    },
    craft() {
      tone(220, 0.07, 'square', 0.12, 180);
      setTimeout(() => tone(330, 0.09, 'square', 0.12, 260), 90);
      setTimeout(() => tone(440, 0.12, 'square', 0.12), 180);
    },
    growl() {
      tone(90, 0.5, 'sawtooth', 0.14, 55);
      tone(65, 0.5, 'sawtooth', 0.1, 45);
    },
    hurt() {
      tone(110, 0.25, 'sine', 0.35, 50);
      noise(0.12, 0.2, 500);
    },
    wolfDie() {
      tone(320, 0.2, 'sawtooth', 0.12, 90);
    },
    denied() {
      tone(180, 0.12, 'square', 0.1, 140);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.22), i * 140));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.2), i * 170));
    },
    /** A soft crackle while a lit fire is on screen; call once a frame with dt. */
    crackle(dt, near) {
      if (muted || !near) return;
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        crackleTimer = 0.12 + Math.random() * 0.3;
        noise(0.03, 0.06, 1800);
      }
    },
  };
}
