import { describe, expect, it } from 'vitest';
import {
  CLOUD_NEURAL_VOICES,
  DEFAULT_ASSISTANT_CONFIG,
  resolveCloudVoiceId,
  type CloudVoiceId,
} from '../../shared/types';
import {
  formatProsodyPitch,
  formatProsodyRate,
  generateSecMsGecV2,
} from '../edgeNeuralTts';

describe('edgeNeuralTts DRM v2', () => {
  it('matches the exact reference Sec-MS-GEC v2 vector for timestamp 1798553500', () => {
    expect(generateSecMsGecV2(1798553500)).toBe(
      '9385665B92A34CCB-7097ED9AD1CBCA5A33DA81F0345D788CECA70A6C5B8D0EFF2929B280C9072589'
    );
  });

  it('rounds timestamps into 5-minute buckets', () => {
    const a = generateSecMsGecV2(1798553500);
    const b = generateSecMsGecV2(1798553599);
    expect(a).toBe(b);
  });

  it('returns uppercase CS64-SHA256 format with exact length 81', () => {
    const token = generateSecMsGecV2(1798553800);
    expect(token).toMatch(/^[0-9A-F]{16}-[0-9A-F]{64}$/);
  });
});

describe('native pt-BR voice catalog & migration', () => {
  it('ensures every pt-BR voice uses a genuine pt-BR-* upstream neural model', () => {
    const ptBrVoices = CLOUD_NEURAL_VOICES.filter((v) => v.xmlLang === 'pt-BR');
    expect(ptBrVoices.length).toBeGreaterThanOrEqual(6);
    for (const v of ptBrVoices) {
      expect(v.upstreamVoice.startsWith('pt-BR-')).toBe(true);
      expect(v.localeBadge).toBe('pt-BR Nativo');
    }
    expect(
      CLOUD_NEURAL_VOICES.some((v) => /^(en-US|it-IT|fr-FR)-/.test(v.upstreamVoice))
    ).toBe(false);
    expect(DEFAULT_ASSISTANT_CONFIG.cloudVoiceId).toBe('antonio_jarvis_hd');
  });

  it('migrates legacy foreign-locale voice IDs to native pt-BR equivalents', () => {
    expect(resolveCloudVoiceId({ cloudVoiceId: 'brian_jarvis_hd' as CloudVoiceId })).toBe(
      'antonio_jarvis_hd'
    );
    expect(resolveCloudVoiceId({ cloudVoiceId: 'giuseppe_executivo_hd' as CloudVoiceId })).toBe(
      'antonio_comercial_hd'
    );
    expect(resolveCloudVoiceId({ cloudVoiceId: 'william_mordomo_hd' as CloudVoiceId })).toBe(
      'antonio_mordomo_hd'
    );
    expect(resolveCloudVoiceId({ persona: 'stella' })).toBe('thalita_stella_hd');
    expect(resolveCloudVoiceId({ persona: 'direto' })).toBe('antonio_comercial_hd');
    expect(resolveCloudVoiceId({ cloudLangVariant: 'pt-PT' })).toBe('duarte_portugal_hd');
  });

  it('combines per-voice base offsets with user pitch and rate sliders safely', () => {
    expect(formatProsodyPitch(1.0, -7)).toBe('-7Hz');
    expect(formatProsodyPitch(0.9, -11)).toBe('-16Hz');
    expect(formatProsodyPitch(0.85, -11)).toBe('-18Hz'); // clamped lower bound
    expect(formatProsodyPitch(1.15, 10)).toBe('+14Hz'); // clamped upper bound

    expect(formatProsodyRate(1.02, 2)).toBe('+4%');
    expect(formatProsodyRate(1.0, 7)).toBe('+7%');
    expect(formatProsodyRate(0.85, -2)).toBe('-15%'); // clamped lower bound
    expect(formatProsodyRate(1.5, 10)).toBe('+55%'); // clamped upper bound
  });
});
