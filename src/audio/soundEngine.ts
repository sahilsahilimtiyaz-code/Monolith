import type { SoundMix } from '../types/monolith';
import { isAnySoundActive } from '../utils/focusMath';

export type UiSoundKind = 'tap' | 'toggle' | 'complete' | 'breach';

export class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private brownGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private gammaGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private tickGain: GainNode | null = null;

  private activeSources: Array<{ stop: () => void; disconnect: () => void }> = [];
  private dropletBuffers: AudioBuffer[] = [];
  private dropletTimer: number | null = null;
  private tickTimer: number | null = null;
  private isDisposed = false;
  private isPlayingAmbient = false;

  private currentMix: SoundMix = {
    brownNoise: 0,
    rainOnGlass: 0,
    gamma40Hz: 0,
    darkDrone: 0,
    mechanicalTick: 0,
  };

  private ensureContext(): AudioContext | null {
    if (this.isDisposed || typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.92;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;

    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.compressor = compressor;
    this.masterGain = masterGain;
    this.analyser = analyser;

    this.setupChannels(ctx, compressor);

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds = 6): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.4;
      }
      const fade = Math.min(2400, Math.floor(length / 10));
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = data[i] * t + data[length - fade + i] * (1 - t);
      }
    }
    return buffer;
  }

  /**
   * Generates a long, stereo-decorrelated warm pink-noise rainfall buffer
   * with a seamless crossfade loop boundary so rainfall never clicks.
   */
  private createRainCurtainBuffer(ctx: AudioContext, seconds = 8): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
        b6 = white * 0.115926;
        data[i] = pink;
      }
      // Smooth equal-power-style loop crossfade
      const fade = Math.min(3200, Math.floor(length / 10));
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = data[i] * t + data[length - fade + i] * (1 - t);
      }
    }
    return buffer;
  }

  /**
   * Pre-synthesizes a bank of 8 distinct physical raindrop micro-transients:
   * crisp damped noise impacts (glass tap / wet leaf / pavement patter)
   * blended delicately with subtle upward-pitch water cavity micro-bubbles.
   */
  private createDropletImpulseBank(ctx: AudioContext): AudioBuffer[] {
    const bank: AudioBuffer[] = [];
    const sr = ctx.sampleRate;
    const durSamples = Math.floor(sr * 0.065);

    const profiles = [
      { noiseFreq: 950, q: 2.8, decay: 95, bubbleFreq: 680, bubbleMix: 0.16 },
      { noiseFreq: 1450, q: 3.4, decay: 130, bubbleFreq: 920, bubbleMix: 0.22 },
      { noiseFreq: 2100, q: 4.0, decay: 165, bubbleFreq: 1240, bubbleMix: 0.14 },
      { noiseFreq: 2950, q: 3.1, decay: 210, bubbleFreq: 0, bubbleMix: 0 },
      { noiseFreq: 3700, q: 2.6, decay: 240, bubbleFreq: 0, bubbleMix: 0 },
      { noiseFreq: 640, q: 2.1, decay: 75, bubbleFreq: 520, bubbleMix: 0.18 },
      { noiseFreq: 1750, q: 3.6, decay: 145, bubbleFreq: 1080, bubbleMix: 0.25 },
      { noiseFreq: 2500, q: 2.4, decay: 185, bubbleFreq: 0, bubbleMix: 0 },
    ];

    for (const p of profiles) {
      const buf = ctx.createBuffer(1, durSamples, sr);
      const data = buf.getChannelData(0);

      // Resonant 2-pole bandpass filter state applied offline to crisp white impulse
      const w0 = (2 * Math.PI * p.noiseFreq) / sr;
      const alpha = Math.sin(w0) / (2 * p.q);
      const cosW0 = Math.cos(w0);
      const b0 = alpha;
      const b1 = 0;
      const b2 = -alpha;
      const a0 = 1 + alpha;
      const a1 = -2 * cosW0;
      const a2 = 1 - alpha;

      let x1 = 0;
      let x2 = 0;
      let y1 = 0;
      let y2 = 0;
      let bubblePhase = 0;

      for (let i = 0; i < durSamples; i++) {
        const t = i / sr;
        // Ultra-short physical impact excitation envelope
        const excEnv = Math.exp(-t * p.decay) * Math.min(1, t / 0.0012);
        const x0 = (Math.random() * 2 - 1) * excEnv;

        const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1;
        x1 = x0;
        y2 = y1;
        y1 = y0;

        let bubble = 0;
        if (p.bubbleFreq > 0 && p.bubbleMix > 0) {
          // Real raindrops emit a faint upward-rising cavity chirp as air bubble collapses
          const fInst = p.bubbleFreq * (1 + Math.min(0.45, t * 24));
          bubblePhase += (2 * Math.PI * fInst) / sr;
          bubble = Math.sin(bubblePhase) * Math.exp(-t * 140) * p.bubbleMix;
        }

        data[i] = Math.max(-0.95, Math.min(0.95, y0 * 2.1 + bubble));
      }
      bank.push(buf);
    }

    return bank;
  }

  private setupChannels(ctx: AudioContext, dest: AudioNode): void {
    // 1. Deep Brown Noise
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.createBrownNoiseBuffer(ctx);
    brownSrc.loop = true;
    const brownFilter = ctx.createBiquadFilter();
    brownFilter.type = 'lowpass';
    brownFilter.frequency.value = 240;
    brownFilter.Q.value = 0.7;
    const brownGain = ctx.createGain();
    brownGain.gain.value = 0;
    brownSrc.connect(brownFilter);
    brownFilter.connect(brownGain);
    brownGain.connect(dest);
    brownSrc.start();
    this.brownGain = brownGain;
    this.activeSources.push(brownSrc);

    // 2. High-Definition 4-Layer Rain on Glass
    this.dropletBuffers = this.createDropletImpulseBank(ctx);

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.createRainCurtainBuffer(ctx, 8);
    rainSrc.loop = true;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;

    // Layer 2A: Warm Outdoor Rain Curtain with gentle wind-swell LFO
    const rainCurtainBand = ctx.createBiquadFilter();
    rainCurtainBand.type = 'bandpass';
    rainCurtainBand.frequency.value = 1750;
    rainCurtainBand.Q.value = 0.42;

    const rainCurtainCap = ctx.createBiquadFilter();
    rainCurtainCap.type = 'lowpass';
    rainCurtainCap.frequency.value = 4600;
    rainCurtainCap.Q.value = 0.6;

    // Organic wind swell modulating rain sheen cutoff and amplitude
    const rainCutoffLfo = ctx.createOscillator();
    rainCutoffLfo.type = 'sine';
    rainCutoffLfo.frequency.value = 0.085;
    const rainCutoffDepth = ctx.createGain();
    rainCutoffDepth.gain.value = 420;
    rainCutoffLfo.connect(rainCutoffDepth);
    rainCutoffDepth.connect(rainCurtainBand.frequency);

    const curtainMix = ctx.createGain();
    curtainMix.gain.value = 0.76;
    const rainSwellLfo = ctx.createOscillator();
    rainSwellLfo.type = 'sine';
    rainSwellLfo.frequency.value = 0.055;
    const rainSwellDepth = ctx.createGain();
    rainSwellDepth.gain.value = 0.14;
    rainSwellLfo.connect(rainSwellDepth);
    rainSwellDepth.connect(curtainMix.gain);

    rainSrc.connect(rainCurtainBand);
    rainCurtainBand.connect(rainCurtainCap);
    rainCurtainCap.connect(curtainMix);
    curtainMix.connect(rainGain);

    // Layer 2B: Window Glass Acoustic Resonance & Low Roof Warmth
    const rainBodyLow = ctx.createBiquadFilter();
    rainBodyLow.type = 'lowpass';
    rainBodyLow.frequency.value = 340;
    rainBodyLow.Q.value = 0.65;

    const glassResonance = ctx.createBiquadFilter();
    glassResonance.type = 'peaking';
    glassResonance.frequency.value = 820;
    glassResonance.Q.value = 1.2;
    glassResonance.gain.value = 3.2;

    const bodyMix = ctx.createGain();
    bodyMix.gain.value = 0.58;

    rainSrc.connect(rainBodyLow);
    rainBodyLow.connect(glassResonance);
    glassResonance.connect(bodyMix);
    bodyMix.connect(rainGain);

    rainGain.connect(dest);
    rainSrc.start();
    rainCutoffLfo.start();
    rainSwellLfo.start();
    this.rainGain = rainGain;
    this.activeSources.push(rainSrc, rainCutoffLfo, rainSwellLfo);

    // 3. 40Hz Gamma Focus Beats (True Stereo: 200Hz Left, 240Hz Right)
    const merger = ctx.createChannelMerger(2);
    const oscLeft = ctx.createOscillator();
    oscLeft.type = 'sine';
    oscLeft.frequency.value = 200;
    const oscRight = ctx.createOscillator();
    oscRight.type = 'sine';
    oscRight.frequency.value = 240;

    const leftPad = ctx.createGain();
    leftPad.gain.value = 0.5;
    const rightPad = ctx.createGain();
    rightPad.gain.value = 0.5;

    const gammaGain = ctx.createGain();
    gammaGain.gain.value = 0;

    oscLeft.connect(leftPad);
    leftPad.connect(merger, 0, 0);
    oscRight.connect(rightPad);
    rightPad.connect(merger, 0, 1);
    merger.connect(gammaGain);
    gammaGain.connect(dest);

    oscLeft.start();
    oscRight.start();
    this.gammaGain = gammaGain;
    this.activeSources.push(oscLeft, oscRight);

    // 4. Warm Dark Drone
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 260;
    droneFilter.Q.value = 1.1;

    const droneLfo = ctx.createOscillator();
    droneLfo.type = 'sine';
    droneLfo.frequency.value = 0.07;
    const droneLfoGain = ctx.createGain();
    droneLfoGain.gain.value = 85;
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(droneFilter.frequency);

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;

    const droneFreqs: Array<{ freq: number; type: OscillatorType; gain: number }> = [
      { freq: 55, type: 'sine', gain: 0.45 },
      { freq: 82.41, type: 'triangle', gain: 0.22 },
      { freq: 110.35, type: 'sine', gain: 0.2 },
    ];
    for (const d of droneFreqs) {
      const osc = ctx.createOscillator();
      osc.type = d.type;
      osc.frequency.value = d.freq;
      const g = ctx.createGain();
      g.gain.value = d.gain;
      osc.connect(g);
      g.connect(droneFilter);
      osc.start();
      this.activeSources.push(osc);
    }
    droneLfo.start();
    this.activeSources.push(droneLfo);

    droneFilter.connect(droneGain);
    droneGain.connect(dest);
    this.droneGain = droneGain;

    // 5. Soft Mechanical Tick Gain Bus
    const tickGain = ctx.createGain();
    tickGain.gain.value = 0;
    tickGain.connect(dest);
    this.tickGain = tickGain;
  }

  private scheduleNextRaindrop(): void {
    if (this.isDisposed || !this.isPlayingAmbient || typeof window === 'undefined') {
      this.dropletTimer = null;
      return;
    }

    const rainLevel = this.currentMix.rainOnGlass;
    const delayMs = 42 + Math.random() * Math.max(70, 210 - rainLevel * 1.15);

    this.dropletTimer = window.setTimeout(() => {
      if (
        this.ctx &&
        this.compressor &&
        this.isPlayingAmbient &&
        this.currentMix.rainOnGlass > 2 &&
        this.ctx.state === 'running' &&
        this.dropletBuffers.length > 0
      ) {
        this.triggerStereoRaindrop(this.ctx, this.compressor);
        // Occasional soft clustered micro-patter when rain is turned up
        if (this.currentMix.rainOnGlass > 45 && Math.random() < 0.35) {
          this.triggerStereoRaindrop(this.ctx, this.compressor, 0.025 + Math.random() * 0.045);
        }
      }
      this.scheduleNextRaindrop();
    }, delayMs);
  }

  private triggerStereoRaindrop(
    ctx: AudioContext,
    dest: AudioNode,
    delayOffsetSec = 0
  ): void {
    const buf =
      this.dropletBuffers[Math.floor(Math.random() * this.dropletBuffers.length)];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    // Slight natural pitch micro-variation per droplet
    src.playbackRate.value = 0.84 + Math.random() * 0.34;

    // Distance lowpass: some drops crisp on glass, others soft outside
    const distanceFilter = ctx.createBiquadFilter();
    distanceFilter.type = 'lowpass';
    distanceFilter.frequency.value = 1100 + Math.random() * 4400;

    const dropGain = ctx.createGain();
    const intensity = this.currentMix.rainOnGlass / 100;
    dropGain.gain.value = intensity * (0.045 + Math.random() * 0.085);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.random() * 1.7 - 0.85;
      src.connect(distanceFilter);
      distanceFilter.connect(dropGain);
      dropGain.connect(panner);
      panner.connect(dest);
    } else {
      src.connect(distanceFilter);
      distanceFilter.connect(dropGain);
      dropGain.connect(dest);
    }

    const startTime = ctx.currentTime + delayOffsetSec;
    src.start(startTime);
    src.stop(startTime + 0.075);
  }

  private startProceduralTimers(): void {
    if (this.dropletTimer === null && typeof window !== 'undefined') {
      this.scheduleNextRaindrop();
    }

    if (this.tickTimer === null && typeof window !== 'undefined') {
      this.tickTimer = window.setInterval(() => {
        if (!this.ctx || !this.tickGain || !this.isPlayingAmbient) return;
        if (this.currentMix.mechanicalTick <= 2 || this.ctx.state !== 'running') return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1600, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.012);

        filter.type = 'bandpass';
        filter.frequency.value = 1800;
        filter.Q.value = 2.0;

        const level = (this.currentMix.mechanicalTick / 100) * 0.09;
        env.gain.setValueAtTime(level, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.tickGain);

        osc.start(now);
        osc.stop(now + 0.022);
      }, 1000);
    }
  }

  private stopProceduralTimers(): void {
    if (this.dropletTimer !== null) {
      window.clearTimeout(this.dropletTimer);
      this.dropletTimer = null;
    }
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setAmbientPlaying(playing: boolean, mix: SoundMix): void {
    this.currentMix = mix;
    this.isPlayingAmbient = playing && isAnySoundActive(mix);

    if (!this.isPlayingAmbient) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.brownGain?.gain.setTargetAtTime(0, now, 0.08);
        this.rainGain?.gain.setTargetAtTime(0, now, 0.08);
        this.gammaGain?.gain.setTargetAtTime(0, now, 0.08);
        this.droneGain?.gain.setTargetAtTime(0, now, 0.08);
        this.tickGain?.gain.setTargetAtTime(0, now, 0.08);
      }
      this.stopProceduralTimers();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.brownGain?.gain.setTargetAtTime((mix.brownNoise / 100) * 0.65, now, 0.08);
    this.rainGain?.gain.setTargetAtTime((mix.rainOnGlass / 100) * 0.62, now, 0.1);
    this.gammaGain?.gain.setTargetAtTime((mix.gamma40Hz / 100) * 0.14, now, 0.08);
    this.droneGain?.gain.setTargetAtTime((mix.darkDrone / 100) * 0.28, now, 0.08);
    this.tickGain?.gain.setTargetAtTime(mix.mechanicalTick > 0 ? 1 : 0, now, 0.05);

    this.startProceduralTimers();
  }

  public playUiSound(kind: UiSoundKind, enabled: boolean): void {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    if (kind === 'tap' || kind === 'toggle') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (kind === 'tap') {
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(340, now + 0.014);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      } else {
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.02);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      }
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
      return;
    }

    if (kind === 'complete') {
      const freqs = [523.25, 659.25, 783.99, 987.77]; // Cmaj7 soft chime
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.07);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.07);
        gain.gain.linearRampToValueAtTime(0.06, now + idx * 0.07 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.85);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.9);
      });
      return;
    }

    if (kind === 'breach') {
      [0, 0.14].forEach((offset) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(145, now + offset);
        filter.type = 'lowpass';
        filter.frequency.value = 380;
        gain.gain.setValueAtTime(0.07, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.11);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
    }
  }

  public getWaveformData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlayingAmbient) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlayingAmbient) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public dispose(): void {
    this.isDisposed = true;
    this.isPlayingAmbient = false;
    this.stopProceduralTimers();
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeSources = [];
    this.dropletBuffers = [];
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const soundEngine = new ProceduralSoundEngine();
