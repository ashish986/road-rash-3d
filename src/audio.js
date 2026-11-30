// Synthesized 1990s Retro Road Rash Web Audio engine:
// RPM-scaled motorcycle engine, combat swing & impact hits, oncoming horns, police siren, and crashes.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;

    this.engineOsc = null;
    this.engineSub = null;
    this.engineFilter = null;
    this.engineGain = null;

    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenPhase = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Engine voice
    this.engineOsc = this.ctx.createOscillator();
    this.engineSub = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();

    this.engineOsc.type = 'sawtooth';
    this.engineSub.type = 'square';
    this.engineOsc.frequency.value = 55;
    this.engineSub.frequency.value = 27.5;

    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 3.2;

    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineOsc.start();
    this.engineSub.start();

    // Police siren voice
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenGain = this.ctx.createGain();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 680;
    this.sirenGain.gain.value = 0.0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);
    this.sirenOsc.start();

    this.started = true;
  }

  setMuted(mute) {
    this.muted = mute;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (mute) {
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.04);
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  // rpmRatio in [0..1] (0 = idle ~1.2k RPM, 1 = redline 12k RPM)
  updateEngine(rpmRatio, throttling, running) {
    if (!this.started || !this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (!running || this.muted) {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.06);
      return;
    }
    const clamped = Math.max(0, Math.min(1, rpmRatio));
    const freq = 46 + clamped * 165;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.04);
    this.engineSub.frequency.setTargetAtTime(freq * 0.5, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(240 + clamped * 920 + (throttling ? 180 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(throttling ? 0.075 : 0.042, now, 0.05);
  }

  updateSiren(active, dt, running) {
    if (!this.started || !this.ctx || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (!active || !running || this.muted) {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.06);
      return;
    }
    this.sirenPhase += dt * 4.2;
    const sweep = 620 + Math.sin(this.sirenPhase) * 260;
    this.sirenOsc.frequency.setTargetAtTime(sweep, now, 0.03);
    this.sirenGain.gain.setTargetAtTime(0.045, now, 0.05);
  }

  playTone(freqStart, freqEnd, duration, type = 'sine', vol = 0.14) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playNoiseBurst(duration, cutoff = 900, vol = 0.2) {
    if (this.muted || !this.ctx) return;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  playSwing(weapon = false) {
    this.playTone(weapon ? 340 : 280, weapon ? 110 : 120, 0.14, 'triangle', 0.11);
  }

  playHit(weapon = false) {
    this.playNoiseBurst(weapon ? 0.16 : 0.11, weapon ? 1600 : 1100, weapon ? 0.28 : 0.22);
    this.playTone(weapon ? 210 : 150, 48, weapon ? 0.18 : 0.13, 'square', weapon ? 0.22 : 0.18);
  }

  playHorn() {
    if (this.muted || !this.ctx) return;
    this.playTone(340, 325, 0.22, 'sawtooth', 0.08);
    this.playTone(428, 412, 0.22, 'sawtooth', 0.07);
  }

  playCrash() {
    this.playNoiseBurst(0.48, 1200, 0.34);
    this.playTone(145, 28, 0.45, 'sawtooth', 0.26);
  }

  playFinish() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.01, 0.18, 'square', 0.12), idx * 110);
    });
  }
}
