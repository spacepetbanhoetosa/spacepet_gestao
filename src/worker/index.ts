import { Hono } from 'hono';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import { ensureSchemaAndSeed, getBrazilTodayIso, shiftIsoDate } from './bootstrap';
import { computeLiveAlerts, computeSmartSuggestions } from './insights';
import { buildStopsFromAppointments, planDayRoutesWithStreetData } from './routingService';
import { minutesToTime, parseTimeToMinutes } from '../shared/routeOptimizer';
import { buildWaMeUrl } from '../shared/whatsapp';
import {
  normalizePhoneDigits,
  resolveSorocabaCoords,
  type ParsedImportRow,
} from '../shared/bulkImport';
import { defaultAvatarFromPet, sanitizeAvatarConfig } from '../shared/avatar';
import {
  DEFAULT_ASSISTANT_CONFIG,
  resolveCloudVoiceId,
  type Appointment,
  type AppointmentMessage,
  type AppointmentServiceLine,
  type AppointmentStatus,
  type ArcadeHighscore,
  type AssistantConfig,
  type CloudVoiceId,
  type FinanceAppointmentRecord,
  type FinancialEntry,
  type OperatorProfile,
  type PackagePlan,
  type Pet,
  type ServiceCatalogItem,
  type ShopSettings,
  type Subscription,
  type Tutor,
} from '../shared/types';
import type {
  AssistantConversationTurn,
  AssistantQueryResult,
} from '../shared/voiceBriefing';
import { synthesizeEdgeNeuralMp3 } from './edgeNeuralTts';

const PRIMARY_GOOGLE_EMAIL = 'spacepetbanhoetosa@gmail.com';
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

function sanitizePhotoUrl(input: unknown): string | null | undefined {
  if (input === undefined) return undefined;
  if (input === null) return null;
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.length > 250_000) return undefined;
  if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function generateTrackingToken(): string {
  return `sp-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

type WorkerBindings = Env & {
  AI?: Ai;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  TEAM_PIN?: string;
  GOOGLE_CLIENT_ID?: string;
  WHATSAPP_CLOUD_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
};

type Variables = {
  operatorEmail: string;
  authMode: 'cloudflare_access' | 'google' | 'team_pin' | 'open_workspace';
};

async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function evaluateTeamPin(
  db: D1Database,
  envPin: string | undefined,
  providedPin: string | undefined
): Promise<{
  configured: boolean;
  valid: boolean;
  secretConfigured: boolean;
  dbConfigured: boolean;
}> {
  const row = await db
    .prepare('SELECT pin_salt, pin_hash FROM shop_settings WHERE id = ?')
    .bind('default')
    .first<{ pin_salt: string | null; pin_hash: string | null }>();

  const secretConfigured = Boolean(envPin && envPin.trim().length > 0);
  const dbConfigured = Boolean(row?.pin_salt && row?.pin_hash);
  const configured = secretConfigured || dbConfigured;

  if (!configured) {
    return { configured: false, valid: true, secretConfigured, dbConfigured };
  }

  const candidate = (providedPin || '').trim();
  if (!candidate) {
    return { configured: true, valid: false, secretConfigured, dbConfigured };
  }

  let valid = false;
  if (secretConfigured && constantTimeEqual(candidate, envPin!.trim())) {
    valid = true;
  }
  if (!valid && dbConfigured && row?.pin_salt && row?.pin_hash) {
    const candidateHash = await hashPinWithSalt(candidate, row.pin_salt);
    if (constantTimeEqual(candidateHash, row.pin_hash)) {
      valid = true;
    }
  }
  return { configured: true, valid, secretConfigured, dbConfigured };
}

async function getStationAuthState(db: D1Database, env: WorkerBindings) {
  const row = await db
    .prepare(
      `SELECT pin_salt, pin_hash, google_client_id, allowed_google_emails_json,
              google_lock_enabled, session_secret, ceo_name
       FROM shop_settings WHERE id = ?`
    )
    .bind('default')
    .first<{
      pin_salt: string | null;
      pin_hash: string | null;
      google_client_id: string | null;
      allowed_google_emails_json: string | null;
      google_lock_enabled: number | null;
      session_secret: string | null;
      ceo_name: string | null;
    }>();

  const secretConfigured = Boolean(env.TEAM_PIN && env.TEAM_PIN.trim().length > 0);
  const dbConfigured = Boolean(row?.pin_salt && row?.pin_hash);
  const pinConfigured = secretConfigured || dbConfigured;

  const googleClientId = (env.GOOGLE_CLIENT_ID || row?.google_client_id || '').trim();
  const parsedAllowed = safeJsonParse<string[]>(row?.allowed_google_emails_json, [
    PRIMARY_GOOGLE_EMAIL,
  ])
    .map((e) => String(e || '').trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  const allowedGoogleEmails =
    parsedAllowed.length > 0 ? Array.from(new Set(parsedAllowed)) : [PRIMARY_GOOGLE_EMAIL];

  const googleLockEnabled = Boolean(row?.google_lock_enabled && googleClientId);
  const authRequired = pinConfigured || googleLockEnabled;

  let sessionSecret = (row?.session_secret || '').trim();
  if (!sessionSecret) {
    sessionSecret = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
    await db
      .prepare("UPDATE shop_settings SET session_secret = ? WHERE id = 'default'")
      .bind(sessionSecret)
      .run()
      .catch(() => undefined);
  }

  return {
    pinStatus: {
      configured: pinConfigured,
      secretConfigured,
      dbConfigured,
    },
    googleClientId,
    allowedGoogleEmails,
    googleLockEnabled,
    authRequired,
    sessionSecret,
    ceoName: row?.ceo_name || 'Valéria Ladeira da Costa',
  };
}

async function issueStationSessionJwt(
  secret: string,
  profile: OperatorProfile
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({
    name: profile.name,
    picture: profile.picture || null,
    method: profile.authMethod,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(profile.email)
    .setIssuedAt()
    .setIssuer('spacepet-gestao')
    .setExpirationTime('30d')
    .sign(key);
}

async function verifyStationSessionJwt(
  token: string | undefined,
  secret: string,
  allowedEmails: string[]
): Promise<OperatorProfile | null> {
  const clean = (token || '').trim();
  if (!clean || !secret) return null;
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(clean, key, {
      issuer: 'spacepet-gestao',
    });
    const email = typeof payload.sub === 'string' ? payload.sub.trim().toLowerCase() : '';
    const method = (payload.method as OperatorProfile['authMethod']) || 'team_pin';
    if (!email) return null;
    if (method === 'google' && !allowedEmails.includes(email)) {
      return null;
    }
    return {
      email,
      name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : email,
      picture: typeof payload.picture === 'string' ? payload.picture : null,
      authMethod: method,
    };
  } catch {
    return null;
  }
}

const app = new Hono<{ Bindings: WorkerBindings; Variables: Variables }>();

// 1. Structured JSON Observability & DB Bootstrap Middleware
app.use('/api/*', async (c, next) => {
  const started = Date.now();
  await ensureSchemaAndSeed(c.env.DB);
  await next();
  console.log(
    JSON.stringify({
      level: 'info',
      service: 'spacepet-gestao',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - started,
    })
  );
});

// 2. Zero-Cost Security Middleware: Cloudflare Access JWT, 30-Day Signed Session (Google/PIN), or Team PIN
app.use('/api/*', async (c, next) => {
  const path = c.req.path;
  if (
    path === '/api/auth/session' ||
    path === '/api/auth/verify' ||
    path === '/api/auth/google' ||
    path.startsWith('/api/public/')
  ) {
    c.set('operatorEmail', 'public@spacepet');
    c.set('authMode', 'open_workspace');
    return next();
  }

  const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN;
  const accessAud = c.env.CF_ACCESS_AUD;

  if (teamDomain && accessAud) {
    const token = c.req.header('Cf-Access-Jwt-Assertion');
    if (!token) {
      return c.json({ error: 'Autenticação Cloudflare Access obrigatória.' }, 401);
    }
    try {
      const cleanDomain = teamDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
      const jwks = createRemoteJWKSet(new URL(`https://${cleanDomain}/cdn-cgi/access/certs`));
      const { payload } = await jwtVerify(token, jwks, { audience: accessAud });
      c.set('operatorEmail', String(payload.email || 'equipe@spacepet'));
      c.set('authMode', 'cloudflare_access');
      return next();
    } catch {
      return c.json({ error: 'Token Cloudflare Access inválido ou expirado.' }, 403);
    }
  }

  const authState = await getStationAuthState(c.env.DB, c.env);

  // Check 30-day HMAC-SHA256 signed JWT session first
  const bearerHeader = c.req.header('Authorization');
  const sessionToken =
    c.req.header('X-SpacePet-Session') ||
    (bearerHeader?.startsWith('Bearer ') ? bearerHeader.slice(7).trim() : undefined);
  const sessionProfile = await verifyStationSessionJwt(
    sessionToken,
    authState.sessionSecret,
    authState.allowedGoogleEmails
  );
  if (sessionProfile) {
    c.set('operatorEmail', sessionProfile.email);
    c.set('authMode', sessionProfile.authMethod === 'google' ? 'google' : 'team_pin');
    return next();
  }

  // Fallback to direct X-SpacePet-Pin header (for older cached tabs or API scripts)
  const pinStatus = await evaluateTeamPin(c.env.DB, c.env.TEAM_PIN, c.req.header('X-SpacePet-Pin'));
  if (pinStatus.configured && pinStatus.valid) {
    c.set('operatorEmail', authState.allowedGoogleEmails[0] || PRIMARY_GOOGLE_EMAIL);
    c.set('authMode', 'team_pin');
    return next();
  }

  if (!authState.authRequired) {
    c.set('operatorEmail', PRIMARY_GOOGLE_EMAIL);
    c.set('authMode', 'open_workspace');
    return next();
  }

  return c.json(
    {
      error: `Acesso restrito. Entre com a conta Google ${PRIMARY_GOOGLE_EMAIL} ou informe o PIN da equipe.`,
      requiresPin: true,
    },
    401
  );
});

// Helpers to map D1 rows -> Typed Domain Objects
function sanitizeAssistantConfig(raw: unknown): AssistantConfig {
  const input =
    typeof raw === 'string'
      ? safeJsonParse<Partial<AssistantConfig>>(raw, {})
      : raw && typeof raw === 'object'
        ? (raw as Partial<AssistantConfig>)
        : {};
  const persona =
    input.persona === 'jarvis' || input.persona === 'stella' || input.persona === 'direto'
      ? input.persona
      : DEFAULT_ASSISTANT_CONFIG.persona;
  const engine =
    input.engine === 'cloud_neural' ||
    input.engine === 'piper_local' ||
    input.engine === 'browser_native'
      ? input.engine
      : DEFAULT_ASSISTANT_CONFIG.engine;
  const validPiper = new Set([
    'pt_BR-faber-medium',
    'pt_BR-helena-medium',
    'pt_BR-cadu-medium',
    'pt_BR-jeff-medium',
    'pt_BR-edresson-low',
  ]);
  const piperVoiceId = validPiper.has(String(input.piperVoiceId))
    ? (input.piperVoiceId as AssistantConfig['piperVoiceId'])
    : DEFAULT_ASSISTANT_CONFIG.piperVoiceId;
  const acousticProfile =
    input.acousticProfile === 'jarvis_hud' ||
    input.acousticProfile === 'cinema_commercial' ||
    input.acousticProfile === 'studio_warm' ||
    input.acousticProfile === 'pure'
      ? input.acousticProfile
      : DEFAULT_ASSISTANT_CONFIG.acousticProfile;
  const cloudVoiceId = resolveCloudVoiceId(input);
  const cloudLangVariant = input.cloudVoiceId
    ? cloudVoiceId === 'duarte_portugal_hd'
      ? 'pt-PT'
      : 'pt-BR'
    : input.cloudLangVariant === 'pt-PT'
      ? 'pt-PT'
      : 'pt-BR';
  const rateNum = Number(input.rate);
  const pitchNum = Number(input.pitch);
  return {
    persona,
    assistantName:
      typeof input.assistantName === 'string' && input.assistantName.trim()
        ? input.assistantName.trim().slice(0, 32)
        : DEFAULT_ASSISTANT_CONFIG.assistantName,
    commanderTitle:
      typeof input.commanderTitle === 'string' && input.commanderTitle.trim()
        ? input.commanderTitle.trim().slice(0, 48)
        : DEFAULT_ASSISTANT_CONFIG.commanderTitle,
    engine,
    cloudVoiceId,
    piperVoiceId,
    nativeVoiceUri: typeof input.nativeVoiceUri === 'string' ? input.nativeVoiceUri.slice(0, 240) : '',
    cloudLangVariant,
    acousticProfile,
    rate: Number.isFinite(rateNum) ? Math.min(1.5, Math.max(0.9, rateNum)) : DEFAULT_ASSISTANT_CONFIG.rate,
    pitch: Number.isFinite(pitchNum)
      ? Math.min(1.15, Math.max(0.85, pitchNum))
      : DEFAULT_ASSISTANT_CONFIG.pitch,
    chimesEnabled:
      typeof input.chimesEnabled === 'boolean'
        ? input.chimesEnabled
        : DEFAULT_ASSISTANT_CONFIG.chimesEnabled,
  };
}

