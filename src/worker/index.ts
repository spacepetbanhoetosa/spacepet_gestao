import { Hono } from 'hono';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ensureSchemaAndSeed, getBrazilTodayIso, shiftIsoDate } from './bootstrap';
import { computeLiveAlerts, computeSmartSuggestions } from './insights';
import { buildStopsFromAppointments, planDayRoutesWithStreetData } from './routingService';
import { minutesToTime, parseTimeToMinutes } from '../shared/routeOptimizer';
import { buildWaMeUrl } from '../shared/whatsapp';
import type {
  Appointment,
  AppointmentServiceLine,
  AppointmentStatus,
  FinancialEntry,
  PackagePlan,
  Pet,
  ServiceCatalogItem,
  ShopSettings,
  Subscription,
  Tutor,
} from '../shared/types';

type WorkerBindings = Env & {
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  TEAM_PIN?: string;
  WHATSAPP_CLOUD_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
};

type Variables = {
  operatorEmail: string;
  authMode: 'cloudflare_access' | 'team_pin' | 'open_workspace';
};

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

// 2. Zero-Cost Security Middleware: Cloudflare Access JWT (when configured) or optional Team PIN
app.use('/api/*', async (c, next) => {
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

  if (c.env.TEAM_PIN && c.req.path !== '/api/auth/session') {
    const pin = c.req.header('X-SpacePet-Pin');
    if (pin !== c.env.TEAM_PIN) {
      return c.json({ error: 'PIN da equipe SpacePet necessário.', requiresPin: true }, 401);
    }
    c.set('operatorEmail', 'equipe@spacepet');
    c.set('authMode', 'team_pin');
    return next();
  }

  c.set('operatorEmail', 'equipe@spacepetbanhoetosa');
  c.set('authMode', 'open_workspace');
  return next();
});

// Helpers to map D1 rows -> Typed Domain Objects
function mapSettings(row: Record<string, unknown> | null): ShopSettings {
  if (!row) {
    return {
      shopName: 'SpacePet Banho & Tosa',
      baseAddress: 'Av. Barão de Tatuí, 680 - Jardim Vergueiro, Sorocaba - SP',
      baseLat: -23.5062,
      baseLng: -47.4608,
      pixKey: 'pix@spacepetbanhoetosa.com.br',
      whatsappBusinessPhone: '5515991880000',
      fuelPriceBrl: 6.19,
      vehicleKmPerLiter: 10.5,
      vehicleWearBrlPerKm: 0.48,
      vehicleMaxCapacity: 4,
      maxPetMinutesOnboard: 45,
      groomers: ['Bia', 'Lucas', 'Dani'],
      cloudWhatsappEnabled: false,
    };
  }
  return {
    shopName: String(row.shop_name),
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
    groomers: safeJsonParse<string[]>(row.groomers_json, ['Bia', 'Lucas', 'Dani']),
    cloudWhatsappEnabled: Boolean(row.cloud_whatsapp_enabled),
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
    scheduledDate: String(r.scheduled_date),
    scheduledTime: String(r.scheduled_time),
    estimatedEndTime: String(r.estimated_end_time),
    durationMinutes: Number(r.duration_minutes || 60),
    status: (r.status as AppointmentStatus) || 'agendado',
    groomerName: String(r.groomer_name || 'Bia'),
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
app.get('/api/auth/session', (c) => {
  const requiresPin = Boolean(c.env.TEAM_PIN);
  const pinProvided = c.req.header('X-SpacePet-Pin') === c.env.TEAM_PIN;
  return c.json({
    authenticated: !requiresPin || pinProvided || Boolean(c.env.CF_ACCESS_TEAM_DOMAIN),
    requiresPin,
    authMode: c.env.CF_ACCESS_TEAM_DOMAIN
      ? 'cloudflare_access'
      : requiresPin
        ? 'team_pin'
        : 'open_workspace',
    operator: c.get('operatorEmail') || 'equipe@spacepetbanhoetosa',
    cloudWhatsappConfigured: Boolean(
      c.env.WHATSAPP_CLOUD_TOKEN && c.env.WHATSAPP_PHONE_NUMBER_ID
    ),
  });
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
    c.env.DB.prepare('SELECT * FROM financial_entries ORDER BY entry_date DESC, created_at DESC LIMIT 120').all(),
  ]);

  const settings = mapSettings(settingsRow as Record<string, unknown> | null);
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

  await c.env.DB.prepare(
    `INSERT INTO pets (
      id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date,
      temperament, perfume_level, accessory_pref, special_care, health_alerts_json,
      blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required,
      avatar_color, photo_url, last_bath_date, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      body.favoriteGroomer || 'Bia',
      Number(body.idealFrequencyDays || 14),
      body.soloRideRequired ? 1 : 0,
      color,
      body.photoUrl || null,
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
         solo_ride_required = COALESCE(?, solo_ride_required)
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
          id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time,
          estimated_end_time, duration_minutes, status, groomer_name, perfume_level,
          accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end,
          services_json, total_cents, payment_status, payment_method, care_notes,
          report_card_notes, coat_condition, pet_mood, credit_consumed, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'agendado', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'otima', 'feliz', 0, ?)`
      ).bind(
        id,
        body.petId,
        String(petRow.tutor_id),
        subId,
        dateIso,
        body.scheduledTime,
        endTime,
        durationMinutes,
        body.groomerName || String(petRow.favorite_groomer || 'Bia'),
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
  await c.env.DB.prepare('DELETE FROM appointments WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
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
            id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time,
            estimated_end_time, duration_minutes, status, groomer_name, perfume_level,
            accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end,
            services_json, total_cents, payment_status, payment_method, care_notes,
            report_card_notes, coat_condition, pet_mood, credit_consumed, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'agendado', ?, ?, ?, ?, 0, ?, ?, ?, 0, 'pacote', 'pacote', ?, '', 'otima', 'feliz', 0, ?)`
        ).bind(
          `apt-${crypto.randomUUID().slice(0, 8)}`,
          body.petId,
          String(petRow.tutor_id),
          subId,
          sessionDate,
          body.preferredTime || '09:00',
          minutesToTime(startMin + dur),
          dur,
          String(petRow.favorite_groomer || 'Bia'),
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
  await c.env.DB.prepare('UPDATE financial_entries SET status = COALESCE(?, status) WHERE id = ?')
    .bind(body.status ?? null, id)
    .run();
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

  const settings = mapSettings(settingsRow as Record<string, unknown> | null);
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
  await c.env.DB.prepare(
    `UPDATE shop_settings
     SET shop_name = COALESCE(?, shop_name),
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
         updated_at = ?
     WHERE id = 'default'`
  )
    .bind(
      body.shopName ?? null,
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
      now
    )
    .run();

  const row = await c.env.DB.prepare('SELECT * FROM shop_settings WHERE id = ?')
    .bind('default')
    .first();
  return c.json({ settings: mapSettings(row as Record<string, unknown> | null) });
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
