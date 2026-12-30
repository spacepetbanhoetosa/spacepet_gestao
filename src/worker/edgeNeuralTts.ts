import {
  CLOUD_NEURAL_VOICES,
  type CloudVoiceId,
  type CloudVoiceMeta,
} from '../shared/types';

const BASE_HOST = 'speech.platform.bing.com/consumer/speech/synthesize/readaloud';
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const CHROMIUM_MAJOR_VERSION = '143';
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const OUTPUT_FORMAT = 'audio-24khz-96kbitrate-mono-mp3';
const WIN_EPOCH = 11644473600;

const SHA256_INITIAL: readonly number[] = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

const SHA256_STATE: readonly number[] = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a,
  0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
];

const SHA256_SCHEDULE: readonly number[] = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba,
  0xa622ee8c, 0xd1dd9491, 0xc0dd25a0, 0xf9e70ab6,
  0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33,
  0xd258b060, 0x72766564,
];

const SHA256_ROUND_CONSTANTS: readonly number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const SHA256_ADJUSTMENT = 0xc9dc06a7;
const SHA256_BLOCK_CONSTANTS: readonly number[] = [
  ...SHA256_ROUND_CONSTANTS.slice(0, 14),
  SHA256_ADJUSTMENT,
  ...SHA256_ROUND_CONSTANTS.slice(15),
];
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;

const CS64_COEFFICIENTS: readonly (readonly [number, number])[] = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

let clockSkewSeconds = 0;

function rotr32(v: number, n: number): number {
  return ((v >>> n) | (v << (32 - n))) >>> 0;
}

function rol16(v: number): number {
  return ((v << 16) | (v >>> 16)) >>> 0;
}

function sigma0(v: number): number {
  return (rotr32(v, 7) ^ rotr32(v, 18) ^ (v >>> 3)) >>> 0;
}

function sigma1(v: number): number {
  return (rotr32(v, 17) ^ rotr32(v, 19) ^ (v >>> 10)) >>> 0;
}

function expandSha256Schedule(words: number[], firstWord = 16): void {
  for (let i = firstWord; i < 64; i++) {
    words.push(
      (sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16]) >>> 0
    );
  }
}

function sha256Rounds(
  state: readonly number[],
  words: readonly number[],
  firstRound = 0
): number[] {
  let [a, b, c, d, e, f, g, h] = state;
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : SHA256_ROUND_CONSTANTS;
  for (let i = firstRound; i < 64; i++) {
    const bigS1 = (rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)) >>> 0;
    const ch = (g ^ (e & (f ^ g))) >>> 0;
    const t1 = (h + bigS1 + ch + constants[i] + words[i]) >>> 0;
    const bigS0 = (rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)) >>> 0;
    const maj = ((a & b) | (c & (a | b))) >>> 0;
    const t2 = (bigS0 + maj) >>> 0;

    h = g;
    g = f;
    f = e;
    e = (d + t1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) >>> 0;
  }
  return [a, b, c, d, e, f, g, h];
}

function sha256Init(data: Uint8Array): number[] {
  const words = new Array<number>(14).fill(0);
  words.push(((data[0] << 16) | (data[1] << 8) | data[2]) >>> 0);
  words.push(((data[3] << 24) | (data[4] << 16) | (data[5] << 8) | data[6]) >>> 0);

  for (let i = 16; i < 30; i++) {
    let val = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) {
      val = (val + (i === 16 ? (sigma1(words[i - 2]) ^ SHA256_SIGMA1_ADJUSTMENT) >>> 0 : sigma1(words[i - 2]))) >>> 0;
    }
    if (i - 7 >= 14) {
      val = (val + words[i - 7]) >>> 0;
    }
    if (i - 15 >= 14) {
      val = (val + (i === 29 ? (sigma0(words[i - 15]) ^ SHA256_SIGMA0_ADJUSTMENT) >>> 0 : sigma0(words[i - 15]))) >>> 0;
    }
    words.push(val >>> 0);
  }
  words.push(
    (sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + SHA256_ADJUSTMENT - SHA256_ROUND_CONSTANTS[14]) >>> 0
  );
  expandSha256Schedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, idx) => (x + working[idx]) >>> 0);
}