function mapSettings(
  row: Record<string, unknown> | null,
  envTeamPin?: string,
  envGoogleClientId?: string
): ShopSettings {
  const envClient = (envGoogleClientId || '').trim();
  const envPinSet = Boolean(envTeamPin && envTeamPin.trim().length > 0);
  if (!row) {
    return {
      shopName: 'SpacePet Banho & Tosa',
      ceoName: 'Valéria Ladeira da Costa',
      baseAddress: 'Av. Barão de Tatuí, 680 - Jardim Vergueiro, Sorocaba - SP',
      baseLat: -23.5062,
      baseLng: -47.4608,
      pixKey: '15997415680',
      whatsappBusinessPhone: '5515997415680',
      fuelPriceBrl: 6.19,
      vehicleKmPerLiter: 10.5,
      vehicleWearBrlPerKm: 0.48,
      vehicleMaxCapacity: 4,
      maxPetMinutesOnboard: 45,
      groomers: ['Valéria', 'Bia', 'Lucas', 'Dani'],
      cloudWhatsappEnabled: false,
      demoMode: true,
      pinConfigured: envPinSet,
      googleClientId: envClient,
      allowedGoogleEmails: [PRIMARY_GOOGLE_EMAIL],
      googleLockEnabled: false,
      authRequired: envPinSet,
      assistantConfig: { ...DEFAULT_ASSISTANT_CONFIG },
    };
  }
  const googleClientId = (envClient || String(row.google_client_id || '')).trim();
  const parsedAllowed = safeJsonParse<string[]>(row.allowed_google_emails_json, [PRIMARY_GOOGLE_EMAIL])
    .map((e) => String(e || '').trim().toLowerCase())
    .filter(Boolean);
  const allowedGoogleEmails = parsedAllowed.length > 0 ? parsedAllowed : [PRIMARY_GOOGLE_EMAIL];
  const pinConfigured = Boolean(row.pin_hash || envPinSet);
  const googleLockEnabled = Boolean(row.google_lock_enabled && googleClientId);
  return {
    shopName: String(row.shop_name),
    ceoName: String(row.ceo_name || 'Valéria Ladeira da Costa'),
    baseAddress: String(row.base_address),
    baseLat: Number(row.base_lat),
    baseLng: Number(row.base_lng),
    pixKey: String(row.pix_key),
    whatsappBusinessPhone: String(row.whatsapp_phone),
    fuelPriceBrl: Number(row.fuel_price_brl),
    vehicleKmPerLiter: Number(row.vehicle_km_per_liter),
    vehicleWearBrlPerKm: Number(row.vehicle_wear_brl_per_km),
    vehicleMaxCapacity: Number(row.vehicle_max_capacity),
    maxPetMinutesOnboard: Number(row.max_pet_minutes_onboard),
    groomers: safeJsonParse<string[]>(row.groomers_json, ['Valéria', 'Bia', 'Lucas', 'Dani']),
    cloudWhatsappEnabled: Boolean(row.cloud_whatsapp_enabled),
    demoMode: !Boolean(row.demo_cleared),
    pinConfigured,
    googleClientId,
    allowedGoogleEmails,
    googleLockEnabled,
    authRequired: pinConfigured || googleLockEnabled,
    assistantConfig: sanitizeAssistantConfig(row.assistant_config_json),
  };
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapTutor(r: Record<string, unknown>): Tutor {
  return {
    id: String(r.id),
    name: String(r.name),
    phone: String(r.phone),
    email: r.email ? String(r.email) : null,
    neighborhood: String(r.neighborhood),
    addressLine: String(r.address_line),
    city: String(r.city || 'Sorocaba - SP'),
    lat: Number(r.lat),
    lng: Number(r.lng),
    notes: String(r.notes || ''),
    preferredChannel: (r.preferred_channel as Tutor['preferredChannel']) || 'whatsapp',
    vipTag: r.vip_tag ? String(r.vip_tag) : null,
    createdAt: String(r.created_at),
  };
}

function mapPet(r: Record<string, unknown>): Pet {
  return {
    id: String(r.id),
    tutorId: String(r.tutor_id),
    tutorName: r.tutor_name ? String(r.tutor_name) : undefined,
    tutorPhone: r.tutor_phone ? String(r.tutor_phone) : undefined,
    tutorNeighborhood: r.tutor_neighborhood ? String(r.tutor_neighborhood) : undefined,
    name: String(r.name),
    species: (r.species as Pet['species']) || 'cao',
    breed: String(r.breed),
    size: (r.size as Pet['size']) || 'pequeno',
    coatType: (r.coat_type as Pet['coatType']) || 'media',
    weightKg: Number(r.weight_kg || 5),
    birthDate: r.birth_date ? String(r.birth_date) : null,
    temperament: (r.temperament as Pet['temperament']) || 'calmo',
    perfumeLevel: Number(r.perfume_level ?? 2) as Pet['perfumeLevel'],
    accessoryPref: (r.accessory_pref as Pet['accessoryPref']) || 'laco',
    specialCare: String(r.special_care || ''),
    healthAlerts: safeJsonParse<string[]>(r.health_alerts_json, []),
    bladeNotes: String(r.blade_notes || ''),
    favoriteGroomer: String(r.favorite_groomer || 'Bia'),
    idealFrequencyDays: Number(r.ideal_frequency_days || 14),
    soloRideRequired: Boolean(r.solo_ride_required),
    avatarColor: String(r.avatar_color || '#125B8C'),
    photoUrl: r.photo_url ? String(r.photo_url) : null,
    avatarConfig: sanitizeAvatarConfig(
      safeJsonParse(r.avatar_config_json, null),
      defaultAvatarFromPet({
        species: String(r.species || 'cao'),
        breed: String(r.breed || ''),
        accessoryPref: String(r.accessory_pref || 'laco'),
      })
    ),
    lastBathDate: r.last_bath_date ? String(r.last_bath_date) : null,
    createdAt: String(r.created_at),
  };
}

function mapAppointment(r: Record<string, unknown>): Appointment {
  const subTotal = r.sub_total_credits != null ? Number(r.sub_total_credits) : null;
  const subUsed = r.sub_used_credits != null ? Number(r.sub_used_credits) : null;
  return {
    id: String(r.id),
    petId: String(r.pet_id),
    tutorId: String(r.tutor_id),
    subscriptionId: r.subscription_id ? String(r.subscription_id) : null,
    trackingToken: r.tracking_token ? String(r.tracking_token) : undefined,
    scheduledDate: String(r.scheduled_date),
    scheduledTime: String(r.scheduled_time),
    estimatedEndTime: String(r.estimated_end_time),
    durationMinutes: Number(r.duration_minutes || 60),
    status: (r.status as AppointmentStatus) || 'agendado',
    groomerName: String(r.groomer_name || 'Valéria'),
    perfumeLevel: Number(r.perfume_level ?? 2) as Appointment['perfumeLevel'],
    accessoryApplied: (r.accessory_applied as Appointment['accessoryApplied']) || 'laco',
    taxiMode: (r.taxi_mode as Appointment['taxiMode']) || 'nenhum',
    taxiFeeCents: Number(r.taxi_fee_cents || 0),
    pickupWindowStart: r.pickup_window_start ? String(r.pickup_window_start) : null,
    pickupWindowEnd: r.pickup_window_end ? String(r.pickup_window_end) : null,
    services: safeJsonParse<AppointmentServiceLine[]>(r.services_json, []),
    totalCents: Number(r.total_cents || 0),
    paymentStatus: (r.payment_status as Appointment['paymentStatus']) || 'pendente',
    paymentMethod: (r.payment_method as Appointment['paymentMethod']) || 'pix',
    careNotes: String(r.care_notes || ''),
    reportCardNotes: String(r.report_card_notes || ''),
    coatCondition: (r.coat_condition as Appointment['coatCondition']) || 'otima',
    petMood: (r.pet_mood as Appointment['petMood']) || 'feliz',
    checkedInAt: r.checked_in_at ? String(r.checked_in_at) : null,
    readyAt: r.ready_at ? String(r.ready_at) : null,
    completedAt: r.completed_at ? String(r.completed_at) : null,
    petName: r.pet_name ? String(r.pet_name) : undefined,
    petSpecies: r.pet_species ? (r.pet_species as Pet['species']) : undefined,
    petBreed: r.pet_breed ? String(r.pet_breed) : undefined,
    petSize: r.pet_size ? (r.pet_size as Pet['size']) : undefined,
    petTemperament: r.pet_temperament ? (r.pet_temperament as Pet['temperament']) : undefined,
    petSpecialCare: r.pet_special_care ? String(r.pet_special_care) : undefined,
    petHealthAlerts: safeJsonParse<string[]>(r.pet_health_alerts_json, []),
    petSoloRideRequired: Boolean(r.pet_solo_ride_required),
    petAvatarColor: r.pet_avatar_color ? String(r.pet_avatar_color) : undefined,
    petPhotoUrl: r.pet_photo_url ? String(r.pet_photo_url) : null,
    petAvatarConfig: sanitizeAvatarConfig(
      safeJsonParse(r.pet_avatar_config_json, null),
      defaultAvatarFromPet({
        species: String(r.pet_species || 'cao'),
        breed: String(r.pet_breed || ''),
        accessoryPref: String(r.accessory_applied || 'laco'),
      })
    ),
    unreadTutorMessages: Number(r.unread_tutor_messages || 0),
    tutorName: r.tutor_name ? String(r.tutor_name) : undefined,
    tutorPhone: r.tutor_phone ? String(r.tutor_phone) : undefined,
    tutorNeighborhood: r.tutor_neighborhood ? String(r.tutor_neighborhood) : undefined,
    tutorAddress: r.tutor_address ? String(r.tutor_address) : undefined,
    tutorLat: r.tutor_lat != null ? Number(r.tutor_lat) : undefined,
    tutorLng: r.tutor_lng != null ? Number(r.tutor_lng) : undefined,
    subscriptionRemaining:
      subTotal != null && subUsed != null ? Math.max(0, subTotal - subUsed) : null,
  };
}

function mapSubscription(r: Record<string, unknown>): Subscription {
  return {
    id: String(r.id),
    tutorId: String(r.tutor_id),
    petId: String(r.pet_id),
    planId: String(r.plan_id),
    planName: String(r.plan_name),
    totalCredits: Number(r.total_credits),
    usedCredits: Number(r.used_credits),
    priceCents: Number(r.price_cents),
    paymentStatus: (r.payment_status as Subscription['paymentStatus']) || 'pago',
    preferredWeekday: Number(r.preferred_weekday ?? 3),
    preferredTime: String(r.preferred_time || '09:00'),
    taxiMode: (r.taxi_mode as Subscription['taxiMode']) || 'nenhum',
    startDate: String(r.start_date),
    dueDate: String(r.due_date),
    status: (r.status as Subscription['status']) || 'ativo',
    notes: String(r.notes || ''),
    petName: r.pet_name ? String(r.pet_name) : undefined,
    petBreed: r.pet_breed ? String(r.pet_breed) : undefined,
    petPerfumeLevel:
      r.pet_perfume_level != null ? (Number(r.pet_perfume_level) as Pet['perfumeLevel']) : undefined,
    tutorName: r.tutor_name ? String(r.tutor_name) : undefined,
    tutorPhone: r.tutor_phone ? String(r.tutor_phone) : undefined,
    tutorNeighborhood: r.tutor_neighborhood ? String(r.tutor_neighborhood) : undefined,
  };
}

function mapFinance(r: Record<string, unknown>): FinancialEntry {
  return {
    id: String(r.id),
    type: (r.type as FinancialEntry['type']) || 'receita',
    category: (r.category as FinancialEntry['category']) || 'servico_avulso',
    title: String(r.title),
    amountCents: Number(r.amount_cents || 0),
    entryDate: String(r.entry_date),
    dueDate: String(r.due_date),
    status: (r.status as FinancialEntry['status']) || 'pago',
    paymentMethod: (r.payment_method as FinancialEntry['paymentMethod']) || 'pix',
    appointmentId: r.appointment_id ? String(r.appointment_id) : null,
    subscriptionId: r.subscription_id ? String(r.subscription_id) : null,
    tutorName: r.tutor_name ? String(r.tutor_name) : null,
    notes: String(r.notes || ''),
  };
}

const APPOINTMENTS_JOIN_SQL = `
  SELECT
    a.*,
    p.name AS pet_name,
    p.species AS pet_species,
    p.breed AS pet_breed,
    p.size AS pet_size,
    p.temperament AS pet_temperament,
    p.special_care AS pet_special_care,
    p.health_alerts_json AS pet_health_alerts_json,
    p.solo_ride_required AS pet_solo_ride_required,
    p.avatar_color AS pet_avatar_color,
    p.photo_url AS pet_photo_url,
    p.avatar_config_json AS pet_avatar_config_json,
    (SELECT COUNT(*) FROM appointment_messages m WHERE m.appointment_id = a.id AND m.sender_role = 'tutor') AS unread_tutor_messages,
    t.name AS tutor_name,
    t.phone AS tutor_phone,
    t.neighborhood AS tutor_neighborhood,
    t.address_line AS tutor_address,
    t.lat AS tutor_lat,
    t.lng AS tutor_lng,
    s.total_credits AS sub_total_credits,
    s.used_credits AS sub_used_credits
  FROM appointments a
  LEFT JOIN pets p ON p.id = a.pet_id
  LEFT JOIN tutors t ON t.id = a.tutor_id
  LEFT JOIN subscriptions s ON s.id = a.subscription_id
`;

// Auth status endpoint
app.get('/api/auth/session', async (c) => {
  const authState = await getStationAuthState(c.env.DB, c.env);
  const bearerHeader = c.req.header('Authorization');
  const sessionToken =
    c.req.header('X-SpacePet-Session') ||
    (bearerHeader?.startsWith('Bearer ') ? bearerHeader.slice(7).trim() : undefined);
  const sessionProfile = await verifyStationSessionJwt(
    sessionToken,
    authState.sessionSecret,
    authState.allowedGoogleEmails
  );
  const pinValid = authState.pinStatus.configured
    ? (await evaluateTeamPin(c.env.DB, c.env.TEAM_PIN, c.req.header('X-SpacePet-Pin'))).valid
    : false;
  const cfAccess = Boolean(c.env.CF_ACCESS_TEAM_DOMAIN && c.env.CF_ACCESS_AUD);

  let operatorProfile: OperatorProfile | null = sessionProfile;
  if (!operatorProfile && pinValid) {
    operatorProfile = {
      email: authState.allowedGoogleEmails[0] || PRIMARY_GOOGLE_EMAIL,
      name: authState.ceoName || 'Equipe SpacePet',
      authMethod: 'team_pin',
    };
  } else if (!operatorProfile && !authState.authRequired) {
    operatorProfile = {
      email: authState.allowedGoogleEmails[0] || PRIMARY_GOOGLE_EMAIL,
      name: authState.ceoName || 'Valéria Ladeira da Costa',
      authMethod: 'open_workspace',
    };
  }

  return c.json({
    authenticated: cfAccess || !authState.authRequired || Boolean(sessionProfile) || pinValid,
    requiresPin: authState.authRequired,
    pinConfigured: authState.pinStatus.configured,
    pinManagedBySecret: authState.pinStatus.secretConfigured,
    googleClientId: authState.googleClientId,
    googleLockEnabled: authState.googleLockEnabled,
    allowedGoogleEmails: authState.allowedGoogleEmails,
    primaryGoogleEmail: authState.allowedGoogleEmails[0] || PRIMARY_GOOGLE_EMAIL,
    operatorProfile,
    authMode: cfAccess
      ? 'cloudflare_access'
      : sessionProfile?.authMethod === 'google'
        ? 'google'
        : authState.pinStatus.configured
          ? 'team_pin'
          : authState.googleLockEnabled
            ? 'google'
            : 'open_workspace',
    operator: operatorProfile?.email || c.get('operatorEmail') || PRIMARY_GOOGLE_EMAIL,
    cloudWhatsappConfigured: Boolean(
      c.env.WHATSAPP_CLOUD_TOKEN && c.env.WHATSAPP_PHONE_NUMBER_ID
    ),
  });
});

// Verify PIN and issue a 30-day signed JWT session
app.post('/api/auth/verify', async (c) => {
  const body = await c.req.json<{ pin?: string; email?: string }>().catch(() => ({
    pin: '',
    email: '',
  }));
  const authState = await getStationAuthState(c.env.DB, c.env);
  const pinStatus = await evaluateTeamPin(c.env.DB, c.env.TEAM_PIN, body.pin);
  if (!pinStatus.configured || pinStatus.valid) {
    const emailRaw = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const profile: OperatorProfile = {
      email:
        emailRaw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)
          ? emailRaw
          : authState.allowedGoogleEmails[0] || PRIMARY_GOOGLE_EMAIL,
      name: authState.ceoName || 'Equipe SpacePet',
      authMethod: pinStatus.configured ? 'team_pin' : 'open_workspace',
    };
    const sessionToken = await issueStationSessionJwt(authState.sessionSecret, profile);
    return c.json({ ok: true, sessionToken, operatorProfile: profile });
  }
  return c.json(
    { ok: false, error: 'PIN incorreto. Confira com a Valéria ou equipe SpacePet.', requiresPin: true },
    401
  );
});

// Google Sign-In verification (ID Token via Google JWKS or OAuth2 access token via tokeninfo)
app.post('/api/auth/google', async (c) => {
  const body = await c.req
    .json<{ credential?: string; accessToken?: string }>()
    .catch(() => ({ credential: '', accessToken: '' }));
  const authState = await getStationAuthState(c.env.DB, c.env);
  if (!authState.googleClientId) {
    return c.json(
      {
        ok: false,
        error:
          'Google Client ID ainda não foi configurado. Cole seu Client ID em Ajustes > Login Facilitado Google.',
      },
      400
    );
  }

  let verifiedEmail = '';
  let verifiedName = '';
  let verifiedPicture: string | null = null;

  try {
    if (body.credential && body.credential.trim()) {
      const { payload } = await jwtVerify(body.credential.trim(), GOOGLE_JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: authState.googleClientId,
      });
      if (payload.email_verified !== true || typeof payload.email !== 'string') {
        return c.json({ ok: false, error: 'E-mail Google não verificado.' }, 401);
      }
      verifiedEmail = payload.email.trim().toLowerCase();
      verifiedName = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : verifiedEmail;
      verifiedPicture = typeof payload.picture === 'string' ? payload.picture : null;
    } else if (body.accessToken && body.accessToken.trim()) {
      const token = body.accessToken.trim();
      const infoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`
      );
      if (!infoRes.ok) {
        return c.json({ ok: false, error: 'Token Google inválido ou expirado.' }, 401);
      }
      const info = (await infoRes.json()) as {
        aud?: string;
        azp?: string;
        email?: string;
        email_verified?: string | boolean;
      };
      const audMatches =
        info.aud === authState.googleClientId || info.azp === authState.googleClientId;
      const emailVerified = info.email_verified === true || info.email_verified === 'true';
      if (!audMatches || !emailVerified || !info.email) {
        return c.json(
          { ok: false, error: 'Token Google não pertence a esta aplicação ou e-mail não verificado.' },
          401
        );
      }
      verifiedEmail = info.email.trim().toLowerCase();
      verifiedName = verifiedEmail;
      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
      if (profileRes?.ok) {
        const prof = (await profileRes.json()) as { name?: string; picture?: string };
        if (prof.name?.trim()) verifiedName = prof.name.trim();
        if (prof.picture) verifiedPicture = prof.picture;
      }
    } else {
      return c.json({ ok: false, error: 'Credencial Google ausente.' }, 400);
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        service: 'spacepet-gestao',
        event: 'google_auth_verify_failed',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return c.json({ ok: false, error: 'Falha ao validar login Google. Tente novamente.' }, 401);
  }

  if (!authState.allowedGoogleEmails.includes(verifiedEmail)) {
    return c.json(
      {
        ok: false,
        error: `A conta ${verifiedEmail} não está autorizada. Use ${PRIMARY_GOOGLE_EMAIL} ou autorize este e-mail em Ajustes.`,
      },
      403
    );
  }

  const profile: OperatorProfile = {
    email: verifiedEmail,
    name: verifiedName,
    picture: verifiedPicture,
    authMethod: 'google',
  };
  const sessionToken = await issueStationSessionJwt(authState.sessionSecret, profile);
  return c.json({ ok: true, sessionToken, operatorProfile: profile });
});

// Configure Google Sign-In Client ID, allowed emails, and Google Lock (protected)
app.post('/api/auth/google/config', async (c) => {
  const body: {
    googleClientId?: string;
    allowedGoogleEmails?: string[] | string;
    googleLockEnabled?: boolean;
  } = await c.req
    .json<{
      googleClientId?: string;
      allowedGoogleEmails?: string[] | string;
      googleLockEnabled?: boolean;
    }>()
    .catch(() => ({}));

  const rawClientId = typeof body.googleClientId === 'string' ? body.googleClientId.trim() : '';
  if (rawClientId && !rawClientId.endsWith('.apps.googleusercontent.com')) {
    return c.json(
      { error: 'Client ID inválido. Ele deve terminar com ".apps.googleusercontent.com".' },
      400
    );
  }

  const rawEmails = Array.isArray(body.allowedGoogleEmails)
    ? body.allowedGoogleEmails
    : typeof body.allowedGoogleEmails === 'string'
      ? body.allowedGoogleEmails.split(/[\s,;]+/)
      : [PRIMARY_GOOGLE_EMAIL];

  const normalizedEmails = Array.from(
    new Set(
      rawEmails
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    )
  );
  if (normalizedEmails.length === 0) {
    normalizedEmails.push(PRIMARY_GOOGLE_EMAIL);
  }

  const lockEnabled = Boolean(body.googleLockEnabled && rawClientId);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE shop_settings
     SET google_client_id = ?,
         allowed_google_emails_json = ?,
         google_lock_enabled = ?,
         updated_at = ?
     WHERE id = 'default'`
  )
    .bind(rawClientId || null, JSON.stringify(normalizedEmails), lockEnabled ? 1 : 0, now)
    .run();

  const row = await c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?')
    .bind('default')
    .first();
  return c.json({
    ok: true,
    settings: mapSettings(row as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID),
  });
});

