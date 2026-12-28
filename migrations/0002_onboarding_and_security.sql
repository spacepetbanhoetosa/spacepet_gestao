-- SpacePet Banho & Tosa — Onboarding, CEO Identity, Demo Flag & Team PIN (0002)

ALTER TABLE shop_settings ADD COLUMN ceo_name TEXT NOT NULL DEFAULT 'Valéria Ladeira da Costa';
ALTER TABLE shop_settings ADD COLUMN demo_cleared INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shop_settings ADD COLUMN pin_salt TEXT;
ALTER TABLE shop_settings ADD COLUMN pin_hash TEXT;

UPDATE shop_settings
SET ceo_name = 'Valéria Ladeira da Costa',
    whatsapp_phone = '5515997415680',
    groomers_json = CASE
      WHEN groomers_json = '["Bia","Lucas","Dani"]' THEN '["Valéria","Bia","Lucas","Dani"]'
      ELSE groomers_json
    END
WHERE id = 'default';
