import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Bell,
  BookOpen,
  Copy,
  Database,
  Download,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { AssistantVoiceStudioCard } from '../components/AssistantVoiceStudioCard';
import { ClientOnboardingModal } from '../components/ClientOnboardingModal';
import { ModalDialog } from '../components/ModalDialog';
import {
  apiRequest,
  saveGoogleAuthConfig,
  setStoredTeamPin,
  triggerBrowserNotification,
} from '../lib/api';

export function AjustesPage() {
  const navigate = useNavigate();
  const {
    data,
    refresh,
    notifyToast,
    canInstallPwa,
    promptInstallPwa,
    lockStation,
    operatorProfile,
  } = useWorkspace();

  const [shopName, setShopName] = useState('');
  const [ceoName, setCeoName] = useState('Valéria Ladeira da Costa');
  const [baseAddress, setBaseAddress] = useState('');
  const [baseLat, setBaseLat] = useState('-23.5062');
  const [baseLng, setBaseLng] = useState('-47.4608');
  const [pixKey, setPixKey] = useState('');
  const [waPhone, setWaPhone] = useState('5515997415680');
  const [fuelPrice, setFuelPrice] = useState('6.19');
  const [kmPerLiter, setKmPerLiter] = useState('10.5');
  const [maxCapacity, setMaxCapacity] = useState('4');
  const [groomersText, setGroomersText] = useState('Valéria, Bia, Lucas, Dani');
  const [saving, setSaving] = useState(false);

  // Team PIN state
  const [newPin, setNewPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  // Google Sign-In state
  const [googleClientIdInput, setGoogleClientIdInput] = useState('');
  const [allowedEmailsInput, setAllowedEmailsInput] = useState('spacepetbanhoetosa@gmail.com');
  const [googleLockToggle, setGoogleLockToggle] = useState(false);
  const [savingGoogle, setSavingGoogle] = useState(false);

  // Onboarding modal state
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  // Demo cleanup modal state
  const [clearDemoOpen, setClearDemoOpen] = useState(false);
  const [keepCatalogAndPlans, setKeepCatalogAndPlans] = useState(true);
  const [keepOnlyValeria, setKeepOnlyValeria] = useState(true);
  const [clearingDemo, setClearingDemo] = useState(false);

  useEffect(() => {
    if (!data?.settings) return;
    const s = data.settings;
    setShopName(s.shopName);
    setCeoName(s.ceoName || 'Valéria Ladeira da Costa');
    setBaseAddress(s.baseAddress);
    setBaseLat(String(s.baseLat));
    setBaseLng(String(s.baseLng));
    setPixKey(s.pixKey);
    setWaPhone(s.whatsappBusinessPhone);
    setFuelPrice(String(s.fuelPriceBrl));
    setKmPerLiter(String(s.vehicleKmPerLiter));
    setMaxCapacity(String(s.vehicleMaxCapacity));
    setGroomersText(s.groomers.join(', '));
    setGoogleClientIdInput(s.googleClientId || '');
    setAllowedEmailsInput(
      (s.allowedGoogleEmails && s.allowedGoogleEmails.length > 0
        ? s.allowedGoogleEmails
        : ['spacepetbanhoetosa@gmail.com']
      ).join(', ')
    );
    setGoogleLockToggle(Boolean(s.googleLockEnabled));
  }, [data?.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('PUT', '/api/settings', {
        shopName,
        ceoName,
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

  const handleSaveGoogleConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = googleClientIdInput.trim();
    if (cleanId && !cleanId.endsWith('.apps.googleusercontent.com')) {
      notifyToast('O Client ID do Google deve terminar com ".apps.googleusercontent.com".');
      return;
    }
    const allowedGoogleEmails = allowedEmailsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
    setSavingGoogle(true);
    try {
      await saveGoogleAuthConfig({
        googleClientId: cleanId,
        allowedGoogleEmails:
          allowedGoogleEmails.length > 0 ? allowedGoogleEmails : ['spacepetbanhoetosa@gmail.com'],
        googleLockEnabled: Boolean(googleLockToggle && cleanId),
      });
      await refresh(true);
      notifyToast(
        cleanId
          ? 'Login Facilitado Google salvo! O botão "Continuar com Google" já está ativo.'
          : 'Configuração Google atualizada.'
      );
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSavingGoogle(false);
    }
  };

  const copyOrigin = async () => {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://spacepet-gestao.spacepetbanhoetosa.workers.dev';
    try {
      await navigator.clipboard.writeText(origin);
      notifyToast('Endereço autorizado copiado! Cole no Google Cloud Console.');
    } catch {
      notifyToast(`Copie manualmente: ${origin}`);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPin.trim();
    if (clean.length < 4 || clean.length > 12) {
      notifyToast('O PIN deve ter entre 4 e 12 caracteres.');
      return;
    }
    setSavingPin(true);
    try {
      await apiRequest('POST', '/api/auth/pin', { newPin: clean });
      setStoredTeamPin(clean);
      setNewPin('');
      await refresh(true);
      notifyToast('PIN da equipe ativado com sucesso! Este aparelho já foi autenticado.');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSavingPin(false);
    }
  };

  const handleRemoveDbPin = async () => {
    setSavingPin(true);
    try {
      const { data: res } = await apiRequest<{
        pinConfigured: boolean;
        secretStillActive: boolean;
      }>('POST', '/api/auth/pin', { newPin: null });
      await refresh(true);
      notifyToast(
        res?.secretStillActive
          ? 'PIN salvo no banco removido. O TEAM_PIN do Cloudflare Secret continua ativo.'
          : 'PIN removido. A estação está em modo aberto.'
      );
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSavingPin(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const { data: backup } = await apiRequest<Record<string, unknown>>(
        'GET',
        '/api/admin/export-backup'
      );
      if (!backup) return;
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `spacepet-backup-${data?.todayIso || 'dados'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notifyToast('Backup completo (.json) baixado com sucesso!');
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleConfirmClearDemo = async () => {
    setClearingDemo(true);
    try {
      await apiRequest('POST', '/api/admin/clear-demo', {
        keepCatalogAndPlans,
        keepOnlyValeriaGroomer: keepOnlyValeria,
      });
      setClearDemoOpen(false);
      await refresh(true);
      notifyToast('Dados de demonstração removidos! Modo Operação Real ativado.');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setClearingDemo(false);
    }
  };

  const pinConfigured = Boolean(data?.settings.pinConfigured);
  const demoMode = Boolean(data?.settings.demoMode);
  const googleClientConfigured = Boolean(data?.settings.googleClientId);
  const appOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://spacepet-gestao.spacepetbanhoetosa.workers.dev';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 tabIndex={-1} style={{ fontSize: '1.65rem', marginBottom: 4 }}>
          Estação SpacePet · Ajustes &amp; Segurança
        </h1>
        <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
          Identidade oficial da Valéria, login facilitado Google (`spacepetbanhoetosa@gmail.com`),
          proteção por PIN, migração de contatos e manual completo.
        </p>
      </div>

      {/* Quick Start Actions Banner: Google Contacts Migration + Complete Manual */}
      <section
        className="surface-card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          background:
            'linear-gradient(125deg, rgba(14,116,144,0.14) 0%, rgba(18,91,140,0.1) 100%)',
          border: '1px solid rgba(14, 165, 233, 0.3)',
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <h2 style={{ fontSize: '1.05rem', marginBottom: 4 }}>
            Primeiros Passos da Operação Real
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', margin: 0 }}>
            Migre os contatos de <strong>spacepetbanhoetosa@gmail.com</strong> (CSV/vCard ou celular
            Android) e abra o manual ilustrado completo da Valéria.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            id="btn-open-google-migration"
            className="btn btn--primary"
            onClick={() => setOnboardingOpen(true)}
          >
            <Users size={16} />
            Migrar Contatos Google
          </button>
          <button
            type="button"
            id="btn-open-valeria-manual"
            className="btn btn--secondary"
            onClick={() => navigate('/manual')}
          >
            <BookOpen size={16} />
            Manual da Valéria
          </button>
        </div>
      </section>

      {/* Facilitated Google Login Card */}
      <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mail size={20} color={googleClientConfigured ? 'var(--brand-mint)' : 'var(--brand-primary)'} />
            <h2 style={{ fontSize: '1.08rem' }}>
              Login Facilitado Google · spacepetbanhoetosa@gmail.com
            </h2>
          </div>
          <span className={`badge ${googleClientConfigured ? 'badge--mint' : 'badge--amber'}`}>
            {googleClientConfigured ? 'OAuth Google Ativo (One Tap)' : 'Autofill Google + PIN Ativo'}
          </span>
        </div>

        <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', margin: 0 }}>
          Sessão atual:{' '}
          <strong>{operatorProfile?.email || 'spacepetbanhoetosa@gmail.com'}</strong> (
          {operatorProfile?.authMethod === 'google'
            ? 'Autenticado via Google · válido 30 dias'
            : operatorProfile?.authMethod === 'team_pin'
              ? 'Autenticado via PIN · sessão JWT 30 dias'
              : 'Estação aberta — configure um PIN ou ative a trava Google abaixo'}
          ).
        </p>

        <form onSubmit={handleSaveGoogleConfig} className="form-grid" style={{ paddingTop: 4 }}>
          <label className="field field--full">
            <span className="field__label">
              Google OAuth Web Client ID (opcional — ativa botão oficial &ldquo;Continuar com
              Google&rdquo; e sincronização direta de contatos)
            </span>
            <input
              type="text"
              className="input"
              spellCheck={false}
              placeholder="Ex.: 1234567890-abcxyz.apps.googleusercontent.com"
              value={googleClientIdInput}
              onChange={(e) => setGoogleClientIdInput(e.target.value)}
            />
          </label>

          <label className="field field--full">
            <span className="field__label">
              Contas Google autorizadas (separadas por vírgula)
            </span>
            <input
              type="text"
              className="input"
              spellCheck={false}
              placeholder="spacepetbanhoetosa@gmail.com"
              value={allowedEmailsInput}
              onChange={(e) => setAllowedEmailsInput(e.target.value)}
            />
          </label>

          <label
            style={{
              gridColumn: '1 / -1',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              fontSize: '0.88rem',
              fontWeight: 600,
              cursor: googleClientIdInput.trim() ? 'pointer' : 'not-allowed',
              opacity: googleClientIdInput.trim() ? 1 : 0.6,
            }}
          >
            <input
              type="checkbox"
              disabled={!googleClientIdInput.trim()}
              checked={googleLockToggle && Boolean(googleClientIdInput.trim())}
              onChange={(e) => setGoogleLockToggle(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            Exigir login Google ou PIN para abrir a estação (mantém sessão por 30 dias em cada
            aparelho)
          </label>

          <div
            className="field--full"
            style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
          >
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => void copyOrigin()}
            >
              <Copy size={14} /> Copiar URL Autorizada ({appOrigin})
            </button>
            <button type="submit" className="btn btn--primary" disabled={savingGoogle}>
              <Save size={16} />
              {savingGoogle ? 'Salvando...' : 'Salvar Login Google'}
            </button>
          </div>
        </form>

        <details style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--brand-primary)' }}>
            Como gerar seu Google Client ID gratuito em 60 segundos (sem programar)
          </summary>
          <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.65 }}>
            <li>
              Acesse{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials?authuser=spacepetbanhoetosa@gmail.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--brand-primary)', fontWeight: 700 }}
              >
                Google Cloud Console (Credenciais)
              </a>{' '}
              com <strong>spacepetbanhoetosa@gmail.com</strong>.
            </li>
            <li>
              Clique em <strong>+ Criar Credenciais → ID do cliente OAuth → Aplicativo da Web</strong>.
            </li>
            <li>
              Em <strong>Origens JavaScript autorizadas</strong>, cole{' '}
              <code>{appOrigin}</code> e clique em Criar. Depois copie o código que termina em{' '}
              <code>.apps.googleusercontent.com</code> e cole no campo acima! (Para sincronizar
              contatos direto via API, ative também a <em>People API</em> no mesmo projeto.)
            </li>
          </ol>
        </details>
      </section>

      {/* Virtual Assistant & Free Neural Voice Studio */}
      <AssistantVoiceStudioCard />

      {/* Security & Team PIN Card */}
      <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Lock size={20} color={pinConfigured ? 'var(--brand-mint)' : 'var(--brand-amber)'} />
            <h2 style={{ fontSize: '1.08rem' }}>Segurança &amp; PIN da Equipe (`TEAM_PIN`)</h2>
          </div>
          <span className={`badge ${pinConfigured ? 'badge--mint' : 'badge--amber'}`}>
            {pinConfigured ? 'Protegido por PIN' : 'Acesso Aberto (Defina um PIN)'}
          </span>
        </div>

        <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
          Quando ativo, apenas quem informar o PIN consegue ver ou editar a agenda, clientes e
          financeiro. O link público <strong>/cadastro</strong> continua livre para os clientes
          enviarem o pré-cadastro dos pets. O código é salvo apenas como hash SHA-256 com salt.
        </p>

        <form
          onSubmit={handleSavePin}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div className="field" style={{ flex: '1 1 220px' }}>
            <label htmlFor="settings-new-pin" className="field__label">
              {pinConfigured ? 'Alterar PIN (4 a 12 dígitos/caracteres)' : 'Definir novo PIN (4 a 12 dígitos/caracteres)'}
            </label>
            <input
              id="settings-new-pin"
              name="newPin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              className="input"
              placeholder="Ex.: 2026"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              minLength={4}
              maxLength={12}
              required
            />
          </div>

          <button type="submit" className="btn btn--primary" disabled={savingPin}>
            <ShieldCheck size={16} />
            {savingPin ? 'Salvando...' : pinConfigured ? 'Atualizar PIN' : 'Ativar PIN'}
          </button>

          {pinConfigured ? (
            <>
              <button
                type="button"
                className="btn btn--soft"
                onClick={lockStation}
              >
                <Lock size={16} />
                Bloquear Estação neste Aparelho
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                style={{ color: 'var(--brand-coral)' }}
                disabled={savingPin}
                onClick={() => void handleRemoveDbPin()}
              >
                Desativar PIN do banco
              </button>
            </>
          ) : null}
        </form>
      </section>

      {/* Real Operation Mode & Backup Card */}
      <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Database size={20} color="var(--brand-primary)" />
            <h2 style={{ fontSize: '1.08rem' }}>Operação Real, Limpeza de Demo &amp; Backup</h2>
          </div>
          <span className={`badge ${demoMode ? 'badge--amber' : 'badge--mint'}`}>
            {demoMode ? 'Dados de Demonstração Ativos' : 'Modo Operação Real'}
          </span>
        </div>

        <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
          Baixe uma cópia de segurança em JSON a qualquer momento. Ao limpar os dados de
          demonstração, o sistema marca a estação como real e nunca mais reinsere clientes fictícios.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void handleExportBackup()}
          >
            <Download size={16} />
            Exportar Backup Completo (.json)
          </button>

          <button
            type="button"
            id="btn-open-clear-demo"
            className="btn btn--soft"
            style={{ color: 'var(--brand-coral)', background: 'var(--brand-coral-soft)' }}
            onClick={() => setClearDemoOpen(true)}
          >
            <Trash2 size={16} />
            Limpar Dados de Demonstração
          </button>
        </div>
      </section>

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
          <h2 style={{ fontSize: '1.08rem' }}>Parâmetros Operacionais &amp; Identidade Oficial</h2>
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
          <span className="field__label">CEO / Tosadora Responsável</span>
          <input
            className="input"
            value={ceoName}
            onChange={(e) => setCeoName(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="field__label">WhatsApp Oficial da Loja (com 55 + DDD)</span>
          <input
            className="input"
            type="tel"
            value={waPhone}
            onChange={(e) => setWaPhone(e.target.value)}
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

        <div className="field--full form-grid--3">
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
            <span className="field__label">Consumo Urbano (km/L)</span>
            <input
              type="number"
              step="0.1"
              className="input"
              value={kmPerLiter}
              onChange={(e) => setKmPerLiter(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Máx. Caixas (TaxiDog)</span>
            <input
              type="number"
              className="input"
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(e.target.value)}
            />
          </label>
        </div>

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

      {/* Clear Demo Confirmation Dialog */}
      <ModalDialog
        open={clearDemoOpen}
        onClose={() => setClearDemoOpen(false)}
        title="Limpar Dados de Demonstração"
        maxWidth={500}
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setClearDemoOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--primary"
              style={{ background: 'var(--brand-coral)' }}
              disabled={clearingDemo}
              onClick={() => void handleConfirmClearDemo()}
            >
              <Trash2 size={16} />
              {clearingDemo ? 'Limpando...' : 'Sim, entrar em Operação Real'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
            Esta ação apaga todos os <strong>tutores, pets, agendamentos, pacotes ativos,
            lançamentos financeiros e logs WhatsApp</strong> atuais para você começar limpo com os
            dados reais da SpacePet.
          </p>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontWeight: 600, fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={keepCatalogAndPlans}
              onChange={(e) => setKeepCatalogAndPlans(e.target.checked)}
            />
            <span>
              Manter o catálogo de serviços e modelos de pacotes como base (você pode editar ou
              excluir depois na aba Clube &amp; Pacotes).
            </span>
          </label>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontWeight: 600, fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={keepOnlyValeria}
              onChange={(e) => setKeepOnlyValeria(e.target.checked)}
            />
            <span>
              Deixar apenas <strong>Valéria</strong> na lista inicial da equipe (pode adicionar
              banhistas depois).
            </span>
          </label>
        </div>
      </ModalDialog>

      <ClientOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        onImported={async () => {
          await refresh(true);
        }}
        notifyToast={notifyToast}
        shopName={data?.settings.shopName || 'SpacePet Banho & Tosa'}
      />
    </div>
  );
}
