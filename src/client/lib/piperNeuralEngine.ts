import type { PiperVoiceId } from '../../shared/types';

export interface PiperVoiceMeta {
  id: PiperVoiceId;
  label: string;
  gender: 'Masculina' | 'Feminina';
  profile: string;
  approxMb: number;
  modelUrl: string;
  configUrl: string;
}

export const PIPER_PT_VOICES: PiperVoiceMeta[] = [
  {
    id: 'pt_BR-faber-medium',
    label: 'Faber Neural HD (22 kHz)',
    gender: 'Masculina',
    profile: 'Recomendada p/ J.A.R.V.I.S. · Clara e firme',
    approxMb: 60,
    modelUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx',
    configUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json',
  },
  {
    id: 'pt_BR-helena-medium',
    label: 'Helena Neural HD (22 kHz)',
    gender: 'Feminina',
    profile: 'Recomendada p/ S.T.E.L.L.A. · Expressiva e suave',
    approxMb: 61,
    modelUrl:
      'https://huggingface.co/brunodbarros/piper-tts-pt_BR-helena-medium/resolve/main/pt_BR-helena-medium.onnx',
    configUrl:
      'https://huggingface.co/brunodbarros/piper-tts-pt_BR-helena-medium/resolve/main/pt_BR-helena-medium.onnx.json',
  },
  {
    id: 'pt_BR-cadu-medium',
    label: 'Cadu Neural HD (22 kHz)',
    gender: 'Masculina',
    profile: 'Grave · Tom executivo e confiante',
    approxMb: 60,
    modelUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx',
    configUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx.json',
  },
  {
    id: 'pt_BR-jeff-medium',
    label: 'Jeff Neural HD (22 kHz)',
    gender: 'Masculina',
    profile: 'Dinâmica · Ritmo natural de briefing',
    approxMb: 60,
    modelUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx',
    configUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx.json',
  },
  {
    id: 'pt_BR-edresson-low',
    label: 'Edresson Neural Leve (16 kHz)',
    gender: 'Masculina',
    profile: 'Rápida · Menor uso de memória em celulares',
    approxMb: 60,
    modelUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx',
    configUrl:
      'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx.json',
  },
];

const STORAGE_DIR = 'spacepet-piper-v1';
const ORT_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PIPER_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

interface OrtTensor {
  data: Float32Array;
}

interface OrtSession {
  run: (feeds: Record<string, unknown>) => Promise<Record<string, OrtTensor>>;
}

interface OrtGlobal {
  env: {
    allowLocalModels?: boolean;
    wasm: {
      numThreads: number;
      wasmPaths: string;
    };
  };
  Tensor: new (type: string, data: unknown, dims?: number[]) => unknown;
  InferenceSession: {
    create: (buffer: ArrayBuffer) => Promise<OrtSession>;
  };
}

interface PiperPhonemizeInstance {
  callMain: (args: string[]) => void;
}

type CreatePiperPhonemizeFn = (opts: {
  print: (line: string) => void;
  printErr: (line: string) => void;
  locateFile: (file: string) => string;
}) => Promise<PiperPhonemizeInstance>;

interface PiperModelConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  speaker_id_map?: Record<string, number>;
}

const sessionCache = new Map<PiperVoiceId, { session: OrtSession; config: PiperModelConfig }>();
const scriptLoadPromises = new Map<string, Promise<void>>();

function getVoiceMeta(voiceId: PiperVoiceId): PiperVoiceMeta {
  return PIPER_PT_VOICES.find((v) => v.id === voiceId) || PIPER_PT_VOICES[0];
}

function loadExternalScript(url: string): Promise<void> {
  const existing = scriptLoadPromises.get(url);
  if (existing) return existing;

  const p = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromises.delete(url);
      reject(new Error(`Não foi possível carregar o módulo de IA (${url}).`));
    };
    document.head.appendChild(script);
  });
  scriptLoadPromises.set(url, p);
  return p;
}

