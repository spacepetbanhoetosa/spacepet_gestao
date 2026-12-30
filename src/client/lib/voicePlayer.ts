import { useSyncExternalStore } from 'react';
import {
  CLOUD_NEURAL_VOICES,
  DEFAULT_ASSISTANT_CONFIG,
  resolveCloudVoiceId,
  type AssistantConfig,
  type AssistantVoiceEngine,
  type CloudVoiceId,
  type PiperVoiceId,
} from '../../shared/types';
import {
  polishTextForSpeech,
  type BriefingChapterId,
  type BriefingMode,
  type SpokenSegment,
} from '../../shared/voiceBriefing';
import { getAuthHeaders } from './api';
import {
  decodeAudioDataBuffer,
  playAudioBufferDsp,
  playJarvisChime,
  type DspPlaybackHandle,
} from './jarvisAudioDsp';
import {
  PIPER_PT_VOICES,
  getCachedPiperVoices,
  synthesizePiperWavBuffer,
} from './piperNeuralEngine';

export type VoiceRate = 1 | 1.25 | 1.5;

export interface RankedNativeVoice {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
  isRecommended: boolean;
  score: number;
}

export interface VoicePlayerState {
  status: 'idle' | 'loading' | 'playing' | 'paused';
  isListening: boolean;
  mode: BriefingMode;
  rate: number;
  assistantConfig: AssistantConfig;
  segments: SpokenSegment[];
  activeIndex: number;
  supported: boolean;
  recognitionSupported: boolean;
  voiceLabel: string;
  activeEngineLabel: string;
  loadingMessage: string;
  downloadProgress: number | null;
  lastError: string | null;
  availableNativeVoices: RankedNativeVoice[];
  cachedPiperVoices: PiperVoiceId[];
}

const MODE_STORAGE_KEY = 'spacepet_voice_mode';
const ASSISTANT_CONFIG_KEY = 'spacepet_assistant_config_v1';

function isNativeSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function isWebAudioSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('AudioContext' in window || 'webkitAudioContext' in window)
  );
}

function isRecognitionSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
  );
}

function loadSavedMode(): BriefingMode {
  if (typeof window === 'undefined') return 'rapido';
  const raw = localStorage.getItem(MODE_STORAGE_KEY);
  if (raw === 'completo' || raw === 'pendencias' || raw === 'agenda' || raw === 'rapido') {
    return raw;
  }
  return 'rapido';
}

function sanitizeLocalAssistantConfig(raw: Partial<AssistantConfig> | null | undefined): AssistantConfig {
  const input = raw || {};
  const rateNum = Number(input.rate);
  const pitchNum = Number(input.pitch);
  const cloudVoiceId = resolveCloudVoiceId(input);
  const acousticProfile =
    input.acousticProfile === 'jarvis_hud' ||
    input.acousticProfile === 'cinema_commercial' ||
    input.acousticProfile === 'studio_warm' ||
    input.acousticProfile === 'pure'
      ? input.acousticProfile
      : DEFAULT_ASSISTANT_CONFIG.acousticProfile;
  return {
    ...DEFAULT_ASSISTANT_CONFIG,
    ...input,
    persona:
      input.persona === 'jarvis' || input.persona === 'stella' || input.persona === 'direto'
        ? input.persona
        : DEFAULT_ASSISTANT_CONFIG.persona,
    engine:
      input.engine === 'cloud_neural' ||
      input.engine === 'piper_local' ||
      input.engine === 'browser_native'
        ? input.engine
        : DEFAULT_ASSISTANT_CONFIG.engine,
    cloudVoiceId,
    acousticProfile,
    cloudLangVariant: input.cloudVoiceId
      ? cloudVoiceId === 'duarte_portugal_hd'
        ? 'pt-PT'
        : 'pt-BR'
      : input.cloudLangVariant === 'pt-PT'
        ? 'pt-PT'
        : 'pt-BR',
    rate: Number.isFinite(rateNum)
      ? Math.min(1.5, Math.max(0.9, rateNum))
      : DEFAULT_ASSISTANT_CONFIG.rate,
    pitch: Number.isFinite(pitchNum)
      ? Math.min(1.15, Math.max(0.85, pitchNum))
      : DEFAULT_ASSISTANT_CONFIG.pitch,
    chimesEnabled:
      typeof input.chimesEnabled === 'boolean'
        ? input.chimesEnabled
        : DEFAULT_ASSISTANT_CONFIG.chimesEnabled,
  };
}

