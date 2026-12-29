import { useSyncExternalStore } from 'react';
import type { BriefingChapterId, BriefingMode, SpokenSegment } from '../../shared/voiceBriefing';

export type VoiceRate = 1 | 1.25 | 1.5;

export interface VoicePlayerState {
  status: 'idle' | 'playing' | 'paused';
  mode: BriefingMode;
  rate: VoiceRate;
  segments: SpokenSegment[];
  activeIndex: number;
  supported: boolean;
  voiceLabel: string;
}

const RATE_STORAGE_KEY = 'spacepet_voice_rate';
const MODE_STORAGE_KEY = 'spacepet_voice_mode';

function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function loadSavedRate(): VoiceRate {
  if (typeof window === 'undefined') return 1;
  const raw = Number(localStorage.getItem(RATE_STORAGE_KEY));
  if (raw === 1.25 || raw === 1.5) return raw;
  return 1;
}

function loadSavedMode(): BriefingMode {
  if (typeof window === 'undefined') return 'rapido';
  const raw = localStorage.getItem(MODE_STORAGE_KEY);
  if (raw === 'completo' || raw === 'pendencias' || raw === 'agenda' || raw === 'rapido') {
    return raw;
  }
  return 'rapido';
}

function pickBestPtBrVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const ptBr = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('pt-br'));
  const candidates = ptBr.length > 0 ? ptBr : voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
  if (!candidates.length) return null;

  const score = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let s = 0;
    if (v.lang.toLowerCase().replace('_', '-') === 'pt-br') s += 40;
    if (name.includes('google')) s += 20;
    if (name.includes('microsoft') || name.includes('francisca') || name.includes('antonio')) s += 18;
    if (name.includes('natural') || name.includes('neural') || name.includes('luciana')) s += 16;
    if (v.localService) s += 5;
    if (v.default) s += 3;
    return s;
  };

  return candidates.slice().sort((a, b) => score(b) - score(a))[0] || null;
}

let state: VoicePlayerState = {
  status: 'idle',
  mode: loadSavedMode(),
  rate: loadSavedRate(),
  segments: [],
  activeIndex: -1,
  supported: isSpeechSupported(),
  voiceLabel: 'Português (Brasil)',
};

const listeners = new Set<() => void>();

// Module-level utterance ref prevents Chromium from garbage-collecting active speech
let activeUtterance: SpeechSynthesisUtterance | null = null;
// Monotonic generation ignores late onend/onerror callbacks fired after cancel()
let runGeneration = 0;
let voicesHooked = false;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<VoicePlayerState>) {
  state = { ...state, ...patch };
  emit();
}

function ensureVoicesListener() {
  if (voicesHooked || !isSpeechSupported()) return;
  voicesHooked = true;
  const syncVoiceLabel = () => {
    const voice = pickBestPtBrVoice();
    if (voice) {
      setState({ voiceLabel: voice.name });
    }
  };
  syncVoiceLabel();
  window.speechSynthesis.addEventListener?.('voiceschanged', syncVoiceLabel);
}

function cancelSpeechHardware() {
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore WebView errors during teardown
    }
  }
  activeUtterance = null;
}

function speakFromIndex(index: number, gen: number) {
  if (gen !== runGeneration) return;
  const current = state.segments[index];
  if (!current || !isSpeechSupported()) {
    activeUtterance = null;
    setState({ status: 'idle', activeIndex: -1 });
    return;
  }

  ensureVoicesListener();
  setState({ status: 'playing', activeIndex: index });

  const utterance = new SpeechSynthesisUtterance(current.text);
  utterance.lang = 'pt-BR';
  utterance.rate = state.rate;
  utterance.pitch = 1;

  const voice = pickBestPtBrVoice();
  if (voice) {
    utterance.voice = voice;
    if (state.voiceLabel !== voice.name) {
      setState({ voiceLabel: voice.name });
    }
  }

  utterance.onend = () => {
    if (gen !== runGeneration) return;
    if (index + 1 < state.segments.length) {
      speakFromIndex(index + 1, gen);
    } else {
      activeUtterance = null;
      setState({ status: 'idle', activeIndex: -1 });
    }
  };

  utterance.onerror = (ev) => {
    if (gen !== runGeneration) return;
    // Ignore deliberate cancel/interruption events
    if (ev.error === 'canceled' || ev.error === 'interrupted') return;
    if (index + 1 < state.segments.length) {
      speakFromIndex(index + 1, gen);
    } else {
      activeUtterance = null;
      setState({ status: 'idle', activeIndex: -1 });
    }
  };

  activeUtterance = utterance;
  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    activeUtterance = null;
    setState({ status: 'idle', activeIndex: -1 });
  }
}

export function startBriefing(segments: SpokenSegment[], startIndex = 0): void {
  if (!isSpeechSupported() || segments.length === 0) return;
  runGeneration += 1;
  const gen = runGeneration;
  cancelSpeechHardware();
  const safeStart = Math.max(0, Math.min(startIndex, segments.length - 1));
  setState({ segments, activeIndex: safeStart, status: 'playing' });
  speakFromIndex(safeStart, gen);
}

export function stopBriefing(): void {
  runGeneration += 1;
  cancelSpeechHardware();
  setState({ status: 'idle', activeIndex: -1 });
}

export function pauseBriefing(): void {
  if (!isSpeechSupported() || state.status !== 'playing') return;
  try {
    window.speechSynthesis.pause();
    setState({ status: 'paused' });
  } catch {
    stopBriefing();
  }
}

export function resumeBriefing(): void {
  if (!isSpeechSupported() || state.status !== 'paused') return;
  try {
    window.speechSynthesis.resume();
    setState({ status: 'playing' });
  } catch {
    if (state.segments.length > 0 && state.activeIndex >= 0) {
      startBriefing(state.segments, state.activeIndex);
    }
  }
}

export function togglePlayPause(segments: SpokenSegment[]): void {
  if (state.status === 'playing') {
    pauseBriefing();
  } else if (state.status === 'paused') {
    resumeBriefing();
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
  if (idx >= 0) {
    startBriefing(segments, idx);
  } else {
    startBriefing(segments, 0);
  }
}

export function setVoiceRate(rate: VoiceRate): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(RATE_STORAGE_KEY, String(rate));
  }
  const wasPlaying = state.status === 'playing';
  const currentIdx = Math.max(0, state.activeIndex);
  const currentSegments = state.segments;
  setState({ rate });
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

function subscribe(listener: () => void): () => void {
  ensureVoicesListener();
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
    stopBriefing,
    pauseBriefing,
    resumeBriefing,
    togglePlayPause,
    nextSegment,
    prevSegment,
    jumpToChapter,
    setVoiceRate,
    setBriefingMode,
  };
}