function customSha256Digest(data: Uint8Array): Uint8Array {
  if (data.length < 7) {
    throw new Error('Token salt must contain at least seven bytes');
  }
  const totalLen = 57 + data.length;
  const tail = data.slice(7);
  const padZeroCount = ((55 - totalLen) % 64 + 64) % 64;
  const padded = new Uint8Array(tail.length + 1 + padZeroCount + 8);
  padded.set(tail, 0);
  padded[tail.length] = 0x80;
  const view = new DataView(padded.buffer);
  const bitLen = BigInt(totalLen) * 8n;
  view.setBigUint64(padded.length - 8, bitLen, false);

  let state = sha256Init(data.slice(0, 7));
  for (let offset = 0; offset < padded.length; offset += 64) {
    const words: number[] = [];
    for (let j = 0; j < 16; j++) {
      words.push(view.getUint32(offset + j * 4, false));
    }
    expandSha256Schedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = state.map((x, idx) => (x + working[idx]) >>> 0);
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, state[i] >>> 0, false);
  }
  return out;
}

function wordsLe4Even(data: Uint8Array): number[] {
  const pad = ((4 - (data.length % 4)) % 4);
  const buf = new Uint8Array(data.length + pad);
  buf.set(data, 0);
  const view = new DataView(buf.buffer);
  const words: number[] = [];
  for (let i = 0; i < buf.length; i += 4) {
    words.push(view.getUint32(i, true));
  }
  if (words.length % 2 === 1) words.push(0);
  return words;
}

