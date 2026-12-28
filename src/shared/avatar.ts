export type AvatarSilhouette = 'dog_floppy' | 'dog_pointy' | 'dog_pug' | 'cat';
export type AvatarPattern = 'solid' | 'patch_eye' | 'white_chest' | 'stripes';
export type AvatarHelmet = 'crystal_bubble' | 'neon_visor' | 'star_crown' | 'none';
export type AvatarAccessory = 'laco' | 'gravata' | 'bandana' | 'hero_cape';
export type AvatarPower = 'bubble_blaster' | 'comet_dash' | 'shield_argan';

export interface PetAvatarConfig {
  silhouette: AvatarSilhouette;
  coatColor: string;
  pattern: AvatarPattern;
  helmet: AvatarHelmet;
  accessory: AvatarAccessory;
  power: AvatarPower;
}

export const COAT_PALETTE: Array<{ label: string; hex: string }> = [
  { label: 'Caramelo', hex: '#D98A3C' },
  { label: 'Branco Lunar', hex: '#F4F6FA' },
  { label: 'Preto Estelar', hex: '#262B38' },
  { label: 'Chocolate', hex: '#6B442A' },
  { label: 'Dourado', hex: '#E8B44F' },
  { label: 'Cinza Azulado', hex: '#7B8CA6' },
  { label: 'Creme', hex: '#EDD5B3' },
  { label: 'Ruivo', hex: '#C95B2B' },
];

export const SILHOUETTE_OPTIONS: Array<{ id: AvatarSilhouette; label: string; hint: string }> = [
  { id: 'dog_floppy', label: 'Orelhinha Caída', hint: 'Shih Tzu, Lhasa, Golden, Maltês' },
  { id: 'dog_pointy', label: 'Orelha Em Pé', hint: 'Spitz, Husky, Pastor, Pinscher' },
  { id: 'dog_pug', label: 'Focinho Fofo', hint: 'Pug, Bulldog Francês, Boston' },
  { id: 'cat', label: 'Felino Estelar', hint: 'Persa, Siamês, Ragdoll, SRD' },
];

export const PATTERN_OPTIONS: Array<{ id: AvatarPattern; label: string }> = [
  { id: 'solid', label: 'Pelagem Lisa' },
  { id: 'patch_eye', label: 'Manchinha no Olho' },
  { id: 'white_chest', label: 'Peitinho Claro' },
  { id: 'stripes', label: 'Listras / Tigrado' },
];

export const HELMET_OPTIONS: Array<{ id: AvatarHelmet; label: string }> = [
  { id: 'crystal_bubble', label: 'Capacete Bolha' },
  { id: 'neon_visor', label: 'Visor Orbital' },
  { id: 'star_crown', label: 'Coroa Estelar' },
  { id: 'none', label: 'Sem Capacete' },
];

export const ACCESSORY_OPTIONS: Array<{ id: AvatarAccessory; label: string }> = [
  { id: 'laco', label: 'Laço Estelar' },
  { id: 'gravata', label: 'Gravata' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'hero_cape', label: 'Capa Herói' },
];

export const POWER_OPTIONS: Array<{ id: AvatarPower; label: string; desc: string }> = [
  {
    id: 'bubble_blaster',
    label: 'Canhão de Ozônio',
    desc: 'Dispara bolhas mais rápidas para purificar monstrinhos de lama!',
  },
  {
    id: 'comet_dash',
    label: 'Turbo Cometa',
    desc: 'Recarga de dash ultrarrápida e atração maior de petiscos.',
  },
  {
    id: 'shield_argan',
    label: 'Escudo de Argan',
    desc: 'Começa cada corrida protegido por 1 bolha de hidratação.',
  },
];

const VALID_SILHOUETTES = new Set<AvatarSilhouette>(['dog_floppy', 'dog_pointy', 'dog_pug', 'cat']);
const VALID_PATTERNS = new Set<AvatarPattern>(['solid', 'patch_eye', 'white_chest', 'stripes']);
const VALID_HELMETS = new Set<AvatarHelmet>(['crystal_bubble', 'neon_visor', 'star_crown', 'none']);
const VALID_ACCESSORIES = new Set<AvatarAccessory>(['laco', 'gravata', 'bandana', 'hero_cape']);
const VALID_POWERS = new Set<AvatarPower>(['bubble_blaster', 'comet_dash', 'shield_argan']);
const VALID_HEX = new Set(COAT_PALETTE.map((c) => c.hex.toLowerCase()));