async function ensureRuntimes(): Promise<{
  ort: OrtGlobal;
  createPiperPhonemize: CreatePiperPhonemizeFn;
}> {
  await Promise.all([
    loadExternalScript(`${ORT_CDN}ort.min.js`),
    loadExternalScript(`${PIPER_WASM_BASE}.js`),
  ]);

  const win = window as unknown as {
    ort?: OrtGlobal;
    createPiperPhonemize?: CreatePiperPhonemizeFn;
  };
  if (!win.ort || !win.createPiperPhonemize) {
    throw new Error('Runtime neural ONNX/Piper não inicializou corretamente.');
  }

  win.ort.env.wasm.wasmPaths = ORT_CDN;
  win.ort.env.wasm.numThreads =
    typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated
      ? Math.min(4, navigator.hardwareConcurrency || 1)
      : 1;

  return {
    ort: win.ort,
    createPiperPhonemize: win.createPiperPhonemize,
  };
}

function fileNameFromUrl(url: string): string {
  return url.split('/').pop() || 'model.bin';
}

async function getOpfsDir(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(STORAGE_DIR, { create: true });
  } catch {
    return null;
  }
}

async function readCachedFile(url: string): Promise<ArrayBuffer | null> {
  const filename = fileNameFromUrl(url);
  const dir = await getOpfsDir();
  if (dir) {
    try {
      const handle = await dir.getFileHandle(filename);
      const file = await handle.getFile();
      if (file.size > 0) return await file.arrayBuffer();
    } catch {
      // Not stored in OPFS
    }
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(STORAGE_DIR);
      const hit = await cache.match(url);
      if (hit) return await hit.arrayBuffer();
    } catch {
      // Cache API unavailable
    }
  }
  return null;
}

async function writeCachedFile(url: string, blob: Blob): Promise<void> {
  const filename = fileNameFromUrl(url);
  const dir = await getOpfsDir();
  if (dir) {
    try {
      const handle = await dir.getFileHandle(filename, { create: true });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch {
      // Fallback to Cache API
    }
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(STORAGE_DIR);
      await cache.put(
        url,
        new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream' } })
      );
    } catch {
      // Ignore storage quota failures
    }
  }
}

async function removeCachedFile(url: string): Promise<void> {
  const filename = fileNameFromUrl(url);
  const dir = await getOpfsDir();
  if (dir) {
    try {
      await dir.removeEntry(filename);
    } catch {}
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(STORAGE_DIR);
      await cache.delete(url);
    } catch {}
  }
}

