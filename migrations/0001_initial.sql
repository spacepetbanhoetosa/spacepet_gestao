-- SpacePet Banho & Tosa — Cloudflare D1 Schema (0001_initial)

CREATE TABLE IF NOT EXISTS shop_settings (
  id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL,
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
  groomers_json TEXT NOT NULL DEFAULT '["Bia","Lucas","Dani"]',
  cloud_whatsapp_enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tutors (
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
);

CREATE TABLE IF NOT EXISTS pets (
  id TEXT PRIMARY KEY,
  tutor_id TEXT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE,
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
);

CREATE INDEX IF NOT EXISTS idx_pets_tutor ON pets(tutor_id);

CREATE TABLE IF NOT EXISTS service_catalog (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  base_price_cents INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS package_plans (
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
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  tutor_id TEXT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE,
  pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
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
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_status_due ON subscriptions(status, due_date);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
  tutor_id TEXT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE,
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
);

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(scheduled_date, scheduled_time);
CREATE INDEX IF NOT EXISTS idx_appointments_pet ON appointments(pet_id);

CREATE TABLE IF NOT EXISTS financial_entries (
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
);

CREATE INDEX IF NOT EXISTS idx_finance_date ON financial_entries(entry_date, type);

CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id TEXT PRIMARY KEY,
  tutor_id TEXT,
  pet_id TEXT,
  appointment_id TEXT,
  template_kind TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'wa_me',
  phone TEXT NOT NULL,
  message_text TEXT NOT NULL,
  sent_at TEXT NOT NULL
);
