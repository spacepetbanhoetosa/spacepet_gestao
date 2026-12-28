-- SpacePet Banho & Tosa — Minimal CLI Seed Verification
INSERT OR IGNORE INTO shop_settings (
  id, shop_name, ceo_name, base_address, base_lat, base_lng, pix_key, whatsapp_phone,
  fuel_price_brl, vehicle_km_per_liter, vehicle_wear_brl_per_km,
  vehicle_max_capacity, max_pet_minutes_onboard, groomers_json, cloud_whatsapp_enabled,
  demo_cleared, updated_at
) VALUES (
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
  '["Valéria","Bia","Lucas","Dani"]',
  0,
  0,
  datetime('now')
);
