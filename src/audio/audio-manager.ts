/* ───────────────────────────────────────────────────────────────
   Audio Manager – Web Audio API synthesiser

   Every sound is generated procedurally via oscillators and
   noise buffers so the project has zero external audio files
   to manage.  Each "preset" creates a short, convincing
   sound‑effect that fades in / out and supports volume / mute.
   ─────────────────────────────────────────────────────────────── */

type SoundId =
  | 'hammer-impact'
  | 'bomb-tick'
  | 'bomb-explosion'
  | 'fan-whoosh'
  | 'quake-rumble'
  | 'tornado-wind'
  | 'tornado-whirl'
  | 'meteor-whoosh'
  | 'meteor-explosion'
  | 'blackhole-ambient'
  | 'blackhole-devour'
  | 'balloon-inflate'
  | 'balloon-pop'
  | 'shockwave-boom'
  | 'wind-gust'
  | 'ui-click';

/* ── helpers ────────────────────────────────────────────────── */

let ctx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let effectsBus: GainNode | null = null;
let uiBus: GainNode | null = null;
let audioSettings = {
  master: 0.7,
  effects: 0.9,
  ui: 0.8,
  muted: false,
};

function getCtx(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    masterBus = ctx.createGain();
    effectsBus = ctx.createGain();
    uiBus = ctx.createGain();
    effectsBus.connect(masterBus);
    uiBus.connect(masterBus);
    masterBus.connect(ctx.destination);
    syncBusLevels();
  }
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  return ctx;
}

function syncBusLevels() {
  if (!ctx || !masterBus || !effectsBus || !uiBus) {
    return;
  }

  const mutedGain = audioSettings.muted ? 0 : 1;
  masterBus.gain.value = audioSettings.master * mutedGain;
  effectsBus.gain.value = audioSettings.effects;
  uiBus.gain.value = audioSettings.ui;
}

function noiseBuffer(duration: number, sampleRate: number): AudioBuffer {
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx!.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function bandpass(input: AudioNode, frequency: number, Q: number): BiquadFilterNode {
  const filter = getCtx().createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = Q;
  input.connect(filter);
  return filter;
}

function lowpass(input: AudioNode, frequency: number): BiquadFilterNode {
  const filter = getCtx().createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  input.connect(filter);
  return filter;
}

function highpass(input: AudioNode, frequency: number): BiquadFilterNode {
  const filter = getCtx().createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = frequency;
  input.connect(filter);
  return filter;
}

function gain(value: number): GainNode {
  const g = getCtx().createGain();
  g.gain.value = value;
  return g;
}

function connectChain(nodes: AudioNode[], category: 'effects' | 'ui' = 'effects') {
  for (let i = 0; i < nodes.length - 1; i++) {
    nodes[i].connect(nodes[i + 1]);
  }
  nodes[nodes.length - 1].connect(category === 'ui' ? (uiBus ?? getCtx().destination) : (effectsBus ?? getCtx().destination));
}

/* ── sound presets ───────────────────────────────────────────── */

function playHammerImpact() {
  const c = getCtx();
  const t = c.currentTime;

  // Metallic clang
  const osc = c.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(80, t + 0.15);
  const oscGain = gain(0.35);
  oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  const oscFilter = lowpass(osc, 2400);
  connectChain([osc, oscFilter, oscGain]);

  // Noise thud
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.18, c.sampleRate);
  const nsGain = gain(0.28);
  nsGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  const nsFilter = bandpass(ns, 600, 1.5);
  connectChain([ns, nsFilter, nsGain]);

  osc.start(t);
  osc.stop(t + 0.25);
  ns.start(t);
}

function playBombTick() {
  const c = getCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 1200;
  const g = gain(0.12);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  connectChain([osc, g]);
  osc.start(t);
  osc.stop(t + 0.04);
}

function playBombExplosion() {
  const c = getCtx();
  const t = c.currentTime;

  // Low rumble
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(100, t);
  osc.frequency.exponentialRampToValueAtTime(20, t + 0.6);
  const oscGain = gain(0.4);
  oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  const oscFilter = lowpass(osc, 400);
  connectChain([osc, oscFilter, oscGain]);

  // Explosion noise
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.7, c.sampleRate);
  const nsGain = gain(0.45);
  nsGain.gain.setValueAtTime(0.45, t);
  nsGain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  const nsFilter = lowpass(ns, 1800);
  connectChain([ns, nsFilter, nsGain]);

  // Crack
  const crack = c.createBufferSource();
  crack.buffer = noiseBuffer(0.1, c.sampleRate);
  const crackGain = gain(0.3);
  crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  const crackFilter = highpass(crack, 2000);
  connectChain([crack, crackFilter, crackGain]);

  osc.start(t);
  osc.stop(t + 0.6);
  ns.start(t);
  crack.start(t);
}

