// Procedural Web Audio API sound engine for Int-Ball2: Alien Pyramid Breach

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.scanOsc = null;
    this.scanGain = null;
    this.ambientGain = null;
    this.propOsc = null;
    this.propGain = null;
    this.hissGain = null;
    this.started = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started && this.ctx) {
      this.started = true;
      this._initAmbient();
      this._initScanTone();
      this._initPropellerHum();
      this._initVacuumHiss();
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(m ? 0 : 0.035, this.ctx.currentTime, 0.08);
    }
    if (this.scanGain && this.ctx && m) {
      this.scanGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
    if (this.propGain && this.ctx && m) {
      this.propGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
    if (this.hissGain && this.ctx && m) {
      this.hissGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
  }

  _initVacuumHiss() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1350;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.hissGain = gain;
  }

  updateVacuumHiss(suction01 = 0) {
    if (!this.ctx || !this.hissGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || suction01 <= 0.02) {
      this.hissGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const clamped = Math.max(0, Math.min(1, suction01));
    this.hissGain.gain.setTargetAtTime(clamped * 0.085, now, 0.08);
  }

  _initPropellerHum() {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 118;
    filter.type = 'bandpass';
    filter.frequency.value = 240;
    filter.Q.value = 2.2;
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    this.propOsc = osc;
    this.propGain = gain;
  }

  updatePropellerHum(thrust01 = 0) {
    if (!this.ctx || !this.propGain || !this.propOsc) return;
    const now = this.ctx.currentTime;
    if (this.muted) {
      this.propGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const clamped = Math.max(0, Math.min(1, thrust01));
    this.propOsc.frequency.setTargetAtTime(112 + clamped * 95, now, 0.09);
    this.propGain.gain.setTargetAtTime(0.008 + clamped * 0.045, now, 0.09);
  }

  _initAmbient() {
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 54;
    osc2.type = 'triangle';
    osc2.frequency.value = 81;
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    gain.gain.value = this.muted ? 0 : 0.035;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc2.start();
    this.ambientGain = gain;
  }

  _initScanTone() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 620;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    this.scanOsc = osc;
    this.scanGain = gain;
  }

  updateScanHum(active, progress01 = 0) {
    if (!this.ctx || !this.scanGain || !this.scanOsc) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.scanGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }
    this.scanOsc.frequency.setTargetAtTime(520 + progress01 * 560, now, 0.05);
    this.scanGain.gain.setTargetAtTime(0.065, now, 0.04);
  }

  playWarning() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now + i * 0.16);
      osc.frequency.exponentialRampToValueAtTime(140, now + i * 0.16 + 0.13);
      g.gain.setValueAtTime(0.001, now + i * 0.16);
      g.gain.linearRampToValueAtTime(0.075, now + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.14);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.15);
    }
  }

  playBreach() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Metallic noise burst
    const len = Math.floor(this.ctx.sampleRate * 0.35);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.34);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    noise.start(now);

    // Alien pyramid resonant sub-thrum
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.45);
    sg.gain.setValueAtTime(0.14, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(sg);
    sg.connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.46);
  }

  playTargetScanned() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 880, 1318.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      g.gain.setValueAtTime(0.001, now + idx * 0.065);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.065 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.22);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.24);
    });
  }

  playBump() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playDeath() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.updateScanHum(false, 0);
    // Sharp metallic pierce + descending powerdown
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.75);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  playVictory() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.updateScanHum(false, 0);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      g.gain.setValueAtTime(0.001, now + idx * 0.11);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.45);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.46);
    });
  }
}

export const sound = new SoundEngine();
