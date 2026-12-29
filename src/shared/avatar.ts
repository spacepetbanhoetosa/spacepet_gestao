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
  heroName: string;
  callsign: string;
  category: AvatarCategory;
  emoji: string;
}> = [
  {
    id: 'dog_floppy',
    label: 'Shih Tzu & Golden',
    hint: 'Shih Tzu, Golden, Maltês, Lhasa',
    heroName: 'Bento',
    callsign: 'Capitão Espuma',
    category: 'caes',
    emoji: '🐶',
  },
  {
    id: 'dog_pointy',
    label: 'Spitz & Husky',
    hint: 'Spitz Alemão, Husky, Pastor, Shiba',
    heroName: 'Luna',
    callsign: 'Exploradora Polar',
    category: 'caes',
    emoji: '🐕',
  },
  {
    id: 'dog_pug',
    label: 'Pug & Bulldog',
    hint: 'Pug, Bulldog Francês, Boston',
    heroName: 'Thor',
    callsign: 'Comandante Meteoro',
    category: 'caes',
    emoji: '🦴',
  },
  {
    id: 'dog_curly',
    label: 'Poodle & Bichon',
    hint: 'Poodle Toy, Bichon Frisé, Doodle',
    heroName: 'Amora',
    callsign: 'Piloto Nebulosa',
    category: 'caes',
    emoji: '🐩',
  },
  {
    id: 'dog_dachshund',
    label: 'Dachshund & Corgi',
    hint: 'Salsicha, Teckel, Basset, Corgi',
    heroName: 'Paçoca',
    callsign: 'Foguete Cometa',
    category: 'caes',
    emoji: '🌭',
  },
  {
    id: 'cat',
    label: 'Siamês & Felinos',
    hint: 'Siamês, Bengal, SRD, Korat',
    heroName: 'Milo',
    callsign: 'Agente Estelar',
    category: 'gatos',
    emoji: '🐱',
  },
  {
    id: 'cat_persian',
    label: 'Persa & Maine Coon',
    hint: 'Persa, Maine Coon, Ragdoll, Angorá',
    heroName: 'Mel',
    callsign: 'Duquesa Galáctica',
    category: 'gatos',
    emoji: '🐈',
  },
  {
    id: 'bunny',
    label: 'Coelho Mini Lop',
    hint: 'Mini Lop, Lionhead, Holandês',
    heroName: 'Pipoca',
    callsign: 'Saltador Lunar',
    category: 'exoticos',
    emoji: '🐰',
  },
  {
    id: 'hamster',
    label: 'Hamster & Porquinho',
    hint: 'Hamster Sírio, Porquinho-da-Índia',
    heroName: 'Biscoito',
    callsign: 'Guardião Quântico',
    category: 'exoticos',
    emoji: '🐹',
  },
  {
    id: 'cockatiel',
    label: 'Calopsita & Aves',
    hint: 'Calopsita, Agapornis, Periquito',
    heroName: 'Kiwi',
    callsign: 'Asa Solar',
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
  callsign: string;
  breedLabel: string;
  emoji: string;
  config: PetAvatarConfig;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'bento_shihtzu',
    name: 'Bento',
    callsign: 'Capitão Espuma',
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
    id: 'amora_poodle',
    name: 'Amora',
    callsign: 'Piloto Nebulosa',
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
    id: 'pacoca_dachshund',
    name: 'Paçoca',
    callsign: 'Foguete Cometa',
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
    id: 'luna_spitz',
    name: 'Luna',
    callsign: 'Exploradora Polar',
    breedLabel: 'Spitz Alemão',
    emoji: '🐕',
    config: {
      silhouette: 'dog_pointy',
      coatColor: '#D98A3C',
      pattern: 'white_chest',
      helmet: 'crystal_bubble',
      accessory: 'bandana',
      power: 'comet_dash',
    },
  },
  {
    id: 'thor_pug',
    name: 'Thor',
    callsign: 'Comandante Meteoro',
    breedLabel: 'Pug',
    emoji: '🦴',
    config: {
      silhouette: 'dog_pug',
      coatColor: '#EDD5B3',
      pattern: 'solid',
      helmet: 'neon_visor',
      accessory: 'gravata',
      power: 'shield_argan',
    },
  },
  {
    id: 'mel_persa',
    name: 'Mel',
    callsign: 'Duquesa Galáctica',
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
    id: 'pipoca_bunny',
    name: 'Pipoca',
    callsign: 'Saltador Lunar',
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
    id: 'kiwi_cockatiel',
    name: 'Kiwi',
    callsign: 'Asa Solar',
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

export const POPULAR_PET_NAMES: string[] = [
  'Bento',
  'Luna',
  'Mel',
  'Thor',
  'Amora',
  'Paçoca',
  'Milo',
  'Pipoca',
  'Kiwi',
  'Biscoito',
  'Theo',
  'Cacau',
];

const LEGACY_GENERIC_NAMES = new Set([
  '',
  'seu pet',
  'astronauta',
  'spacepet',
  'shih tzu real',
  'poodle pompom',
  'salsicha turbo',
  'persa imperial',
  'coelhinho lunar',
  'calopsita estelar',
]);

const DEFAULT_ROSTER_NAMES = new Set(
  SILHOUETTE_OPTIONS.map((s) => s.heroName.toLowerCase()).concat(
    AVATAR_PRESETS.map((p) => p.name.toLowerCase())
  )
);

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

export function isDefaultRosterName(name: string | null | undefined): boolean {
  const clean = (name || '').trim().toLowerCase();
  return LEGACY_GENERIC_NAMES.has(clean) || DEFAULT_ROSTER_NAMES.has(clean);
}

export function normalizeHeroPetName(
  savedName: string | null | undefined,
  silhouette: AvatarSilhouette = 'dog_floppy'
): string {
  const trimmed = (savedName || '').trim();
  const fallback =
    SILHOUETTE_OPTIONS.find((s) => s.id === silhouette)?.heroName || 'Bento';
  if (!trimmed || LEGACY_GENERIC_NAMES.has(trimmed.toLowerCase())) {
    return fallback;
  }
  return trimmed.slice(0, 28);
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
