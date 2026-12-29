// Procedural Web Audio sound engine: pebble-ice rumble, rhythmic broom sweep, granite clack & end chimes.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
    this.slideNode = null;
    this.slideGain = null;
    this.lastSweepAt = 0;
  }

  /** Unlock Web Audio context on first user gesture. */
  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.#createIceNoiseBuffer(this.ctx);
      this.#setupSlideLoop();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /** Toggle audio mute cleanly. */
  setEnabled(flag) {
    this.enabled = flag;
    if (!flag && this.slideGain && this.ctx) {
      this.slideGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  #createIceNoiseBuffer(ctx) {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.035 * white) / 1.035;
      data[i] = brown * 3.1;
    }
    return buffer;
  }

  #setupSlideLoop() {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 310;
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.slideNode = { src, filter };
    this.slideGain = gain;
  }

  /** Modulate pebble-ice stone glide rumble based on current active velocity. */
  updateStoneSlide(speed) {
    if (!this.ctx || !this.slideGain || !this.enabled) return;
    const target = speed > 0.05 ? Math.min(0.19, speed * 0.035) : 0;
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    if (this.slideNode) {
      this.slideNode.filter.frequency.setTargetAtTime(200 + speed * 85, this.ctx.currentTime, 0.07);
    }
  }

  /** Play crisp delivery release thump from the hack. */
  playRelease() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.11);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Play rhythmic high-frequency curling brush bristle scrub. */
  playSweepStroke() {
    if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastSweepAt < 0.115) return;
    this.lastSweepAt = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1550;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.022);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.7, 0.115);
  }

  /** Play authentic dual-harmonic Ailsa Craig granite stone clack on impact. */
  playGraniteCollision(intensity = 0.65) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.09, Math.min(0.58, intensity * 0.54));

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(940 + intensity * 360, now);
    body.frequency.exponentialRampToValueAtTime(240, now + 0.068);

    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1920 + intensity * 480, now);
    ring.frequency.exponentialRampToValueAtTime(780, now + 0.05);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.088);

    body.connect(g);
    ring.connect(g);
    g.connect(this.ctx.destination);
    body.start(now);
    ring.start(now);
    body.stop(now + 0.092);
    ring.stop(now + 0.06);
  }

  /** Play warm brass-inspired triad chime when an end finishes. */
  playEndFanfare(pointsScored) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = pointsScored > 0 ? [440, 554.37, 659.25, 880] : [392, 349.23];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const t = now + idx * 0.085;
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}