function playFanWhoosh() {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.5, c.sampleRate);
  const g = gain(0.15);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.15, t + 0.15);
  g.gain.linearRampToValueAtTime(0, t + 0.5);
  const f = bandpass(ns, 800, 2);
  connectChain([ns, f, g]);
  ns.start(t);
}

function playQuakeRumble() {
  const c = getCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(40, t);
  osc.frequency.exponentialRampToValueAtTime(18, t + 1.2);
  const g = gain(0.25);
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
  const f = lowpass(osc, 200);
  connectChain([osc, f, g]);
  osc.start(t);
  osc.stop(t + 1.2);

  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(1.2, c.sampleRate);
  const ng = gain(0.18);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
  const nf = bandpass(ns, 100, 3);
  connectChain([ns, nf, ng]);
  ns.start(t);
}

/* ── Tornado ─────────────────────────────────────────────────── */

function createTornadoWind(): { stop: () => void; setIntensity: (v: number) => void } {
  const c = getCtx();
  const t = c.currentTime;

  // Base wind noise
  const ns1 = c.createBufferSource();
  ns1.buffer = noiseBuffer(8, c.sampleRate);
  ns1.loop = true;
  const f1 = bandpass(ns1, 600, 0.8);
  const g1 = gain(0);
  g1.gain.linearRampToValueAtTime(0.18, t + 1.5);

  // High whistling wind
  const ns2 = c.createBufferSource();
  ns2.buffer = noiseBuffer(8, c.sampleRate);
  ns2.loop = true;
  const f2 = bandpass(ns2, 2200, 3);
  const g2 = gain(0);
  g2.gain.linearRampToValueAtTime(0.08, t + 1.5);

  // Low rumble
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = 55;
  const fo = lowpass(osc, 120);
  const go = gain(0);
  go.gain.linearRampToValueAtTime(0.12, t + 1.5);

  connectChain([ns1, f1, g1]);
  connectChain([ns2, f2, g2]);
  connectChain([osc, fo, go]);

  ns1.start(t);
  ns2.start(t);
  osc.start(t);

  return {
    stop() {
      const now = c.currentTime;
      g1.gain.linearRampToValueAtTime(0, now + 1);
      g2.gain.linearRampToValueAtTime(0, now + 1);
      go.gain.linearRampToValueAtTime(0, now + 1);
      setTimeout(() => {
        ns1.stop();
        ns2.stop();
        osc.stop();
      }, 1200);
    },
    setIntensity(v: number) {
      g1.gain.value = 0.18 * v;
      g2.gain.value = 0.08 * v;
      go.gain.value = 0.12 * v;
    },
  };
}

function playTornadoWhirl() {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.3, c.sampleRate);
  const g = gain(0.06);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  const f = bandpass(ns, 3000, 4);
  connectChain([ns, f, g]);
  ns.start(t);
}

/* ── Meteor ─────────────────────────────────────────────────── */

function createMeteorWhoosh(): { stop: () => void; setIntensity: (v: number) => void } {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(4, c.sampleRate);
  ns.loop = true;
  const g = gain(0);
  g.gain.linearRampToValueAtTime(0.22, t + 0.4);
  const f = bandpass(ns, 500, 1);
  connectChain([ns, f, g]);
  ns.start(t);
  return {
    stop() {
      const now = c.currentTime;
      g.gain.linearRampToValueAtTime(0, now + 0.3);
      setTimeout(() => ns.stop(), 400);
    },
    setIntensity(v: number) {
      g.gain.value = 0.22 * Math.max(0, Math.min(1.5, v));
    },
  };
}

function playMeteorExplosion() {
  playBombExplosion();
}

/* ── Black Hole ─────────────────────────────────────────────── */

function createBlackHoleAmbient(): { stop: () => void; setIntensity: (v: number) => void } {
  const c = getCtx();
  const t = c.currentTime;

  const osc1 = c.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.value = 42;
  const g1 = gain(0);
  g1.gain.linearRampToValueAtTime(0.14, t + 2);

  const osc2 = c.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.value = 63;
  const g2 = gain(0);
  g2.gain.linearRampToValueAtTime(0.08, t + 2);

  // Sub-bass drone
  const osc3 = c.createOscillator();
  osc3.type = 'triangle';
  osc3.frequency.value = 28;
  const g3 = gain(0);
  g3.gain.linearRampToValueAtTime(0.1, t + 2);

  connectChain([osc1, g1]);
  connectChain([osc2, g2]);
  connectChain([osc3, g3]);

  osc1.start(t);
  osc2.start(t);
  osc3.start(t);

  return {
    stop() {
      const now = c.currentTime;
      g1.gain.linearRampToValueAtTime(0, now + 2);
      g2.gain.linearRampToValueAtTime(0, now + 2);
      g3.gain.linearRampToValueAtTime(0, now + 2);
      setTimeout(() => {
        osc1.stop();
        osc2.stop();
        osc3.stop();
      }, 2200);
    },
    setIntensity(v: number) {
      g1.gain.value = 0.14 * v;
      g2.gain.value = 0.08 * v;
      g3.gain.value = 0.1 * v;
    },
  };
}