export const DEFAULT_AVATAR_CONFIG: PetAvatarConfig = {
  silhouette: 'dog_floppy',
  coatColor: '#D98A3C',
  pattern: 'white_chest',
  helmet: 'crystal_bubble',
  accessory: 'bandana',
  power: 'bubble_blaster',
};

function norm(input?: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function defaultAvatarFromPet(pet?: {
  species?: string;
  breed?: string;
  accessoryPref?: string;
}): PetAvatarConfig {
  const sp = norm(pet?.species);
  const br = norm(pet?.breed);

  let silhouette: AvatarSilhouette = 'dog_floppy';
  let coatColor = '#D98A3C';
  let pattern: AvatarPattern = 'white_chest';

  if (sp === 'gato' || /persa|siames|ragdoll|maine|felin|gato/.test(br)) {
    silhouette = 'cat';
    coatColor = /persa|ragdoll/.test(br) ? '#F4F6FA' : /siames/.test(br) ? '#EDD5B3' : '#7B8CA6';
    pattern = /calico|tricolor|tigr/.test(br) ? 'stripes' : 'patch_eye';
  } else if (/pug|bulldog|boston|boxer/.test(br)) {
    silhouette = 'dog_pug';
    coatColor = '#EDD5B3';
    pattern = 'solid';
  } else if (/spitz|lulu|husky|pastor|chihuahua|pinscher|corgi|akita|shiba/.test(br)) {
    silhouette = 'dog_pointy';
    coatColor = /husky/.test(br) ? '#7B8CA6' : /spitz|lulu/.test(br) ? '#C95B2B' : '#D98A3C';
    pattern = 'white_chest';
  } else if (/golden|labrador/.test(br)) {
    silhouette = 'dog_floppy';
    coatColor = '#E8B44F';
    pattern = 'solid';
  } else if (/maltes|poodle|bichon/.test(br)) {
    silhouette = 'dog_floppy';
    coatColor = '#F4F6FA';
    pattern = 'solid';
  } else if (/shih|lhasa|york/.test(br)) {
    silhouette = 'dog_floppy';
    coatColor = /york/.test(br) ? '#6B442A' : '#EDD5B3';
    pattern = 'patch_eye';
  }

  const accRaw = norm(pet?.accessoryPref);
  const accessory: AvatarAccessory =
    accRaw === 'laco'
      ? 'laco'
      : accRaw === 'gravata'
        ? 'gravata'
        : accRaw === 'bandana'
          ? 'bandana'
          : 'hero_cape';

  return {
    silhouette,
    coatColor,
    pattern,
    helmet: 'crystal_bubble',
    accessory,
    power: silhouette === 'cat' ? 'comet_dash' : 'bubble_blaster',
  };
}

export function sanitizeAvatarConfig(
  input: unknown,
  fallback: PetAvatarConfig = DEFAULT_AVATAR_CONFIG
): PetAvatarConfig {
  if (!input || typeof input !== 'object') return { ...fallback };
  const raw = input as Record<string, unknown>;

  const silhouette = VALID_SILHOUETTES.has(raw.silhouette as AvatarSilhouette)
    ? (raw.silhouette as AvatarSilhouette)
    : fallback.silhouette;

  const candidateHex = typeof raw.coatColor === 'string' ? raw.coatColor.trim() : '';
  const coatColor = VALID_HEX.has(candidateHex.toLowerCase())
    ? COAT_PALETTE.find((c) => c.hex.toLowerCase() === candidateHex.toLowerCase())?.hex || fallback.coatColor
    : fallback.coatColor;

  const pattern = VALID_PATTERNS.has(raw.pattern as AvatarPattern)
    ? (raw.pattern as AvatarPattern)
    : fallback.pattern;

  const helmet = VALID_HELMETS.has(raw.helmet as AvatarHelmet)
    ? (raw.helmet as AvatarHelmet)
    : fallback.helmet;

  const accessory = VALID_ACCESSORIES.has(raw.accessory as AvatarAccessory)
    ? (raw.accessory as AvatarAccessory)
    : fallback.accessory;

  const power = VALID_POWERS.has(raw.power as AvatarPower)
    ? (raw.power as AvatarPower)
    : fallback.power;

  return { silhouette, coatColor, pattern, helmet, accessory, power };
}
