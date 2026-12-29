import { describe, expect, it } from 'vitest';
import { generateSecMsGecV2 } from '../edgeNeuralTts';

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