function cs64Digest(data: Uint8Array, digest: Uint8Array): [number, number] {
  const dv = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const keyA = (dv.getUint32(0, true) | 1) >>> 0;
  const keyB = (dv.getUint32(4, true) | 1) >>> 0;
  const factorA = Math.imul(keyA, CS64_FACTOR) >>> 0;
  const factorB = Math.imul(keyB, CS64_FACTOR) >>> 0;

  const terms: number[] = CS64_COEFFICIENTS.map(
    ([coeff], idx) => Math.imul(coeff, idx % 2 === 0 ? factorA : factorB) >>> 0
  );
  const offsets: number[] = CS64_COEFFICIENTS.map(([, offset]) => offset >>> 0);

  const prefixed = new Uint8Array(data.length + 1);
  prefixed[0] = 0;
  prefixed.set(data, 1);

  const words = wordsLe4Even(prefixed);
  for (let idx = 0; idx < words.length; idx++) {
    const w = words[idx] >>> 0;
    let term = Math.imul(w, idx % 2 === 0 ? keyA : keyB) >>> 0;
    let offset = Math.imul(rol16(w), idx % 2 === 0 ? 0xef0569fb : 0xc31713db) >>> 0;
    if (idx === 0) {
      term = (term + Math.imul(CS64_ADJUSTMENT0, factorA)) >>> 0;
      offset = (offset + CS64_ADJUSTMENT1) >>> 0;
    }
    terms.push(term);
    offsets.push(offset);
  }

  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;

  for (let idx = 0; idx < terms.length; idx += 2) {
    const x = terms[idx];
    const y = terms[idx + 1];

    let t = rol16((offsets[idx] + x) >>> 0);
    let q = Math.imul(t, 0x76f50f34) >>> 0;
    swapAcc = (swapAcc + Math.imul(rol16(q), 0xc3efea97) + q) >>> 0;

    t = rol16((offsets[idx + 1] + y) >>> 0);
    q = Math.imul(t, 0x1881ce3c) >>> 0;
    swapLast = (Math.imul(rol16(q), 0x35bd1ec9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;

    state = (Math.imul(state, keyA) + x) >>> 0;
    state = Math.imul(rol16(state), 0xcf98b111) >>> 0;
    state = Math.imul(rol16(state), 0x87085b9f) >>> 0;
    state = Math.imul(rol16(state), 0x12ceb96d) >>> 0;
    state = Math.imul(rol16(state), 0x257e1d83) >>> 0;
    acc = (acc + state) >>> 0;

    t = (Math.imul(state, keyB) + y) >>> 0;
    t = Math.imul(rol16(t), 0xa27416f5) >>> 0;
    t = Math.imul(rol16(t), 0xd38396ff) >>> 0;
    state = Math.imul(rol16(Math.imul(rol16(t), 0x7c932b89) >>> 0), 0xbfa49f69) >>> 0;
    acc = (acc + state) >>> 0;
  }

  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}

function bytesToHexUpper(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out.toUpperCase();
}

export function generateSecMsGecV2(unixTimestampSec?: number): string {
  const baseSec =
    typeof unixTimestampSec === 'number' && Number.isFinite(unixTimestampSec)
      ? Math.floor(unixTimestampSec)
      : Math.floor(Date.now() / 1000 + clockSkewSeconds);
  let ticks = baseSec + WIN_EPOCH;
  ticks -= ticks % 300;
  const ticks100ns = BigInt(ticks) * 10000000n;
  const strToHash = `${ticks100ns.toString()}${TRUSTED_CLIENT_TOKEN}`;
  const data = new TextEncoder().encode(strToHash);
  const digest = customSha256Digest(data);
  const [csA, csB] = cs64Digest(data, digest);
  const csBytes = new Uint8Array(8);
  const csView = new DataView(csBytes.buffer);
  csView.setUint32(0, csA, true);
  csView.setUint32(4, csB, true);
  return `${bytesToHexUpper(csBytes)}-${bytesToHexUpper(digest)}`;
}

function randomHex32(lower = false): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  const hex = bytesToHexUpper(buf);
  return lower ? hex.toLowerCase() : hex;
}

const UTC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const UTC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function edgeDateString(): string {
  const d = new Date(Date.now() + clockSkewSeconds * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${UTC_DAYS[d.getUTCDay()]} ${UTC_MONTHS[d.getUTCMonth()]} ` +
    `${pad(d.getUTCDate())} ${d.getUTCFullYear()} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ` +
    `GMT+0000 (Coordinated Universal Time)`
  );
}

function sanitizeForSsml(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatProsodyRate(rate?: number, baseRatePct = 0): string {
  const safe = Number.isFinite(rate) ? Math.min(1.5, Math.max(0.85, Number(rate))) : 1.0;
  const pct = Math.max(-15, Math.min(55, Math.round((safe - 1) * 100) + Math.round(baseRatePct)));
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

export function formatProsodyPitch(pitch?: number, basePitchHz = 0): string {
  const safe = Number.isFinite(pitch) ? Math.min(1.15, Math.max(0.85, Number(pitch))) : 1.0;
  const hz = Math.max(-18, Math.min(14, Math.round((safe - 1) * 50) + Math.round(basePitchHz)));
  return hz >= 0 ? `+${hz}Hz` : `${hz}Hz`;
}

function findVoiceMeta(voiceId: CloudVoiceId): CloudVoiceMeta {
  return CLOUD_NEURAL_VOICES.find((v) => v.id === voiceId) || CLOUD_NEURAL_VOICES[0];
}

function concatBytes(chunks: Uint8Array[]): ArrayBuffer {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged.buffer;
}

function adjustClockSkewFromResponse(res: Response): boolean {
  const serverDateStr = res.headers.get('Date');
  if (!serverDateStr) return false;
  const serverMs = Date.parse(serverDateStr);
  if (!Number.isFinite(serverMs)) return false;
  const diffSec = Math.round((serverMs - Date.now()) / 1000);
  if (Math.abs(diffSec) > 60) {
    clockSkewSeconds = diffSec;
    return true;
  }
  return false;
}

interface EdgeSynthesisHooks {
  onFirstAudio?: () => void;
  signal?: AbortSignal;
}

async function runSingleEdgeSynthesis(
  meta: CloudVoiceMeta,
  text: string,
  rate?: number,
  pitch?: number,
  allowClockRetry = true,
  hooks?: EdgeSynthesisHooks
): Promise<ArrayBuffer> {
  if (hooks?.signal?.aborted) {
    throw new Error(`Edge Neural aborted (${meta.upstreamVoice})`);
  }

  const connId = randomHex32(true);
  const gec = generateSecMsGecV2();
  const muid = randomHex32(false);
  const url =
    `https://${BASE_HOST}/edge/v1` +
    `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
    `&ConnectionId=${connId}` +
    `&Sec-MS-GEC=${gec}` +
    `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;

  const resp = await fetch(url, {
    headers: {
      Upgrade: 'websocket',
      Pragma: 'no-cache',
      'Cache-Control': 'no-cache',
      Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
      'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR_VERSION}.0.0.0`,
      'Accept-Language': 'en-US,en;q=0.9',
      Cookie: `muid=${muid};`,
    },
  });

  if (hooks?.signal?.aborted) {
    if ('webSocket' in resp && resp.webSocket) {
      try {
        resp.webSocket.accept();
        resp.webSocket.close(1000, 'hedged_abort');
      } catch {}
    }
    throw new Error(`Edge Neural aborted (${meta.upstreamVoice})`);
  }

  if (resp.status !== 101 || !('webSocket' in resp) || !resp.webSocket) {
    if (allowClockRetry && adjustClockSkewFromResponse(resp)) {
      return runSingleEdgeSynthesis(meta, text, rate, pitch, false, hooks);
    }
    throw new Error(`Edge Neural handshake failed (${resp.status})`);
  }

  const ws = resp.webSocket;
  try {
    ws.binaryType = 'arraybuffer';
  } catch {}
  ws.accept();

  const decoder = new TextDecoder();
  const audioChunks: Uint8Array[] = [];
  const seenTypes = new Set<string>();
  const seenPaths: string[] = [];
  let binaryQueue: Promise<void> = Promise.resolve();
  let turnEndReceived = false;
  let firstAudioFired = false;

  const processBinaryBytes = (bytes: Uint8Array) => {
    if (bytes.byteLength < 2) return;
    const headerLen = (bytes[0] << 8) | bytes[1];
    if (2 + headerLen > bytes.byteLength) return;
    const headerStr = decoder.decode(bytes.subarray(2, 2 + headerLen));
    if (headerStr.includes('Path:audio')) {
      const payload = bytes.subarray(2 + headerLen);
      if (payload.byteLength > 0) {
        if (!firstAudioFired) {
          firstAudioFired = true;
          hooks?.onFirstAudio?.();
        }
        audioChunks.push(payload.slice());
      }
    } else if (seenPaths.length < 6) {
      seenPaths.push(headerStr.slice(0, 60));
    }
  };

  return new Promise<ArrayBuffer>((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      finish(new Error(`Edge Neural aborted (${meta.upstreamVoice})`));
    };
    const finish = (err: unknown | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      hooks?.signal?.removeEventListener('abort', onAbort);
      try {
        ws.close(1000, err ? 'hedged_abort' : 'done');
      } catch {}
      if (err) {
        reject(err);
      } else if (audioChunks.length === 0) {
        reject(
          new Error(
            `No audio from ${meta.upstreamVoice} (turnEnd=${turnEndReceived}, types=${Array.from(seenTypes).join(',')}, paths=${seenPaths.join('|')})`
          )
        );
      } else {
        resolve(concatBytes(audioChunks));
      }
    };

    hooks?.signal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      finish(new Error(`Edge Neural timeout (${meta.upstreamVoice}, chunks=${audioChunks.length})`));
    }, 6500);

    ws.addEventListener('message', (event: MessageEvent) => {
      if (settled) return;
      const d = event.data as unknown;
      if (typeof d === 'string') {
        seenTypes.add('string');
        const pathMatch = /Path:([^\r\n]+)/.exec(d);
        if (pathMatch && seenPaths.length < 8) seenPaths.push(pathMatch[1]);
        if (d.includes('Path:turn.end')) {
          turnEndReceived = true;
          void binaryQueue.then(() => finish(null));
        }
        return;
      }
      if (d instanceof ArrayBuffer) {
        seenTypes.add('arraybuffer');
        processBinaryBytes(new Uint8Array(d));
      } else if (ArrayBuffer.isView(d)) {
        seenTypes.add('view');
        processBinaryBytes(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
      } else if (typeof Blob !== 'undefined' && d instanceof Blob) {
        seenTypes.add('blob');
        binaryQueue = binaryQueue.then(async () => {
          const buf = await d.arrayBuffer();
          processBinaryBytes(new Uint8Array(buf));
        });
      } else {
        seenTypes.add(typeof d);
      }
    });

    ws.addEventListener('error', () => {
      finish(new Error(`Edge Neural WebSocket error (${meta.upstreamVoice})`));
    });

    ws.addEventListener('close', (ev: CloseEvent) => {
      if (!settled) {
        void binaryQueue.then(() => {
          if (audioChunks.length > 0) finish(null);
          else {
            finish(
              new Error(
                `Edge Neural closed early (${meta.upstreamVoice}, code=${ev?.code}, reason=${ev?.reason || ''}, types=${Array.from(seenTypes).join(',')}, paths=${seenPaths.join('|')})`
              )
            );
          }
        });
      }
    });

    try {
      const ts = edgeDateString();
      const configMsg =
        `X-Timestamp:${ts}\r\n` +
        `Content-Type:application/json; charset=utf-8\r\n` +
        `Path:speech.config\r\n\r\n` +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: {
                  // Required for pt-BR-AntonioNeural at 24 kHz / 96 kbps on Edge Read-Aloud.
                  sentenceBoundaryEnabled: 'true',
                  wordBoundaryEnabled: 'false',
                },
                outputFormat: OUTPUT_FORMAT,
              },
            },
          },
        }) +
        '\r\n';
      ws.send(configMsg);

      const escaped = sanitizeForSsml(text);
      // Keep xml:lang='en-US' on <speak> so Edge Read-Aloud does not drop pt-BR-AntonioNeural with code 1006.
      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
        `<voice name='${meta.upstreamVoice}'>` +
        `<prosody pitch='${formatProsodyPitch(pitch, meta.basePitchHz ?? 0)}' rate='${formatProsodyRate(rate, meta.baseRatePct ?? 0)}' volume='+0%'>` +
        escaped +
        `</prosody></voice></speak>`;

      const ssmlMsg =
        `X-RequestId:${randomHex32(true)}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${ts}Z\r\n` +
        `Path:ssml\r\n\r\n` +
        ssml;
      ws.send(ssmlMsg);
    } catch (sendErr) {
      finish(sendErr);
    }
  });
}