// Set, rotate, or clear D1-backed Team PIN (protected by middleware when auth already exists)
app.post('/api/auth/pin', async (c) => {
  const body = await c.req.json<{ newPin?: string | null }>().catch(() => ({ newPin: null }));
  const raw = typeof body.newPin === 'string' ? body.newPin.trim() : '';
  const now = new Date().toISOString();

  if (!raw) {
    await c.env.DB.prepare(
      "UPDATE shop_settings SET pin_salt = NULL, pin_hash = NULL, updated_at = ? WHERE id = 'default'"
    )
      .bind(now)
      .run();
    const secretStillActive = Boolean(c.env.TEAM_PIN && c.env.TEAM_PIN.trim().length > 0);
    return c.json({
      ok: true,
      pinConfigured: secretStillActive,
      secretStillActive,
    });
  }

  if (raw.length < 4 || raw.length > 12) {
    return c.json({ error: 'O PIN deve ter entre 4 e 12 caracteres.' }, 400);
  }

  const salt = crypto.randomUUID();
  const hash = await hashPinWithSalt(raw, salt);
  await c.env.DB.prepare(
    "UPDATE shop_settings SET pin_salt = ?, pin_hash = ?, updated_at = ? WHERE id = 'default'"
  )
    .bind(salt, hash, now)
    .run();

  return c.json({
    ok: true,
    pinConfigured: true,
    secretStillActive: Boolean(c.env.TEAM_PIN && c.env.TEAM_PIN.trim().length > 0),
  });
});

// Public metadata & self-registration endpoints (strictly write-only + public shop info)
app.get('/api/public/shop-info', async (c) => {
  const [settingsRow, plansRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?').bind('default').first(),
    c.env.DB.prepare('SELECT * FROM package_plans ORDER BY price_cents ASC').all(),
  ]);
  const settings = mapSettings(settingsRow as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID);
  const plans: PackagePlan[] = (plansRes.results || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description),
    includedBaths: Number(r.included_baths),
    includedExtras: safeJsonParse<string[]>(r.included_extras_json, []),
    includesTaxi: Boolean(r.includes_taxi),
    validityDays: Number(r.validity_days),
    priceCents: Number(r.price_cents),
    savingsPercent: Number(r.savings_percent),
    recurrenceDays: Number(r.recurrence_days),
  }));

  return c.json({
    shopName: settings.shopName,
    ceoName: settings.ceoName,
    whatsappBusinessPhone: settings.whatsappBusinessPhone,
    baseAddress: settings.baseAddress,
    plans,
  });
});

app.get('/api/public/cep/:cep', async (c) => {
  const digits = (c.req.param('cep') || '').replace(/\D/g, '');
  if (digits.length !== 8) {
    return c.json({ error: 'CEP deve ter 8 dígitos.' }, 400);
  }

  try {
    const viaRes = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      headers: { Accept: 'application/json' },
    });
    if (!viaRes.ok) {
      return c.json({ error: 'Serviço ViaCEP indisponível no momento.' }, 502);
    }
    const via = (await viaRes.json()) as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
      cep?: string;
    };
    if (via.erro) {
      return c.json({ error: 'CEP não encontrado.' }, 404);
    }

    const street = (via.logradouro || '').trim();
    const rawNeighborhood = (via.bairro || '').trim();
    const city = via.localidade
      ? `${via.localidade}${via.uf ? ` - ${via.uf}` : ''}`
      : 'Sorocaba - SP';

    const fallbackCoords = resolveSorocabaCoords(rawNeighborhood, street);
    let lat = fallbackCoords.lat;
    let lng = fallbackCoords.lng;

    // Try OpenStreetMap Nominatim for exact street pin when available
    if (street) {
      try {
        const nomQuery = `${street}, ${rawNeighborhood}, ${city}, Brasil`;
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(nomQuery)}`;
        const nomRes = await fetch(nomUrl, {
          headers: {
            'User-Agent': 'SpacePetGestao/1.0 (Sorocaba Grooming Management)',
            'Accept-Language': 'pt-BR',
          },
        });
        if (nomRes.ok) {
          const hits = (await nomRes.json()) as Array<{ lat: string; lon: string }>;
          if (hits[0]?.lat && hits[0]?.lon) {
            lat = Number(hits[0].lat);
            lng = Number(hits[0].lon);
          }
        }
      } catch {
        // Fallback already populated from Sorocaba neighborhood coords
      }
    }

    return c.json({
      cep: via.cep || `${digits.slice(0, 5)}-${digits.slice(5)}`,
      street,
      neighborhood: rawNeighborhood || fallbackCoords.neighborhoodLabel,
      city,
      lat,
      lng,
    });
  } catch {
    return c.json({ error: 'Não foi possível consultar o CEP agora.' }, 502);
  }
});

app.post('/api/public/intake', async (c) => {
  const body = await c.req.json<{
    website?: string; // honeypot
    tutorName: string;
    tutorPhone: string;
    tutorEmail?: string;
    cep?: string;
    neighborhood: string;
    addressLine: string;
    city?: string;
    lat?: number;
    lng?: number;
    tutorNotes?: string;
    interestedPlanName?: string;
    wantsTaxiDog?: boolean;
    pets: Array<{
      name: string;
      species?: Pet['species'];
      breed?: string;
      size?: Pet['size'];
      coatType?: Pet['coatType'];
      weightKg?: number;
      temperament?: Pet['temperament'];
      perfumeLevel?: Pet['perfumeLevel'];
      accessoryPref?: Pet['accessoryPref'];
      healthAlerts?: string[] | string;
      specialCare?: string;
      soloRideRequired?: boolean;
      photoUrl?: string | null;
    }>;
  }>();

  if (body.website && body.website.trim().length > 0) {
    // Silent OK for bots caught by honeypot
    return c.json({ ok: true, petNames: [], shopWhatsappUrl: '' });
  }

  const tutorName = (body.tutorName || '').trim();
  const phoneDigits = normalizePhoneDigits(body.tutorPhone || '');
  if (!tutorName || phoneDigits.length < 10) {
    return c.json({ error: 'Informe seu nome completo e WhatsApp com DDD.' }, 400);
  }
  const incomingPets = (body.pets || []).filter((p) => p?.name && p.name.trim().length > 0).slice(0, 6);
  if (incomingPets.length === 0) {
    return c.json({ error: 'Cadastre pelo menos 1 pet.' }, 400);
  }

  const settingsRow = await c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?')
    .bind('default')
    .first();
  const settings = mapSettings(settingsRow as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID);
  const defaultGroomer = settings.groomers[0] || 'Valéria';

  const resolved = resolveSorocabaCoords(body.neighborhood, body.addressLine);
  const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) && body.lat !== 0 ? body.lat : resolved.lat;
  const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) && body.lng !== 0 ? body.lng : resolved.lng;

  const extraNotes: string[] = [];
  if (body.cep?.trim()) extraNotes.push(`CEP: ${body.cep.trim()}`);
  if (body.wantsTaxiDog) extraNotes.push('Interesse em TaxiDog');
  if (body.interestedPlanName?.trim()) extraNotes.push(`Interesse em pacote: ${body.interestedPlanName.trim()}`);
  if (body.tutorNotes?.trim()) extraNotes.push(body.tutorNotes.trim());
  const finalNotes = extraNotes.join(' · ');

  const allTutorsRes = await c.env.DB.prepare('SELECT id, phone FROM tutors').all<{
    id: string;
    phone: string;
  }>();
  const tailKey = phoneDigits.slice(-10);
  const matchedTutor = (allTutorsRes.results || []).find(
    (t) => normalizePhoneDigits(t.phone).slice(-10) === tailKey
  );

  const now = new Date().toISOString();
  const tutorId = matchedTutor?.id || `tut-${crypto.randomUUID().slice(0, 8)}`;
  const batch: D1PreparedStatement[] = [];

  if (matchedTutor) {
    batch.push(
      c.env.DB.prepare(
        `UPDATE tutors
         SET name = ?, phone = ?, email = COALESCE(?, email),
             neighborhood = ?, address_line = ?, city = ?,
             lat = ?, lng = ?,
             notes = CASE WHEN ? != '' THEN ? ELSE notes END,
             vip_tag = COALESCE(vip_tag, 'Auto-cadastro')
         WHERE id = ?`
      ).bind(
        tutorName,
        phoneDigits,
        body.tutorEmail?.trim() || null,
        body.neighborhood?.trim() || resolved.neighborhoodLabel,
        body.addressLine?.trim() || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
        body.city?.trim() || 'Sorocaba - SP',
        lat,
        lng,
        finalNotes,
        finalNotes,
        tutorId
      )
    );
  } else {
    batch.push(
      c.env.DB.prepare(
        `INSERT INTO tutors (
          id, name, phone, email, neighborhood, address_line, city, lat, lng, notes, preferred_channel, vip_tag, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'whatsapp', 'Auto-cadastro', ?)`
      ).bind(
        tutorId,
        tutorName,
        phoneDigits,
        body.tutorEmail?.trim() || null,
        body.neighborhood?.trim() || resolved.neighborhoodLabel,
        body.addressLine?.trim() || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
        body.city?.trim() || 'Sorocaba - SP',
        lat,
        lng,
        finalNotes,
        now
      )
    );
  }

  const palette = ['#125B8C', '#0E7490', '#059669', '#D97706', '#2563EB', '#0F766E'];
  const petNames: string[] = [];

  for (let i = 0; i < incomingPets.length; i++) {
    const p = incomingPets[i];
    const cleanName = p.name.trim();
    petNames.push(cleanName);
    const alerts = Array.isArray(p.healthAlerts)
      ? p.healthAlerts.map((s) => s.trim()).filter(Boolean)
      : typeof p.healthAlerts === 'string'
        ? p.healthAlerts
            .split(/[,;|]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    const safePhoto = sanitizePhotoUrl(p.photoUrl) ?? null;
    const defaultAvatar = defaultAvatarFromPet({
      species: p.species || 'cao',
      breed: p.breed?.trim() || 'SRD',
      accessoryPref: p.accessoryPref || 'laco',
    });

    batch.push(
      c.env.DB.prepare(
        `INSERT INTO pets (
          id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date,
          temperament, perfume_level, accessory_pref, special_care, health_alerts_json,
          blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required,
          avatar_color, photo_url, avatar_config_json, last_bath_date, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, '', ?, 14, ?, ?, ?, ?, NULL, ?)`
      ).bind(
        `pet-${crypto.randomUUID().slice(0, 8)}`,
        tutorId,
        cleanName,
        p.species || 'cao',
        p.breed?.trim() || 'SRD',
        p.size || 'pequeno',
        p.coatType || 'media',
        Number(p.weightKg || 5),
        p.temperament || 'calmo',
        Number(p.perfumeLevel ?? 2),
        p.accessoryPref || 'laco',
        p.specialCare?.trim() || '',
        JSON.stringify(alerts),
        defaultGroomer,
        p.soloRideRequired ? 1 : 0,
        palette[i % palette.length],
        safePhoto,
        JSON.stringify(defaultAvatar),
        now
      )
    );
  }

  await c.env.DB.batch(batch);

  const summaryMsg =
    `Olá, Valéria! ✨ Acabei de preencher o pré-cadastro SpacePet!\n\n` +
    `• *Tutor(a):* ${tutorName}\n` +
    `• *Pet(s):* ${petNames.join(', ')}\n` +
    `• *Bairro:* ${body.neighborhood?.trim() || resolved.neighborhoodLabel}\n` +
    `${body.wantsTaxiDog ? '• *TaxiDog:* Tenho interesse no leva & traz\n' : ''}` +
    `${body.interestedPlanName?.trim() ? `• *Pacote:* ${body.interestedPlanName.trim()}\n` : ''}` +
    `\nPodemos combinar o próximo horário?`;

  return c.json(
    {
      ok: true,
      tutorId,
      petNames,
      shopWhatsappUrl: buildWaMeUrl(settings.whatsappBusinessPhone, summaryMsg),
    },
    201
  );
});

// Public Waiting Room Lookup (strictly matches phone + optional pet name, returns tracking token only)
app.post('/api/public/waiting/lookup', async (c) => {
  const body = await c.req.json<{ phone?: string; petName?: string }>().catch(() => ({
    phone: '',
    petName: '',
  }));
  const digits = normalizePhoneDigits(body.phone || '');
  if (digits.length < 8) {
    return c.json({ error: 'Informe seu WhatsApp com DDD para localizar seu pet.' }, 400);
  }
  const tail = digits.slice(-8);
  const petFilter = (body.petName || '').trim().toLowerCase();

  const candidates = await c.env.DB.prepare(
    `SELECT a.tracking_token, a.scheduled_date, a.scheduled_time, a.status, p.name AS pet_name, t.phone AS tutor_phone
     FROM appointments a
     LEFT JOIN pets p ON p.id = a.pet_id
     LEFT JOIN tutors t ON t.id = a.tutor_id
     WHERE a.status != 'cancelado'
     ORDER BY
       CASE WHEN a.status IN ('embarque','checkin','banho','secagem','pronto') THEN 0 ELSE 1 END,
       a.scheduled_date DESC, a.scheduled_time ASC
     LIMIT 120`
  ).all<{
    tracking_token: string | null;
    scheduled_date: string;
    scheduled_time: string;
    status: string;
    pet_name: string | null;
    tutor_phone: string | null;
  }>();

  const match = (candidates.results || []).find((row) => {
    const rTail = normalizePhoneDigits(row.tutor_phone || '').slice(-8);
    if (!rTail || rTail !== tail) return false;
    if (petFilter && !(row.pet_name || '').toLowerCase().includes(petFilter)) return false;
    return Boolean(row.tracking_token);
  });

  if (!match?.tracking_token) {
    return c.json(
      {
        found: false,
        error: 'Nenhum atendimento ativo encontrado para esse WhatsApp. Confira o número ou brinque no jogo SpacePet Odyssey!',
      },
      404
    );
  }

  return c.json({
    found: true,
    trackingToken: match.tracking_token,
    petName: match.pet_name || 'Seu pet',
  });
});

// Public Real-Time Waiting Room Payload (NEVER exposes tutor phone, address, or other clients!)
app.get('/api/public/waiting/:token', async (c) => {
  const token = (c.req.param('token') || '').trim();
  if (!token || token.length < 4) {
    return c.json({ error: 'Código de acompanhamento inválido.' }, 400);
  }

  const [settingsRow, row] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?').bind('default').first(),
    c.env.DB.prepare(
      `SELECT
        a.id, a.tracking_token, a.scheduled_date, a.scheduled_time, a.estimated_end_time,
        a.duration_minutes, a.status, a.groomer_name, a.perfume_level, a.accessory_applied,
        a.taxi_mode, a.services_json, a.total_cents, a.payment_status, a.care_notes,
        a.report_card_notes, a.coat_condition, a.pet_mood, a.checked_in_at, a.ready_at, a.completed_at,
        p.id AS pet_id, p.name AS pet_name, p.species AS pet_species, p.breed AS pet_breed,
        p.size AS pet_size, p.photo_url AS pet_photo_url, p.avatar_color AS pet_avatar_color,
        p.avatar_config_json AS pet_avatar_config_json,
        t.name AS tutor_name
       FROM appointments a
       LEFT JOIN pets p ON p.id = a.pet_id
       LEFT JOIN tutors t ON t.id = a.tutor_id
       WHERE a.tracking_token = ?
       LIMIT 1`
    )
      .bind(token)
      .first<Record<string, unknown>>(),
  ]);

  if (!row) {
    return c.json({ error: 'Atendimento não encontrado para este link.' }, 404);
  }

  const settings = mapSettings(settingsRow as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID);
  const msgsRes = await c.env.DB.prepare(
    `SELECT id, appointment_id, sender_role, sender_name, message_text, created_at
     FROM appointment_messages
     WHERE appointment_id = ?
     ORDER BY created_at ASC
     LIMIT 80`
  )
    .bind(String(row.id))
    .all<Record<string, unknown>>();

  const messages: AppointmentMessage[] = (msgsRes.results || []).map((m) => ({
    id: String(m.id),
    appointmentId: String(m.appointment_id),
    senderRole: (m.sender_role as 'tutor' | 'equipe') || 'equipe',
    senderName: String(m.sender_name || 'SpacePet'),
    messageText: String(m.message_text || ''),
    createdAt: String(m.created_at),
  }));

  const services = safeJsonParse<AppointmentServiceLine[]>(row.services_json, []).map((s) => ({
    name: s.name,
    durationMinutes: s.durationMinutes,
  }));

  const paymentStatus = String(row.payment_status || 'pendente');
  const avatarConfig = sanitizeAvatarConfig(
    safeJsonParse(row.pet_avatar_config_json, null),
    defaultAvatarFromPet({
      species: String(row.pet_species || 'cao'),
      breed: String(row.pet_breed || ''),
      accessoryPref: String(row.accessory_applied || 'laco'),
    })
  );

  return c.json({
    shop: {
      shopName: settings.shopName,
      ceoName: settings.ceoName,
      whatsappBusinessPhone: settings.whatsappBusinessPhone,
      baseAddress: settings.baseAddress,
      pixKey: paymentStatus === 'pendente' ? settings.pixKey : null,
    },
    appointment: {
      trackingToken: String(row.tracking_token),
      scheduledDate: String(row.scheduled_date),
      scheduledTime: String(row.scheduled_time),
      estimatedEndTime: String(row.estimated_end_time),
      durationMinutes: Number(row.duration_minutes || 60),
      status: String(row.status) as AppointmentStatus,
      groomerName: String(row.groomer_name || 'Valéria'),
      perfumeLevel: Number(row.perfume_level ?? 2),
      accessoryApplied: String(row.accessory_applied || 'laco'),
      taxiMode: String(row.taxi_mode || 'nenhum'),
      services,
      totalCents: paymentStatus === 'pendente' ? Number(row.total_cents || 0) : 0,
      paymentStatus,
      careNotes: String(row.care_notes || ''),
      reportCardNotes: String(row.report_card_notes || ''),
      coatCondition: String(row.coat_condition || 'otima'),
      petMood: String(row.pet_mood || 'feliz'),
      checkedInAt: row.checked_in_at ? String(row.checked_in_at) : null,
      readyAt: row.ready_at ? String(row.ready_at) : null,
      completedAt: row.completed_at ? String(row.completed_at) : null,
    },
    pet: {
      name: String(row.pet_name || 'Pet'),
      species: String(row.pet_species || 'cao'),
      breed: String(row.pet_breed || ''),
      size: String(row.pet_size || 'pequeno'),
      photoUrl: row.pet_photo_url ? String(row.pet_photo_url) : null,
      avatarColor: String(row.pet_avatar_color || '#125B8C'),
      avatarConfig,
    },
    tutorFirstName: String(row.tutor_name || 'Tutor(a)').trim().split(' ')[0],
    messages,
  });
});

app.get('/api/public/waiting/:token/messages', async (c) => {
  const token = (c.req.param('token') || '').trim();
  const appt = await c.env.DB.prepare('SELECT id FROM appointments WHERE tracking_token = ? LIMIT 1')
    .bind(token)
    .first<{ id: string }>();
  if (!appt) return c.json({ error: 'Atendimento não encontrado.' }, 404);

  const res = await c.env.DB.prepare(
    `SELECT id, appointment_id, sender_role, sender_name, message_text, created_at
     FROM appointment_messages
     WHERE appointment_id = ?
     ORDER BY created_at ASC
     LIMIT 80`
  )
    .bind(appt.id)
    .all<Record<string, unknown>>();

  return c.json({
    messages: (res.results || []).map((m) => ({
      id: String(m.id),
      appointmentId: String(m.appointment_id),
      senderRole: (m.sender_role as 'tutor' | 'equipe') || 'equipe',
      senderName: String(m.sender_name || 'SpacePet'),
      messageText: String(m.message_text || ''),
      createdAt: String(m.created_at),
    })),
  });
});

app.post('/api/public/waiting/:token/messages', async (c) => {
  const token = (c.req.param('token') || '').trim();
  const body = await c.req.json<{ messageText?: string; senderName?: string }>().catch(() => ({
    messageText: '',
    senderName: '',
  }));
  const text = (body.messageText || '').trim().slice(0, 400);
  if (!text) return c.json({ error: 'Escreva uma mensagem antes de enviar.' }, 400);

  const appt = await c.env.DB.prepare(
    `SELECT a.id, t.name AS tutor_name
     FROM appointments a
     LEFT JOIN tutors t ON t.id = a.tutor_id
     WHERE a.tracking_token = ?
     LIMIT 1`
  )
    .bind(token)
    .first<{ id: string; tutor_name: string | null }>();
  if (!appt) return c.json({ error: 'Atendimento não encontrado.' }, 404);

  const id = `msg-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const senderName =
    (body.senderName || '').trim().slice(0, 40) ||
    String(appt.tutor_name || 'Tutor(a)').trim().split(' ')[0];

  await c.env.DB.prepare(
    `INSERT INTO appointment_messages (id, appointment_id, sender_role, sender_name, message_text, created_at)
     VALUES (?, ?, 'tutor', ?, ?, ?)`
  )
    .bind(id, appt.id, senderName, text, now)
    .run();

  return c.json(
    {
      message: {
        id,
        appointmentId: appt.id,
        senderRole: 'tutor',
        senderName,
        messageText: text,
        createdAt: now,
      } satisfies AppointmentMessage,
    },
    201
  );
});

