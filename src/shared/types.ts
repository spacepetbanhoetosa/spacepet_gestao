import type { PetAvatarConfig } from './avatar';

export type { PetAvatarConfig };

export type PetSpecies = 'cao' | 'gato';
export type PetSize = 'mini' | 'pequeno' | 'medio' | 'grande' | 'gigante';
export type CoatType = 'curta' | 'media' | 'longa' | 'dupla' | 'cacheada';
export type Temperament = 'calmo' | 'brincalhao' | 'timido' | 'agitado' | 'reativo';
export type PerfumeLevel = 0 | 1 | 2 | 3; // 0=Zero/Hipo, 1=Brisa Suave, 2=Clássico SpacePet, 3=Intenso Estelar
export type AccessoryPref = 'laco' | 'gravata' | 'bandana' | 'sem_acessorio';

export type AppointmentStatus =
  | 'agendado'
  | 'embarque'
  | 'checkin'
  | 'banho'
  | 'secagem'
  | 'pronto'
  | 'entregue'
  | 'cancelado';

export type TaxiMode = 'nenhum' | 'buscar' | 'levar' | 'leva_e_traz';
export type PaymentStatus = 'pendente' | 'pago' | 'pacote';
export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro' | 'pacote';

export interface Tutor {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  neighborhood: string;
  addressLine: string;
  city: string;
  lat: number;
  lng: number;
  notes: string;
  preferredChannel: 'whatsapp' | 'ligacao';
  vipTag?: string | null;
  createdAt: string;
}

export interface Pet {
  id: string;
  tutorId: string;
  tutorName?: string;
  tutorPhone?: string;
  tutorNeighborhood?: string;
  name: string;
  species: PetSpecies;
  breed: string;
  size: PetSize;
  coatType: CoatType;
  weightKg: number;
  birthDate?: string | null;
  temperament: Temperament;
  perfumeLevel: PerfumeLevel;
  accessoryPref: AccessoryPref;
  specialCare: string;
  healthAlerts: string[];
  bladeNotes: string;
  favoriteGroomer: string;
  idealFrequencyDays: number;
  soloRideRequired: boolean;
  avatarColor: string;
  photoUrl?: string | null;
  avatarConfig?: PetAvatarConfig | null;
  lastBathDate?: string | null;
  createdAt: string;
}

export interface ServiceCatalogItem {
  id: string;
  code: string;
  name: string;
  category: 'banho' | 'tosa' | 'spa' | 'higiene' | 'transporte';
  basePriceCents: number;
  durationMinutes: number;
  description: string;
  active: boolean;
}

export interface AppointmentServiceLine {
  serviceId: string;
  name: string;
  priceCents: number;
  durationMinutes: number;
}

export interface AppointmentMessage {
  id: string;
  appointmentId: string;
  senderRole: 'tutor' | 'equipe';
  senderName: string;
  messageText: string;
  createdAt: string;
}

export interface ArcadeHighscore {
  id: string;
  petId?: string | null;
  petName: string;
  petBreed: string;
  avatarConfig: PetAvatarConfig;
  score: number;
  distanceM: number;
  createdAt: string;
}

export interface Appointment {
  id: string;
  petId: string;
  tutorId: string;
  subscriptionId?: string | null;
  trackingToken?: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  estimatedEndTime: string; // HH:mm
  durationMinutes: number;
  status: AppointmentStatus;
  groomerName: string;
  perfumeLevel: PerfumeLevel;
  accessoryApplied: AccessoryPref;
  taxiMode: TaxiMode;
  taxiFeeCents: number;
  pickupWindowStart?: string | null;
  pickupWindowEnd?: string | null;
  services: AppointmentServiceLine[];
  totalCents: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  careNotes: string;
  reportCardNotes: string;
  coatCondition: 'otima' | 'poucos_nos' | 'muitos_nos' | 'pele_sensivel';
  petMood: 'tranquilo' | 'feliz' | 'assustado' | 'agitado';
  checkedInAt?: string | null;
  readyAt?: string | null;
  completedAt?: string | null;
  // Joined view fields
  petName?: string;
  petSpecies?: PetSpecies;
  petBreed?: string;
  petSize?: PetSize;
  petTemperament?: Temperament;
  petSpecialCare?: string;
  petHealthAlerts?: string[];
  petSoloRideRequired?: boolean;
  petAvatarColor?: string;
  petPhotoUrl?: string | null;
  petAvatarConfig?: PetAvatarConfig | null;
  unreadTutorMessages?: number;
  tutorName?: string;
  tutorPhone?: string;
  tutorNeighborhood?: string;
  tutorAddress?: string;
  tutorLat?: number;
  tutorLng?: number;
  subscriptionRemaining?: number | null;
}