function playBlackHoleDevour() {
  const c = getCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(800, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.5);
  const g = gain(0.2);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  connectChain([osc, g]);
  osc.start(t);
  osc.stop(t + 0.5);
}

/* ── Balloon ────────────────────────────────────────────────── */

function playBalloonInflate() {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.35, c.sampleRate);
  const g = gain(0);
  g.gain.linearRampToValueAtTime(0.12, t + 0.2);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  const f = highpass(ns, 1200);
  connectChain([ns, f, g]);
  ns.start(t);
}

function playBalloonPop() {
  const c = getCtx();
  const t = c.currentTime;

  // Sharp crack
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.12, c.sampleRate);
  const g1 = gain(0.4);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  const f1 = bandpass(ns, 3000, 2);
  connectChain([ns, f1, g1]);

  // High ping
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2000, t);
  osc.frequency.exponentialRampToValueAtTime(600, t + 0.06);
  const g2 = gain(0.18);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  connectChain([osc, g2]);

  ns.start(t);
  osc.start(t);
  osc.stop(t + 0.06);
}

/* ── Shockwave / Wind ────────────────────────────────────────── */

function playShockwave() {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(1, c.sampleRate);
  const g = gain(0);
  g.gain.linearRampToValueAtTime(0.35, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1);
  const f = lowpass(ns, 600);
  connectChain([ns, f, g]);
  ns.start(t);
}

function playWindGust() {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(0.6, c.sampleRate);
  const g = gain(0);
  g.gain.linearRampToValueAtTime(0.12, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  const f = bandpass(ns, 900, 1.5);
  connectChain([ns, f, g]);
  ns.start(t);
}

function playUiClick() {
  const c = getCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(760, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.08);
  const g = gain(0.08);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  connectChain([osc, g], 'ui');
  osc.start(t);
  osc.stop(t + 0.09);
}

/* ── Public API ──────────────────────────────────────────────── */

type LoopHandle = { stop: () => void; setIntensity: (v: number) => void };

export type AudioManager = {
  masterVolume: number;
  effectsVolume: number;
  uiVolume: number;
  muted: boolean;
  setMasterVolume: (v: number) => void;
  setEffectsVolume: (v: number) => void;
  setUiVolume: (v: number) => void;
  toggleMute: () => void;
  play: (id: SoundId) => void;
  startLoop: (id: SoundId) => LoopHandle;
};

export function createAudioManager(): AudioManager {
  return {
    get masterVolume() {
      return audioSettings.master;
    },
    get effectsVolume() {
      return audioSettings.effects;
    },
    get uiVolume() {
      return audioSettings.ui;
    },
    get muted() {
      return audioSettings.muted;
    },
    setMasterVolume(v: number) {
      audioSettings.master = Math.max(0, Math.min(1, v));
      syncBusLevels();
    },
    setEffectsVolume(v: number) {
      audioSettings.effects = Math.max(0, Math.min(1, v));
      syncBusLevels();
    },
    setUiVolume(v: number) {
      audioSettings.ui = Math.max(0, Math.min(1, v));
      syncBusLevels();
    },
    toggleMute() {
      audioSettings.muted = !audioSettings.muted;
      syncBusLevels();
    },
    play(id: SoundId) {
      if (audioSettings.muted) return;
      // Lazily ensure context
      getCtx();
      switch (id) {
        case 'hammer-impact':
          playHammerImpact();
          break;
        case 'bomb-tick':
          playBombTick();
          break;
        case 'bomb-explosion':
          playBombExplosion();
          break;
        case 'fan-whoosh':
          playFanWhoosh();
          break;
        case 'quake-rumble':
          playQuakeRumble();
          break;
        case 'tornado-whirl':
          playTornadoWhirl();
          break;
        case 'meteor-whoosh':
          break;
        case 'meteor-explosion':
          playMeteorExplosion();
          break;
        case 'blackhole-devour':
          playBlackHoleDevour();
          break;
        case 'balloon-inflate':
          playBalloonInflate();
          break;
        case 'balloon-pop':
          playBalloonPop();
          break;
        case 'shockwave-boom':
          playShockwave();
          break;
        case 'wind-gust':
          playWindGust();
          break;
        case 'ui-click':
          playUiClick();
          break;
        default:
          break;
      }
    },
    startLoop(id: SoundId): LoopHandle {
      getCtx();
      if (id === 'tornado-wind') return createTornadoWind();
      if (id === 'meteor-whoosh') return createMeteorWhoosh();
      if (id === 'blackhole-ambient') return createBlackHoleAmbient();
      return { stop: () => {}, setIntensity: () => {} };
    },
  };
}

let defaultManager: AudioManager | null = null;

export function getAudioManager(): AudioManager {
  if (!defaultManager) {
    defaultManager = createAudioManager();
  }
  return defaultManager;
}