async function fetchWithProgress(
  url: string,
  onProgress?: (pct: number, label: string) => void,
  label = 'Baixando modelo neural...'
): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Falha ao baixar voz neural (${res.status}).`);
  }
  const total = Number(res.headers.get('content-length') || 0);
  const reader = res.body?.getReader();
  if (!reader) {
    const blob = await res.blob();
    onProgress?.(100, label);
    return blob;
  }
  const chunks: BlobPart[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (total > 0) {
      onProgress?.(Math.min(99, Math.round((loaded / total) * 100)), label);
    }
  }
  onProgress?.(100, label);
  return new Blob(chunks, {
    type: res.headers.get('content-type') || 'application/octet-stream',
  });
}

function encodePcmToWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const headerSize = 44;
  const buffer = new ArrayBuffer(headerSize + samples.length * 2);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = headerSize;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return buffer;
}

export async function getCachedPiperVoices(): Promise<PiperVoiceId[]> {
  const cached: PiperVoiceId[] = [];
  for (const voice of PIPER_PT_VOICES) {
    const hasModel = await readCachedFile(voice.modelUrl);
    const hasConfig = await readCachedFile(voice.configUrl);
    if (hasModel && hasConfig) {
      cached.push(voice.id);
    }
  }
  return cached;
}

export async function downloadPiperVoiceModel(
  voiceId: PiperVoiceId,
  onProgress?: (pct: number, label: string) => void
): Promise<void> {
  const meta = getVoiceMeta(voiceId);
  onProgress?.(2, `Baixando configuração de ${meta.label}...`);
  const cfgBlob = await fetchWithProgress(meta.configUrl, undefined, 'Configuração');
  await writeCachedFile(meta.configUrl, cfgBlob);

  const modelBlob = await fetchWithProgress(
    meta.modelUrl,
    onProgress,
    `Baixando ${meta.label} (~${meta.approxMb} MB)...`
  );
  await writeCachedFile(meta.modelUrl, modelBlob);
}

export async function deletePiperVoiceModel(voiceId: PiperVoiceId): Promise<void> {
  const meta = getVoiceMeta(voiceId);
  sessionCache.delete(voiceId);
  await Promise.all([removeCachedFile(meta.modelUrl), removeCachedFile(meta.configUrl)]);
}

async function ensureSessionForVoice(
  voiceId: PiperVoiceId,
  onProgress?: (pct: number, label: string) => void
): Promise<{
  session: OrtSession;
  config: PiperModelConfig;
  ort: OrtGlobal;
  createPiperPhonemize: CreatePiperPhonemizeFn;
}> {
  const { ort, createPiperPhonemize } = await ensureRuntimes();
  const cachedEntry = sessionCache.get(voiceId);
  if (cachedEntry) {
    return { ...cachedEntry, ort, createPiperPhonemize };
  }

  const meta = getVoiceMeta(voiceId);
  let cfgBuf = await readCachedFile(meta.configUrl);
  let modelBuf = await readCachedFile(meta.modelUrl);

  if (!cfgBuf || !modelBuf) {
    await downloadPiperVoiceModel(voiceId, onProgress);
    cfgBuf = await readCachedFile(meta.configUrl);
    modelBuf = await readCachedFile(meta.modelUrl);
  }
  if (!cfgBuf || !modelBuf) {
    throw new Error('Modelo neural indisponível após o download.');
  }

  onProgress?.(100, `Inicializando IA local (${meta.label})...`);
  const config = JSON.parse(new TextDecoder().decode(cfgBuf)) as PiperModelConfig;
  const session = await ort.InferenceSession.create(modelBuf);
  sessionCache.set(voiceId, { session, config });

  return { session, config, ort, createPiperPhonemize };
}

export async function synthesizePiperWavBuffer(
  text: string,
  voiceId: PiperVoiceId,
  onProgress?: (pct: number, label: string) => void
): Promise<ArrayBuffer> {
  const cleanText = text.replace(/\s+/g, ' ').trim();
  if (!cleanText) {
    throw new Error('Texto vazio para síntese neural.');
  }

  const { session, config, ort, createPiperPhonemize } = await ensureSessionForVoice(
    voiceId,
    onProgress
  );

  const phonemeIds = await new Promise<number[]>((resolve, reject) => {
    let resolved = false;
    createPiperPhonemize({
      print: (line) => {
        try {
          const parsed = JSON.parse(line) as { phoneme_ids?: number[] };
          if (Array.isArray(parsed.phoneme_ids)) {
            resolved = true;
            resolve(parsed.phoneme_ids);
          }
        } catch (err) {
          reject(err);
        }
      },
      printErr: (errLine) => {
        if (!resolved && /error|fail/i.test(errLine)) {
          reject(new Error(errLine));
        }
      },
      locateFile: (file) =>
        file.endsWith('.wasm')
          ? `${PIPER_WASM_BASE}.wasm`
          : file.endsWith('.data')
            ? `${PIPER_WASM_BASE}.data`
            : file,
    })
      .then((instance) => {
        instance.callMain([
          '-l',
          config.espeak?.voice || 'pt-br',
          '--input',
          JSON.stringify([{ text: cleanText }]),
          '--espeak_data',
          '/espeak-ng-data',
        ]);
      })
      .catch(reject);
  });

  const feeds: Record<string, unknown> = {
    input: new ort.Tensor('int64', phonemeIds, [1, phonemeIds.length]),
    input_lengths: new ort.Tensor('int64', [phonemeIds.length]),
    scales: new ort.Tensor('float32', [
      config.inference?.noise_scale ?? 0.667,
      config.inference?.length_scale ?? 1.0,
      config.inference?.noise_w ?? 0.8,
    ]),
  };

  if (config.speaker_id_map && Object.keys(config.speaker_id_map).length > 0) {
    feeds.sid = new ort.Tensor('int64', [0]);
  }

  const outputs = await session.run(feeds);
  const firstKey = Object.keys(outputs)[0];
  const samples = outputs[firstKey]?.data;
  if (!samples || !samples.length) {
    throw new Error('Saída de áudio neural vazia.');
  }

  const sampleRate = config.audio?.sample_rate || 22050;
  return encodePcmToWav(samples, sampleRate);
}