export interface PackagePlan {
  id: string;
  name: string;
  description: string;
  includedBaths: number;
  includedExtras: string[];
  includesTaxi: boolean;
  validityDays: number;
  priceCents: number;
  savingsPercent: number;
  recurrenceDays: number; // 7 = semanal, 14 = quinzenal
}

export interface Subscription {
  id: string;
  tutorId: string;
  petId: string;
  planId: string;
  planName: string;
  totalCredits: number;
  usedCredits: number;
  priceCents: number;
  paymentStatus: 'pago' | 'pendente';
  preferredWeekday: number; // 0=Dom ... 6=Sab
  preferredTime: string; // HH:mm
  taxiMode: TaxiMode;
  startDate: string;
  dueDate: string; // YYYY-MM-DD
  status: 'ativo' | 'vencendo' | 'vencido' | 'encerrado';
  notes: string;
  petName?: string;
  petBreed?: string;
  petPerfumeLevel?: PerfumeLevel;
  tutorName?: string;
  tutorPhone?: string;
  tutorNeighborhood?: string;
}

export interface FinancialEntry {
  id: string;
  type: 'receita' | 'despesa';
  category:
    | 'servico_avulso'
    | 'pacote_assinatura'
    | 'taxidog'
    | 'insumos_banho'
    | 'combustivel_taxidog'
    | 'comissao_equipe'
    | 'manutencao'
    | 'fixo_estrutura';
  title: string;
  amountCents: number;
  entryDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: 'pago' | 'pendente';
  paymentMethod: PaymentMethod;
  appointmentId?: string | null;
  subscriptionId?: string | null;
  tutorName?: string | null;
  notes: string;
}

export interface FinanceAppointmentRecord {
  id: string;
  petId: string;
  tutorId: string;
  subscriptionId?: string | null;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  durationMinutes: number;
  status: AppointmentStatus;
  groomerName: string;
  taxiMode: TaxiMode;
  taxiFeeCents: number;
  services: AppointmentServiceLine[];
  totalCents: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  petName?: string;
  petBreed?: string;
  petSize?: PetSize;
  petSpecies?: PetSpecies;
  tutorName?: string;
  tutorPhone?: string;
}

export interface SmartSuggestion {
  id: string;
  kind:
    | 'retorno_ciclo'
    | 'vizinhanca_rota'
    | 'renovacao_pacote'
    | 'cuidado_pelagem'
    | 'janela_ociosa';
  priority: 'alta' | 'media' | 'oportunidade';
  title: string;
  description: string;
  impactLabel: string;
  petId?: string;
  petName?: string;
  tutorId?: string;
  tutorName?: string;
  tutorPhone?: string;
  neighborhood?: string;
  suggestedDate?: string;
  suggestedTime?: string;
  whatsappMessage?: string;
}

export interface LiveAlert {
  id: string;
  severity: 'urgente' | 'atencao' | 'info';
  title: string;
  subtitle: string;
  actionLabel: string;
  actionHref: string;
}

export type AssistantPersonaId = 'jarvis' | 'stella' | 'direto';
export type AssistantVoiceEngine = 'cloud_neural' | 'piper_local' | 'browser_native';
export type CloudVoiceId =
  | 'antonio_jarvis_hd'
  | 'antonio_comercial_hd'
  | 'antonio_mordomo_hd'
  | 'thalita_stella_hd'
  | 'thalita_natural_hd'
  | 'francisca_studio_hd'
  | 'duarte_portugal_hd';
export type PiperVoiceId =
  | 'pt_BR-faber-medium'
  | 'pt_BR-helena-medium'
  | 'pt_BR-cadu-medium'
  | 'pt_BR-jeff-medium'
  | 'pt_BR-edresson-low';
export type AcousticProfileId = 'jarvis_hud' | 'cinema_commercial' | 'studio_warm' | 'pure';

