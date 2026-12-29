export type AvatarSilhouette =
  | 'dog_floppy'
  | 'dog_pointy'
  | 'dog_pug'
  | 'dog_curly'
  | 'dog_dachshund'
  | 'cat'
  | 'cat_persian'
  | 'bunny'
  | 'hamster'
  | 'cockatiel';

export type AvatarPattern = 'solid' | 'patch_eye' | 'white_chest' | 'stripes' | 'spots' | 'bicolor';
export type AvatarHelmet = 'crystal_bubble' | 'neon_visor' | 'star_crown' | 'none';
export type AvatarAccessory = 'laco' | 'gravata' | 'bandana' | 'hero_cape';
export type AvatarPower = 'bubble_blaster' | 'comet_dash' | 'shield_argan';
export type AvatarCategory = 'caes' | 'gatos' | 'exoticos';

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
  { label: 'Pérola Lilás', hex: '#C4B5FD' },
  { label: 'Amarelo Solar', hex: '#FACC15' },
  { label: 'Canela Rosado', hex: '#E09F7D' },
  { label: 'Cinza Chinchila', hex: '#94A3B8' },
];

export const SILHOUETTE_OPTIONS: Array<{
  id: AvatarSilhouette;
  label: string;
  hint: string;
  category: AvatarCategory;
  emoji: string;
}> = [
  {
    id: 'dog_floppy',
    label: 'Orelhinha Caída',
    hint: 'Shih Tzu, Golden, Maltês, Lhasa',
    category: 'caes',
    emoji: '🐶',
  },
  {
    id: 'dog_pointy',
    label: 'Orelha em Pé',
    hint: 'Spitz, Husky, Pastor, Pinscher',
    category: 'caes',
    emoji: '🐕',
  },
  {
    id: 'dog_pug',
    label: 'Focinho Braqui',
    hint: 'Pug, Bulldog Francês, Boston',
    category: 'caes',
    emoji: '🐾',
  },
  {
    id: 'dog_curly',
    label: 'Cão Cacheado',
    hint: 'Poodle, Bichon Frisé, Doodle',
    category: 'caes',
    emoji: '🐩',
  },
  {
    id: 'dog_dachshund',
    label: 'Salsicha & Corgi',
    hint: 'Dachshund, Basset, Corgi',
    category: 'caes',
    emoji: '🌭',
  },
  {
    id: 'cat',
    label: 'Felino Elegante',
    hint: 'Siamês, SRD, Bengal, Korat',
    category: 'gatos',
    emoji: '🐱',
  },
  {
    id: 'cat_persian',
    label: 'Felino Peludo',
    hint: 'Persa, Maine Coon, Ragdoll, Angorá',
    category: 'gatos',
    emoji: '🐈',
  },
  {
    id: 'bunny',
    label: 'Coelhinho Pet',
    hint: 'Mini Lop, Lionhead, Holandês',
    category: 'exoticos',
    emoji: '🐰',
  },
  {
    id: 'hamster',
    label: 'Hamster & Porquinho',
    hint: 'Sírio, Anão Russo, Porquinho-da-Índia',
    category: 'exoticos',
    emoji: '🐹',
  },
  {
    id: 'cockatiel',
    label: 'Calopsita & Ave',
    hint: 'Calopsita, Agapornis, Periquito',
    category: 'exoticos',
    emoji: '🦜',
  },
];

export const PATTERN_OPTIONS: Array<{ id: AvatarPattern; label: string }> = [
  { id: 'solid', label: 'Pelagem Lisa' },
  { id: 'patch_eye', label: 'Manchinha no Olho' },
  { id: 'white_chest', label: 'Peitinho Claro' },
  { id: 'stripes', label: 'Listras / Tigrado' },
  { id: 'spots', label: 'Pintinhas / Dálmata' },
  { id: 'bicolor', label: 'Fraquinha / Bicolor' },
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

export interface AvatarPreset {
  id: string;
  name: string;
  breedLabel: string;
  emoji: string;
  config: PetAvatarConfig;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'shihtzu_real',
    name: 'Shih Tzu Real',
    breedLabel: 'Shih Tzu',
    emoji: '🐶',
    config: {
      silhouette: 'dog_floppy',
      coatColor: '#EDD5B3',
      pattern: 'patch_eye',
      helmet: 'star_crown',
      accessory: 'laco',
      power: 'bubble_blaster',
    },
  },
  {
    id: 'poodle_pompom',
    name: 'Poodle Pompom',
    breedLabel: 'Poodle Toy',
    emoji: '🐩',
    config: {
      silhouette: 'dog_curly',
      coatColor: '#F4F6FA',
      pattern: 'solid',
      helmet: 'crystal_bubble',
      accessory: 'laco',
      power: 'shield_argan',
    },
  },
  {
    id: 'salsicha_turbo',
    name: 'Salsicha Turbo',
    breedLabel: 'Dachshund',
    emoji: '🌭',
    config: {
      silhouette: 'dog_dachshund',
      coatColor: '#C95B2B',
      pattern: 'bicolor',
      helmet: 'neon_visor',
      accessory: 'hero_cape',
      power: 'comet_dash',
    },
  },
  {
    id: 'persa_imperial',
    name: 'Persa Imperial',
    breedLabel: 'Gato Persa',
    emoji: '🐈',
    config: {
      silhouette: 'cat_persian',
      coatColor: '#C4B5FD',
      pattern: 'white_chest',
      helmet: 'star_crown',
      accessory: 'gravata',
      power: 'comet_dash',
    },
  },
  {
    id: 'coelhinho_lunar',
    name: 'Coelhinho Lunar',
    breedLabel: 'Mini Lop',
    emoji: '🐰',
    config: {
      silhouette: 'bunny',
      coatColor: '#F4F6FA',
      pattern: 'bicolor',
      helmet: 'crystal_bubble',
      accessory: 'bandana',
      power: 'comet_dash',
    },
  },
  {
    id: 'calopsita_estelar',
    name: 'Calopsita Estelar',
    breedLabel: 'Calopsita',
    emoji: '🦜',
    config: {
      silhouette: 'cockatiel',
      coatColor: '#FACC15',
      pattern: 'white_chest',
      helmet: 'neon_visor',
      accessory: 'hero_cape',
      power: 'bubble_blaster',
    },
  },
];