function loadSavedAssistantConfig(): AssistantConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_ASSISTANT_CONFIG };
  try {
    const raw = localStorage.getItem(ASSISTANT_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_ASSISTANT_CONFIG };
    return sanitizeLocalAssistantConfig(JSON.parse(raw) as Partial<AssistantConfig>);
  } catch {
    return { ...DEFAULT_ASSISTANT_CONFIG };
  }
}

function scoreNativeVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase().replace('_', '-');
  const name = v.name.toLowerCase();
  let s = 0;
  if (lang === 'pt-br') s += 60;
  else if (lang.startsWith('pt')) s += 30;
  if (name.includes('natural') || name.includes('neural') || name.includes('online')) s += 35;
  if (name.includes('google')) s += 26;
  if (name.includes('enhanced') || name.includes('premium')) s += 22;
  if (name.includes('francisca') || name.includes('antonio') || name.includes('thalita') || name.includes('luciana')) {
    s += 18;
  }
  if (name.includes('microsoft')) s += 12;
  if (v.localService) s += 4;
  return s;
}

function listRankedNativeVoices(): RankedNativeVoice[] {
  if (!isNativeSpeechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return [];

  const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
  const pool = ptVoices.length > 0 ? ptVoices : voices;

  return pool
    .map((v) => {
      const score = scoreNativeVoice(v);
      return {
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        localService: v.localService,
        isRecommended: score >= 75,
        score,
      };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

function pickNativeVoiceObject(preferredUri: string): SpeechSynthesisVoice | null {
  if (!isNativeSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  if (preferredUri) {
    const exact = voices.find((v) => v.voiceURI === preferredUri);
    if (exact) return exact;
  }
  const ranked = listRankedNativeVoices();
  if (!ranked.length) return null;
  return voices.find((v) => v.voiceURI === ranked[0].voiceURI) || null;
}

function engineShortLabel(
  engine: AssistantVoiceEngine,
  cfg: AssistantConfig
): string {
  if (engine === 'cloud_neural') {
    const voice = CLOUD_NEURAL_VOICES.find((v) => v.id === cfg.cloudVoiceId);
    const shortName = voice ? voice.shortLabel : 'Neural';
    return `${shortName} · 24 kHz`;
  }
  if (engine === 'piper_local') {
    const meta = PIPER_PT_VOICES.find((v) => v.id === cfg.piperVoiceId);
    return meta ? `Piper ${meta.label.split(' ')[0]}` : 'Neural Local';
  }
  return 'Voz do Aparelho';
}

const initialConfig = loadSavedAssistantConfig();

let state: VoicePlayerState = {
  status: 'idle',
  isListening: false,
  mode: loadSavedMode(),
  rate: initialConfig.rate,
  assistantConfig: initialConfig,
  segments: [],
  activeIndex: -1,
  supported: isWebAudioSupported() || isNativeSpeechSupported(),
  recognitionSupported: isRecognitionSupported(),
  voiceLabel: engineShortLabel(initialConfig.engine, initialConfig),
  activeEngineLabel: engineShortLabel(initialConfig.engine, initialConfig),
  loadingMessage: '',
  downloadProgress: null,
  lastError: null,
  availableNativeVoices: [],
  cachedPiperVoices: [],
};

const listeners = new Set<() => void>();
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeDspHandle: DspPlaybackHandle | null = null;
let activeAbort: AbortController | null = null;
let activeRecognition: { stop: () => void; abort: () => void } | null = null;
let runGeneration = 0;
let hooksInitialized = false;

interface CloudNeuralEntry {
  rawBuffer: ArrayBuffer;
  decoded: AudioBuffer | null;
  nativeProsodyApplied: boolean;
  usedVoiceLabel: string;
}

// Cache in-memory prefetched + pre-decoded audio buffers for gapless briefing transitions
const cloudBufferCache = new Map<string, Promise<CloudNeuralEntry>>();

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<VoicePlayerState>) {
  state = { ...state, ...patch };
  emit();
}

function refreshNativeVoicesInternal() {
  const ranked = listRankedNativeVoices();
  setState({ availableNativeVoices: ranked });
}

export function refreshNativeVoices(): void {
  refreshNativeVoicesInternal();
}

export async function refreshCachedPiperVoices(): Promise<PiperVoiceId[]> {
  try {
    const cached = await getCachedPiperVoices();
    setState({ cachedPiperVoices: cached });
    return cached;
  } catch {
    return [];
  }
}

function ensureHooks() {
  if (hooksInitialized || typeof window === 'undefined') return;
  hooksInitialized = true;
  if (isNativeSpeechSupported()) {
    refreshNativeVoicesInternal();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshNativeVoicesInternal);
  }
  void refreshCachedPiperVoices();
}

function cancelActivePlaybackOnly() {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (activeDspHandle) {
    activeDspHandle.stop();
    activeDspHandle = null;
  }
  if (isNativeSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
  activeUtterance = null;
}

function resolveVoiceShortLabel(voiceIdHeader: string | null, fallbackCfg: AssistantConfig): string {
  if (voiceIdHeader) {
    const found = CLOUD_NEURAL_VOICES.find((v) => v.id === voiceIdHeader);
    if (found) return `${found.shortLabel} · 24 kHz`;
  }
  return engineShortLabel('cloud_neural', fallbackCfg);
}

function fetchCloudNeuralEntry(
  rawText: string,
  cfg: AssistantConfig,
  signal?: AbortSignal
): Promise<CloudNeuralEntry> {
  const polished = polishTextForSpeech(rawText).slice(0, 340);
  const voiceId: CloudVoiceId = resolveCloudVoiceId(cfg);
  const rateKey = cfg.rate.toFixed(2);
  const pitchKey = cfg.pitch.toFixed(2);
  const tl = voiceId === 'duarte_portugal_hd' ? 'pt-PT' : cfg.cloudLangVariant;
  const key = `${voiceId}::${rateKey}::${pitchKey}::${polished}`;
  const cached = cloudBufferCache.get(key);
  if (cached && !signal) return cached;

  const url =
    `/api/tts/stream?voice=${encodeURIComponent(voiceId)}` +
    `&tl=${encodeURIComponent(tl)}` +
    `&rate=${encodeURIComponent(rateKey)}` +
    `&pitch=${encodeURIComponent(pitchKey)}` +
    `&text=${encodeURIComponent(polished)}`;

  const req = fetch(url, {
    method: 'GET',
    headers: getAuthHeaders(),
    signal,
  }).then(async (res) => {
    if (!res.ok) {
      cloudBufferCache.delete(key);
      throw new Error(`Stream neural HTTP ${res.status}`);
    }
    const rawBuffer = await res.arrayBuffer();
    if (!rawBuffer.byteLength) {
      cloudBufferCache.delete(key);
      throw new Error('Áudio neural vazio');
    }
    const engineHeader = res.headers.get('X-SpacePet-Tts-Engine');
    const voiceHeader = res.headers.get('X-SpacePet-Voice');
    const nativeProsodyApplied = res.headers.get('X-SpacePet-Native-Prosody') === '1';
    const usedVoiceLabel =
      engineHeader === 'cloud_fallback'
        ? 'Neural Cloud Reserva'
        : resolveVoiceShortLabel(voiceHeader, cfg);
    const decoded = await decodeAudioDataBuffer(rawBuffer);
    return {
      rawBuffer,
      decoded,
      nativeProsodyApplied,
      usedVoiceLabel,
    };
  });

  if (!signal) {
    cloudBufferCache.set(key, req);
    if (cloudBufferCache.size > 32) {
      const oldest = cloudBufferCache.keys().next().value;
      if (oldest) cloudBufferCache.delete(oldest);
    }
  }
  req.catch(() => {
    cloudBufferCache.delete(key);
  });
  return req;
}

function prefetchNextSegments(index: number, gen: number) {
  if (gen !== runGeneration) return;
  const cfg = state.assistantConfig;
  if (cfg.engine !== 'cloud_neural') return;
  // Double-buffer 2 segments ahead for truly gapless cinema pacing
  for (let offset = 1; offset <= 2; offset++) {
    const upcoming = state.segments[index + offset];
    if (!upcoming) break;
    void fetchCloudNeuralEntry(upcoming.text, cfg).catch(() => {});
  }
}

function advanceAfterSegment(index: number, gen: number) {
  if (gen !== runGeneration) return;
  if (index + 1 < state.segments.length) {
    void speakFromIndex(index + 1, gen);
  } else {
    if (state.assistantConfig.chimesEnabled) {
      playJarvisChime('done');
    }
    setState({
      status: 'idle',
      activeIndex: -1,
      loadingMessage: '',
      downloadProgress: null,
    });
  }
}

function speakWithBrowserNative(text: string, index: number, gen: number) {
  if (gen !== runGeneration) return;
  if (!isNativeSpeechSupported()) {
    setState({
      status: 'idle',
      activeIndex: -1,
      lastError: 'Nenhum motor de voz disponível neste dispositivo.',
    });
    return;
  }

  const cfg = state.assistantConfig;
  const voice = pickNativeVoiceObject(cfg.nativeVoiceUri);
  const utterance = new SpeechSynthesisUtterance(polishTextForSpeech(text));
  utterance.lang = voice?.lang || cfg.cloudLangVariant || 'pt-BR';
  utterance.rate = cfg.rate;
  utterance.pitch = cfg.pitch;
  if (voice) utterance.voice = voice;

  setState({
    status: 'playing',
    activeIndex: index,
    loadingMessage: '',
    downloadProgress: null,
    activeEngineLabel: 'Voz do Aparelho',
    voiceLabel: voice?.name || 'Voz do Aparelho',
  });

  utterance.onend = () => {
    if (gen !== runGeneration) return;
    activeUtterance = null;
    advanceAfterSegment(index, gen);
  };

  utterance.onerror = (ev) => {
    if (gen !== runGeneration) return;
    activeUtterance = null;
    if (ev.error === 'canceled' || ev.error === 'interrupted') return;
    advanceAfterSegment(index, gen);
  };

  activeUtterance = utterance;
  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    activeUtterance = null;
    advanceAfterSegment(index, gen);
  }
}

async function speakFromIndex(index: number, gen: number) {
  if (gen !== runGeneration) return;
  const current = state.segments[index];
  if (!current) {
    setState({ status: 'idle', activeIndex: -1, loadingMessage: '', downloadProgress: null });
    return;
  }

  ensureHooks();
  const cfg = state.assistantConfig;
  const fallbackNote: string | null = null;

  if (cfg.engine === 'browser_native') {
    speakWithBrowserNative(current.text, index, gen);
    return;
  }

  setState({
    status: 'loading',
    activeIndex: index,
    lastError: fallbackNote,
    loadingMessage:
      cfg.engine === 'piper_local'
        ? 'Sintetizando voz neural local...'
        : 'Conectando estúdio neural 24 kHz...',
  });

  try {
    let audioBuffer: ArrayBuffer | null = null;
    let preDecodedBuffer: AudioBuffer | null = null;
    let nativeProsodyApplied = false;
    let usedEngineLabel = engineShortLabel(cfg.engine, cfg);

    if (cfg.engine === 'cloud_neural') {
      try {
        const entry = await fetchCloudNeuralEntry(current.text, cfg);
        audioBuffer = entry.rawBuffer;
        preDecodedBuffer = entry.decoded;
        nativeProsodyApplied = entry.nativeProsodyApplied;
        usedEngineLabel = entry.usedVoiceLabel;
        prefetchNextSegments(index, gen);
      } catch {
        const cachedVoice = state.cachedPiperVoices.includes(cfg.piperVoiceId)
          ? cfg.piperVoiceId
          : state.cachedPiperVoices[0];
        if (cachedVoice) {
          audioBuffer = await synthesizePiperWavBuffer(polishTextForSpeech(current.text), cachedVoice);
          usedEngineLabel = `Piper Offline (${cachedVoice.split('-')[1]})`;
        } else {
          if (gen !== runGeneration) return;
          speakWithBrowserNative(current.text, index, gen);
          return;
        }
      }
    } else if (cfg.engine === 'piper_local') {
      audioBuffer = await synthesizePiperWavBuffer(
        polishTextForSpeech(current.text),
        cfg.piperVoiceId,
        (pct, label) => {
          if (gen !== runGeneration) return;
          setState({ downloadProgress: pct, loadingMessage: label });
        }
      );
      void refreshCachedPiperVoices();
    }

    if (gen !== runGeneration || !audioBuffer) return;

    setState({
      status: 'playing',
      activeIndex: index,
      loadingMessage: '',
      downloadProgress: null,
      activeEngineLabel: usedEngineLabel,
      voiceLabel: usedEngineLabel,
    });

    const handle = await playAudioBufferDsp(audioBuffer, {
      profile: cfg.acousticProfile,
      rate: cfg.rate,
      pitch: cfg.pitch,
      preDecodedBuffer,
      nativeProsodyApplied,
      onEnded: () => {
        if (gen !== runGeneration) return;
        activeDspHandle = null;
        advanceAfterSegment(index, gen);
      },
      onError: () => {
        if (gen !== runGeneration) return;
        activeDspHandle = null;
        speakWithBrowserNative(current.text, index, gen);
      },
    });

    if (gen !== runGeneration) {
      handle.stop();
      return;
    }
    activeDspHandle = handle;
  } catch (err) {
    if (gen !== runGeneration) return;
    setState({
      lastError: (err as Error)?.message || 'Alternando para voz nativa do aparelho.',
      loadingMessage: '',
      downloadProgress: null,
    });
    speakWithBrowserNative(current.text, index, gen);
  }
}

export function startBriefing(segments: SpokenSegment[], startIndex = 0): void {
  if ((!isWebAudioSupported() && !isNativeSpeechSupported()) || segments.length === 0) return;
  runGeneration += 1;
  const gen = runGeneration;
  cancelActivePlaybackOnly();
  if (state.assistantConfig.chimesEnabled && startIndex === 0) {
    playJarvisChime('wake');
  }
  const safeStart = Math.max(0, Math.min(startIndex, segments.length - 1));
  setState({
    segments,
    activeIndex: safeStart,
    status: 'playing',
    lastError: null,
  });
  void speakFromIndex(safeStart, gen);
}

export function speakCustomSegments(
  lines: string[],
  chapterTitle = 'Assistente SpacePet'
): void {
  const clean = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!clean.length) return;
  const segments: SpokenSegment[] = clean.map((text, idx) => ({
    index: idx,
    chapterId: 'operacao',
    chapterTitle,
    text,
  }));
  startBriefing(segments, 0);
}

export function stopBriefing(): void {
  runGeneration += 1;
  cancelActivePlaybackOnly();
  setState({
    status: 'idle',
    activeIndex: -1,
    loadingMessage: '',
    downloadProgress: null,
  });
}

export function pauseBriefing(): void {
  if (state.status !== 'playing') return;
  if (activeDspHandle) {
    activeDspHandle.pause();
    setState({ status: 'paused' });
    return;
  }
  if (isNativeSpeechSupported()) {
    try {
      window.speechSynthesis.pause();
      setState({ status: 'paused' });
    } catch {
      stopBriefing();
    }
  }
}

export function resumeBriefing(): void {
  if (state.status !== 'paused') return;
  if (activeDspHandle) {
    activeDspHandle.resume();
    setState({ status: 'playing' });
    return;
  }
  if (isNativeSpeechSupported()) {
    try {
      window.speechSynthesis.resume();
      setState({ status: 'playing' });
    } catch {
      if (state.segments.length > 0 && state.activeIndex >= 0) {
        startBriefing(state.segments, state.activeIndex);
      }
    }
  }
}

export function togglePlayPause(segments: SpokenSegment[]): void {
  if (state.status === 'playing') {
    pauseBriefing();
  } else if (state.status === 'paused') {
    resumeBriefing();
  } else if (state.status === 'loading') {
    stopBriefing();
  } else {
    startBriefing(segments, 0);
  }
}

export function nextSegment(): void {
  if (state.segments.length === 0) return;
  const next = state.activeIndex + 1;
  if (next >= state.segments.length) {
    stopBriefing();
    return;
  }
  startBriefing(state.segments, next);
}

export function prevSegment(): void {
  if (state.segments.length === 0) return;
  const prev = Math.max(0, state.activeIndex - 1);
  startBriefing(state.segments, prev);
}

export function jumpToChapter(
  chapterId: BriefingChapterId,
  segments: SpokenSegment[]
): void {
  const idx = segments.findIndex((s) => s.chapterId === chapterId);
  startBriefing(segments, idx >= 0 ? idx : 0);
}

export function updateAssistantConfig(patch: Partial<AssistantConfig>): AssistantConfig {
  const next = sanitizeLocalAssistantConfig({
    ...state.assistantConfig,
    ...patch,
  });
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ASSISTANT_CONFIG_KEY, JSON.stringify(next));
    } catch {}
  }
  const label = engineShortLabel(next.engine, next);
  setState({
    assistantConfig: next,
    rate: next.rate,
    activeEngineLabel: label,
    voiceLabel: label,
  });
  return next;
}