export interface CloudVoiceMeta {
  id: CloudVoiceId;
  upstreamVoice: string;
  xmlLang: 'pt-BR' | 'pt-PT';
  label: string;
  shortLabel: string;
  localeBadge: 'pt-BR Nativo' | 'pt-PT Portugal';
  gender: 'Masculina' | 'Feminina';
  tag: string;
  desc: string;
  basePitchHz?: number;
  baseRatePct?: number;
  hedged?: boolean;
  recommendedFor?: AssistantPersonaId;
}

export const CLOUD_NEURAL_VOICES: CloudVoiceMeta[] = [
  {
    id: 'antonio_jarvis_hd',
    upstreamVoice: 'pt-BR-AntonioNeural',
    xmlLang: 'pt-BR',
    label: 'Antônio Barítono HD',
    shortLabel: 'Antônio Barítono',
    localeBadge: 'pt-BR Nativo',
    gender: 'Masculina',
    tag: 'J.A.R.V.I.S. Oficial',
    desc: 'Barítono masculino 100% nativo em Português do Brasil, grave, calmo e cinematográfico (24 kHz / 96 kbps).',
    basePitchHz: -7,
    baseRatePct: 2,
    hedged: true,
    recommendedFor: 'jarvis',
  },
  {
    id: 'antonio_comercial_hd',
    upstreamVoice: 'pt-BR-AntonioNeural',
    xmlLang: 'pt-BR',
    label: 'Antônio Comercial HD',
    shortLabel: 'Antônio Comercial',
    localeBadge: 'pt-BR Nativo',
    gender: 'Masculina',
    tag: 'Executivo Ágil',
    desc: 'Locução masculina brasileira natural, dinâmica e articulada estilo comercial de TV e rádio.',
    basePitchHz: 0,
    baseRatePct: 7,
    hedged: true,
    recommendedFor: 'direto',
  },
  {
    id: 'antonio_mordomo_hd',
    upstreamVoice: 'pt-BR-AntonioNeural',
    xmlLang: 'pt-BR',
    label: 'Antônio Mordomo HD',
    shortLabel: 'Antônio Mordomo',
    localeBadge: 'pt-BR Nativo',
    gender: 'Masculina',
    tag: 'Mordomo Clássico',
    desc: 'Timbre masculino brasileiro profundo, sereno e pausado estilo mordomo clássico de cinema.',
    basePitchHz: -11,
    baseRatePct: -2,
    hedged: true,
  },
  {
    id: 'thalita_stella_hd',
    upstreamVoice: 'pt-BR-ThalitaMultilingualNeural',
    xmlLang: 'pt-BR',
    label: 'Thalita DragonHD',
    shortLabel: 'Thalita DragonHD',
    localeBadge: 'pt-BR Nativo',
    gender: 'Feminina',
    tag: 'S.T.E.L.L.A. Oficial',
    desc: 'Voz neural brasileira DragonHD de última geração, calorosa, expressiva e natural.',
    basePitchHz: 0,
    baseRatePct: 0,
    recommendedFor: 'stella',
  },
  {
    id: 'thalita_natural_hd',
    upstreamVoice: 'pt-BR-ThalitaNeural',
    xmlLang: 'pt-BR',
    label: 'Thalita Suave HD',
    shortLabel: 'Thalita Suave',
    localeBadge: 'pt-BR Nativo',
    gender: 'Feminina',
    tag: 'Conversa Natural',
    desc: 'Modelo neural brasileiro dedicado, timbre suave, acolhedor e fluido para briefings longos.',
    basePitchHz: 0,
    baseRatePct: 2,
  },
  {
    id: 'francisca_studio_hd',
    upstreamVoice: 'pt-BR-FranciscaNeural',
    xmlLang: 'pt-BR',
    label: 'Francisca Studio HD',
    shortLabel: 'Francisca Studio',
    localeBadge: 'pt-BR Nativo',
    gender: 'Feminina',
    tag: 'Executiva Brasil',
    desc: 'Locução comercial brasileira cristalina, articulada e rápida.',
    basePitchHz: 0,
    baseRatePct: 3,
  },
  {
    id: 'duarte_portugal_hd',
    upstreamVoice: 'pt-PT-DuarteNeural',
    xmlLang: 'pt-PT',
    label: 'Duarte Lisboa HD',
    shortLabel: 'Duarte (pt-PT)',
    localeBadge: 'pt-PT Portugal',
    gender: 'Masculina',
    tag: 'Sotaque Europeu',
    desc: 'Opção internacional: voz masculina executiva com sotaque europeu de Lisboa (Portugal).',
    basePitchHz: -2,
    baseRatePct: 2,
  },
];

