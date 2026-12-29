import type { AcousticProfileId } from '../../shared/types';

export interface OrbAudioMetrics {
  bass: number;
  mid: number;
  treble: number;
  rms: number;
}

export interface DspPlaybackHandle {
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

let sharedCtx: AudioContext | null = null;
let sharedAnalyser: AnalyserNode | null = null;
let freqData: Uint8Array<ArrayBuffer> | null = null;
let isDspPlayingFlag = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) {
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedCtx = new AudioCtx();
    sharedAnalyser = sharedCtx.createAnalyser();
    sharedAnalyser.fftSize = 128;
    sharedAnalyser.smoothingTimeConstant = 0.78;
    freqData = new Uint8Array(new ArrayBuffer(sharedAnalyser.frequencyBinCount));
    sharedAnalyser.connect(sharedCtx.destination);
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playJarvisChime(kind: 'wake' | 'listen' | 'ack' | 'done'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  // ~ -18 dB subtle telemetry earcon
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
  master.connect(ctx.destination);

  const notes =
    kind === 'wake'
      ? [523.25, 783.99, 1046.5]
      : kind === 'listen'
        ? [587.33, 880]
        : kind === 'ack'
          ? [659.25, 987.77]
          : [783.99, 659.25, 523.25];

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const noteGain = ctx.createGain();
    const start = now + idx * 0.065;
    osc.type = kind === 'listen' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);
    noteGain.gain.setValueAtTime(0.0001, start);
    noteGain.gain.exponentialRampToValueAtTime(0.8 / (idx + 1), start + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
    osc.connect(noteGain);
    noteGain.connect(master);
    osc.start(start);
    osc.stop(start + 0.21);
  });
}

function buildDspChain(
  ctx: AudioContext,
  profile: AcousticProfileId,
  destination: AudioNode
): { input: AudioNode; cleanup: () => void } {
  const nodes: AudioNode[] = [];
  const track = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };
  const cleanup = () => {
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {}
    }
  };

  if (profile === 'pure') {
    const gain = track(ctx.createGain());
    gain.gain.value = 1.0;
    gain.connect(destination);
    return { input: gain, cleanup };
  }

  const highpass = track(ctx.createBiquadFilter());
  highpass.type = 'highpass';
  highpass.Q.value = 0.707;

  const lowshelf = track(ctx.createBiquadFilter());
  lowshelf.type = 'lowshelf';

  const deMud = track(ctx.createBiquadFilter());
  deMud.type = 'peaking';
  deMud.Q.value = 1.4;

  const presence = track(ctx.createBiquadFilter());
  presence.type = 'peaking';

  const air = track(ctx.createBiquadFilter());
  air.type = 'highshelf';

  const compressor = track(ctx.createDynamicsCompressor());
  const makeup = track(ctx.createGain());

  if (profile === 'studio_warm') {
    highpass.frequency.value = 80;
    lowshelf.frequency.value = 175;
    lowshelf.gain.value = 2.2;
    deMud.frequency.value = 360;
    deMud.gain.value = -1.2;
    presence.frequency.value = 3100;
    presence.Q.value = 0.9;
    presence.gain.value = 1.6;
    air.frequency.value = 8800;
    air.gain.value = 1.5;

    compressor.threshold.value = -18;
    compressor.knee.value = 20;
    compressor.ratio.value = 2.6;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.17;
    makeup.gain.value = 1.08;

    highpass.connect(lowshelf);
    lowshelf.connect(deMud);
    deMud.connect(presence);
    presence.connect(air);
    air.connect(compressor);
    compressor.connect(makeup);
    makeup.connect(destination);
  } else if (profile === 'cinema_commercial') {
    highpass.frequency.value = 75;
    lowshelf.frequency.value = 145;
    lowshelf.gain.value = 2.6;
    deMud.frequency.value = 340;
    deMud.Q.value = 1.3;
    deMud.gain.value = -1.8;
    presence.frequency.value = 3200;
    presence.Q.value = 0.8;
    presence.gain.value = 2.1;

    const deEss = track(ctx.createBiquadFilter());
    deEss.type = 'peaking';
    deEss.frequency.value = 5400;
    deEss.Q.value = 1.8;
    deEss.gain.value = -1.2;

    air.frequency.value = 10000;
    air.gain.value = 2.6;

    compressor.threshold.value = -20;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.010;
    compressor.release.value = 0.16;
    makeup.gain.value = 1.14;

    highpass.connect(lowshelf);
    lowshelf.connect(deMud);
    deMud.connect(presence);
    presence.connect(deEss);
    deEss.connect(air);
    air.connect(compressor);
    compressor.connect(makeup);
    makeup.connect(destination);
  } else {
    // 'jarvis_hud' — cinema baritone warmth + condenser air + ultra-subtle low-passed micro-room (no metallic comb-filter)
    highpass.frequency.value = 82;
    lowshelf.frequency.value = 135;
    lowshelf.gain.value = 2.0;
    deMud.frequency.value = 350;
    deMud.gain.value = -1.5;
    presence.frequency.value = 2950;
    presence.Q.value = 0.75;
    presence.gain.value = 1.9;
    air.frequency.value = 9200;
    air.gain.value = 2.3;

    const dryGain = track(ctx.createGain());
    dryGain.gain.value = 0.98;

    const roomDelay = track(ctx.createDelay(0.06));
    roomDelay.delayTime.value = 0.024;
    const roomLowpass = track(ctx.createBiquadFilter());
    roomLowpass.type = 'lowpass';
    roomLowpass.frequency.value = 1850;
    const wetGain = track(ctx.createGain());
    wetGain.gain.value = 0.035;

    compressor.threshold.value = -19;
    compressor.knee.value = 20;
    compressor.ratio.value = 2.8;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.18;
    makeup.gain.value = 1.10;

    highpass.connect(lowshelf);
    lowshelf.connect(deMud);
    deMud.connect(presence);
    presence.connect(air);

    air.connect(dryGain);
    dryGain.connect(compressor);

    air.connect(roomDelay);
    roomDelay.connect(roomLowpass);
    roomLowpass.connect(wetGain);
    wetGain.connect(compressor);

    compressor.connect(makeup);
    makeup.connect(destination);
  }

  return { input: highpass, cleanup };
}