const VALID_SILHOUETTES = new Set<AvatarSilhouette>(SILHOUETTE_OPTIONS.map((s) => s.id));
const VALID_PATTERNS = new Set<AvatarPattern>(PATTERN_OPTIONS.map((p) => p.id));
const VALID_HELMETS = new Set<AvatarHelmet>(HELMET_OPTIONS.map((h) => h.id));
const VALID_ACCESSORIES = new Set<AvatarAccessory>(ACCESSORY_OPTIONS.map((a) => a.id));
const VALID_POWERS = new Set<AvatarPower>(POWER_OPTIONS.map((p) => p.id));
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
  let power: AvatarPower = 'bubble_blaster';

  if (
    /ave|passar|calopsita|papagaio|periquito|agapornis|canario/.test(sp) ||
    /calopsita|papagaio|periquito|agapornis|canario|arara|cacatua/.test(br)
  ) {
    silhouette = 'cockatiel';
    coatColor = /periquito/.test(br) ? '#7B8CA6' : '#FACC15';
    pattern = 'white_chest';
    power = 'comet_dash';
  } else if (/coelho|lagomorfo/.test(sp) || /coelho|mini lop|lop|lionhead|holandes/.test(br)) {
    silhouette = 'bunny';
    coatColor = /caramelo|canela/.test(br) ? '#E09F7D' : '#F4F6FA';
    pattern = 'white_chest';
    power = 'comet_dash';
  } else if (
    /roedor|hamster|porquinho|chinchila|twister/.test(sp) ||
    /hamster|porquinho|guinea|chinchila|twister|gerbil/.test(br)
  ) {
    silhouette = 'hamster';
    coatColor = /chinchila|russo/.test(br) ? '#94A3B8' : '#E09F7D';
    pattern = 'bicolor';
    power = 'shield_argan';
  } else if (sp === 'gato' || /persa|siames|ragdoll|maine|felin|gato|angora|himalai|bengal|korat/.test(br)) {
    if (/persa|maine|ragdoll|angora|himalai/.test(br)) {
      silhouette = 'cat_persian';
      coatColor = /persa|ragdoll|himalai/.test(br) ? '#F4F6FA' : '#7B8CA6';
    } else {
      silhouette = 'cat';
      coatColor = /siames/.test(br) ? '#EDD5B3' : /bengal/.test(br) ? '#D98A3C' : '#7B8CA6';
    }
    pattern = /calico|tricolor|tigr|bengal/.test(br) ? 'stripes' : 'patch_eye';
    power = 'comet_dash';
  } else if (/pug|bulldog|boston|boxer/.test(br)) {
    silhouette = 'dog_pug';
    coatColor = '#EDD5B3';
    pattern = 'solid';
  } else if (/poodle|bichon|doodle|schnauzer/.test(br)) {
    silhouette = 'dog_curly';
    coatColor = /schnauzer/.test(br) ? '#94A3B8' : '#F4F6FA';
    pattern = 'solid';
  } else if (/dachshund|teckel|salsicha|basset|corgi/.test(br)) {
    silhouette = 'dog_dachshund';
    coatColor = /corgi/.test(br) ? '#E8B44F' : '#C95B2B';
    pattern = /corgi/.test(br) ? 'white_chest' : 'bicolor';
    power = 'comet_dash';
  } else if (/dalmata/.test(br)) {
    silhouette = 'dog_floppy';
    coatColor = '#F4F6FA';
    pattern = 'spots';
  } else if (/spitz|lulu|husky|pastor|chihuahua|pinscher|akita|shiba/.test(br)) {
    silhouette = 'dog_pointy';
    coatColor = /husky/.test(br) ? '#7B8CA6' : /spitz|lulu/.test(br) ? '#C95B2B' : '#D98A3C';
    pattern = 'white_chest';
  } else if (/golden|labrador/.test(br)) {
    silhouette = 'dog_floppy';
    coatColor = '#E8B44F';
    pattern = 'solid';
  } else if (/maltes/.test(br)) {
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
    power,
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