app.post('/api/public/waiting/:token/avatar', async (c) => {
  const token = (c.req.param('token') || '').trim();
  const body = await c.req.json<{ avatarConfig?: unknown; photoUrl?: unknown }>().catch(() => ({
    avatarConfig: undefined,
    photoUrl: undefined,
  }));

  const row = await c.env.DB.prepare(
    `SELECT p.id, p.species, p.breed, p.accessory_pref
     FROM appointments a
     INNER JOIN pets p ON p.id = a.pet_id
     WHERE a.tracking_token = ?
     LIMIT 1`
  )
    .bind(token)
    .first<{ id: string; species: string; breed: string; accessory_pref: string }>();

  if (!row) return c.json({ error: 'Atendimento não encontrado.' }, 404);

  const updates: D1PreparedStatement[] = [];
  let savedAvatar = undefined;
  let savedPhoto: string | null | undefined = undefined;

  if (body.avatarConfig !== undefined) {
    savedAvatar = sanitizeAvatarConfig(
      body.avatarConfig,
      defaultAvatarFromPet({
        species: row.species,
        breed: row.breed,
        accessoryPref: row.accessory_pref,
      })
    );
    updates.push(
      c.env.DB.prepare('UPDATE pets SET avatar_config_json = ? WHERE id = ?').bind(
        JSON.stringify(savedAvatar),
        row.id
      )
    );
  }

  if (body.photoUrl !== undefined) {
    const cleanPhoto = sanitizePhotoUrl(body.photoUrl);
    if (cleanPhoto === undefined) {
      return c.json({ error: 'Foto inválida ou muito grande (máx. 250 KB).' }, 400);
    }
    savedPhoto = cleanPhoto;
    updates.push(
      c.env.DB.prepare('UPDATE pets SET photo_url = ? WHERE id = ?').bind(cleanPhoto, row.id)
    );
  }

  if (updates.length > 0) {
    await c.env.DB.batch(updates);
  }

  return c.json({ ok: true, avatarConfig: savedAvatar, photoUrl: savedPhoto });
});

// Public Arcade Game Leaderboard (SpacePet Odyssey)
app.get('/api/public/arcade/leaderboard', async (c) => {
  const res = await c.env.DB.prepare(
    `SELECT id, pet_id, pet_name, pet_breed, avatar_config_json, score, distance_m, created_at
     FROM arcade_highscores
     ORDER BY score DESC, distance_m DESC
     LIMIT 10`
  ).all<Record<string, unknown>>();

  const leaderboard: ArcadeHighscore[] = (res.results || []).map((r) => ({
    id: String(r.id),
    petId: r.pet_id ? String(r.pet_id) : null,
    petName: String(r.pet_name || 'Astronauta'),
    petBreed: String(r.pet_breed || 'SpacePet'),
    avatarConfig: sanitizeAvatarConfig(safeJsonParse(r.avatar_config_json, null)),
    score: Number(r.score || 0),
    distanceM: Number(r.distance_m || 0),
    createdAt: String(r.created_at),
  }));

  return c.json({ leaderboard });
});

app.post('/api/public/arcade/highscore', async (c) => {
  const body = await c.req.json<{
    trackingToken?: string;
    petName?: string;
    petBreed?: string;
    avatarConfig?: unknown;
    score?: number;
    distanceM?: number;
  }>();

  const score = Math.min(999_999, Math.max(0, Math.round(Number(body.score || 0))));
  const distanceM = Math.min(99_999, Math.max(0, Math.round(Number(body.distanceM || 0))));
  if (score <= 0) {
    return c.json({ ok: false, error: 'Pontuação inválida.' }, 400);
  }

  let petId: string | null = null;
  let petName = (body.petName || 'Astronauta').trim().slice(0, 32);
  let petBreed = (body.petBreed || 'SpacePet').trim().slice(0, 32);

  if (body.trackingToken) {
    const matched = await c.env.DB.prepare(
      `SELECT p.id, p.name, p.breed
       FROM appointments a
       INNER JOIN pets p ON p.id = a.pet_id
       WHERE a.tracking_token = ?
       LIMIT 1`
    )
      .bind(body.trackingToken.trim())
      .first<{ id: string; name: string; breed: string }>();
    if (matched) {
      petId = matched.id;
      petName = matched.name;
      petBreed = matched.breed;
    }
  }

  const avatarConfig = sanitizeAvatarConfig(body.avatarConfig);
  const id = `hs-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO arcade_highscores (id, pet_id, pet_name, pet_breed, avatar_config_json, score, distance_m, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, petId, petName, petBreed, JSON.stringify(avatarConfig), score, distanceM, now)
    .run();

  return c.json({ ok: true, id, score, distanceM }, 201);
});

// Unified Bootstrap Payload (zero waterfalls!)
app.get('/api/bootstrap', async (c) => {
  const todayIso = getBrazilTodayIso();
  const selectedDate = c.req.query('date') || todayIso;
  const weekEnd = shiftIsoDate(selectedDate, 6);

  const [
    settingsRow,
    catalogRes,
    plansRes,
    tutorsRes,
    petsRes,
    apptsDateRes,
    apptsTodayRes,
    weekCountsRes,
    subsRes,
    finRes,
    finApptsRes,
  ] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?').bind('default').first(),
    c.env.DB.prepare('SELECT * FROM service_catalog WHERE active = 1 ORDER BY base_price_cents ASC').all(),
    c.env.DB.prepare('SELECT * FROM package_plans ORDER BY price_cents ASC').all(),
    c.env.DB.prepare('SELECT * FROM tutors ORDER BY name ASC').all(),
    c.env.DB.prepare(`
      SELECT p.*, t.name AS tutor_name, t.phone AS tutor_phone, t.neighborhood AS tutor_neighborhood
      FROM pets p
      LEFT JOIN tutors t ON t.id = p.tutor_id
      ORDER BY p.name ASC
    `).all(),
    c.env.DB.prepare(`${APPOINTMENTS_JOIN_SQL} WHERE a.scheduled_date = ? ORDER BY a.scheduled_time ASC`)
      .bind(selectedDate)
      .all(),
    selectedDate === todayIso
      ? Promise.resolve(null)
      : c.env.DB.prepare(`${APPOINTMENTS_JOIN_SQL} WHERE a.scheduled_date = ? ORDER BY a.scheduled_time ASC`)
          .bind(todayIso)
          .all(),
    c.env.DB.prepare(`
      SELECT scheduled_date AS date, COUNT(*) AS count
      FROM appointments
      WHERE scheduled_date BETWEEN ? AND ? AND status != 'cancelado'
      GROUP BY scheduled_date
    `)
      .bind(shiftIsoDate(selectedDate, -2), weekEnd)
      .all(),
    c.env.DB.prepare(`
      SELECT s.*, p.name AS pet_name, p.breed AS pet_breed, p.perfume_level AS pet_perfume_level,
             t.name AS tutor_name, t.phone AS tutor_phone, t.neighborhood AS tutor_neighborhood
      FROM subscriptions s
      LEFT JOIN pets p ON p.id = s.pet_id
      LEFT JOIN tutors t ON t.id = s.tutor_id
      ORDER BY s.due_date ASC
    `).all(),
    c.env.DB.prepare('SELECT * FROM financial_entries ORDER BY entry_date DESC, created_at DESC LIMIT 300').all(),
    c.env.DB.prepare(`
      SELECT
        a.id, a.pet_id, a.tutor_id, a.subscription_id,
        a.scheduled_date, a.scheduled_time, a.duration_minutes,
        a.status, a.groomer_name, a.taxi_mode, a.taxi_fee_cents,
        a.services_json, a.total_cents, a.payment_status, a.payment_method,
        p.name AS pet_name, p.breed AS pet_breed, p.size AS pet_size, p.species AS pet_species,
        t.name AS tutor_name, t.phone AS tutor_phone
      FROM appointments a
      LEFT JOIN pets p ON p.id = a.pet_id
      LEFT JOIN tutors t ON t.id = a.tutor_id
      WHERE a.scheduled_date BETWEEN ? AND ? AND a.status != 'cancelado'
      ORDER BY a.scheduled_date DESC, a.scheduled_time DESC
      LIMIT 400
    `)
      .bind(shiftIsoDate(todayIso, -60), shiftIsoDate(todayIso, 14))
      .all(),
  ]);

  const settings = mapSettings(settingsRow as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID);
  const catalog: ServiceCatalogItem[] = (catalogRes.results || []).map((r) => ({
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    category: r.category as ServiceCatalogItem['category'],
    basePriceCents: Number(r.base_price_cents),
    durationMinutes: Number(r.duration_minutes),
    description: String(r.description || ''),
    active: Boolean(r.active),
  }));
  const plans: PackagePlan[] = (plansRes.results || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description),
    includedBaths: Number(r.included_baths),
    includedExtras: safeJsonParse<string[]>(r.included_extras_json, []),
    includesTaxi: Boolean(r.includes_taxi),
    validityDays: Number(r.validity_days),
    priceCents: Number(r.price_cents),
    savingsPercent: Number(r.savings_percent),
    recurrenceDays: Number(r.recurrence_days),
  }));

  const tutors = (tutorsRes.results || []).map((r) => mapTutor(r as Record<string, unknown>));
  const pets = (petsRes.results || []).map((r) => mapPet(r as Record<string, unknown>));
  const appointments = (apptsDateRes.results || []).map((r) =>
    mapAppointment(r as Record<string, unknown>)
  );
  const todayAppointments = apptsTodayRes
    ? (apptsTodayRes.results || []).map((r) => mapAppointment(r as Record<string, unknown>))
    : appointments;

  const subscriptions = (subsRes.results || []).map((r) =>
    mapSubscription(r as Record<string, unknown>)
  );
  const financialEntries = (finRes.results || []).map((r) =>
    mapFinance(r as Record<string, unknown>)
  );
  const financeAppointments: FinanceAppointmentRecord[] = (finApptsRes.results || []).map((r) => ({
    id: String(r.id),
    petId: String(r.pet_id),
    tutorId: String(r.tutor_id),
    subscriptionId: r.subscription_id ? String(r.subscription_id) : null,
    scheduledDate: String(r.scheduled_date),
    scheduledTime: String(r.scheduled_time),
    durationMinutes: Number(r.duration_minutes || 50),
    status: String(r.status) as AppointmentStatus,
    groomerName: String(r.groomer_name || 'Valéria'),
    taxiMode: (r.taxi_mode as Appointment['taxiMode']) || 'nenhum',
    taxiFeeCents: Number(r.taxi_fee_cents || 0),
    services: safeJsonParse<AppointmentServiceLine[]>(r.services_json, []),
    totalCents: Number(r.total_cents || 0),
    paymentStatus: (r.payment_status as Appointment['paymentStatus']) || 'pendente',
    paymentMethod: (r.payment_method as Appointment['paymentMethod']) || 'pix',
    petName: r.pet_name ? String(r.pet_name) : undefined,
    petBreed: r.pet_breed ? String(r.pet_breed) : undefined,
    petSize: r.pet_size ? (String(r.pet_size) as Pet['size']) : undefined,
    petSpecies: r.pet_species ? (String(r.pet_species) as Pet['species']) : undefined,
    tutorName: r.tutor_name ? String(r.tutor_name) : undefined,
    tutorPhone: r.tutor_phone ? String(r.tutor_phone) : undefined,
  }));

  const smartSuggestions = computeSmartSuggestions({
    todayIso,
    pets,
    todayAppointments,
    subscriptions,
    pixKey: settings.pixKey,
  });
  const liveAlerts = computeLiveAlerts({
    todayIso,
    todayAppointments,
    subscriptions,
    financialEntries,
  });

  const weekCounts: Record<string, number> = {};
  for (const row of weekCountsRes.results || []) {
    weekCounts[String(row.date)] = Number(row.count);
  }

  return c.json({
    todayIso,
    selectedDate,
    settings,
    catalog,
    plans,
    tutors,
    pets,
    appointments,
    financeAppointments,
    weekCounts,
    subscriptions,
    financialEntries,
    smartSuggestions,
    liveAlerts,
  });
});

// Tutors CRUD
app.post('/api/tutors', async (c) => {
  const body = await c.req.json<Partial<Tutor>>();
  if (!body.name || !body.phone) {
    return c.json({ error: 'Nome e WhatsApp do tutor são obrigatórios.' }, 400);
  }
  const id = body.id || `tut-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO tutors (
      id, name, phone, email, neighborhood, address_line, city, lat, lng, notes, preferred_channel, vip_tag, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      body.name.trim(),
      body.phone.trim(),
      body.email || null,
      body.neighborhood?.trim() || 'Centro',
      body.addressLine?.trim() || 'Sorocaba - SP',
      body.city?.trim() || 'Sorocaba - SP',
      typeof body.lat === 'number' ? body.lat : -23.5062,
      typeof body.lng === 'number' ? body.lng : -47.4608,
      body.notes || '',
      body.preferredChannel || 'whatsapp',
      body.vipTag || null,
      now
    )
    .run();

  const row = await c.env.DB.prepare('SELECT * FROM tutors WHERE id = ?').bind(id).first();
  return c.json({ tutor: mapTutor(row as Record<string, unknown>) }, 201);
});

