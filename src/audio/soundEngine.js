// Multi-Theme Web Audio Engine (Mahjong / Marimba / Bubble / Mute)

// Minimal 0.05s silent PCM WAV data URI to switch iOS Safari AVAudioSession to media playback channel
const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.crispNoiseBuf = null;
    this.mediaChannelUnlocked = false;
    this.silentAudioEl = null;
    this.mode = 'mahjong';
    this.haptics = true;
    this.marimbaScale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
    this.dropScale = [392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
    this.mahjongPitches = [1380, 1460, 1550, 1650, 1760, 1880, 2000, 2120, 2240];
  }

  unlockMediaChannel() {
    if (this.mediaChannelUnlocked) return;
    // iOS 17+ Safari: switch audio session from ambient (obeys silent switch) to playback (media volume)
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (_) {}

    // Fallback for iOS < 17: play a tiny silent <audio> element on user gesture to activate media channel
    try {
      if (!this.silentAudioEl) {
        const audio = document.createElement('audio');
        audio.src = SILENT_WAV_DATA_URI;
        audio.setAttribute('playsinline', '');
        audio.setAttribute('webkit-playsinline', '');
        audio.preload = 'auto';
        this.silentAudioEl = audio;
      }
      const p = this.silentAudioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.mediaChannelUnlocked = true;
        }).catch(() => {});
      } else {
        this.mediaChannelUnlocked = true;
      }
    } catch (_) {}
  }

  ensure() {
    if (this.mode === 'mute') return null;
    this.unlockMediaChannel();
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      lp.Q.value = 0.6;

      const masterGain = this.ctx.createGain();
      masterGain.gain.value = 0.88;

      lp.connect(masterGain);
      masterGain.connect(this.ctx.destination);
      this.master = lp;

      const len = Math.floor(this.ctx.sampleRate * 0.16);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
      }

      const cLen = Math.floor(this.ctx.sampleRate * 0.045);
      this.crispNoiseBuf = this.ctx.createBuffer(1, cLen, this.ctx.sampleRate);
      const cData = this.crispNoiseBuf.getChannelData(0);
      for (let i = 0; i < cLen; i++) {
        cData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (cLen * 0.16));
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playNoise(buf, freq, q, duration, volume, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || !buf) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  playSine(freq, endFreq, duration, volume, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + Math.min(duration, 0.065));
    }
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  playMahjongClack(pitchHz = 1650, intensity = 1, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.playNoise(this.crispNoiseBuf, pitchHz * 1.45, 3.8, 0.022, 0.24 * intensity, delay);
    this.playNoise(this.crispNoiseBuf, pitchHz * 2.15, 4.5, 0.015, 0.14 * intensity, delay);
    this.playSine(pitchHz, pitchHz * 0.92, 0.036, 0.12 * intensity, delay);
    this.playSine(420, 260, 0.032, 0.08 * intensity, delay);
  }

  playMarimbaNote(freq, duration = 0.21, volume = 0.11, delay = 0) {
    this.playSine(freq, freq, duration, volume, delay);
    this.playSine(freq * 2, freq * 2, Math.min(0.055, duration * 0.35), volume * 0.18, delay);
  }

  playBubbleDrop(freq, duration = 0.15, volume = 0.1, delay = 0) {
    this.playSine(freq * 0.72, freq * 1.18, duration, volume, delay);
  }

  pickup() {
    if (this.mode === 'mute') return;
    if (this.mode === 'mahjong') {
      this.playMahjongClack(1820, 0.55);
    } else if (this.mode === 'bubble') {
      this.playBubbleDrop(420, 0.09, 0.085);
    } else {
      this.playNoise(this.noiseBuf, 850, 2.2, 0.022, 0.055);
      this.playSine(210, 300, 0.06, 0.055);
    }
  }

  place() {
    if (this.mode === 'mute') return;
    if (this.mode === 'mahjong') {
      this.playMahjongClack(1520, 1.05, 0);
      this.playSine(165, 88, 0.055, 0.16, 0);
      this.playNoise(this.crispNoiseBuf, 980, 1.8, 0.025, 0.12, 0.008);
    } else if (this.mode === 'bubble') {
      this.playBubbleDrop(330, 0.11, 0.1);
    } else {
      this.playNoise(this.noiseBuf, 1050, 2.6, 0.018, 0.05);
      this.playSine(170, 98, 0.075, 0.11);
    }
    this.vibrate(8);
  }

  mergeTick(step) {
    if (this.mode === 'mute') return;
    const s = Math.max(0, step);
    if (this.mode === 'mahjong') {
      const p = this.mahjongPitches[Math.min(this.mahjongPitches.length - 1, s)];
      this.playMahjongClack(p, 0.82);
      const mFreq = this.marimbaScale[Math.min(this.marimbaScale.length - 1, s)];
      this.playSine(mFreq * 1.5, mFreq * 1.5, 0.075, 0.032);
    } else if (this.mode === 'bubble') {
      const f = this.dropScale[s % this.dropScale.length];
      this.playBubbleDrop(f * 0.9, 0.12, 0.09);
    } else {
      const f = this.marimbaScale[Math.min(this.marimbaScale.length - 1, s)];
      this.playNoise(this.noiseBuf, 1400, 3.0, 0.012, 0.022);
      this.playMarimbaNote(f, 0.21, 0.1);
    }
  }

  clearPop(step) {
    if (this.mode === 'mute') return;
    if (this.mode === 'mahjong') {
      const p = 1750 + (step % 7) * 110;
      this.playMahjongClack(p, 0.72);
      const f = this.dropScale[step % this.dropScale.length];
      this.playSine(f * 1.2, f * 1.2, 0.11, 0.055);
    } else if (this.mode === 'bubble') {
      const f = this.dropScale[step % this.dropScale.length];
      this.playBubbleDrop(f * 1.1, 0.16, 0.1);
    } else {
      const f = this.dropScale[step % this.dropScale.length];
      this.playBubbleDrop(f, 0.16, 0.09);
    }
    if (step === 0) this.vibrate(14);
  }

  unlock() {
    if (this.mode === 'mute') return;
    if (this.mode === 'mahjong') {
      [0, 0.06, 0.12].forEach((d, i) => this.playMahjongClack(1600 + i * 240, 0.9, d));
      [523.25, 659.25, 783.99].forEach((f, i) => this.playMarimbaNote(f, 0.28, 0.08, i * 0.065));
    } else if (this.mode === 'bubble') {
      [440, 523.25, 659.25, 783.99].forEach((f, i) => this.playBubbleDrop(f, 0.18, 0.095, i * 0.06));
    } else {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.playMarimbaNote(f * 0.75, 0.34, 0.09, i * 0.065));
    }
    this.vibrate([12, 28, 16]);
  }

  smash() {
    if (this.mode === 'mute') return;
    if (this.mode === 'mahjong') {
      this.playSine(140, 48, 0.15, 0.18);
      this.playMahjongClack(1450, 1.1, 0);
      this.playMahjongClack(1780, 0.65, 0.045);
      this.playMahjongClack(2050, 0.45, 0.09);
    } else {
      this.playNoise(this.noiseBuf, 480, 1.0, 0.12, 0.1);
      this.playSine(135, 46, 0.16, 0.16);
    }
    this.vibrate(22);
  }

  win() {
    if (this.mode === 'mute') return;
    if (this.mode === 'mahjong') {
      [0, 0.055, 0.11, 0.17].forEach((d, i) => this.playMahjongClack(1550 + i * 190, 0.85, d));
      [392.00, 523.25, 659.25, 783.99].forEach((f, i) => this.playMarimbaNote(f, 0.38, 0.095, 0.06 + i * 0.08));
    } else if (this.mode === 'bubble') {
      [392, 440, 523.25, 659.25, 783.99].forEach((f, i) => this.playBubbleDrop(f, 0.24, 0.1, i * 0.075));
    } else {
      [392.00, 440.00, 523.25, 659.25, 783.99].forEach((f, i) => this.playMarimbaNote(f, 0.42, 0.1, i * 0.085));
    }
    this.vibrate([18, 36, 24]);
  }

  fail() {
    if (this.mode === 'mute') return;
    this.playMarimbaNote(329.63, 0.26, 0.08, 0);
    this.playMarimbaNote(261.63, 0.34, 0.08, 0.16);
  }

  previewMode() {
    if (this.mode === 'mute') return;
    this.mergeTick(0);
    setTimeout(() => this.mergeTick(2), 95);
    setTimeout(() => this.mergeTick(4), 190);
  }

  vibrate(pattern) {
    if (!this.haptics || this.mode === 'mute') return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }
}
