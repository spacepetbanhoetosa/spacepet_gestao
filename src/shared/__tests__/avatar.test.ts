import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AVATAR_CONFIG,
  defaultAvatarFromPet,
  sanitizeAvatarConfig,
} from '../avatar';

describe('pet avatar engine', () => {
  it('infers appropriate silhouette, coat color and power from breed/species', () => {
    const cat = defaultAvatarFromPet({ species: 'gato', breed: 'Persa Calico', accessoryPref: 'laco' });
    expect(cat.silhouette).toBe('cat');
    expect(cat.coatColor).toBe('#F4F6FA');
    expect(cat.accessory).toBe('laco');
    expect(cat.power).toBe('comet_dash');

    const pug = defaultAvatarFromPet({ species: 'cao', breed: 'Pug', accessoryPref: 'gravata' });
    expect(pug.silhouette).toBe('dog_pug');
    expect(pug.coatColor).toBe('#EDD5B3');
    expect(pug.accessory).toBe('gravata');

    const spitz = defaultAvatarFromPet({ species: 'cao', breed: 'Spitz Alemão', accessoryPref: 'bandana' });
    expect(spitz.silhouette).toBe('dog_pointy');
    expect(spitz.coatColor).toBe('#C95B2B');

    const golden = defaultAvatarFromPet({ species: 'cao', breed: 'Golden Retriever' });
    expect(golden.silhouette).toBe('dog_floppy');
    expect(golden.coatColor).toBe('#E8B44F');
  });

  it('sanitizes malformed or untrusted avatar configs safely', () => {
    const result = sanitizeAvatarConfig({
      silhouette: 'dragon',
      coatColor: '#123456',
      pattern: 'stripes',
      helmet: 'star_crown',
      accessory: 'hero_cape',
      power: 'hacked',
    });

    expect(result.silhouette).toBe(DEFAULT_AVATAR_CONFIG.silhouette);
    expect(result.coatColor).toBe(DEFAULT_AVATAR_CONFIG.coatColor);
    expect(result.pattern).toBe('stripes');
    expect(result.helmet).toBe('star_crown');
    expect(result.accessory).toBe('hero_cape');
    expect(result.power).toBe(DEFAULT_AVATAR_CONFIG.power);
  });
});