app.put('/api/tutors/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<Tutor>>();
  await c.env.DB.prepare(
    `UPDATE tutors
     SET name = COALESCE(?, name),
         phone = COALESCE(?, phone),
         email = ?,
         neighborhood = COALESCE(?, neighborhood),
         address_line = COALESCE(?, address_line),
         lat = COALESCE(?, lat),
         lng = COALESCE(?, lng),
         notes = COALESCE(?, notes),
         vip_tag = ?
     WHERE id = ?`
  )
    .bind(
      body.name ?? null,
      body.phone ?? null,
      body.email ?? null,
      body.neighborhood ?? null,
      body.addressLine ?? null,
      typeof body.lat === 'number' ? body.lat : null,
      typeof body.lng === 'number' ? body.lng : null,
      body.notes ?? null,
      body.vipTag ?? null,
      id
    )
    .run();
  const row = await c.env.DB.prepare('SELECT * FROM tutors WHERE id = ?').bind(id).first();
  return c.json({ tutor: row ? mapTutor(row as Record<string, unknown>) : null });
});

app.delete('/api/tutors/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM appointments WHERE tutor_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM subscriptions WHERE tutor_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM pets WHERE tutor_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM tutors WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

// Pets CRUD
app.post('/api/pets', async (c) => {
  const body = await c.req.json<Partial<Pet>>();
  if (!body.tutorId || !body.name) {
    return c.json({ error: 'Tutor e nome do pet são obrigatórios.' }, 400);
  }
  const id = body.id || `pet-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const palette = ['#125B8C', '#0E7490', '#059669', '#D97706', '#2563EB', '#0F766E'];
  const color = body.avatarColor || palette[Math.floor(Math.random() * palette.length)];
  const safePhoto = sanitizePhotoUrl(body.photoUrl) ?? null;
  const avatarCfg = sanitizeAvatarConfig(
    body.avatarConfig,
    defaultAvatarFromPet({
      species: body.species || 'cao',
      breed: body.breed?.trim() || 'SRD',
      accessoryPref: body.accessoryPref || 'laco',
    })
  );

  await c.env.DB.prepare(
    `INSERT INTO pets (
      id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date,
      temperament, perfume_level, accessory_pref, special_care, health_alerts_json,
      blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required,
      avatar_color, photo_url, avatar_config_json, last_bath_date, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      body.tutorId,
      body.name.trim(),
      body.species || 'cao',
      body.breed?.trim() || 'SRD',
      body.size || 'pequeno',
      body.coatType || 'media',
      Number(body.weightKg || 5),
      body.birthDate || null,
      body.temperament || 'calmo',
      Number(body.perfumeLevel ?? 2),
      body.accessoryPref || 'laco',
      body.specialCare || '',
      JSON.stringify(body.healthAlerts || []),
      body.bladeNotes || '',
      body.favoriteGroomer || 'Valéria',
      Number(body.idealFrequencyDays || 14),
      body.soloRideRequired ? 1 : 0,
      color,
      safePhoto,
      JSON.stringify(avatarCfg),
      body.lastBathDate || null,
      now
    )
    .run();

  const row = await c.env.DB.prepare(
    `SELECT p.*, t.name AS tutor_name, t.phone AS tutor_phone, t.neighborhood AS tutor_neighborhood
     FROM pets p LEFT JOIN tutors t ON t.id = p.tutor_id WHERE p.id = ?`
  )
    .bind(id)
    .first();
  return c.json({ pet: mapPet(row as Record<string, unknown>) }, 201);
});

app.put('/api/pets/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<Pet>>();

  const updatePhoto = Object.prototype.hasOwnProperty.call(body, 'photoUrl');
  const safePhoto = updatePhoto ? sanitizePhotoUrl(body.photoUrl) : undefined;
  if (updatePhoto && safePhoto === undefined) {
    return c.json({ error: 'Foto inválida ou muito grande (máx. 250 KB).' }, 400);
  }
  const updateAvatar = Object.prototype.hasOwnProperty.call(body, 'avatarConfig');
  const avatarJson = updateAvatar && body.avatarConfig ? JSON.stringify(sanitizeAvatarConfig(body.avatarConfig)) : null;

  await c.env.DB.prepare(
    `UPDATE pets
     SET name = COALESCE(?, name),
         species = COALESCE(?, species),
         breed = COALESCE(?, breed),
         size = COALESCE(?, size),
         coat_type = COALESCE(?, coat_type),
         weight_kg = COALESCE(?, weight_kg),
         temperament = COALESCE(?, temperament),
         perfume_level = COALESCE(?, perfume_level),
         accessory_pref = COALESCE(?, accessory_pref),
         special_care = COALESCE(?, special_care),
         health_alerts_json = COALESCE(?, health_alerts_json),
         blade_notes = COALESCE(?, blade_notes),
         favorite_groomer = COALESCE(?, favorite_groomer),
         ideal_frequency_days = COALESCE(?, ideal_frequency_days),
         solo_ride_required = COALESCE(?, solo_ride_required),
         photo_url = CASE WHEN ? = 1 THEN ? ELSE photo_url END,
         avatar_config_json = COALESCE(?, avatar_config_json)
     WHERE id = ?`
  )
    .bind(
      body.name ?? null,
      body.species ?? null,
      body.breed ?? null,
      body.size ?? null,
      body.coatType ?? null,
      body.weightKg != null ? Number(body.weightKg) : null,
      body.temperament ?? null,
      body.perfumeLevel != null ? Number(body.perfumeLevel) : null,
      body.accessoryPref ?? null,
      body.specialCare ?? null,
      body.healthAlerts ? JSON.stringify(body.healthAlerts) : null,
      body.bladeNotes ?? null,
      body.favoriteGroomer ?? null,
      body.idealFrequencyDays != null ? Number(body.idealFrequencyDays) : null,
      body.soloRideRequired != null ? (body.soloRideRequired ? 1 : 0) : null,
      updatePhoto ? 1 : 0,
      updatePhoto ? (safePhoto ?? null) : null,
      avatarJson,
      id
    )
    .run();

  const row = await c.env.DB.prepare(
    `SELECT p.*, t.name AS tutor_name, t.phone AS tutor_phone, t.neighborhood AS tutor_neighborhood
     FROM pets p LEFT JOIN tutors t ON t.id = p.tutor_id WHERE p.id = ?`
  )
    .bind(id)
    .first();
  return c.json({ pet: row ? mapPet(row as Record<string, unknown>) : null });
});

