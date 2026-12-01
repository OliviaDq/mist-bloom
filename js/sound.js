/**
 * Mist Bloom — Generative Darkroom Meditation Soundscape (Web Audio API)
 *
 * Synthesizes a warm, zero-copyright ambient soundscape inspired by the
 * exhibition's "Hope in Despair" mood:
 *   1) Laminar water-mist breath (dual-bandpass modulated pink/brown noise)
 *   2) Breathing D-Lydian harmonic drone (pure sine/triangle voices + slow LFOs)
 *   3) Sparse stereo botanical shimmer tones through a generated hall reverb
 *
 * Respects browser autoplay policy: fades in softly on the visitor's first
 * gesture unless explicitly muted, automatically ducks while the main
 * exhibition video plays, and fires a gentle ascending shimmer on click-to-disperse.
 */

const SCALE_HZ = [
  220.0,   // A3
  246.94,  // B3
  293.66,  // D4
  329.63,  // E4
  369.99,  // F#4
  440.0,   // A4
  493.88,  // B4
  554.37,  // C#5
  587.33,  // D5
];

function createHallImpulse(ctx, seconds = 4.6, decay = 2.6) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.04));
      const white = Math.random() * 2 - 1;
      // Gentle one-pole low-pass so reverb tail stays velvety dark, never metallic
      lp = lp * 0.84 + white * 0.16;
      data[i] = lp * env;
    }
  }
  return impulse;
}

function createMistNoiseBuffer(ctx, seconds = 6) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Smooth Paul Kellet pink-ish weighting
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      // Seamless loop crossfade near ends
      const edge = Math.min(i / (rate * 0.25), (length - 1 - i) / (rate * 0.25), 1);
      out[i] = (b0 + b1 + b2) * 0.38 * edge;
    }
  }
  return buf;
}

class MistAmbientAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.dryBus = null;
    this.wetBus = null;
    this.active = false;
    this.userMuted = false;
    this.videoDucked = false;
    this.noteTimer = 0;
    this.listeners = new Set();
    this.targetGain = 0.34;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const status = { active: this.active, muted: this.userMuted, ducked: this.videoDucked };
    this.listeners.forEach((fn) => fn(status));
  }

  initGraph() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master chain: warm low-pass -> gentle compressor -> master gain -> output
    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 3400;
    warmFilter.Q.value = 0.6;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.attack.value = 0.08;
    comp.release.value = 0.4;

    warmFilter.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    // Stereo algorithmic hall reverb bus
    const reverb = ctx.createConvolver();
    reverb.buffer = createHallImpulse(ctx);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.68;
    reverb.connect(wetGain);
    wetGain.connect(warmFilter);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.52;
    dryGain.connect(warmFilter);

    this.master = master;
    this.reverb = reverb;
    this.dryBus = dryGain;
    this.wetBus = reverb;

    // Layer 1: Laminar water-mist breath (two softly drifting bandpass noise streams)
    const mistBuf = createMistNoiseBuffer(ctx);
    [
      { freq: 440, q: 1.5, lfoHz: 0.055, depth: 120, gain: 0.14 },
      { freq: 1020, q: 1.8, lfoHz: 0.037, depth: 240, gain: 0.075 },
    ].forEach((cfg) => {
      const src = ctx.createBufferSource();
      src.buffer = mistBuf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = cfg.freq;
      bp.Q.value = cfg.q;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = cfg.lfoHz;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = cfg.depth;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const g = ctx.createGain();
      g.gain.value = cfg.gain;

      src.connect(bp);
      bp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.wetBus);

      src.start();
      lfo.start();
    });

    // Layer 2: Warm breathing D-Lydian drone chord (D2, A2, F#3, C#4)
    const droneVoices = [
      { hz: 73.42, detune: -3, type: 'sine', base: 0.16, lfoHz: 0.048, pan: -0.18 },
      { hz: 73.42, detune: 3, type: 'triangle', base: 0.05, lfoHz: 0.033, pan: 0.18 },
      { hz: 110.0, detune: -2, type: 'sine', base: 0.11, lfoHz: 0.061, pan: 0.12 },
      { hz: 185.0, detune: 2.5, type: 'sine', base: 0.075, lfoHz: 0.041, pan: -0.25 },
      { hz: 277.18, detune: -1.5, type: 'sine', base: 0.042, lfoHz: 0.029, pan: 0.25 },
    ];

    droneVoices.forEach((v) => {
      const osc = ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.value = v.hz;
      osc.detune.value = v.detune;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;

      const amp = ctx.createGain();
      amp.gain.value = v.base;

      // Asynchronous breathing modulation so the pad swells organically
      const breath = ctx.createOscillator();
      breath.type = 'sine';
      breath.frequency.value = v.lfoHz;
      const breathAmt = ctx.createGain();
      breathAmt.gain.value = v.base * 0.48;
      breath.connect(breathAmt);
      breathAmt.connect(amp.gain);

      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      osc.connect(lp);
      lp.connect(amp);
      if (panner) {
        panner.pan.value = v.pan;
        amp.connect(panner);
        panner.connect(this.dryBus);
        panner.connect(this.wetBus);
      } else {
        amp.connect(this.dryBus);
        amp.connect(this.wetBus);
      }

      osc.start();
      breath.start();
    });
  }

  scheduleNextBell() {
    clearTimeout(this.noteTimer);
    if (!this.active || !this.ctx) return;

    const delayMs = 3600 + Math.random() * 4400;
    this.noteTimer = window.setTimeout(() => {
      if (this.active && !this.videoDucked && !document.hidden) {
        this.playHarmonicDrop();
      }
      this.scheduleNextBell();
    }, delayMs);
  }

  playHarmonicDrop(freqOverride = null, volumeScale = 1) {
    if (!this.ctx || !this.wetBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = freqOverride || SCALE_HZ[Math.floor(Math.random() * SCALE_HZ.length)];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = ctx.createGain();
    overGain.gain.value = 0.16;

    const env = ctx.createGain();
    const peak = 0.058 * volumeScale;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 5.8);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);

    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.55;
      env.connect(pan);
      pan.connect(this.wetBus);
    } else {
      env.connect(this.wetBus);
    }

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 6.0);
    overtone.stop(now + 6.0);
  }

  /** Delicate ascending botanical shimmer played when clicking to disperse MIST BLOOM */
  playDisperseShimmer() {
    if (!this.active || this.videoDucked || !this.ctx) return;
    [293.66, 369.99, 440.0, 587.33].forEach((hz, idx) => {
      window.setTimeout(() => {
        if (this.active && !this.videoDucked) {
          this.playHarmonicDrop(hz, 0.85);
        }
      }, idx * 140);
    });
  }

  rampMaster(toGain, seconds) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(this.master.gain.value, 0.0001), now);
    this.master.gain.exponentialRampToValueAtTime(Math.max(toGain, 0.0001), now + seconds);
  }

  async start({ fromUserToggle = false } = {}) {
    if (!fromUserToggle && this.userMuted) return false;
    this.initGraph();
    if (!this.ctx) return false;

    try {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch {
      return false;
    }

    if (this.ctx.state !== 'running') return false;

    this.userMuted = false;
    this.active = true;
    const level = this.videoDucked ? 0.0001 : this.targetGain;
    this.rampMaster(level, fromUserToggle ? 1.4 : 2.8);
    this.scheduleNextBell();
    if (!this.videoDucked) {
      window.setTimeout(() => {
        if (this.active && !this.videoDucked) this.playHarmonicDrop(369.99, 0.7);
      }, 650);
    }
    this.emit();
    return true;
  }

  stop() {
    this.userMuted = true;
    this.active = false;
    clearTimeout(this.noteTimer);
    this.rampMaster(0.0001, 0.65);
    this.emit();
  }

  toggle() {
    if (this.active) {
      this.stop();
    } else {
      this.start({ fromUserToggle: true });
    }
  }

  setVideoPlaying(playing) {
    this.videoDucked = playing;
    if (this.active && this.ctx) {
      this.rampMaster(playing ? 0.0001 : this.targetGain, playing ? 0.75 : 1.8);
    }
    this.emit();
  }
}

export const mistAudio = new MistAmbientAudio();

// Auto-fade-in gently on the visitor's very first interaction anywhere on the page
// (browser autoplay policies require a user gesture before unlocking Web Audio).
let armed = true;
function handleFirstGesture(e) {
  if (!armed) return;
  // If the first click is explicitly on the sound toggle button, let its own handler manage state
  if (e.target && e.target.closest && e.target.closest('#sound-toggle, #ambient-toggle')) {
    armed = false;
    cleanupGestureHooks();
    return;
  }
  armed = false;
  cleanupGestureHooks();
  mistAudio.start({ fromUserToggle: false });
}

function cleanupGestureHooks() {
  window.removeEventListener('pointerdown', handleFirstGesture, true);
  window.removeEventListener('keydown', handleFirstGesture, true);
}

window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });

// Pause subtly when switching browser tabs, restore smoothly on return
document.addEventListener('visibilitychange', () => {
  if (!mistAudio.active || !mistAudio.ctx) return;
  if (document.hidden) {
    mistAudio.rampMaster(0.0001, 0.5);
  } else if (!mistAudio.videoDucked) {
    mistAudio.rampMaster(mistAudio.targetGain, 1.4);
  }
});
