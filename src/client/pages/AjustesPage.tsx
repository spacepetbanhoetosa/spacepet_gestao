import React, { useEffect, useState } from 'react';
import { Bell, Download, Save, ShieldCheck, Smartphone } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest, triggerBrowserNotification } from '../lib/api';

export function AjustesPage() {
  const {
    data,
    refresh,
    notifyToast,
    canInstallPwa,
    promptInstallPwa,
  } = useWorkspace();

  const [shopName, setShopName] = useState('');
  const [baseAddress, setBaseAddress] = useState('');
  const [baseLat, setBaseLat] = useState('-23.5062');
  const [baseLng, setBaseLng] = useState('-47.4608');
  const [pixKey, setPixKey] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [fuelPrice, setFuelPrice] = useState('6.19');
  const [kmPerLiter, setKmPerLiter] = useState('10.5');
  const [maxCapacity, setMaxCapacity] = useState('4');
  const [groomersText, setGroomersText] = useState('Bia, Lucas, Dani');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data?.settings) return;
    const s = data.settings;
    setShopName(s.shopName);
    setBaseAddress(s.baseAddress);
    setBaseLat(String(s.baseLat));
    setBaseLng(String(s.baseLng));
    setPixKey(s.pixKey);
    setWaPhone(s.whatsappBusinessPhone);
    setFuelPrice(String(s.fuelPriceBrl));
    setKmPerLiter(String(s.vehicleKmPerLiter));
    setMaxCapacity(String(s.vehicleMaxCapacity));
    setGroomersText(s.groomers.join(', '));
  }, [data?.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('PUT', '/api/settings', {
        shopName,
        baseAddress,
        baseLat: Number(baseLat),
        baseLng: Number(baseLng),
        pixKey,
        whatsappBusinessPhone: waPhone,
        fuelPriceBrl: Number(fuelPrice),
        vehicleKmPerLiter: Number(kmPerLiter),
        vehicleMaxCapacity: Number(maxCapacity),
        groomers: groomersText
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
      });
      await refresh(true);
      notifyToast('Configurações da Estação SpacePet salvas!');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 tabIndex={-1} style={{ fontSize: '1.65rem', marginBottom: 4 }}>
          Estação SpacePet · Ajustes &amp; App Android
        </h1>
        <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
          Parâmetros da base em Sorocaba, veículo TaxiDog, chave PIX, equipe e instalação PWA no
          celular.
        </p>
      </div>

      {/* Android PWA & Notifications Card */}
      <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Smartphone size={20} color="var(--brand-primary)" />
          <h2 style={{ fontSize: '1.08rem' }}>Aplicativo Android (PWA) &amp; Alertas em Tempo Real</h2>
        </div>
        <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
          No Android Chrome, instale o SpacePet na tela inicial para abrir em tela cheia, funcionar
          offline dentro da van do TaxiDog e receber textos compartilhados direto do WhatsApp.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {canInstallPwa ? (
            <button type="button" className="btn btn--primary" onClick={promptInstallPwa}>
              <Download size={16} />
              Instalar Aplicativo na Tela Inicial
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--soft"
            onClick={async () => {
              const ok = await triggerBrowserNotification(
                'SpacePet · Lembrete de Teste',
                'Alertas de check-in, banho pronto e saída do TaxiDog estão ativos!'
              );
              notifyToast(
                ok
                  ? 'Notificação enviada com sucesso!'
                  : 'Autorize notificações nas permissões do navegador.'
              );
            }}
          >
            <Bell size={16} />
            Ativar / Testar Notificações Push
          </button>
        </div>
      </section>

      {/* Main Operational Form */}
      <form onSubmit={handleSave} className="surface-card form-grid">
        <div className="field--full" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={19} color="var(--brand-mint)" />
          <h2 style={{ fontSize: '1.08rem' }}>Parâmetros Operacionais &amp; Logísticos</h2>
        </div>

        <label className="field">
          <span className="field__label">Nome da Unidade</span>
          <input
            className="input"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="field__label">Chave PIX (impressa nos Boletins WhatsApp)</span>
          <input
            className="input"
            value={pixKey}
            onChange={(e) => setPixKey(e.target.value)}
          />
        </label>

        <label className="field field--full">
          <span className="field__label">Endereço Base da Estação (Origem/Destino do TaxiDog)</span>
          <input
            className="input"
            value={baseAddress}
            onChange={(e) => setBaseAddress(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="field__label">Latitude da Base</span>
          <input
            className="input"
            value={baseLat}
            onChange={(e) => setBaseLat(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Longitude da Base</span>
          <input
            className="input"
            value={baseLng}
            onChange={(e) => setBaseLng(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Preço Combustível (R$/L)</span>
          <input
            type="number"
            step="0.01"
            className="input"
            value={fuelPrice}
            onChange={(e) => setFuelPrice(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Consumo Urbano do TaxiDog (km/L)</span>
          <input
            type="number"
            step="0.1"
            className="input"
            value={kmPerLiter}
            onChange={(e) => setKmPerLiter(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Capacidade Máxima de Caixas (TaxiDog)</span>
          <input
            type="number"
            className="input"
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">WhatsApp Oficial da Loja</span>
          <input
            className="input"
            value={waPhone}
            onChange={(e) => setWaPhone(e.target.value)}
          />
        </label>

        <label className="field field--full">
          <span className="field__label">Equipe de Banhistas &amp; Tosadores (separar por vírgula)</span>
          <input
            className="input"
            value={groomersText}
            onChange={(e) => setGroomersText(e.target.value)}
          />
        </label>

        <div className="field--full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            <Save size={16} />
            {saving ? 'Salvando...' : 'Salvar Parâmetros'}
          </button>
        </div>
      </form>
    </div>
  );
}