app.delete('/api/pets/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM appointments WHERE pet_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM subscriptions WHERE pet_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM pets WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

// Create Appointment (Single or Recurring Series for fixed package subscribers)
app.post('/api/appointments', async (c) => {
  const body = await c.req.json<{
    petId: string;
    scheduledDate: string;
    scheduledTime: string;
    serviceIds?: string[];
    services?: AppointmentServiceLine[];
    groomerName?: string;
    perfumeLevel?: number;
    accessoryApplied?: string;
    taxiMode?: Appointment['taxiMode'];
    taxiFeeCents?: number;
    subscriptionId?: string | null;
    paymentStatus?: Appointment['paymentStatus'];
    paymentMethod?: Appointment['paymentMethod'];
    careNotes?: string;
    recurrenceWeeks?: number; // e.g. 1 (single), 2, or 4 weekly sessions
    recurrenceIntervalDays?: number; // 7 or 14
  }>();

  if (!body.petId || !body.scheduledDate || !body.scheduledTime) {
    return c.json({ error: 'Pet, data e horário são obrigatórios.' }, 400);
  }

  const petRow = await c.env.DB.prepare('SELECT * FROM pets WHERE id = ?')
    .bind(body.petId)
    .first<Record<string, unknown>>();
  if (!petRow) {
    return c.json({ error: 'Pet não encontrado.' }, 404);
  }

  let serviceLines: AppointmentServiceLine[] = body.services || [];
  if (serviceLines.length === 0 && body.serviceIds && body.serviceIds.length > 0) {
    const catalogRes = await c.env.DB.prepare('SELECT * FROM service_catalog').all();
    const mapById = new Map((catalogRes.results || []).map((r) => [String(r.id), r]));
    serviceLines = body.serviceIds
      .map((sid) => mapById.get(sid))
      .filter(Boolean)
      .map((r) => ({
        serviceId: String(r!.id),
        name: String(r!.name),
        priceCents: Number(r!.base_price_cents),
        durationMinutes: Number(r!.duration_minutes),
      }));
  }
  if (serviceLines.length === 0) {
    serviceLines = [
      {
        serviceId: 'srv-banho',
        name: 'Banho Espacial Ozônio',
        priceCents: 6500,
        durationMinutes: 50,
      },
    ];
  }

  // Check active subscription if not explicitly passed
  let subId = body.subscriptionId ?? null;
  if (subId === undefined || subId === null) {
    const activeSub = await c.env.DB.prepare(
      `SELECT * FROM subscriptions
       WHERE pet_id = ? AND status IN ('ativo', 'vencendo') AND used_credits < total_credits
       ORDER BY due_date ASC LIMIT 1`
    )
      .bind(body.petId)
      .first<Record<string, unknown>>();
    if (activeSub && body.paymentStatus === 'pacote') {
      subId = String(activeSub.id);
    }
  }

  const durationMinutes = serviceLines.reduce((acc, s) => acc + (s.durationMinutes || 45), 0);
  const startMin = parseTimeToMinutes(body.scheduledTime);
  const endTime = minutesToTime(startMin + durationMinutes);
  const taxiMode = body.taxiMode || 'nenhum';
  const defaultTaxiFee =
    taxiMode === 'leva_e_traz' ? 2400 : taxiMode === 'buscar' || taxiMode === 'levar' ? 1400 : 0;
  const taxiFeeCents = body.taxiFeeCents != null ? Number(body.taxiFeeCents) : defaultTaxiFee;

  const isPackageBooking = Boolean(subId) || body.paymentStatus === 'pacote';
  const servicesSum = isPackageBooking
    ? 0
    : serviceLines.reduce((acc, s) => acc + s.priceCents, 0);
  const totalCents = servicesSum + taxiFeeCents;
  const paymentStatus: Appointment['paymentStatus'] = isPackageBooking
    ? taxiFeeCents > 0
      ? 'pendente'
      : 'pacote'
    : body.paymentStatus || 'pendente';

  const count = Math.min(8, Math.max(1, Number(body.recurrenceWeeks || 1)));
  const intervalDays = Number(body.recurrenceIntervalDays || 7);
  const now = new Date().toISOString();
  const createdIds: string[] = [];

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < count; i++) {
    const id = `apt-${crypto.randomUUID().slice(0, 8)}`;
    createdIds.push(id);
    const dateIso = shiftIsoDate(body.scheduledDate, i * intervalDays);
    const winStart =
      taxiMode === 'buscar' || taxiMode === 'leva_e_traz'
        ? minutesToTime(Math.max(7 * 60, startMin - 45))
        : null;
    const winEnd =
      taxiMode === 'buscar' || taxiMode === 'leva_e_traz'
        ? minutesToTime(Math.max(7 * 60 + 15, startMin - 10))
        : null;

    statements.push(
      c.env.DB.prepare(
        `INSERT INTO appointments (
          id, pet_id, tutor_id, subscription_id, tracking_token, scheduled_date, scheduled_time,
          estimated_end_time, duration_minutes, status, groomer_name, perfume_level,
          accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end,
          services_json, total_cents, payment_status, payment_method, care_notes,
          report_card_notes, coat_condition, pet_mood, credit_consumed, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'agendado', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'otima', 'feliz', 0, ?)`
      ).bind(
        id,
        body.petId,
        String(petRow.tutor_id),
        subId,
        generateTrackingToken(),
        dateIso,
        body.scheduledTime,
        endTime,
        durationMinutes,
        body.groomerName || String(petRow.favorite_groomer || 'Valéria'),
        body.perfumeLevel != null ? Number(body.perfumeLevel) : Number(petRow.perfume_level ?? 2),
        body.accessoryApplied || String(petRow.accessory_pref || 'laco'),
        taxiMode,
        taxiFeeCents,
        winStart,
        winEnd,
        JSON.stringify(serviceLines),
        totalCents,
        paymentStatus,
        isPackageBooking && taxiFeeCents === 0 ? 'pacote' : body.paymentMethod || 'pix',
        body.careNotes !== undefined ? body.careNotes : String(petRow.special_care || ''),
        now
      )
    );

    if (paymentStatus === 'pago' && totalCents > 0) {
      const tutorRow = await c.env.DB.prepare('SELECT name FROM tutors WHERE id = ?')
        .bind(String(petRow.tutor_id))
        .first<{ name: string }>();
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO financial_entries (
            id, type, category, title, amount_cents, entry_date, due_date, status,
            payment_method, appointment_id, subscription_id, tutor_name, notes, created_at
          ) VALUES (?, 'receita', 'servico_avulso', ?, ?, ?, ?, 'pago', ?, ?, NULL, ?, 'Pagamento antecipado no agendamento', ?)`
        ).bind(
          `fin-${crypto.randomUUID().slice(0, 8)}`,
          `Atendimento · ${petRow.name || 'Pet'}`,
          totalCents,
          dateIso,
          dateIso,
          body.paymentMethod || 'pix',
          id,
          tutorRow?.name || null,
          now
        )
      );
    }
  }

  await c.env.DB.batch(statements);

  const firstRow = await c.env.DB.prepare(`${APPOINTMENTS_JOIN_SQL} WHERE a.id = ?`)
    .bind(createdIds[0])
    .first();

  return c.json(
    {
      appointment: firstRow ? mapAppointment(firstRow as Record<string, unknown>) : null,
      createdCount: createdIds.length,
    },
    201
  );
});

// Advance or Set Mission Status (handles package credit consumption & financial ledger sync!)
app.patch('/api/appointments/:id/status', async (c) => {
  const id = c.req.param('id');
  const { status, reportCardNotes, coatCondition, petMood, markPaid } = await c.req.json<{
    status: AppointmentStatus;
    reportCardNotes?: string;
    coatCondition?: Appointment['coatCondition'];
    petMood?: Appointment['petMood'];
    markPaid?: boolean;
  }>();

  const existing = await c.env.DB.prepare(
    `${APPOINTMENTS_JOIN_SQL} WHERE a.id = ?`
  )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!existing) return c.json({ error: 'Missão não encontrada.' }, 404);

  const now = new Date().toISOString();
  const checkedInAt =
    status === 'checkin' && !existing.checked_in_at ? now : (existing.checked_in_at as string | null);
  const readyAt =
    status === 'pronto' && !existing.ready_at ? now : (existing.ready_at as string | null);
  const completedAt =
    status === 'entregue' && !existing.completed_at ? now : (existing.completed_at as string | null);

  let creditConsumed = Number(existing.credit_consumed || 0);
  const batch: D1PreparedStatement[] = [];

  // Consume package credit when reaching 'pronto' or 'entregue' once
  if (
    (status === 'pronto' || status === 'entregue') &&
    existing.subscription_id &&
    creditConsumed === 0
  ) {
    creditConsumed = 1;
    batch.push(
      c.env.DB.prepare(
        `UPDATE subscriptions
         SET used_credits = MIN(total_credits, used_credits + 1),
             status = CASE
               WHEN used_credits + 1 >= total_credits THEN 'vencendo'
               ELSE status
             END
         WHERE id = ?`
      ).bind(String(existing.subscription_id))
    );
  }

  const nextPaymentStatus =
    markPaid && existing.payment_status === 'pendente'
      ? 'pago'
      : String(existing.payment_status);

  batch.push(
    c.env.DB.prepare(
      `UPDATE appointments
       SET status = ?,
           report_card_notes = COALESCE(?, report_card_notes),
           coat_condition = COALESCE(?, coat_condition),
           pet_mood = COALESCE(?, pet_mood),
           payment_status = ?,
           credit_consumed = ?,
           checked_in_at = ?,
           ready_at = ?,
           completed_at = ?
       WHERE id = ?`
    ).bind(
      status,
      reportCardNotes ?? null,
      coatCondition ?? null,
      petMood ?? null,
      nextPaymentStatus,
      creditConsumed,
      checkedInAt,
      readyAt,
      completedAt,
      id
    )
  );

  // Update pet's last_bath_date when completed
  if (status === 'pronto' || status === 'entregue') {
    batch.push(
      c.env.DB.prepare('UPDATE pets SET last_bath_date = ? WHERE id = ?').bind(
        String(existing.scheduled_date),
        String(existing.pet_id)
      )
    );
  }

  // Record revenue in financial ledger when delivered or paid (if total_cents > 0)
  const totalCents = Number(existing.total_cents || 0);
  if ((status === 'entregue' || markPaid) && totalCents > 0) {
    const existingFin = await c.env.DB.prepare(
      'SELECT id FROM financial_entries WHERE appointment_id = ? LIMIT 1'
    )
      .bind(id)
      .first<{ id: string }>();

    const finStatus = nextPaymentStatus === 'pago' ? 'pago' : 'pendente';
    if (existingFin) {
      batch.push(
        c.env.DB.prepare('UPDATE financial_entries SET status = ? WHERE id = ?').bind(
          finStatus,
          existingFin.id
        )
      );
    } else {
      batch.push(
        c.env.DB.prepare(
          `INSERT INTO financial_entries (
            id, type, category, title, amount_cents, entry_date, due_date, status,
            payment_method, appointment_id, subscription_id, tutor_name, notes, created_at
          ) VALUES (?, 'receita', 'servico_avulso', ?, ?, ?, ?, ?, ?, ?, NULL, ?, '', ?)`
        ).bind(
          `fin-${crypto.randomUUID().slice(0, 8)}`,
          `Atendimento · ${existing.pet_name || 'Pet'}`,
          totalCents,
          String(existing.scheduled_date),
          String(existing.scheduled_date),
          finStatus,
          String(existing.payment_method || 'pix'),
          id,
          existing.tutor_name ? String(existing.tutor_name) : null,
          now
        )
      );
    }
  }

  await c.env.DB.batch(batch);

  const updated = await c.env.DB.prepare(`${APPOINTMENTS_JOIN_SQL} WHERE a.id = ?`)
    .bind(id)
    .first();
  return c.json({
    appointment: updated ? mapAppointment(updated as Record<string, unknown>) : null,
  });
});

// Update Appointment details
app.put('/api/appointments/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<Appointment>>();
  await c.env.DB.prepare(
    `UPDATE appointments
     SET scheduled_date = COALESCE(?, scheduled_date),
         scheduled_time = COALESCE(?, scheduled_time),
         groomer_name = COALESCE(?, groomer_name),
         perfume_level = COALESCE(?, perfume_level),
         accessory_applied = COALESCE(?, accessory_applied),
         taxi_mode = COALESCE(?, taxi_mode),
         payment_status = COALESCE(?, payment_status),
         payment_method = COALESCE(?, payment_method),
         care_notes = COALESCE(?, care_notes),
         report_card_notes = COALESCE(?, report_card_notes),
         coat_condition = COALESCE(?, coat_condition),
         pet_mood = COALESCE(?, pet_mood)
     WHERE id = ?`
  )
    .bind(
      body.scheduledDate ?? null,
      body.scheduledTime ?? null,
      body.groomerName ?? null,
      body.perfumeLevel != null ? Number(body.perfumeLevel) : null,
      body.accessoryApplied ?? null,
      body.taxiMode ?? null,
      body.paymentStatus ?? null,
      body.paymentMethod ?? null,
      body.careNotes ?? null,
      body.reportCardNotes ?? null,
      body.coatCondition ?? null,
      body.petMood ?? null,
      id
    )
    .run();

  const updated = await c.env.DB.prepare(`${APPOINTMENTS_JOIN_SQL} WHERE a.id = ?`)
    .bind(id)
    .first();
  return c.json({
    appointment: updated ? mapAppointment(updated as Record<string, unknown>) : null,
  });
});

app.delete('/api/appointments/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM appointment_messages WHERE appointment_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM appointments WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

// Team Waiting Room Chat (authenticated)
app.get('/api/appointments/:id/messages', async (c) => {
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    `SELECT id, appointment_id, sender_role, sender_name, message_text, created_at
     FROM appointment_messages
     WHERE appointment_id = ?
     ORDER BY created_at ASC
     LIMIT 100`
  )
    .bind(id)
    .all<Record<string, unknown>>();

  return c.json({
    messages: (res.results || []).map((m) => ({
      id: String(m.id),
      appointmentId: String(m.appointment_id),
      senderRole: (m.sender_role as 'tutor' | 'equipe') || 'equipe',
      senderName: String(m.sender_name || 'SpacePet'),
      messageText: String(m.message_text || ''),
      createdAt: String(m.created_at),
    })),
  });
});

app.post('/api/appointments/:id/messages', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ messageText?: string; senderName?: string }>().catch(() => ({
    messageText: '',
    senderName: '',
  }));
  const text = (body.messageText || '').trim().slice(0, 400);
  if (!text) return c.json({ error: 'Digite uma mensagem antes de enviar.' }, 400);

  const msgId = `msg-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const senderName = (body.senderName || 'Valéria · SpacePet').trim().slice(0, 40);

  await c.env.DB.prepare(
    `INSERT INTO appointment_messages (id, appointment_id, sender_role, sender_name, message_text, created_at)
     VALUES (?, ?, 'equipe', ?, ?, ?)`
  )
    .bind(msgId, id, senderName, text, now)
    .run();

  return c.json(
    {
      message: {
        id: msgId,
        appointmentId: id,
        senderRole: 'equipe',
        senderName,
        messageText: text,
        createdAt: now,
      } satisfies AppointmentMessage,
    },
    201
  );
});

// Subscriptions (Packages) Create & Renew
app.post('/api/subscriptions', async (c) => {
  const body = await c.req.json<{
    petId: string;
    planId: string;
    preferredWeekday: number;
    preferredTime: string;
    taxiMode?: Subscription['taxiMode'];
    paymentStatus?: 'pago' | 'pendente';
    paymentMethod?: FinancialEntry['paymentMethod'];
    generateSchedule?: boolean;
    firstSessionDate?: string;
    notes?: string;
  }>();

  const [petRow, planRow] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM pets WHERE id = ?').bind(body.petId).first<Record<string, unknown>>(),
    c.env.DB.prepare('SELECT * FROM package_plans WHERE id = ?')
      .bind(body.planId)
      .first<Record<string, unknown>>(),
  ]);

  if (!petRow || !planRow) {
    return c.json({ error: 'Pet ou plano de pacote não encontrado.' }, 404);
  }

  const tutorRow = await c.env.DB.prepare('SELECT name FROM tutors WHERE id = ?')
    .bind(String(petRow.tutor_id))
    .first<{ name: string }>();

  const today = getBrazilTodayIso();
  const startDate = body.firstSessionDate || today;
  const validityDays = Number(planRow.validity_days || 35);
  const dueDate = shiftIsoDate(startDate, validityDays);
  const totalCredits = Number(planRow.included_baths || 4);
  const priceCents = Number(planRow.price_cents || 23600);
  const taxiMode: Subscription['taxiMode'] =
    body.taxiMode || (planRow.includes_taxi ? 'leva_e_traz' : 'nenhum');
  const subId = `sub-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO subscriptions (
        id, tutor_id, pet_id, plan_id, plan_name, total_credits, used_credits,
        price_cents, payment_status, preferred_weekday, preferred_time, taxi_mode,
        start_date, due_date, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, 'ativo', ?, ?)`
    ).bind(
      subId,
      String(petRow.tutor_id),
      body.petId,
      body.planId,
      String(planRow.name),
      totalCredits,
      priceCents,
      body.paymentStatus || 'pago',
      Number(body.preferredWeekday ?? 3),
      body.preferredTime || '09:00',
      taxiMode,
      startDate,
      dueDate,
      body.notes || '',
      now
    ),
    c.env.DB.prepare(
      `INSERT INTO financial_entries (
        id, type, category, title, amount_cents, entry_date, due_date, status,
        payment_method, appointment_id, subscription_id, tutor_name, notes, created_at
      ) VALUES (?, 'receita', 'pacote_assinatura', ?, ?, ?, ?, ?, ?, NULL, ?, ?, '', ?)`
    ).bind(
      `fin-${crypto.randomUUID().slice(0, 8)}`,
      `${planRow.name} · ${petRow.name}`,
      priceCents,
      today,
      today,
      body.paymentStatus || 'pago',
      body.paymentMethod || 'pix',
      subId,
      tutorRow?.name || null,
      now
    ),
  ];

  if (body.generateSchedule !== false) {
    const recDays = Number(planRow.recurrence_days || 7);
    const startMin = parseTimeToMinutes(body.preferredTime || '09:00');
    for (let i = 0; i < totalCredits; i++) {
      const sessionDate = shiftIsoDate(startDate, i * recDays);
      const isFirst = i === 0;
      const services = isFirst
        ? [
            {
              serviceId: 'srv-hig',
              name: 'Banho + Tosa Higiênica (Pacote)',
              priceCents: 0,
              durationMinutes: 70,
            },
          ]
        : [
            {
              serviceId: 'srv-banho',
              name: 'Banho Espacial Ozônio (Pacote)',
              priceCents: 0,
              durationMinutes: 50,
            },
          ];
      const dur = services[0].durationMinutes;
      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO appointments (
            id, pet_id, tutor_id, subscription_id, tracking_token, scheduled_date, scheduled_time,
            estimated_end_time, duration_minutes, status, groomer_name, perfume_level,
            accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end,
            services_json, total_cents, payment_status, payment_method, care_notes,
            report_card_notes, coat_condition, pet_mood, credit_consumed, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'agendado', ?, ?, ?, ?, 0, ?, ?, ?, 0, 'pacote', 'pacote', ?, '', 'otima', 'feliz', 0, ?)`
        ).bind(
          `apt-${crypto.randomUUID().slice(0, 8)}`,
          body.petId,
          String(petRow.tutor_id),
          subId,
          generateTrackingToken(),
          sessionDate,
          body.preferredTime || '09:00',
          minutesToTime(startMin + dur),
          dur,
          String(petRow.favorite_groomer || 'Valéria'),
          Number(petRow.perfume_level ?? 2),
          String(petRow.accessory_pref || 'laco'),
          taxiMode,
          taxiMode === 'buscar' || taxiMode === 'leva_e_traz'
            ? minutesToTime(Math.max(7 * 60, startMin - 45))
            : null,
          taxiMode === 'buscar' || taxiMode === 'leva_e_traz'
            ? minutesToTime(Math.max(7 * 60 + 15, startMin - 10))
            : null,
          JSON.stringify(services),
          String(petRow.special_care || ''),
          now
        )
      );
    }
  }

  await c.env.DB.batch(stmts);
  return c.json({ ok: true, subscriptionId: subId }, 201);
});

app.post('/api/subscriptions/:id/renew', async (c) => {
  const id = c.req.param('id');
  const sub = await c.env.DB.prepare(
    `SELECT s.*, t.name AS tutor_name, p.name AS pet_name
     FROM subscriptions s
     LEFT JOIN tutors t ON t.id = s.tutor_id
     LEFT JOIN pets p ON p.id = s.pet_id
     WHERE s.id = ?`
  )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!sub) return c.json({ error: 'Assinatura não encontrada.' }, 404);

  const today = getBrazilTodayIso();
  const nextDue = shiftIsoDate(today, 35);
  const now = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE subscriptions
       SET used_credits = 0,
           start_date = ?,
           due_date = ?,
           status = 'ativo',
           payment_status = 'pago'
       WHERE id = ?`
    ).bind(today, nextDue, id),
    c.env.DB.prepare(
      `INSERT INTO financial_entries (
        id, type, category, title, amount_cents, entry_date, due_date, status,
        payment_method, appointment_id, subscription_id, tutor_name, notes, created_at
      ) VALUES (?, 'receita', 'pacote_assinatura', ?, ?, ?, ?, 'pago', 'pix', NULL, ?, ?, 'Renovação de ciclo', ?)`
    ).bind(
      `fin-${crypto.randomUUID().slice(0, 8)}`,
      `Renovação ${sub.plan_name} · ${sub.pet_name || 'Pet'}`,
      Number(sub.price_cents),
      today,
      today,
      id,
      sub.tutor_name ? String(sub.tutor_name) : null,
      now
    ),
  ]);

  return c.json({ ok: true, dueDate: nextDue });
});

// Financial Ledger CRUD
app.post('/api/finance', async (c) => {
  const body = await c.req.json<Partial<FinancialEntry>>();
  if (!body.title || body.amountCents == null || !body.type) {
    return c.json({ error: 'Descrição, tipo e valor são obrigatórios.' }, 400);
  }
  const today = getBrazilTodayIso();
  const id = `fin-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO financial_entries (
      id, type, category, title, amount_cents, entry_date, due_date, status,
      payment_method, appointment_id, subscription_id, tutor_name, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`
  )
    .bind(
      id,
      body.type,
      body.category || (body.type === 'receita' ? 'servico_avulso' : 'insumos_banho'),
      body.title.trim(),
      Math.round(Number(body.amountCents)),
      body.entryDate || today,
      body.dueDate || body.entryDate || today,
      body.status || 'pago',
      body.paymentMethod || 'pix',
      body.tutorName || null,
      body.notes || '',
      now
    )
    .run();

  return c.json({ ok: true, id }, 201);
});