export const VALID_CLOUD_VOICE_IDS = new Set<string>(CLOUD_NEURAL_VOICES.map((v) => v.id));

const LEGACY_CLOUD_VOICE_MAP: Record<string, CloudVoiceId> = {
  brian_jarvis_hd: 'antonio_jarvis_hd',
  giuseppe_executivo_hd: 'antonio_comercial_hd',
  william_mordomo_hd: 'antonio_mordomo_hd',
};

export function resolveCloudVoiceId(input: Partial<AssistantConfig>): CloudVoiceId {
  const rawId = typeof input.cloudVoiceId === 'string' ? input.cloudVoiceId : '';
  if (rawId && VALID_CLOUD_VOICE_IDS.has(rawId)) {
    return rawId as CloudVoiceId;
  }
  if (rawId && rawId in LEGACY_CLOUD_VOICE_MAP) {
    return LEGACY_CLOUD_VOICE_MAP[rawId];
  }
  if (input.cloudLangVariant === 'pt-PT') return 'duarte_portugal_hd';
  if (input.persona === 'stella') return 'thalita_stella_hd';
  if (input.persona === 'direto') return 'antonio_comercial_hd';
  return 'antonio_jarvis_hd';
}

export interface AssistantConfig {
  persona: AssistantPersonaId;
  assistantName: string;
  commanderTitle: string;
  engine: AssistantVoiceEngine;
  cloudVoiceId: CloudVoiceId;
  piperVoiceId: PiperVoiceId;
  nativeVoiceUri: string;
  cloudLangVariant: 'pt-BR' | 'pt-PT';
  acousticProfile: AcousticProfileId;
  rate: number; // 0.9 .. 1.5
  pitch: number; // 0.85 .. 1.15
  chimesEnabled: boolean;
}

export const DEFAULT_ASSISTANT_CONFIG: AssistantConfig = {
  persona: 'jarvis',
  assistantName: 'J.A.R.V.I.S.',
  commanderTitle: 'Comandante Valéria',
  engine: 'cloud_neural',
  cloudVoiceId: 'antonio_jarvis_hd',
  piperVoiceId: 'pt_BR-faber-medium',
  nativeVoiceUri: '',
  cloudLangVariant: 'pt-BR',
  acousticProfile: 'jarvis_hud',
  rate: 1.02,
  pitch: 1.0,
  chimesEnabled: true,
};

export interface OperatorProfile {
  email: string;
  name: string;
  picture?: string | null;
  authMethod: 'google' | 'team_pin' | 'cloudflare_access' | 'open_workspace';
}

export interface ShopSettings {
  shopName: string;
  ceoName: string;
  baseAddress: string;
  baseLat: number;
  baseLng: number;
  pixKey: string;
  whatsappBusinessPhone: string;
  fuelPriceBrl: number;
  vehicleKmPerLiter: number;
  vehicleWearBrlPerKm: number;
  vehicleMaxCapacity: number;
  maxPetMinutesOnboard: number;
  groomers: string[];
  cloudWhatsappEnabled: boolean;
  demoMode: boolean;
  pinConfigured: boolean;
  googleClientId?: string;
  allowedGoogleEmails?: string[];
  googleLockEnabled?: boolean;
  authRequired?: boolean;
  assistantConfig?: AssistantConfig;
}

export type RouteStopKind = 'pickup' | 'dropoff';

export interface RouteStopInput {
  id: string;
  appointmentId: string;
  kind: RouteStopKind;
  petId: string;
  petName: string;
  petSize: PetSize;
  soloRideRequired: boolean;
  tutorName: string;
  tutorPhone: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  targetTime: string; // HH:mm
  windowStart: string; // HH:mm
  windowEnd: string; // HH:mm
  serviceMinutesAtStop: number;
  completed?: boolean;
}

