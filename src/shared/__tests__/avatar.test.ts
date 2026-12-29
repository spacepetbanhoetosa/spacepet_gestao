import { describe, expect, it } from 'vitest';
import {
  AVATAR_PRESETS,
  COAT_PALETTE,
  DEFAULT_AVATAR_CONFIG,
  PATTERN_OPTIONS,
  POPULAR_PET_NAMES,
  SILHOUETTE_OPTIONS,
  defaultAvatarFromPet,
  isDefaultRosterName,
  normalizeHeroPetName,
  sanitizeAvatarConfig,
} from '../avatar';

describe('pet avatar engine', () => {
  it('infers appropriate silhouette, coat color and power from breed/species across all 10 types', () => {
    const persian = defaultAvatarFromPet({
      species: 'gato',
      breed: 'Persa Calico',
      accessoryPref: 'laco',
    });
    expect(persian.silhouette).toBe('cat_persian');
    expect(persian.coatColor).toBe('#F4F6FA');
    expect(persian.accessory).toBe('laco');
    expect(persian.power).toBe('comet_dash');

    const siamese = defaultAvatarFromPet({ species: 'gato', breed: 'Siamês' });
    expect(siamese.silhouette).toBe('cat');
    expect(siamese.coatColor).toBe('#EDD5B3');
    expect(siamese.power).toBe('comet_dash');

    const pug = defaultAvatarFromPet({ species: 'cao', breed: 'Pug', accessoryPref: 'gravata' });
    expect(pug.silhouette).toBe('dog_pug');
    expect(pug.coatColor).toBe('#EDD5B3');
    expect(pug.accessory).toBe('gravata');

    const poodle = defaultAvatarFromPet({ species: 'cao', breed: 'Poodle Toy' });
    expect(poodle.silhouette).toBe('dog_curly');
    expect(poodle.coatColor).toBe('#F4F6FA');

    const dachshund = defaultAvatarFromPet({ species: 'cao', breed: 'Dachshund' });
    expect(dachshund.silhouette).toBe('dog_dachshund');
    expect(dachshund.coatColor).toBe('#C95B2B');
    expect(dachshund.pattern).toBe('bicolor');

    const spitz = defaultAvatarFromPet({
      species: 'cao',
      breed: 'Spitz Alemão',
      accessoryPref: 'bandana',
    });
    expect(spitz.silhouette).toBe('dog_pointy');
    expect(spitz.coatColor).toBe('#C95B2B');

    const golden = defaultAvatarFromPet({ species: 'cao', breed: 'Golden Retriever' });
    expect(golden.silhouette).toBe('dog_floppy');
    expect(golden.coatColor).toBe('#E8B44F');

    const dalmata = defaultAvatarFromPet({ species: 'cao', breed: 'Dálmata' });
    expect(dalmata.silhouette).toBe('dog_floppy');
    expect(dalmata.pattern).toBe('spots');

    const bunny = defaultAvatarFromPet({ species: 'coelho', breed: 'Mini Lop' });
    expect(bunny.silhouette).toBe('bunny');
    expect(bunny.coatColor).toBe('#F4F6FA');

    const hamster = defaultAvatarFromPet({ species: 'roedor', breed: 'Porquinho da Índia' });
    expect(hamster.silhouette).toBe('hamster');
    expect(hamster.coatColor).toBe('#E09F7D');
    expect(hamster.pattern).toBe('bicolor');
    expect(hamster.power).toBe('shield_argan');

    const cockatiel = defaultAvatarFromPet({ species: 'ave', breed: 'Calopsita' });
    expect(cockatiel.silhouette).toBe('cockatiel');
    expect(cockatiel.coatColor).toBe('#FACC15');
    expect(cockatiel.power).toBe('comet_dash');
  });

  it('exposes charismatic hero roster names, callsigns, and normalizes legacy names safely', () => {
    expect(AVATAR_PRESETS).toHaveLength(8);
    expect(POPULAR_PET_NAMES.length).toBeGreaterThanOrEqual(10);

    for (const sil of SILHOUETTE_OPTIONS) {
      expect(sil.heroName.length).toBeGreaterThan(1);
      expect(sil.callsign.length).toBeGreaterThan(3);
    }

    for (const preset of AVATAR_PRESETS) {
      expect(preset.name.toLowerCase()).not.toContain('astronauta');
      expect(preset.callsign.length).toBeGreaterThan(3);
      expect(preset.breedLabel.length).toBeGreaterThan(2);
    }

    expect(normalizeHeroPetName('', 'dog_floppy')).toBe('Bento');
    expect(normalizeHeroPetName('Seu Pet', 'cockatiel')).toBe('Kiwi');
    expect(normalizeHeroPetName('Calopsita Estelar', 'cockatiel')).toBe('Kiwi');
    expect(normalizeHeroPetName('Salsicha Turbo', 'dog_dachshund')).toBe('Paçoca');
    expect(normalizeHeroPetName('Bolota', 'dog_pug')).toBe('Bolota');

    expect(isDefaultRosterName('Calopsita Estelar')).toBe(true);
    expect(isDefaultRosterName('Kiwi')).toBe(true);
    expect(isDefaultRosterName('Bolota')).toBe(false);
  });

  it('accepts all 10 silhouettes, 6 patterns, and 12 coat colors in sanitizeAvatarConfig', () => {
    expect(SILHOUETTE_OPTIONS).toHaveLength(10);
    expect(PATTERN_OPTIONS).toHaveLength(6);
    expect(COAT_PALETTE).toHaveLength(12);

    for (const s of SILHOUETTE_OPTIONS) {
      for (const p of PATTERN_OPTIONS) {
        const sanitized = sanitizeAvatarConfig({
          silhouette: s.id,
          pattern: p.id,
          coatColor: COAT_PALETTE[COAT_PALETTE.length - 1].hex,
          helmet: 'neon_visor',
          accessory: 'bandana',
          power: 'shield_argan',
        });
        expect(sanitized.silhouette).toBe(s.id);
        expect(sanitized.pattern).toBe(p.id);
        expect(sanitized.coatColor).toBe(COAT_PALETTE[COAT_PALETTE.length - 1].hex);
      }
    }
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