app.patch('/api/finance/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ status?: 'pago' | 'pendente' }>();
  const existing = await c.env.DB.prepare(
    'SELECT appointment_id, subscription_id FROM financial_entries WHERE id = ? LIMIT 1'
  )
    .bind(id)
    .first<{ appointment_id: string | null; subscription_id: string | null }>();

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('UPDATE financial_entries SET status = COALESCE(?, status) WHERE id = ?').bind(
      body.status ?? null,
      id
    ),
  ];

  if (body.status === 'pago' && existing) {
    if (existing.appointment_id) {
      stmts.push(
        c.env.DB.prepare(
          "UPDATE appointments SET payment_status = 'pago' WHERE id = ? AND payment_status = 'pendente'"
        ).bind(existing.appointment_id)
      );
    }
    if (existing.subscription_id) {
      stmts.push(
        c.env.DB.prepare(
          "UPDATE subscriptions SET payment_status = 'pago' WHERE id = ? AND payment_status = 'pendente'"
        ).bind(existing.subscription_id)
      );
    }
  }

  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

app.delete('/api/finance/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM financial_entries WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// TaxiDog & Leva-e-Traz Route Optimization Endpoint
app.post('/api/routes/optimize', async (c) => {
  const body = await c.req
    .json<{
      date?: string;
      includeCompleted?: boolean;
      fuelPriceBrl?: number;
      kmPerLiter?: number;
      maxCapacity?: number;
      maxPetMinutesOnboard?: number;
    }>()
    .catch((): {
      date?: string;
      includeCompleted?: boolean;
      fuelPriceBrl?: number;
      kmPerLiter?: number;
      maxCapacity?: number;
      maxPetMinutesOnboard?: number;
    } => ({}));

  const date = body.date || getBrazilTodayIso();
  const [settingsRow, apptsRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?').bind('default').first(),
    c.env.DB.prepare(`${APPOINTMENTS_JOIN_SQL} WHERE a.scheduled_date = ? ORDER BY a.scheduled_time ASC`)
      .bind(date)
      .all(),
  ]);

  const settings = mapSettings(settingsRow as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID);
  const appointments = (apptsRes.results || []).map((r) =>
    mapAppointment(r as Record<string, unknown>)
  );

  let stops = buildStopsFromAppointments(appointments);
  if (body.includeCompleted === false) {
    stops = stops.filter((s) => !s.completed);
  }

  const plan = await planDayRoutesWithStreetData(
    date,
    {
      name: settings.shopName,
      address: settings.baseAddress,
      lat: settings.baseLat,
      lng: settings.baseLng,
    },
    stops,
    {
      maxCapacity: Number(body.maxCapacity || settings.vehicleMaxCapacity || 4),
      maxPetMinutesOnboard: Number(
        body.maxPetMinutesOnboard || settings.maxPetMinutesOnboard || 45
      ),
      kmPerLiter: Number(body.kmPerLiter || settings.vehicleKmPerLiter || 10.5),
      fuelPriceBrl: Number(body.fuelPriceBrl || settings.fuelPriceBrl || 6.19),
      wearBrlPerKm: Number(settings.vehicleWearBrlPerKm || 0.48),
    }
  );

  return c.json({
    base: {
      name: settings.shopName,
      address: settings.baseAddress,
      lat: settings.baseLat,
      lng: settings.baseLng,
    },
    stops,
    plan,
  });
});

// Free OpenStreetMap Nominatim Geocoding Proxy for Sorocaba addresses
app.get('/api/geocode', async (c) => {
  const q = (c.req.query('q') || '').trim();
  if (q.length < 3) return c.json({ results: [] });

  const fullQuery = /sorocaba/i.test(q) ? q : `${q}, Sorocaba, SP, Brasil`;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=br&q=${encodeURIComponent(
    fullQuery
  )}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'SpacePetGestao/1.0 (Sorocaba Grooming Management)',
        'Accept-Language': 'pt-BR',
      },
    });
    if (!res.ok) return c.json({ results: [] });
    const items = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
    }>;
    return c.json({
      results: items.map((it) => ({
        label: it.display_name,
        lat: Number(it.lat),
        lng: Number(it.lon),
      })),
    });
  } catch {
    return c.json({ results: [] });
  }
});

// Hybrid WhatsApp Dispatch (Official Meta Cloud API when configured, 1-Tap wa.me otherwise)
app.post('/api/whatsapp/send', async (c) => {
  const body = await c.req.json<{
    phone: string;
    messageText: string;
    templateKind?: string;
    tutorId?: string;
    petId?: string;
    appointmentId?: string;
  }>();

  const waUrl = buildWaMeUrl(body.phone, body.messageText);
  const now = new Date().toISOString();
  let channel: 'wa_me' | 'cloud_api' = 'wa_me';
  let cloudDelivered = false;

  if (c.env.WHATSAPP_CLOUD_TOKEN && c.env.WHATSAPP_PHONE_NUMBER_ID) {
    try {
      const cleanPhone = body.phone.replace(/\D/g, '');
      const to = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
      const apiRes = await fetch(
        `https://graph.facebook.com/v21.0/${c.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${c.env.WHATSAPP_CLOUD_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: { body: body.messageText },
          }),
        }
      );
      if (apiRes.ok) {
        channel = 'cloud_api';
        cloudDelivered = true;
      }
    } catch {
      // Graceful fallback to wa.me deep link
    }
  }

  await c.env.DB.prepare(
    `INSERT INTO whatsapp_logs (
      id, tutor_id, pet_id, appointment_id, template_kind, channel, phone, message_text, sent_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      `wa-${crypto.randomUUID().slice(0, 8)}`,
      body.tutorId || null,
      body.petId || null,
      body.appointmentId || null,
      body.templateKind || 'manual',
      channel,
      body.phone,
      body.messageText,
      now
    )
    .run();

  return c.json({
    mode: channel,
    cloudDelivered,
    waUrl,
  });
});

// Update Shop Settings
app.put('/api/settings', async (c) => {
  const body = await c.req.json<Partial<ShopSettings>>();
  const now = new Date().toISOString();
  const sanitizedAssistant = body.assistantConfig
    ? JSON.stringify(sanitizeAssistantConfig(body.assistantConfig))
    : null;
  await c.env.DB.prepare(
    `UPDATE shop_settings
     SET shop_name = COALESCE(?, shop_name),
         ceo_name = COALESCE(?, ceo_name),
         base_address = COALESCE(?, base_address),
         base_lat = COALESCE(?, base_lat),
         base_lng = COALESCE(?, base_lng),
         pix_key = COALESCE(?, pix_key),
         whatsapp_phone = COALESCE(?, whatsapp_phone),
         fuel_price_brl = COALESCE(?, fuel_price_brl),
         vehicle_km_per_liter = COALESCE(?, vehicle_km_per_liter),
         vehicle_wear_brl_per_km = COALESCE(?, vehicle_wear_brl_per_km),
         vehicle_max_capacity = COALESCE(?, vehicle_max_capacity),
         max_pet_minutes_onboard = COALESCE(?, max_pet_minutes_onboard),
         groomers_json = COALESCE(?, groomers_json),
         assistant_config_json = COALESCE(?, assistant_config_json),
         updated_at = ?
     WHERE id = 'default'`
  )
    .bind(
      body.shopName ?? null,
      body.ceoName ?? null,
      body.baseAddress ?? null,
      body.baseLat != null ? Number(body.baseLat) : null,
      body.baseLng != null ? Number(body.baseLng) : null,
      body.pixKey ?? null,
      body.whatsappBusinessPhone ?? null,
      body.fuelPriceBrl != null ? Number(body.fuelPriceBrl) : null,
      body.vehicleKmPerLiter != null ? Number(body.vehicleKmPerLiter) : null,
      body.vehicleWearBrlPerKm != null ? Number(body.vehicleWearBrlPerKm) : null,
      body.vehicleMaxCapacity != null ? Number(body.vehicleMaxCapacity) : null,
      body.maxPetMinutesOnboard != null ? Number(body.maxPetMinutesOnboard) : null,
      body.groomers ? JSON.stringify(body.groomers) : null,
      sanitizedAssistant,
      now
    )
    .run();

  const row = await c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?')
    .bind('default')
    .first();
  return c.json({ settings: mapSettings(row as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID) });
});

// High-Fidelity Neural 24 kHz / 96 kbps TTS Proxy with Cloudflare Edge Caching (protected by TEAM_PIN middleware)
app.get('/api/tts/stream', async (c) => {
  const rawText = (c.req.query('text') || '').replace(/\s+/g, ' ').trim();
  if (!rawText) {
    return c.json({ error: 'Parâmetro text é obrigatório.' }, 400);
  }
  const cleanText = rawText.slice(0, 340);
  const rawLang = (c.req.query('tl') || 'pt-BR').trim();
  const tl = rawLang === 'pt-PT' ? 'pt-PT' : 'pt-BR';
  const rawVoice = (c.req.query('voice') || '').trim();
  const voiceId: CloudVoiceId = resolveCloudVoiceId({
    cloudVoiceId: rawVoice as CloudVoiceId,
    cloudLangVariant: tl,
  });
  const rateNum = Number(c.req.query('rate'));
  const pitchNum = Number(c.req.query('pitch'));
  const rate = Number.isFinite(rateNum) ? Math.min(1.5, Math.max(0.85, rateNum)) : 1.02;
  const pitch = Number.isFinite(pitchNum) ? Math.min(1.15, Math.max(0.85, pitchNum)) : 1.0;
  const rateKey = rate.toFixed(2);
  const pitchKey = pitch.toFixed(2);

  const cacheUrl = `https://spacepet-tts-cache.local/v3/stream?v=${encodeURIComponent(voiceId)}&r=${rateKey}&p=${pitchKey}&q=${encodeURIComponent(cleanText)}`;
  const cacheKey = new Request(cacheUrl, { method: 'GET' });
  const edgeCache = (caches as unknown as { default?: Cache }).default;

  if (edgeCache) {
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) return hit;
    } catch {
      // Cache lookup failed; continue to synthesis
    }
  }

  let audioBytes: ArrayBuffer | null = null;
  let ttsEngineHeader = 'edge_neural_hd';
  let usedVoiceHeader: string = voiceId;
  let nativeProsodyHeader = '1';

  // Primary engine: Edge Neural HD 24 kHz / 96 kbps MP3 with native SSML prosody
  try {
    const neural = await synthesizeEdgeNeuralMp3({
      text: cleanText,
      voiceId,
      rate,
      pitch,
    });
    if (neural.audio.byteLength > 0) {
      audioBytes = neural.audio;
      usedVoiceHeader = neural.usedVoice;
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        service: 'spacepet-gestao',
        event: 'edge_neural_tts_fallback',
        voiceId,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }

  // Fallback engine: secondary cloud MP3 stream (client handles rate/pitch safely)
  if (!audioBytes) {
    const fallbackTl = voiceId === 'duarte_portugal_hd' ? 'pt-PT' : tl;
    const upstreamUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(fallbackTl)}&client=gtx&q=${encodeURIComponent(cleanText.slice(0, 220))}`;
    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(upstreamUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      });
    } catch {
      return c.json({ error: 'Serviço de voz neural temporariamente indisponível.' }, 502);
    }

    if (!upstreamRes.ok) {
      return c.json({ error: `Falha no motor de voz (${upstreamRes.status}).` }, 502);
    }

    const fallbackBytes = await upstreamRes.arrayBuffer();
    if (!fallbackBytes.byteLength) {
      return c.json({ error: 'Áudio neural vazio.' }, 502);
    }
    audioBytes = fallbackBytes;
    ttsEngineHeader = 'cloud_fallback';
    usedVoiceHeader = fallbackTl;
    nativeProsodyHeader = '0';
  }

  const response = new Response(audioBytes, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400',
      'X-SpacePet-Tts-Engine': ttsEngineHeader,
      'X-SpacePet-Voice': usedVoiceHeader,
      'X-SpacePet-Native-Prosody': nativeProsodyHeader,
      'Access-Control-Expose-Headers':
        'X-SpacePet-Tts-Engine, X-SpacePet-Voice, X-SpacePet-Native-Prosody',
    },
  });

  if (edgeCache) {
    try {
      c.executionCtx.waitUntil(edgeCache.put(cacheKey, response.clone()));
    } catch {
      // Ignore cache write errors in local test harnesses
    }
  }

  return response;
});

function extractAssistantJson(raw: unknown): {
  title?: string;
  spokenLines?: string[];
  visualSummary?: string;
} | null {
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (obj.response && typeof obj.response === 'object') {
      return extractAssistantJson(obj.response);
    }
    if (Array.isArray(obj.spokenLines)) {
      const lines = obj.spokenLines.map((l) => String(l).trim()).filter(Boolean).slice(0, 4);
      if (lines.length) {
        return {
          title: typeof obj.title === 'string' ? obj.title.trim().slice(0, 48) : undefined,
          spokenLines: lines,
          visualSummary:
            typeof obj.visualSummary === 'string'
              ? obj.visualSummary.trim().slice(0, 140)
              : undefined,
        };
      }
    }
  }
  let text = '';
  if (typeof raw === 'string') {
    text = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.response === 'string') {
      text = obj.response;
    } else if (Array.isArray(obj.choices) && obj.choices[0] && typeof obj.choices[0] === 'object') {
      const msg = (obj.choices[0] as { message?: { content?: unknown } }).message;
      if (typeof msg?.content === 'string') text = msg.content;
    }
  }
  const clean = text.trim();
  if (!clean) return null;
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) {
    const single = clean.replace(/```json|```/g, '').trim();
    if (!single) return null;
    return { spokenLines: [single.slice(0, 320)] };
  }
  try {
    const parsed = JSON.parse(clean.slice(start, end + 1)) as Record<string, unknown>;
    const lines = Array.isArray(parsed.spokenLines)
      ? parsed.spokenLines.map((l) => String(l).trim()).filter(Boolean).slice(0, 4)
      : [];
    if (!lines.length) return null;
    return {
      title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 48) : undefined,
      spokenLines: lines,
      visualSummary:
        typeof parsed.visualSummary === 'string'
          ? parsed.visualSummary.trim().slice(0, 140)
          : undefined,
    };
  } catch {
    return null;
  }
}

// Hybrid Edge AI Reasoning Endpoint (Cloudflare Workers AI Free Tier + grounded fallback to localResult)
app.post('/api/assistant/ask', async (c) => {
  const body = await c.req.json<{
    query?: string;
    selectedDate?: string;
    persona?: AssistantConfig['persona'];
    assistantName?: string;
    commanderTitle?: string;
    snapshot?: string;
    localResult?: AssistantQueryResult;
    history?: AssistantConversationTurn[];
  }>();

  const query = (body.query || '').trim().slice(0, 320);
  const localResult = body.localResult;
  if (!query || !localResult) {
    return c.json({ error: 'Parâmetros query e localResult são obrigatórios.' }, 400);
  }

  const fallbackReply: AssistantQueryResult = {
    ...localResult,
    engineSource: 'tactical_nlu',
  };

  if (!c.env.AI || localResult.openNewMission) {
    return c.json({ reply: fallbackReply });
  }

  const persona = body.persona || 'jarvis';
  const name = (body.assistantName || (persona === 'stella' ? 'Stella' : 'J.A.R.V.I.S.')).slice(0, 32);
  const title = (body.commanderTitle || 'Comandante Valéria').slice(0, 48);
  const personaStyle =
    persona === 'jarvis'
      ? `Você é ${name}, mordomo digital estilo cinema (calmo, perspicaz, conciso e elegante). Trate a gestora como "${title}".`
      : persona === 'stella'
        ? `Você é ${name}, copiloto executiva calorosa, positiva e super ágil. Trate a gestora como "${title}".`
        : `Você é ${name}, assistente executivo objetivo e direto ao ponto.`;

  const systemPrompt = [
    personaStyle,
    'Responda SEMPRE em Português do Brasil, com frases naturais feitas para locução em voz alta (sem emojis, sem markdown, sem asteriscos, sem bullet points).',
    'USE EXCLUSIVAMENTE os fatos reais do SNAPSHOT e do DIAGNÓSTICO TÁTICO abaixo. NUNCA invente nomes, valores, telefones ou horários.',
    'Responda em no máximo 2 ou 3 frases curtas e inteligentes (máximo 210 caracteres por frase). Seja perspicaz e aponte um próximo passo prático quando fizer sentido.',
    'Retorne SOMENTE um objeto JSON válido no formato: {"title":"Título curto","spokenLines":["Frase 1.","Frase 2."],"visualSummary":"Resumo visual curto"}',
  ].join('\n');

  const historyMsgs = (body.history || [])
    .slice(-6)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.text)
    .map((m) => ({
      role: m.role,
      content: String(m.text).slice(0, 260),
    }));

  const userContent = [
    `SNAPSHOT OPERACIONAL (${body.selectedDate || 'hoje'}):\n${String(body.snapshot || '').slice(0, 3200)}`,
    `DIAGNÓSTICO TÁTICO LOCAL:\nTítulo: ${localResult.title}\nResumo: ${localResult.visualSummary}\nFala base: ${localResult.spokenLines.join(' ')}`,
    `PERGUNTA DA GESTORA: ${query}`,
  ].join('\n\n');

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...historyMsgs,
    { role: 'user' as const, content: userContent },
  ];

  const runWithModel = async (model: string) => {
    const aiPromise = (c.env.AI as unknown as {
      run: (m: string, input: Record<string, unknown>) => Promise<unknown>;
    }).run(model, {
      messages,
      max_tokens: 260,
      temperature: 0.25,
    });
    const timeoutPromise = new Promise<never>((_res, rej) =>
      setTimeout(() => rej(new Error('Workers AI timeout')), 3400)
    );
    return Promise.race([aiPromise, timeoutPromise]);
  };

  let parsed: ReturnType<typeof extractAssistantJson> = null;
  const models = [
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/meta/llama-3.1-8b-instruct-fast',
  ];

  for (const model of models) {
    try {
      const raw = await runWithModel(model);
      parsed = extractAssistantJson(raw);
      if (parsed?.spokenLines?.length) break;
    } catch (err) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          service: 'spacepet-gestao',
          event: 'workers_ai_model_fallback',
          model,
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }

  if (!parsed?.spokenLines?.length) {
    return c.json({ reply: fallbackReply });
  }

  return c.json({
    reply: {
      ...localResult,
      title: parsed.title || localResult.title,
      spokenLines: parsed.spokenLines,
      visualSummary: parsed.visualSummary || localResult.visualSummary,
      engineSource: 'workers_ai_llm' as const,
    },
  });
});

// Batch Onboarding Import (deduplicates tutors by normalized phone digits)
app.post('/api/onboarding/import-batch', async (c) => {
  const body = await c.req.json<{ rows: ParsedImportRow[] }>();
  const rows = (body.rows || []).filter((r) => r && (r.tutorName || r.petName)).slice(0, 800);
  if (rows.length === 0) {
    return c.json({ error: 'Nenhuma linha válida para importar.' }, 400);
  }

  const [settingsRow, existingTutorsRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?').bind('default').first(),
    c.env.DB.prepare('SELECT id, name, phone FROM tutors').all<{
      id: string;
      name: string;
      phone: string;
    }>(),
  ]);
  const settings = mapSettings(settingsRow as Record<string, unknown> | null, c.env.TEAM_PIN, c.env.GOOGLE_CLIENT_ID);
  const defaultGroomer = settings.groomers[0] || 'Valéria';

  const tutorByPhone = new Map<string, string>();
  const tutorByName = new Map<string, string>();
  for (const t of existingTutorsRes.results || []) {
    const digits = normalizePhoneDigits(t.phone);
    if (digits.length >= 10) tutorByPhone.set(digits.slice(-10), t.id);
    if (t.name) tutorByName.set(t.name.trim().toLowerCase(), t.id);
  }

  const stmts: D1PreparedStatement[] = [];
  let tutorsCreated = 0;
  let tutorsMerged = 0;
  let petsCreated = 0;
  const now = new Date().toISOString();
  const palette = ['#125B8C', '#0E7490', '#059669', '#D97706', '#2563EB', '#0F766E'];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const cleanTutorName = (r.tutorName || 'Cliente SpacePet').trim();
    const cleanPhone = normalizePhoneDigits(r.tutorPhone || '');
    const phoneKey = cleanPhone.length >= 10 ? cleanPhone.slice(-10) : '';
    const nameKey = cleanTutorName.toLowerCase();

    let tutorId = (phoneKey && tutorByPhone.get(phoneKey)) || (!phoneKey ? tutorByName.get(nameKey) : undefined);

    if (tutorId) {
      tutorsMerged++;
    } else {
      tutorId = `tut-${crypto.randomUUID().slice(0, 8)}`;
      tutorsCreated++;
      if (phoneKey) tutorByPhone.set(phoneKey, tutorId);
      tutorByName.set(nameKey, tutorId);

      const resolved =
        r.lat && r.lng && Number.isFinite(r.lat) && Number.isFinite(r.lng)
          ? { neighborhoodLabel: r.neighborhood || 'Centro', lat: r.lat, lng: r.lng }
          : resolveSorocabaCoords(r.neighborhood, r.addressLine);

      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO tutors (
            id, name, phone, email, neighborhood, address_line, city, lat, lng, notes, preferred_channel, vip_tag, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', 'Importado', ?)`
        ).bind(
          tutorId,
          cleanTutorName,
          cleanPhone || '',
          r.tutorEmail?.trim() || null,
          r.neighborhood?.trim() || resolved.neighborhoodLabel,
          r.addressLine?.trim() || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
          resolved.lat,
          resolved.lng,
          r.tutorNotes?.trim() || '',
          now
        )
      );
    }

    const alerts = Array.isArray(r.healthAlerts) ? r.healthAlerts.filter(Boolean) : [];
    const defaultAvatar = defaultAvatarFromPet({
      species: r.species || 'cao',
      breed: (r.breed || 'SRD').trim(),
      accessoryPref: r.accessoryPref || 'laco',
    });
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO pets (
          id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date,
          temperament, perfume_level, accessory_pref, special_care, health_alerts_json,
          blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required,
          avatar_color, photo_url, avatar_config_json, last_bath_date, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?)`
      ).bind(
        `pet-${crypto.randomUUID().slice(0, 8)}`,
        tutorId,
        (r.petName || 'Pet').trim(),
        r.species || 'cao',
        (r.breed || 'SRD').trim(),
        r.size || 'pequeno',
        r.coatType || 'media',
        Number(r.weightKg || 6),
        r.temperament || 'calmo',
        Number(r.perfumeLevel ?? 2),
        r.accessoryPref || 'laco',
        (r.specialCare || '').trim(),
        JSON.stringify(alerts),
        (r.bladeNotes || '').trim(),
        defaultGroomer,
        Number(r.idealFrequencyDays || 14),
        r.soloRideRequired ? 1 : 0,
        palette[i % palette.length],
        JSON.stringify(defaultAvatar),
        now
      )
    );
    petsCreated++;
  }

  // Execute in safe D1 batch chunks
  for (let i = 0; i < stmts.length; i += 40) {
    await c.env.DB.batch(stmts.slice(i, i + 40));
  }

  return c.json({ ok: true, tutorsCreated, tutorsMerged, petsCreated }, 201);
});

// Clear demo data and enter Real Operation Mode
app.post('/api/admin/clear-demo', async (c) => {
  const body = await c.req
    .json<{ keepCatalogAndPlans?: boolean; keepOnlyValeriaGroomer?: boolean }>()
    .catch(() => ({ keepCatalogAndPlans: true, keepOnlyValeriaGroomer: false }));

  const keepCatalog = body.keepCatalogAndPlans !== false;
  const now = new Date().toISOString();

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM appointment_messages'),
    c.env.DB.prepare('DELETE FROM arcade_highscores'),
    c.env.DB.prepare('DELETE FROM whatsapp_logs'),
    c.env.DB.prepare('DELETE FROM financial_entries'),
    c.env.DB.prepare('DELETE FROM appointments'),
    c.env.DB.prepare('DELETE FROM subscriptions'),
    c.env.DB.prepare('DELETE FROM pets'),
    c.env.DB.prepare('DELETE FROM tutors'),
  ];
  if (!keepCatalog) {
    stmts.push(c.env.DB.prepare('DELETE FROM package_plans'));
    stmts.push(c.env.DB.prepare('DELETE FROM service_catalog'));
  }
  if (body.keepOnlyValeriaGroomer) {
    stmts.push(
      c.env.DB.prepare(
        "UPDATE shop_settings SET demo_cleared = 1, groomers_json = ?, updated_at = ? WHERE id = 'default'"
      ).bind(JSON.stringify(['Valéria']), now)
    );
  } else {
    stmts.push(
      c.env.DB.prepare(
        "UPDATE shop_settings SET demo_cleared = 1, updated_at = ? WHERE id = 'default'"
      ).bind(now)
    );
  }

  await c.env.DB.batch(stmts);
  return c.json({ ok: true, demoMode: false, keptCatalogAndPlans: keepCatalog });
});

// Export full JSON backup (never exports PIN salt/hash)
app.get('/api/admin/export-backup', async (c) => {
  const [
    settingsRow,
    tutors,
    pets,
    catalog,
    plans,
    subscriptions,
    appointments,
    messages,
    highscores,
    finance,
    waLogs,
  ] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, shop_name, ceo_name, base_address, base_lat, base_lng, pix_key, whatsapp_phone,
              fuel_price_brl, vehicle_km_per_liter, vehicle_wear_brl_per_km, vehicle_max_capacity,
              max_pet_minutes_onboard, groomers_json, cloud_whatsapp_enabled, demo_cleared, updated_at
       FROM shop_settings WHERE id = 'default'`
    ).first(),
    c.env.DB.prepare('SELECT * FROM tutors ORDER BY name ASC').all(),
    c.env.DB.prepare('SELECT * FROM pets ORDER BY name ASC').all(),
    c.env.DB.prepare('SELECT * FROM service_catalog ORDER BY base_price_cents ASC').all(),
    c.env.DB.prepare('SELECT * FROM package_plans ORDER BY price_cents ASC').all(),
    c.env.DB.prepare('SELECT * FROM subscriptions ORDER BY due_date ASC').all(),
    c.env.DB.prepare('SELECT * FROM appointments ORDER BY scheduled_date DESC, scheduled_time ASC').all(),
    c.env.DB.prepare('SELECT * FROM appointment_messages ORDER BY created_at ASC').all(),
    c.env.DB.prepare('SELECT * FROM arcade_highscores ORDER BY score DESC').all(),
    c.env.DB.prepare('SELECT * FROM financial_entries ORDER BY entry_date DESC').all(),
    c.env.DB.prepare('SELECT * FROM whatsapp_logs ORDER BY sent_at DESC').all(),
  ]);

  return c.json({
    exportedAt: new Date().toISOString(),
    app: 'SpacePet Banho & Tosa',
    settings: settingsRow,
    tutors: tutors.results || [],
    pets: pets.results || [],
    serviceCatalog: catalog.results || [],
    packagePlans: plans.results || [],
    subscriptions: subscriptions.results || [],
    appointments: appointments.results || [],
    appointmentMessages: messages.results || [],
    arcadeHighscores: highscores.results || [],
    financialEntries: finance.results || [],
    whatsappLogs: waLogs.results || [],
  });
});