async function runHedgedEdgeSynthesis(
  meta: CloudVoiceMeta,
  text: string,
  rate?: number,
  pitch?: number
): Promise<ArrayBuffer> {
  const MAX_ATTEMPTS = 3;
  const controller = new AbortController();
  let settled = false;
  let firstAudioSeen = false;
  let launched = 0;
  let failed = 0;
  let lastErr: unknown = new Error(`Edge Neural hedged failure (${meta.upstreamVoice})`);
  const timers: ReturnType<typeof setTimeout>[] = [];

  const clearTimers = () => {
    for (const t of timers) clearTimeout(t);
    timers.length = 0;
  };

  return new Promise<ArrayBuffer>((resolve, reject) => {
    const launch = () => {
      if (settled || launched >= MAX_ATTEMPTS) return;
      launched += 1;
      runSingleEdgeSynthesis(meta, text, rate, pitch, true, {
        signal: controller.signal,
        onFirstAudio: () => {
          firstAudioSeen = true;
          clearTimers();
        },
      }).then(
        (audio) => {
          if (settled) return;
          settled = true;
          clearTimers();
          controller.abort();
          resolve(audio);
        },
        (err) => {
          if (settled) return;
          failed += 1;
          lastErr = err;
          if (launched < MAX_ATTEMPTS) {
            launch();
          } else if (failed >= MAX_ATTEMPTS) {
            settled = true;
            clearTimers();
            reject(lastErr);
          }
        }
      );
    };

    launch();
    timers.push(
      setTimeout(() => {
        if (!settled && !firstAudioSeen && launched < 2) launch();
      }, 550)
    );
    timers.push(
      setTimeout(() => {
        if (!settled && !firstAudioSeen && launched < 3) launch();
      }, 1150)
    );
  });
}

