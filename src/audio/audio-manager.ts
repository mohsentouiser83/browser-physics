/* ───────────────────────────────────────────────────────────────
   Audio Manager – Web Audio API synthesiser

   Every sound is generated procedurally via oscillators and
   noise buffers so the project has zero external audio files
   to manage.  Each "preset" creates a short, convincing
   sound‑effect that fades in / out and supports volume / mute.
   ─────────────────────────────────────────────────────────────── */

export type SoundId =
  | 'quake-rumble'
  | 'ui-click'
  | 'firearm-pistol'
  | 'firearm-shotgun'
  | 'firearm-rifle'
  | 'bullet-hit-flesh'
  | 'bullet-hit-heavy'
  | 'near-whiff'
  | 'score-tick'
  | 'level-clear';

/* ── helpers ────────────────────────────────────────────────── */

let ctx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let effectsBus: GainNode | null = null;
let uiBus: GainNode | null = null;
const audioSettings = {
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

function bandpass(
  input: AudioNode,
  frequency: number,
  Q: number,
): BiquadFilterNode {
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

function connectChain(
  nodes: AudioNode[],
  category: 'effects' | 'ui' = 'effects',
) {
  for (let i = 0; i < nodes.length - 1; i++) {
    nodes[i].connect(nodes[i + 1]);
  }
  nodes[nodes.length - 1].connect(
    category === 'ui'
      ? (uiBus ?? getCtx().destination)
      : (effectsBus ?? getCtx().destination),
  );
}

/* ── sound presets ───────────────────────────────────────────── */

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

function playToyTone(
  kind:
    'pop' | 'boom' | 'zap' | 'twang' | 'thunk' | 'boing' | 'whiff' | 'clear',
) {
  const c = getCtx();
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = gain(kind === 'boom' ? 0.34 : 0.18);
  const ns = c.createBufferSource();
  const noiseGain = gain(kind === 'whiff' ? 0.09 : 0.16);

  osc.type = kind === 'twang' || kind === 'boing' ? 'triangle' : 'square';
  const start =
    kind === 'boom' ? 120 : kind === 'zap' ? 980 : kind === 'clear' ? 660 : 420;
  const end =
    kind === 'boing'
      ? 820
      : kind === 'whiff'
        ? 260
        : kind === 'boom'
          ? 45
          : 180;
  osc.frequency.setValueAtTime(start, t);
  osc.frequency.exponentialRampToValueAtTime(end, t + 0.18);
  g.gain.exponentialRampToValueAtTime(
    0.001,
    t + (kind === 'clear' ? 0.42 : 0.2),
  );
  connectChain([osc, g]);

  ns.buffer = noiseBuffer(kind === 'boom' ? 0.28 : 0.12, c.sampleRate);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  const filteredNoise =
    kind === 'whiff'
      ? highpass(ns, 1800)
      : bandpass(ns, kind === 'boom' ? 180 : 1100, 1.6);
  connectChain([ns, filteredNoise, noiseGain]);

  osc.start(t);
  osc.stop(t + 0.45);
  ns.start(t);
}

function playFirearm(kind: 'pistol' | 'shotgun' | 'rifle') {
  const c = getCtx();
  const t = c.currentTime;
  const power = kind === 'shotgun' ? 0.52 : kind === 'rifle' ? 0.44 : 0.28;
  const body = c.createOscillator();
  body.type = 'sawtooth';
  body.frequency.setValueAtTime(
    kind === 'rifle' ? 130 : kind === 'shotgun' ? 95 : 180,
    t,
  );
  body.frequency.exponentialRampToValueAtTime(36, t + 0.16);
  const bodyGain = gain(power);
  bodyGain.gain.exponentialRampToValueAtTime(
    0.001,
    t + (kind === 'shotgun' ? 0.42 : 0.24),
  );
  connectChain([body, lowpass(body, kind === 'rifle' ? 520 : 430), bodyGain]);

  const crack = c.createBufferSource();
  crack.buffer = noiseBuffer(kind === 'shotgun' ? 0.32 : 0.18, c.sampleRate);
  const crackGain = gain(kind === 'pistol' ? 0.26 : 0.38);
  crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  connectChain([
    crack,
    highpass(crack, kind === 'shotgun' ? 900 : 1500),
    crackGain,
  ]);

  body.start(t);
  body.stop(t + 0.45);
  crack.start(t);
}

function playBulletHit(heavy = false) {
  const c = getCtx();
  const t = c.currentTime;
  const ns = c.createBufferSource();
  ns.buffer = noiseBuffer(heavy ? 0.22 : 0.14, c.sampleRate);
  const g = gain(heavy ? 0.3 : 0.18);
  g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.22 : 0.14));
  connectChain([ns, bandpass(ns, heavy ? 360 : 540, 1.1), g]);
  ns.start(t);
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
        case 'quake-rumble':
          playQuakeRumble();
          break;
        case 'ui-click':
          playUiClick();
          break;
        case 'firearm-pistol':
          playFirearm('pistol');
          break;
        case 'firearm-shotgun':
          playFirearm('shotgun');
          break;
        case 'firearm-rifle':
          playFirearm('rifle');
          break;
        case 'bullet-hit-flesh':
          playBulletHit(false);
          break;
        case 'bullet-hit-heavy':
          playBulletHit(true);
          break;
        case 'near-whiff':
          playToyTone('whiff');
          break;
        case 'score-tick':
          playToyTone('pop');
          break;
        case 'level-clear':
          playToyTone('clear');
          break;
        default:
          break;
      }
    },
    startLoop(id: SoundId): LoopHandle {
      void id;
      getCtx();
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