export async function decodeAudioDataBuffer(arrayBuffer: ArrayBuffer): Promise<AudioBuffer | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    return null;
  }
}

export async function playAudioBufferDsp(
  arrayBuffer: ArrayBuffer,
  options: {
    profile: AcousticProfileId;
    rate: number;
    pitch: number;
    preDecodedBuffer?: AudioBuffer | null;
    nativeProsodyApplied?: boolean;
    onEnded: () => void;
    onError: (err: unknown) => void;
  }
): Promise<DspPlaybackHandle> {
  const ctx = getAudioContext();
  if (!ctx || !sharedAnalyser) {
    throw new Error('Web Audio API indisponível neste navegador.');
  }

  const decoded =
    options.preDecodedBuffer || (await ctx.decodeAudioData(arrayBuffer.slice(0)));
  // When the neural backend already synthesized SSML rate & pitch natively, bypass
  // destructive Web Audio resampling/detune so vocal formants stay 100% human.
  const useNativeProsody = Boolean(options.nativeProsodyApplied);
  const safeRate = useNativeProsody ? 1.0 : Math.min(1.5, Math.max(0.85, Number(options.rate) || 1));
  const safeDetune = useNativeProsody
    ? 0
    : Math.round((Math.min(1.15, Math.max(0.85, Number(options.pitch) || 1)) - 1) * 1200);

  let activeSource: AudioBufferSourceNode | null = null;
  let activeCleanup: (() => void) | null = null;
  let pausedAtSec = 0;
  let startedCtxTime = 0;
  let state: 'playing' | 'paused' | 'stopped' = 'stopped';
  let localGen = 0;

  const stopNodeOnly = () => {
    localGen += 1;
    if (activeSource) {
      try {
        activeSource.onended = null;
        activeSource.stop();
        activeSource.disconnect();
      } catch {}
      activeSource = null;
    }
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
    isDspPlayingFlag = false;
  };

  const startAt = (offsetSec: number) => {
    stopNodeOnly();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const gen = localGen;
    const chain = buildDspChain(ctx, options.profile, sharedAnalyser!);
    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = safeRate;
    if (typeof source.detune?.value === 'number') {
      source.detune.value = safeDetune;
    }
    source.connect(chain.input);

    activeSource = source;
    activeCleanup = chain.cleanup;
    startedCtxTime = ctx.currentTime;
    pausedAtSec = Math.max(0, Math.min(offsetSec, decoded.duration));
    state = 'playing';
    isDspPlayingFlag = true;

    source.onended = () => {
      if (gen !== localGen || state !== 'playing') return;
      stopNodeOnly();
      state = 'stopped';
      options.onEnded();
    };

    try {
      source.start(0, pausedAtSec);
    } catch (err) {
      stopNodeOnly();
      state = 'stopped';
      options.onError(err);
    }
  };

  startAt(0);

  return {
    pause: () => {
      if (state !== 'playing') return;
      const elapsed = (ctx.currentTime - startedCtxTime) * safeRate;
      pausedAtSec = Math.min(decoded.duration, pausedAtSec + Math.max(0, elapsed));
      stopNodeOnly();
      state = 'paused';
    },
    resume: () => {
      if (state !== 'paused') return;
      startAt(pausedAtSec);
    },
    stop: () => {
      if (state === 'stopped') return;
      stopNodeOnly();
      state = 'stopped';
    },
  };
}

export function readOrbAudioMetrics(isNativeSpeaking: boolean): OrbAudioMetrics {
  if (isDspPlayingFlag && sharedAnalyser && freqData) {
    sharedAnalyser.getByteFrequencyData(freqData);
    const len = freqData.length;
    const avg = (start: number, end: number) => {
      let sum = 0;
      let count = 0;
      for (let i = start; i < Math.min(end, len); i++) {
        sum += freqData![i];
        count++;
      }
      return count > 0 ? sum / (count * 255) : 0;
    };
    const bass = avg(0, Math.floor(len * 0.16));
    const mid = avg(Math.floor(len * 0.16), Math.floor(len * 0.5));
    const treble = avg(Math.floor(len * 0.5), len);
    const rms = Math.min(1, (bass * 0.5 + mid * 0.35 + treble * 0.15) * 1.45);
    return { bass, mid, treble, rms };
  }

  if (isNativeSpeaking) {
    // Smooth synthetic phonetic envelope for browser_native Web Speech output
    const t = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const syll = 0.5 + 0.5 * Math.sin(t * 9.5) * Math.cos(t * 3.1);
    const bass = 0.25 + 0.35 * syll;
    const mid = 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(t * 14.2 + 0.7));
    const treble = 0.18 + 0.3 * (0.5 + 0.5 * Math.cos(t * 19.3));
    return {
      bass,
      mid,
      treble,
      rms: Math.min(1, bass * 0.45 + mid * 0.4 + treble * 0.15),
    };
  }

  return { bass: 0, mid: 0, treble: 0, rms: 0 };
}