export async function synthesizeEdgeNeuralMp3(opts: {
  text: string;
  voiceId: CloudVoiceId;
  rate?: number;
  pitch?: number;
}): Promise<{ audio: ArrayBuffer; usedVoice: string }> {
  const primary = findVoiceMeta(opts.voiceId);
  const synthesizeMeta = (meta: CloudVoiceMeta) =>
    meta.hedged
      ? runHedgedEdgeSynthesis(meta, opts.text, opts.rate, opts.pitch)
      : runSingleEdgeSynthesis(meta, opts.text, opts.rate, opts.pitch);

  const fallbackChain: CloudVoiceId[] =
    primary.id === 'thalita_stella_hd'
      ? ['thalita_natural_hd', 'francisca_studio_hd']
      : primary.id === 'duarte_portugal_hd'
        ? ['antonio_jarvis_hd']
        : primary.id === 'francisca_studio_hd'
          ? ['thalita_natural_hd']
          : ['francisca_studio_hd', 'thalita_natural_hd'];

  const candidates = [primary.id, ...fallbackChain.filter((id) => id !== primary.id)];
  let lastErr: unknown;
  for (const id of candidates) {
    const meta = findVoiceMeta(id);
    try {
      const audio = await synthesizeMeta(meta);
      return { audio, usedVoice: meta.id };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Edge Neural synthesis failed');
}