export interface PlannedStop extends RouteStopInput {
  waveIndex: number;
  sequenceInWave: number;
  etaTime: string;
  departureTime: string;
  legDistanceKm: number;
  legDriveMinutes: number;
  onboardMinutes: number;
  onTime: boolean;
}

export interface PlannedWave {
  waveIndex: number;
  label: string;
  mode: 'combinada' | 'dedicada_solo';
  departureFromBase: string;
  returnToBase: string;
  distanceKm: number;
  driveMinutes: number;
  fuelLiters: number;
  costBrl: number;
  maxOccupancy: number;
  stops: PlannedStop[];
  geometry?: [number, number][]; // [lat, lng] polyline
  googleMapsUrl: string;
}

export interface RouteStrategyMetrics {
  distanceKm: number;
  driveMinutes: number;
  fuelLiters: number;
  totalCostBrl: number;
  tripsCount: number;
  maxOnboardMinutes: number;
}

export interface RouteOptimizationResult {
  date: string;
  matrixSource: 'osrm_live' | 'ors_live' | 'urban_model';
  trafficProfile: 'normal' | 'moderado' | 'pico_urbano';
  trafficMultiplier: number;
  recommendedStrategy: 'trajeto_combinado' | 'rota_unica' | 'hibrido_com_solo';
  verdictTitle: string;
  verdictSummary: string;
  savingsKm: number;
  savingsPercent: number;
  savingsMinutes: number;
  savingsBrl: number;
  savingsFuelLiters: number;
  combinedMetrics: RouteStrategyMetrics;
  singleTripMetrics: RouteStrategyMetrics;
  waves: PlannedWave[];
}

export const PERFUME_LABELS: Record<PerfumeLevel, { short: string; full: string; description: string }> = {
  0: {
    short: 'Zero Perfume',
    full: 'Nível 0 · Hipoalergênico (Sem Perfume)',
    description: 'Shampoo neutro sem fragrância — ideal para alérgicos e gatos.',
  },
  1: {
    short: 'Brisa Suave',
    full: 'Nível 1 · Brisa Lunar Suave',
    description: 'Toque leve de colônia baby apenas no dorso.',
  },
  2: {
    short: 'Clássico Space',
    full: 'Nível 2 · Clássico SpacePet',
    description: 'Assinatura aromática equilibrada com fixação prolongada.',
  },
  3: {
    short: 'Intenso Estelar',
    full: 'Nível 3 · Intenso Estelar',
    description: 'Finalização marcante + brilho perfumado na pelagem.',
  },
};

export const STATUS_META: Record<
  AppointmentStatus,
  { label: string; shortLabel: string; step: number; next?: AppointmentStatus; nextActionLabel?: string }
> = {
  agendado: {
    label: 'Na Órbita (Agendado)',
    shortLabel: 'Na Órbita',
    step: 1,
    next: 'checkin',
    nextActionLabel: 'Fazer Check-in',
  },
  embarque: {
    label: 'TaxiDog a Caminho',
    shortLabel: 'TaxiDog',
    step: 2,
    next: 'checkin',
    nextActionLabel: 'Chegou na Loja',
  },
  checkin: {
    label: 'Na Estação (Recepção)',
    shortLabel: 'Check-in',
    step: 3,
    next: 'banho',
    nextActionLabel: 'Iniciar Banho',
  },
  banho: {
    label: 'Banho Lunar',
    shortLabel: 'No Banho',
    step: 4,
    next: 'secagem',
    nextActionLabel: 'Ir p/ Secagem & Tosa',
  },
  secagem: {
    label: 'Secagem & Tosa',
    shortLabel: 'Secando / Tosa',
    step: 5,
    next: 'pronto',
    nextActionLabel: 'Finalizar & Perfumar',
  },
  pronto: {
    label: 'Pronto p/ Pouso',
    shortLabel: 'Pronto!',
    step: 6,
    next: 'entregue',
    nextActionLabel: 'Entregar Pet',
  },
  entregue: {
    label: 'Missão Cumprida',
    shortLabel: 'Entregue',
    step: 7,
  },
  cancelado: {
    label: 'Cancelado',
    shortLabel: 'Cancelado',
    step: 0,
  },
};

export function formatBrl(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format((cents || 0) / 100);
}