// Package Plans CRUD
app.post('/api/plans', async (c) => {
  const body = await c.req.json<Partial<PackagePlan>>();
  if (!body.name || body.priceCents == null) {
    return c.json({ error: 'Nome e preço do plano são obrigatórios.' }, 400);
  }
  const id = body.id || `plan-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.DB.prepare(
    `INSERT INTO package_plans (
      id, name, description, included_baths, included_extras_json, includes_taxi,
      validity_days, price_cents, savings_percent, recurrence_days
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      body.name.trim(),
      (body.description || '').trim(),
      Math.max(1, Number(body.includedBaths || 4)),
      JSON.stringify(body.includedExtras || []),
      body.includesTaxi ? 1 : 0,
      Math.max(7, Number(body.validityDays || 35)),
      Math.max(0, Math.round(Number(body.priceCents))),
      Math.max(0, Number(body.savingsPercent || 0)),
      Math.max(1, Number(body.recurrenceDays || 7))
    )
    .run();

  return c.json({ ok: true, id }, 201);
});

app.put('/api/plans/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<PackagePlan>>();
  await c.env.DB.prepare(
    `UPDATE package_plans
     SET name = COALESCE(?, name),
         description = COALESCE(?, description),
         included_baths = COALESCE(?, included_baths),
         included_extras_json = COALESCE(?, included_extras_json),
         includes_taxi = COALESCE(?, includes_taxi),
         validity_days = COALESCE(?, validity_days),
         price_cents = COALESCE(?, price_cents),
         savings_percent = COALESCE(?, savings_percent),
         recurrence_days = COALESCE(?, recurrence_days)
     WHERE id = ?`
  )
    .bind(
      body.name ?? null,
      body.description ?? null,
      body.includedBaths != null ? Number(body.includedBaths) : null,
      body.includedExtras ? JSON.stringify(body.includedExtras) : null,
      body.includesTaxi != null ? (body.includesTaxi ? 1 : 0) : null,
      body.validityDays != null ? Number(body.validityDays) : null,
      body.priceCents != null ? Math.round(Number(body.priceCents)) : null,
      body.savingsPercent != null ? Number(body.savingsPercent) : null,
      body.recurrenceDays != null ? Number(body.recurrenceDays) : null,
      id
    )
    .run();
  return c.json({ ok: true });
});

app.delete('/api/plans/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM package_plans WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// Service Catalog CRUD
app.post('/api/catalog', async (c) => {
  const body = await c.req.json<Partial<ServiceCatalogItem>>();
  if (!body.name || body.basePriceCents == null) {
    return c.json({ error: 'Nome e preço do serviço são obrigatórios.' }, 400);
  }
  const id = body.id || `srv-${crypto.randomUUID().slice(0, 8)}`;
  const code =
    (body.code || body.name)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || `SRV_${crypto.randomUUID().slice(0, 4).toUpperCase()}`;

  await c.env.DB.prepare(
    `INSERT INTO service_catalog (id, code, name, category, base_price_cents, duration_minutes, description, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
  )
    .bind(
      id,
      `${code}_${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
      body.name.trim(),
      body.category || 'banho',
      Math.max(0, Math.round(Number(body.basePriceCents))),
      Math.max(10, Number(body.durationMinutes || 50)),
      (body.description || '').trim()
    )
    .run();

  return c.json({ ok: true, id }, 201);
});

app.put('/api/catalog/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<Partial<ServiceCatalogItem>>();
  await c.env.DB.prepare(
    `UPDATE service_catalog
     SET name = COALESCE(?, name),
         category = COALESCE(?, category),
         base_price_cents = COALESCE(?, base_price_cents),
         duration_minutes = COALESCE(?, duration_minutes),
         description = COALESCE(?, description)
     WHERE id = ?`
  )
    .bind(
      body.name ?? null,
      body.category ?? null,
      body.basePriceCents != null ? Math.round(Number(body.basePriceCents)) : null,
      body.durationMinutes != null ? Number(body.durationMinutes) : null,
      body.description ?? null,
      id
    )
    .run();
  return c.json({ ok: true });
});

app.delete('/api/catalog/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM service_catalog WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: WorkerBindings, _ctx: ExecutionContext) {
    await ensureSchemaAndSeed(env.DB);
    const today = getBrazilTodayIso();
    const apptsCount = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM appointments WHERE scheduled_date = ? AND status != 'cancelado'"
    )
      .bind(today)
      .first<{ cnt: number }>();

    const expiringCount = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM subscriptions WHERE status IN ('ativo','vencendo') AND (total_credits - used_credits <= 1 OR due_date <= ?)"
    )
      .bind(shiftIsoDate(today, 3))
      .first<{ cnt: number }>();

    console.log(
      JSON.stringify({
        level: 'info',
        event: 'daily_mission_briefing',
        date: today,
        missionsToday: apptsCount?.cnt ?? 0,
        packagesRenewingSoon: expiringCount?.cnt ?? 0,
      })
    );

    if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      const text =
        `🚀 *SpacePet · Briefing do Dia (${today.split('-').reverse().join('/')})*\n` +
        `• Missões agendadas hoje: *${apptsCount?.cnt ?? 0}*\n` +
        `• Pacotes em janela de renovação: *${expiringCount?.cnt ?? 0}*`;
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text,
          parse_mode: 'Markdown',
        }),
      }).catch(() => undefined);
    }
  },
};