export function syncAssistantConfigFromServer(
  serverConfig: Partial<AssistantConfig> | undefined
): void {
  if (!serverConfig) return;
  const next = sanitizeLocalAssistantConfig(serverConfig);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ASSISTANT_CONFIG_KEY, JSON.stringify(next));
    } catch {}
  }
  const label = engineShortLabel(next.engine, next);
  setState({
    assistantConfig: next,
    rate: next.rate,
    activeEngineLabel: label,
    voiceLabel: label,
  });
}

export function setVoiceRate(rate: number): void {
  const clamped = Math.min(1.5, Math.max(0.9, Number(rate) || 1));
  const wasPlaying = state.status === 'playing';
  const currentIdx = Math.max(0, state.activeIndex);
  const currentSegments = state.segments;
  updateAssistantConfig({ rate: clamped });
  if (wasPlaying && currentSegments.length > 0) {
    startBriefing(currentSegments, currentIdx);
  }
}

export function setBriefingMode(mode: BriefingMode): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
  }
  setState({ mode });
}

export function listenForVoiceCommand(): Promise<string> {
  if (!isRecognitionSupported()) {
    return Promise.reject(
      new Error('Reconhecimento de voz não disponível neste navegador.')
    );
  }

  // Interrupt current speech so mic doesn't hear itself
  if (state.status !== 'idle') {
    stopBriefing();
  }
  if (activeRecognition) {
    try {
      activeRecognition.abort();
    } catch {}
    activeRecognition = null;
  }

  type RecognitionCtor = new () => {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: ((ev: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
    abort: () => void;
  };

  const win = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) {
    return Promise.reject(new Error('Microfone indisponível.'));
  }

  if (state.assistantConfig.chimesEnabled) {
    playJarvisChime('listen');
  }
  setState({ isListening: true, lastError: null });

  return new Promise<string>((resolve, reject) => {
    const rec = new Ctor();
    rec.lang = state.assistantConfig.cloudLangVariant || 'pt-BR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let settled = false;

    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
      settled = true;
      activeRecognition = null;
      setState({ isListening: false });
      if (state.assistantConfig.chimesEnabled) {
        playJarvisChime('ack');
      }
      resolve(transcript);
    };

    rec.onerror = (ev) => {
      if (settled) return;
      settled = true;
      activeRecognition = null;
      setState({ isListening: false });
      reject(new Error(ev.error === 'not-allowed' ? 'Permita o microfone no navegador.' : `Falha ao ouvir (${ev.error}).`));
    };

    rec.onend = () => {
      if (settled) return;
      settled = true;
      activeRecognition = null;
      setState({ isListening: false });
      resolve('');
    };

    activeRecognition = rec;
    try {
      rec.start();
    } catch (err) {
      settled = true;
      activeRecognition = null;
      setState({ isListening: false });
      reject(err);
    }
  });
}

function subscribe(listener: () => void): () => void {
  ensureHooks();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): VoicePlayerState {
  return state;
}

export function useVoiceBriefingPlayer() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const activeSegment =
    snapshot.activeIndex >= 0 ? snapshot.segments[snapshot.activeIndex] || null : null;

  return {
    ...snapshot,
    activeSegment,
    startBriefing,
    speakCustomSegments,
    stopBriefing,
    pauseBriefing,
    resumeBriefing,
    togglePlayPause,
    nextSegment,
    prevSegment,
    jumpToChapter,
    setVoiceRate,
    setBriefingMode,
    updateAssistantConfig,
    syncAssistantConfigFromServer,
    refreshNativeVoices,
    refreshCachedPiperVoices,
    listenForVoiceCommand,
  };
}
