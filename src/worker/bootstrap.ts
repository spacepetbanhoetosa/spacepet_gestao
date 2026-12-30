export function getBrazilTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '12';
  const d = parts.find((p) => p.type === 'day')?.value ?? '27';
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

let initializedInIsolate = false;

export async function ensureSchemaAndSeed(db: D1Database): Promise<void> {
  if (initializedInIsolate) return;

  // Create tables idempotently (safe on fresh local Vite workerd or preview D1)
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shop_settings (
      id TEXT PRIMARY KEY,
      shop_name TEXT NOT NULL,
      ceo_name TEXT NOT NULL DEFAULT 'Valéria Ladeira da Costa',
      base_address TEXT NOT NULL,
      base_lat REAL NOT NULL,
      base_lng REAL NOT NULL,
      pix_key TEXT NOT NULL,
      whatsapp_phone TEXT NOT NULL,
      fuel_price_brl REAL NOT NULL DEFAULT 6.19,
      vehicle_km_per_liter REAL NOT NULL DEFAULT 10.5,
      vehicle_wear_brl_per_km REAL NOT NULL DEFAULT 0.48,
      vehicle_max_capacity INTEGER NOT NULL DEFAULT 4,
      max_pet_minutes_onboard INTEGER NOT NULL DEFAULT 45,
      groomers_json TEXT NOT NULL DEFAULT '["Valéria","Bia","Lucas","Dani"]',
      cloud_whatsapp_enabled INTEGER NOT NULL DEFAULT 0,
      demo_cleared INTEGER NOT NULL DEFAULT 0,
      pin_salt TEXT,
      pin_hash TEXT,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS tutors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      neighborhood TEXT NOT NULL,
      address_line TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Sorocaba - SP',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      preferred_channel TEXT NOT NULL DEFAULT 'whatsapp',
      vip_tag TEXT,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS pets (
      id TEXT PRIMARY KEY,
      tutor_id TEXT NOT NULL,
      name TEXT NOT NULL,
      species TEXT NOT NULL DEFAULT 'cao',
      breed TEXT NOT NULL,
      size TEXT NOT NULL DEFAULT 'pequeno',
      coat_type TEXT NOT NULL DEFAULT 'media',
      weight_kg REAL NOT NULL DEFAULT 5.0,
      birth_date TEXT,
      temperament TEXT NOT NULL DEFAULT 'calmo',
      perfume_level INTEGER NOT NULL DEFAULT 2,
      accessory_pref TEXT NOT NULL DEFAULT 'laco',
      special_care TEXT NOT NULL DEFAULT '',
      health_alerts_json TEXT NOT NULL DEFAULT '[]',
      blade_notes TEXT NOT NULL DEFAULT '',
      favorite_groomer TEXT NOT NULL DEFAULT 'Bia',
      ideal_frequency_days INTEGER NOT NULL DEFAULT 14,
      solo_ride_required INTEGER NOT NULL DEFAULT 0,
      avatar_color TEXT NOT NULL DEFAULT '#125B8C',
      photo_url TEXT,
      last_bath_date TEXT,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS service_catalog (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      base_price_cents INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS package_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      included_baths INTEGER NOT NULL,
      included_extras_json TEXT NOT NULL DEFAULT '[]',
      includes_taxi INTEGER NOT NULL DEFAULT 0,
      validity_days INTEGER NOT NULL DEFAULT 35,
      price_cents INTEGER NOT NULL,
      savings_percent INTEGER NOT NULL DEFAULT 15,
      recurrence_days INTEGER NOT NULL DEFAULT 7
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      tutor_id TEXT NOT NULL,
      pet_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      total_credits INTEGER NOT NULL,
      used_credits INTEGER NOT NULL DEFAULT 0,
      price_cents INTEGER NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pago',
      preferred_weekday INTEGER NOT NULL DEFAULT 3,
      preferred_time TEXT NOT NULL DEFAULT '09:00',
      taxi_mode TEXT NOT NULL DEFAULT 'nenhum',
      start_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ativo',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL,
      tutor_id TEXT NOT NULL,
      subscription_id TEXT,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      estimated_end_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'agendado',
      groomer_name TEXT NOT NULL DEFAULT 'Bia',
      perfume_level INTEGER NOT NULL DEFAULT 2,
      accessory_applied TEXT NOT NULL DEFAULT 'laco',
      taxi_mode TEXT NOT NULL DEFAULT 'nenhum',
      taxi_fee_cents INTEGER NOT NULL DEFAULT 0,
      pickup_window_start TEXT,
      pickup_window_end TEXT,
      services_json TEXT NOT NULL DEFAULT '[]',
      total_cents INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'pendente',
      payment_method TEXT NOT NULL DEFAULT 'pix',
      care_notes TEXT NOT NULL DEFAULT '',
      report_card_notes TEXT NOT NULL DEFAULT '',
      coat_condition TEXT NOT NULL DEFAULT 'otima',
      pet_mood TEXT NOT NULL DEFAULT 'feliz',
      credit_consumed INTEGER NOT NULL DEFAULT 0,
      checked_in_at TEXT,
      ready_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS financial_entries (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pago',
      payment_method TEXT NOT NULL DEFAULT 'pix',
      appointment_id TEXT,
      subscription_id TEXT,
      tutor_name TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS whatsapp_logs (
      id TEXT PRIMARY KEY,
      tutor_id TEXT,
      pet_id TEXT,
      appointment_id TEXT,
      template_kind TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'wa_me',
      phone TEXT NOT NULL,
      message_text TEXT NOT NULL,
      sent_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS appointment_messages (
      id TEXT PRIMARY KEY,
      appointment_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      message_text TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS arcade_highscores (
      id TEXT PRIMARY KEY,
      pet_id TEXT,
      pet_name TEXT NOT NULL,
      pet_breed TEXT NOT NULL,
      avatar_config_json TEXT NOT NULL DEFAULT '{}',
      score INTEGER NOT NULL,
      distance_m INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`),
  ]);

  // Ensure new columns exist on databases created before migrations 0002 & 0003
  const [colRes, petColRes, apptColRes] = await Promise.all([
    db.prepare('PRAGMA table_info(shop_settings)').all<{ name: string }>(),
    db.prepare('PRAGMA table_info(pets)').all<{ name: string }>(),
    db.prepare('PRAGMA table_info(appointments)').all<{ name: string }>(),
  ]);
  const colNames = new Set((colRes.results || []).map((c) => c.name));
  const petColNames = new Set((petColRes.results || []).map((c) => c.name));
  const apptColNames = new Set((apptColRes.results || []).map((c) => c.name));

  const alterStmts: D1PreparedStatement[] = [];
  if (!colNames.has('ceo_name')) {
    alterStmts.push(
      db.prepare("ALTER TABLE shop_settings ADD COLUMN ceo_name TEXT NOT NULL DEFAULT 'Valéria Ladeira da Costa'")
    );
  }
  if (!colNames.has('demo_cleared')) {
    alterStmts.push(
      db.prepare('ALTER TABLE shop_settings ADD COLUMN demo_cleared INTEGER NOT NULL DEFAULT 0')
    );
  }
  if (!colNames.has('pin_salt')) {
    alterStmts.push(db.prepare('ALTER TABLE shop_settings ADD COLUMN pin_salt TEXT'));
  }
  if (!colNames.has('pin_hash')) {
    alterStmts.push(db.prepare('ALTER TABLE shop_settings ADD COLUMN pin_hash TEXT'));
  }
  if (!colNames.has('assistant_config_json')) {
    alterStmts.push(db.prepare('ALTER TABLE shop_settings ADD COLUMN assistant_config_json TEXT'));
  }
  if (!colNames.has('google_client_id')) {
    alterStmts.push(db.prepare('ALTER TABLE shop_settings ADD COLUMN google_client_id TEXT'));
  }
  if (!colNames.has('allowed_google_emails_json')) {
    alterStmts.push(
      db.prepare(
        `ALTER TABLE shop_settings ADD COLUMN allowed_google_emails_json TEXT NOT NULL DEFAULT '["spacepetbanhoetosa@gmail.com"]'`
      )
    );
  }
  if (!colNames.has('google_lock_enabled')) {
    alterStmts.push(
      db.prepare('ALTER TABLE shop_settings ADD COLUMN google_lock_enabled INTEGER NOT NULL DEFAULT 0')
    );
  }
  if (!colNames.has('session_secret')) {
    alterStmts.push(db.prepare('ALTER TABLE shop_settings ADD COLUMN session_secret TEXT'));
  }
  if (!petColNames.has('avatar_config_json')) {
    alterStmts.push(db.prepare('ALTER TABLE pets ADD COLUMN avatar_config_json TEXT'));
  }
  if (!apptColNames.has('tracking_token')) {
    alterStmts.push(db.prepare('ALTER TABLE appointments ADD COLUMN tracking_token TEXT'));
  }
  if (alterStmts.length > 0) {
    await db.batch(alterStmts);
  }

  // Ensure indexes, session secret, & backfill tracking tokens for any existing appointments
  await db.batch([
    db.prepare(
      "UPDATE shop_settings SET session_secret = lower(hex(randomblob(32))) WHERE id = 'default' AND (session_secret IS NULL OR session_secret = '')"
    ),
    db.prepare(
      "UPDATE appointments SET tracking_token = 'sp-' || lower(hex(randomblob(6))) WHERE tracking_token IS NULL"
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_appointments_tracking ON appointments(tracking_token)'),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_appt_messages_appt ON appointment_messages(appointment_id, created_at)'
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_arcade_score ON arcade_highscores(score DESC)'),
  ]);

  // Only seed demo records on a completely fresh database (never re-seed after demo data is cleared)
  const existingSettings = await db
    .prepare('SELECT id, demo_cleared FROM shop_settings WHERE id = ?')
    .bind('default')
    .first<{ id: string; demo_cleared?: number }>();
  if (existingSettings) {
    initializedInIsolate = true;
    return;
  }

  const today = getBrazilTodayIso();
  const tomorrow = shiftIsoDate(today, 1);
  const in3Days = shiftIsoDate(today, 3);
  const in5Days = shiftIsoDate(today, 5);
  const in18Days = shiftIsoDate(today, 18);
  const ago2Days = shiftIsoDate(today, -2);
  const ago7Days = shiftIsoDate(today, -7);
  const ago14Days = shiftIsoDate(today, -14);
  const ago22Days = shiftIsoDate(today, -22);
  const ago29Days = shiftIsoDate(today, -29);
  const nowIso = new Date().toISOString();

  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO shop_settings (
      id, shop_name, ceo_name, base_address, base_lat, base_lng, pix_key, whatsapp_phone,
      fuel_price_brl, vehicle_km_per_liter, vehicle_wear_brl_per_km,
      vehicle_max_capacity, max_pet_minutes_onboard, groomers_json, cloud_whatsapp_enabled,
      demo_cleared, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'default',
      'SpacePet Banho & Tosa',
      'Valéria Ladeira da Costa',
      'Av. Barão de Tatuí, 680 - Jardim Vergueiro, Sorocaba - SP',
      -23.5062,
      -47.4608,
      '15997415680',
      '5515997415680',
      6.19,
      10.5,
      0.48,
      4,
      45,
      JSON.stringify(['Valéria', 'Bia', 'Lucas', 'Dani']),
      0,
      0,
      nowIso
    ),

    // Service Catalog
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-banho', 'BANHO_ESPACIAL', 'Banho Espacial Ozônio', 'banho', 6500, 50,
      'Banho morno ozonizado, secagem suave, limpeza auricular, corte de unhas e perfume sob medida.'
    ),
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-hig', 'BANHO_HIGIENICA', 'Banho + Tosa Higiênica', 'tosa', 8800, 70,
      'Banho completo + acabamento higiênico em patinhas, barriga, olhos e região íntima.'
    ),
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-bebe', 'TOSA_BEBE', 'Banho + Tosa Bebê na Tesoura', 'tosa', 13500, 105,
      'Corte arredondado estilo filhote inteiramente finalizado na tesoura.'
    ),
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-raca', 'TOSA_RACA', 'Tosa Padrão da Raça', 'tosa', 12500, 95,
      'Modelagem técnica conforme padrão da raça e estrutura da pelagem.'
    ),
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-hidra', 'HIDRATACAO_LUNAR', 'Hidratação Lunar de Argan', 'spa', 3800, 20,
      'Máscara nutritiva termo-ativada para reposição lipídica e brilho espelhado.'
    ),
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-desemb', 'DESEMBOLO', 'Desembolo Cuidadoso', 'spa', 3200, 25,
      'Remoção gentil de nós com fluido desembaraçador sem puxar a pele.'
    ),
    db.prepare(`INSERT OR IGNORE INTO service_catalog VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).bind(
      'srv-unhas', 'UNHAS_OUVIDOS', 'Unhas + Higiene Oral', 'higiene', 2500, 15,
      'Corte/lixamento de unhas e escovação dental com gel enzimático.'
    ),

    // Package Plans
    db.prepare(`INSERT OR IGNORE INTO package_plans VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'plan-orbita-4',
      'Órbita Mensal · 4 Banhos',
      '4 banhos semanais + 1 tosa higiênica cortesia + horário fixo garantido.',
      4,
      JSON.stringify(['1 Tosa Higiênica inclusa', 'Corte de unhas em todas as visitas']),
      0,
      35,
      23600,
      18,
      7
    ),
    db.prepare(`INSERT OR IGNORE INTO package_plans VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'plan-galaxia-vip',
      'Galáxia VIP · 4 Banhos + TaxiDog',
      '4 banhos semanais + 1 hidratação Argan + 1 tosa higiênica + Leva & Traz incluso.',
      4,
      JSON.stringify(['Leva & Traz incluso', '1 Hidratação Lunar', '1 Tosa Higiênica']),
      1,
      35,
      31900,
      22,
      7
    ),
    db.prepare(`INSERT OR IGNORE INTO package_plans VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'plan-quinzenal',
      'Quinzenal Estelar · 2 Banhos',
      '2 banhos quinzenais com tosa higiênica no primeiro atendimento do ciclo.',
      2,
      JSON.stringify(['1 Tosa Higiênica no ciclo']),
      0,
      35,
      14200,
      14,
      14
    ),

    // Tutors in Sorocaba - SP
    db.prepare(`INSERT OR IGNORE INTO tutors VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', ?, ?)`).bind(
      'tut-1', 'Mariana Costa', '15991248811', 'mariana.costa@email.com', 'Parque Campolim',
      'Av. Antônio Carlos Comitre, 580 - Apto 92', -23.5321, -47.4653,
      'Portaria libera rápido; avisar 5 min antes pelo WhatsApp.', 'Assinante VIP', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO tutors VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', ?, ?)`).bind(
      'tut-2', 'Rafael Almeida', '15997023344', 'rafael.almeida@email.com', 'Parque Campolim',
      'Rua Paulo Varchavtchik, 210 - Casa 4', -23.5364, -47.4689,
      'Gosta de receber foto no Boletim Espacial logo que fica pronto.', 'Clube Órbita', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO tutors VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', ?, ?)`).bind(
      'tut-3', 'Camila Ribeiro', '15988114499', 'camila.rib@email.com', 'Jardim Mangal',
      'Rua Gustavo Teixeira, 340', -23.5128, -47.4706,
      'Prefere pagamento por PIX sempre após a entrega.', null, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO tutors VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', ?, ?)`).bind(
      'tut-4', 'Eduardo Martins', '15996557700', 'edu.martins@email.com', 'Jardim Santa Rosália',
      'Av. Pereira da Silva, 940', -23.4919, -47.4452,
      'Thor precisa ir sozinho no TaxiDog (fica ansioso com outros machos).', 'Atenção TaxiDog', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO tutors VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', ?, ?)`).bind(
      'tut-5', 'Fernanda Azevedo', '15991409922', 'fe.azevedo@email.com', 'Jardim Faculdade',
      'Rua Mascarenhas Camelo, 510', -23.5162, -47.4568,
      'Apaixonada por laços lilás e perfume suave.', 'Clube Órbita', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO tutors VALUES (?, ?, ?, ?, ?, ?, 'Sorocaba - SP', ?, ?, ?, 'whatsapp', ?, ?)`).bind(
      'tut-6', 'Bruno & Letícia Pires', '15981336655', 'brunopires@email.com', 'Wanel Ville',
      'Av. Paulo Emanuel de Almeida, 490', -23.4978, -47.5094,
      'Casal trabalha fora; retorno do TaxiDog após 16h.', null, nowIso
    ),

    // Astronaut Pets
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-luna', 'tut-1', 'Luna', 'cao', 'Shih Tzu', 'pequeno', 'longa', 5.3, '2023-04-12',
      'calmo', 2, 'laco', 'Algodão hidrofóbico bem vedado no ouvido direito; secador em temperatura morna.',
      JSON.stringify(['Ouvido sensível']), 'Tosa bebê com 1,5 cm no corpo e rostinho redondo', 'Bia', 7, 0, '#125B8C', ago7Days, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-astro', 'tut-2', 'Astro', 'cao', 'Pug', 'pequeno', 'curta', 8.4, '2022-08-19',
      'brincalhao', 0, 'gravata', 'Limpar dobrinhas do focinho com loção neutra; NUNCA usar soprador forte no rosto.',
      JSON.stringify(['Alergia a perfume', 'Braquicefálico']), 'Sem lâmina', 'Lucas', 7, 0, '#D97706', ago7Days, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-nebula', 'tut-5', 'Nébula', 'gato', 'Persa Calico', 'pequeno', 'longa', 4.1, '2024-01-25',
      'timido', 1, 'laco', 'Atendimento silencioso sem cães latindo na bancada ao lado; escovação suave.',
      JSON.stringify(['Sensível a ruído']), 'Higiênica delicada nas patinhas', 'Bia', 21, 0, '#059669', ago14Days, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-milo', 'tut-3', 'Milo', 'cao', 'Spitz Alemão', 'pequeno', 'dupla', 4.6, '2023-11-03',
      'agitado', 3, 'bandana', 'Jamais passar máquina na subpelagem (risco de alopecia); somente tesoura e hidratação.',
      JSON.stringify(['Pelagem dupla — proibido máquina']), 'Contorno apenas na tesoura', 'Dani', 14, 0, '#2B9EC2', ago2Days, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-thor', 'tut-4', 'Thor', 'cao', 'Golden Retriever', 'grande', 'dupla', 32.5, '2020-05-10',
      'reativo', 2, 'bandana', 'Idoso gentil com humanos, mas reativo com outros cães machos no carro — viagem solo no TaxiDog.',
      JSON.stringify(['Displasia leve — apoiar quadril', 'TaxiDog Solo']), 'Trimming de franjas e patas', 'Lucas', 14, 1, '#0E4870', ago14Days, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-pipoca', 'tut-6', 'Pipoca', 'cao', 'Maltês', 'mini', 'longa', 3.4, '2024-06-14',
      'calmo', 2, 'laco', 'Pelagem fina embola atrás das orelhas; aplicar leave-in antes de secar.',
      JSON.stringify([]), 'Tosa japonesa nas patinhas', 'Dani', 14, 0, '#2563EB', ago22Days, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO pets (id, tutor_id, name, species, breed, size, coat_type, weight_kg, birth_date, temperament, perfume_level, accessory_pref, special_care, health_alerts_json, blade_notes, favorite_groomer, ideal_frequency_days, solo_ride_required, avatar_color, photo_url, last_bath_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(
      'pet-pandora', 'tut-1', 'Pandora', 'cao', 'Yorkshire Terrier', 'mini', 'longa', 2.9, '2022-02-09',
      'timido', 1, 'laco', 'Fica friorenta após o banho — manter roupinha/manta até embarcar.',
      JSON.stringify([]), 'Tosa higiênica + topete com elástico de silicone', 'Bia', 14, 0, '#0891B2', ago29Days, nowIso
    ),

    // Subscriptions
    db.prepare(`INSERT OR IGNORE INTO subscriptions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'sub-luna', 'tut-1', 'pet-luna', 'plan-galaxia-vip', 'Galáxia VIP · 4 Banhos + TaxiDog',
      4, 3, 31900, 'pago', 0, '09:00', 'leva_e_traz', shiftIsoDate(today, -21), in3Days,
      'vencendo', 'Último banho do ciclo atual hoje — sugerir renovação logo após entrega!', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO subscriptions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'sub-astro', 'tut-2', 'pet-astro', 'plan-orbita-4', 'Órbita Mensal · 4 Banhos',
      4, 1, 23600, 'pago', 0, '09:30', 'buscar', shiftIsoDate(today, -7), in18Days,
      'ativo', 'Sempre sem perfume (nível 0).', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO subscriptions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'sub-nebula', 'tut-5', 'pet-nebula', 'plan-quinzenal', 'Quinzenal Estelar · 2 Banhos',
      2, 2, 14200, 'pendente', 2, '14:00', 'nenhum', shiftIsoDate(today, -28), ago2Days,
      'vencido', 'Ciclo concluído — aguardando confirmação do PIX para renovar.', nowIso
    ),

    // Today's Missions across flight board stages
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-1', 'pet-luna', 'tut-1', 'sub-luna', today, '09:00', '10:30', 90,
      'pronto', 'Bia', 2, 'laco', 'leva_e_traz', 0, '08:15', '08:55',
      JSON.stringify([
        { serviceId: 'srv-hig', name: 'Banho + Tosa Higiênica', priceCents: 8800, durationMinutes: 70 },
        { serviceId: 'srv-hidra', name: 'Hidratação Lunar de Argan', priceCents: 0, durationMinutes: 20 },
      ]),
      0, 'pacote', 'pacote',
      'Proteger ouvido direito com algodão hidrofóbico.',
      'Ficou super cheirosa com laço estelar! Pelagem hidratada sem nenhum nó.',
      'otima', 'feliz', 1, `${today}T08:52:00Z`, `${today}T10:25:00Z`, null, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-2', 'pet-astro', 'tut-2', 'sub-astro', today, '09:30', '10:20', 50,
      'banho', 'Lucas', 0, 'gravata', 'leva_e_traz', 2200, '08:25', '09:15',
      JSON.stringify([
        { serviceId: 'srv-banho', name: 'Banho Espacial Ozônio', priceCents: 0, durationMinutes: 50 },
      ]),
      2200, 'pendente', 'pix',
      'ZERO PERFUME (alérgico). Limpar dobrinhas com solução neutra.',
      '', 'otima', 'feliz', 0, `${today}T09:18:00Z`, null, null, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-3', 'pet-milo', 'tut-3', null, today, '10:30', '12:00', 90,
      'secagem', 'Dani', 3, 'bandana', 'leva_e_traz', 2000, '08:35', '09:25',
      JSON.stringify([
        { serviceId: 'srv-banho', name: 'Banho Espacial Ozônio', priceCents: 6500, durationMinutes: 50 },
        { serviceId: 'srv-hidra', name: 'Hidratação Lunar de Argan', priceCents: 3800, durationMinutes: 20 },
        { serviceId: 'srv-unhas', name: 'Unhas + Higiene Oral', priceCents: 2500, durationMinutes: 15 },
      ]),
      14800, 'pendente', 'pix',
      'Spitz pelagem dupla — somente tesoura no contorno!',
      'Hidratação Argan aplicada; subpelo bem soltinho.', 'poucos_nos', 'agitado', 0, `${today}T10:15:00Z`, null, null, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-4', 'pet-thor', 'tut-4', null, today, '11:30', '13:15', 105,
      'embarque', 'Lucas', 2, 'bandana', 'buscar', 3000, '10:50', '11:25',
      JSON.stringify([
        { serviceId: 'srv-raca', name: 'Tosa Padrão da Raça', priceCents: 14500, durationMinutes: 105 },
      ]),
      17500, 'pendente', 'cartao',
      'Viagem SOLO no TaxiDog. Apoiar quadril ao subir na mesa hidráulica.',
      '', 'otima', 'tranquilo', 0, null, null, null, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-5', 'pet-nebula', 'tut-5', null, today, '14:00', '15:10', 70,
      'agendado', 'Bia', 1, 'laco', 'nenhum', 0, null, null,
      JSON.stringify([
        { serviceId: 'srv-hig', name: 'Banho + Tosa Higiênica', priceCents: 8800, durationMinutes: 70 },
      ]),
      8800, 'pendente', 'pix',
      'Gatinha Persa — reservar bancada silenciosa às 14h.',
      '', 'otima', 'tranquilo', 0, null, null, null, nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-6', 'pet-pipoca', 'tut-6', null, today, '15:00', '16:45', 105,
      'agendado', 'Dani', 2, 'laco', 'leva_e_traz', 2600, '14:05', '14:50',
      JSON.stringify([
        { serviceId: 'srv-bebe', name: 'Banho + Tosa Bebê na Tesoura', priceCents: 13500, durationMinutes: 105 },
      ]),
      16100, 'pago', 'pix',
      'Desembaraçar atrás das orelhas com fluido antes do banho.',
      '', 'poucos_nos', 'tranquilo', 0, null, null, null, nowIso
    ),
    // Tomorrow scheduled mission
    db.prepare(`INSERT OR IGNORE INTO appointments (id, pet_id, tutor_id, subscription_id, scheduled_date, scheduled_time, estimated_end_time, duration_minutes, status, groomer_name, perfume_level, accessory_applied, taxi_mode, taxi_fee_cents, pickup_window_start, pickup_window_end, services_json, total_cents, payment_status, payment_method, care_notes, report_card_notes, coat_condition, pet_mood, credit_consumed, checked_in_at, ready_at, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      'apt-7', 'pet-pandora', 'tut-1', null, tomorrow, '10:00', '11:10', 70,
      'agendado', 'Bia', 1, 'laco', 'leva_e_traz', 2200, '09:15', '09:50',
      JSON.stringify([
        { serviceId: 'srv-hig', name: 'Banho + Tosa Higiênica', priceCents: 8800, durationMinutes: 70 },
      ]),
      11000, 'pendente', 'pix',
      'Manter aquecida com manta após secagem.',
      '', 'otima', 'tranquilo', 0, null, null, null, nowIso
    ),

    // Financial Ledger Entries
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'receita', 'pacote_assinatura', ?, ?, ?, ?, 'pago', 'pix', NULL, 'sub-luna', 'Mariana Costa', ?, ?)`).bind(
      'fin-1', 'Pacote Galáxia VIP · Luna (4 sessões)', 31900, ago7Days, ago7Days, 'Assinatura mensal com TaxiDog incluso', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'receita', 'pacote_assinatura', ?, ?, ?, ?, 'pago', 'cartao', NULL, 'sub-astro', 'Rafael Almeida', ?, ?)`).bind(
      'fin-2', 'Pacote Órbita Mensal · Astro (4 sessões)', 23600, ago7Days, ago7Days, 'Pago no crédito à vista', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'receita', 'servico_avulso', ?, ?, ?, ?, 'pago', 'pix', 'apt-6', NULL, 'Bruno & Letícia Pires', ?, ?)`).bind(
      'fin-3', 'Tosa Bebê + TaxiDog · Pipoca', 16100, today, today, 'PIX antecipado confirmado', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'receita', 'pacote_assinatura', ?, ?, ?, ?, 'pendente', 'pix', NULL, 'sub-nebula', 'Fernanda Azevedo', ?, ?)`).bind(
      'fin-4', 'Renovação Quinzenal Estelar · Nébula', 14200, today, in5Days, 'Aguardando confirmação da renovação', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'despesa', 'insumos_banho', ?, ?, ?, ?, 'pago', 'pix', NULL, NULL, NULL, ?, ?)`).bind(
      'fin-5', 'Reposição Shampoos Hipoalergênicos & Máscara Argan (5L)', 28400, ago2Days, ago2Days, 'Fornecedor Hydra Pet Society', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'despesa', 'combustivel_taxidog', ?, ?, ?, ?, 'pago', 'cartao', NULL, NULL, NULL, ?, ?)`).bind(
      'fin-6', 'Abastecimento TaxiDog SpacePet (Gasolina)', 16500, ago2Days, ago2Days, '26,6 L p/ rotas da semana', nowIso
    ),
    db.prepare(`INSERT OR IGNORE INTO financial_entries VALUES (?, 'despesa', 'manutencao', ?, ?, ?, ?, 'pendente', 'pix', NULL, NULL, NULL, ?, ?)`).bind(
      'fin-7', 'Afiação de Lâminas 10/7F & Tesouras Curvas', 9500, today, in3Days, 'Entregar ao afiador na quarta', nowIso
    ),
  ]);

  await db
    .prepare(
      "UPDATE appointments SET tracking_token = 'sp-' || lower(hex(randomblob(6))) WHERE tracking_token IS NULL"
    )
    .run();

  initializedInIsolate = true;
}
