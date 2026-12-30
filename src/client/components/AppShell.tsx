import React, { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import {
  Bell,
  BookOpen,
  CalendarHeart,
  Download,
  Gamepad2,
  Lock,
  Moon,
  Plus,
  Route as RouteIcon,
  Settings,
  Sparkles,
  Square,
  Sun,
  Users,
  Volume2,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { NewMissionDialog } from './NewMissionDialog';
import { MissionDetailDialog } from './MissionDetailDialog';
import { triggerBrowserNotification } from '../lib/api';
import { buildExecutiveBriefing } from '../../shared/voiceBriefing';
import { useVoiceBriefingPlayer } from '../lib/voicePlayer';

const NAV_ITEMS = [
  { to: '/', label: 'Missões', icon: CalendarHeart, mobileLabel: 'Missões' },
  { to: '/clientes', label: 'Tripulação (Pets)', icon: Users, mobileLabel: 'Pets' },
  { to: '/rotas', label: 'Órbita TaxiDog', icon: RouteIcon, mobileLabel: 'TaxiDog' },
  { to: '/pacotes', label: 'Clube & Pacotes', icon: Sparkles, mobileLabel: 'Pacotes' },
  { to: '/financeiro', label: 'Caixa & Finanças', icon: Wallet, mobileLabel: 'Caixa' },
];

export function AppShell() {
  const {
    data,
    selectedDate,
    isOnline,
    fromOfflineCache,
    pendingOutboxCount,
    openNewMission,
    toasts,
    dismissToast,
    canInstallPwa,
    promptInstallPwa,
    theme,
    cycleTheme,
    notifyToast,
    lockStation,
    operatorProfile,
    googleLockEnabled,
  } = useWorkspace();

  const pinConfigured = Boolean(data?.settings.pinConfigured);
  const authActive = pinConfigured || googleLockEnabled || Boolean(data?.settings.authRequired);
  const voicePlayer = useVoiceBriefingPlayer();

  const location = useLocation();
  const navigate = useNavigate();
  const [alertsOpen, setAlertsOpen] = useState(false);

  const serverAssistantConfig = data?.settings.assistantConfig;
  const syncAssistantConfig = voicePlayer.syncAssistantConfigFromServer;
  useEffect(() => {
    if (serverAssistantConfig) {
      syncAssistantConfig(serverAssistantConfig);
    }
  }, [serverAssistantConfig, syncAssistantConfig]);

  const cfg = voicePlayer.assistantConfig;
  const quickBriefing = useMemo(() => {
    if (!data) return null;
    return buildExecutiveBriefing({
      payload: data,
      selectedDate: selectedDate || data.selectedDate || data.todayIso,
      mode: voicePlayer.mode,
      persona: cfg.persona,
      assistantName: cfg.assistantName,
      commanderTitle: cfg.commanderTitle,
    });
  }, [data, selectedDate, voicePlayer.mode, cfg.persona, cfg.assistantName, cfg.commanderTitle]);

  const alerts = data?.liveAlerts || [];
  const todayCount = (data?.appointments || []).filter((a) => a.status !== 'cancelado').length;
  const taxiTodayCount = (data?.appointments || []).filter(
    (a) => a.status !== 'cancelado' && a.taxiMode !== 'nenhum'
  ).length;

  const transitionNavigate = (to: string) => {
    if (location.pathname === to) return;
    const go = () => {
      navigate(to);
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    if (!doc.startViewTransition) {
      go();
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('main h1')?.focus();
      });
      return;
    }
    const tr = doc.startViewTransition(go);
    tr.finished.finally(() => {
      document.querySelector<HTMLElement>('main h1')?.focus();
    });
  };

  const handleEnableRealtimeReminders = async () => {
    const firstAlert = alerts[0];
    const ok = await triggerBrowserNotification(
      firstAlert ? firstAlert.title : 'Lembretes SpacePet Ativados!',
      firstAlert
        ? firstAlert.subtitle
        : 'Você receberá alertas em tempo real de banhos prontos, TaxiDog e pacotes.',
      firstAlert?.actionHref || '/'
    );
    notifyToast(
      ok
        ? 'Lembretes em tempo real enviados ao dispositivo!'
        : 'Permita notificações no navegador para receber alertas sonoros.'
    );
  };

  return (
    <div className="app-shell">
      {/* Desktop Deep Space Navy Rail */}
      <aside className="nav-rail" aria-label="Menu principal SpacePet">
        <div className="rail-brand">
          <img
            src="/brand/logo.webp"
            alt="Logo SpacePet Banho e Tosa"
            className="rail-brand__logo"
          />
          <div>
            <div className="rail-brand__title">SpacePet</div>
            <div className="rail-brand__subtitle">Banho &amp; Tosa · Sorocaba</div>
          </div>
        </div>

        <button
          type="button"
          id="btn-rail-new-mission"
          className="rail-cta"
          onClick={() => openNewMission()}
        >
          <Plus size={18} strokeWidth={2.6} />
          Lançar Missão
        </button>

        <nav className="rail-links">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.to === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.to);
            const badge =
              item.to === '/'
                ? todayCount
                : item.to === '/rotas'
                  ? taxiTodayCount
                  : undefined;

            return (
              <a
                key={item.to}
                href={item.to}
                onClick={(e) => {
                  e.preventDefault();
                  transitionNavigate(item.to);
                }}
                className={`rail-link ${active ? 'rail-link--active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {badge ? <span className="rail-link__badge">{badge}</span> : null}
              </a>
            );
          })}

          <a
            href="/espera"
            target="_blank"
            rel="noopener noreferrer"
            className="rail-link"
          >
            <Gamepad2 size={19} />
            <span>Sala de Espera &amp; Game</span>
          </a>

          <a
            href="/manual"
            onClick={(e) => {
              e.preventDefault();
              transitionNavigate('/manual');
            }}
            className={`rail-link ${location.pathname.startsWith('/manual') ? 'rail-link--active' : ''}`}
          >
            <BookOpen size={19} />
            <span>Manual da Valéria</span>
          </a>

          <a
            href="/ajustes"
            onClick={(e) => {
              e.preventDefault();
              transitionNavigate('/ajustes');
            }}
            className={`rail-link ${location.pathname.startsWith('/ajustes') ? 'rail-link--active' : ''}`}
          >
            <Settings size={19} />
            <span>Estação &amp; Ajustes</span>
          </a>
        </nav>

        <div className="rail-footer">
          {operatorProfile ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 8px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.06)',
                fontSize: '0.72rem',
                color: '#dce9fb',
                overflow: 'hidden',
              }}
              title={`Conectado como ${operatorProfile.email}`}
            >
              {operatorProfile.picture ? (
                <img
                  src={operatorProfile.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                  style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0 }}
                />
              ) : (
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    background: '#0ea5e9',
                    color: '#08172b',
                    fontWeight: 900,
                    fontSize: '0.68rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {(operatorProfile.name || operatorProfile.email || 'V')[0].toUpperCase()}
                </span>
              )}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {operatorProfile.email}
              </span>
            </div>
          ) : null}
          {canInstallPwa ? (
            <button
              type="button"
              className="btn btn--soft btn--sm"
              style={{ width: '100%' }}
              onClick={promptInstallPwa}
            >
              <Download size={15} />
              Instalar App Android
            </button>
          ) : null}
          {authActive ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              style={{ width: '100%', color: '#bdd1ee', justifyContent: 'flex-start' }}
              onClick={lockStation}
            >
              <Lock size={15} />
              Bloquear Estação
            </button>
          ) : null}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              className={`status-dot ${isOnline ? 'status-dot--online' : 'status-dot--offline'}`}
            />
            <span>
              {isOnline
                ? 'Estação sincronizada'
                : `Modo offline (${pendingOutboxCount} na fila)`}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="workspace-column">
        <header className="topbar">
          <div className="topbar__mobile-brand">
            <img
              src="/brand/logo.webp"
              alt="SpacePet"
              className="topbar__mobile-logo"
            />
            <div>
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.96rem' }}>
                SpacePet
              </strong>
              <div
                className="topbar__mobile-subtitle"
                style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}
              >
                Central de Missões
              </div>
            </div>
          </div>

          <div className="topbar__station topbar__station-desktop">
            <span
              className={`status-dot ${isOnline ? 'status-dot--online' : 'status-dot--offline'}`}
            />
            <span>
              <strong>{data?.settings.shopName || 'SpacePet Banho & Tosa'}</strong> ·{' '}
              {data?.settings.baseAddress || 'Sorocaba - SP'}
            </span>
            {fromOfflineCache || !isOnline ? (
              <span className="badge badge--amber">
                <WifiOff size={12} /> Offline ativo
              </span>
            ) : null}
          </div>

          <div className="topbar__actions">
            {canInstallPwa ? (
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={promptInstallPwa}
              >
                <Download size={15} />
                Instalar
              </button>
            ) : null}

            {quickBriefing && voicePlayer.supported ? (
              <button
                type="button"
                id="btn-voice-briefing-top"
                className={`btn btn--secondary btn--sm ${voicePlayer.status === 'playing' ? 'topbar-voice-btn--speaking' : ''}`}
                style={{ padding: '0 10px' }}
                onClick={() => {
                  if (voicePlayer.status !== 'idle') {
                    voicePlayer.stopBriefing();
                  } else {
                    voicePlayer.startBriefing(quickBriefing.segments, 0);
                  }
                }}
                title={
                  voicePlayer.status !== 'idle'
                    ? 'Parar leitura em voz alta'
                    : 'Ouvir resumo completo da operação em voz alta'
                }
                aria-label={
                  voicePlayer.status !== 'idle'
                    ? 'Parar leitura em voz alta'
                    : 'Ouvir resumo do dia em voz alta'
                }
              >
                {voicePlayer.status === 'playing' ? <Square size={13} /> : <Volume2 size={15} />}
                <span>
                  {voicePlayer.status === 'playing' ? 'Ouvindo...' : 'Ouvir'}
                  <span className="topbar__quick-label-full">
                    {voicePlayer.status === 'playing' ? '' : ' Dia'}
                  </span>
                </span>
              </button>
            ) : null}

            <button
              type="button"
              id="btn-quick-voice-top"
              className="btn btn--secondary btn--sm"
              style={{ padding: '0 10px' }}
              onClick={() => openNewMission({ rawQuickText: ' ' })}
              title="Colar do WhatsApp ou ditar por voz"
            >
              <Sparkles size={15} />
              <span>
                Zap<span className="topbar__quick-label-full"> / Voz</span>
              </span>
            </button>

            <button
              type="button"
              id="btn-live-alerts"
              className="icon-btn"
              aria-label="Obrigações e lembretes em tempo real"
              onClick={() => setAlertsOpen(true)}
            >
              <Bell size={18} />
              {alerts.length > 0 ? (
                <span className="icon-btn__count">{alerts.length}</span>
              ) : null}
            </button>

            <button
              type="button"
              id="btn-theme-toggle"
              className="icon-btn"
              aria-label="Alternar tema claro ou escuro"
              title={`Tema atual: ${theme}`}
              onClick={cycleTheme}
            >
              {theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
            </button>

            {pinConfigured ? (
              <button
                type="button"
                id="btn-lock-station"
                className="icon-btn"
                aria-label="Bloquear estação com PIN"
                title="Bloquear Estação"
                onClick={lockStation}
              >
                <Lock size={18} />
              </button>
            ) : null}

            <button
              type="button"
              className="icon-btn"
              aria-label="Configurações da estação"
              onClick={() => transitionNavigate('/ajustes')}
            >
              <Settings size={18} />
            </button>
          </div>
        </header>

        <main className="main-stage">
          <Outlet />
        </main>
      </div>

      {/* Android Floating Quick-Launch Action */}
      <button
        type="button"
        id="btn-mobile-fab-new"
        className="mobile-fab"
        onClick={() => openNewMission()}
      >
        <Plus size={20} strokeWidth={2.6} />
        Lançar
      </button>

      {/* Android Bottom Tab Bar */}
      <nav className="mobile-bottom-nav" aria-label="Navegação rápida celular">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.to);
          return (
            <a
              key={item.to}
              href={item.to}
              onClick={(e) => {
                e.preventDefault();
                transitionNavigate(item.to);
              }}
              className={`mobile-nav-item ${active ? 'mobile-nav-item--active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={20} />
              <span>{item.mobileLabel}</span>
            </a>
          );
        })}
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 ? (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              <span>{t.message}</span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ color: 'inherit', minHeight: 28, padding: 4 }}
                aria-label="Fechar aviso"
                onClick={() => dismissToast(t.id)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* Real-Time Alerts & Obligations Modal */}
      <ModalDialog
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        title="Obrigações & Lembretes em Tempo Real"
        maxWidth={540}
        footer={
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleEnableRealtimeReminders}
          >
            <Bell size={16} />
            Testar Notificação Push no Aparelho
          </button>
        }
      >
        {alerts.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            Tudo em órbita tranquila! Nenhuma pendência urgente no momento.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {alerts.map((al) => (
              <div
                key={al.id}
                className="surface-card"
                style={{
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    className={`badge ${
                      al.severity === 'urgente'
                        ? 'badge--coral'
                        : al.severity === 'atencao'
                          ? 'badge--amber'
                          : 'badge--cyan'
                    }`}
                  >
                    {al.severity.toUpperCase()}
                  </span>
                  <strong style={{ fontSize: '0.94rem' }}>{al.title}</strong>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                  {al.subtitle}
                </p>
                <div>
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => {
                      setAlertsOpen(false);
                      transitionNavigate(al.actionHref.split('?')[0] || '/');
                    }}
                  >
                    {al.actionLabel}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ModalDialog>

      <NewMissionDialog />
      <MissionDetailDialog />
    </div>
  );
}
