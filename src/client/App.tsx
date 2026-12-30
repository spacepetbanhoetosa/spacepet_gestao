import React, { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AppShell } from './components/AppShell';
import { AgendaPage } from './pages/AgendaPage';
import { ClientesPage } from './pages/ClientesPage';
import { RotasPage } from './pages/RotasPage';
import { PacotesPage } from './pages/PacotesPage';
import { FinanceiroPage } from './pages/FinanceiroPage';
import { AjustesPage } from './pages/AjustesPage';
import { PublicIntakePage } from './pages/PublicIntakePage';
import { WaitingRoomPage } from './pages/WaitingRoomPage';
import { ManualValeriaPage } from './pages/ManualValeriaPage';
import { loadGoogleIdentityScript, requestGoogleAccessToken } from './lib/googleIdentity';

function PinGate({ children }: { children: React.ReactNode }) {
  const {
    requiresPin,
    pinError,
    verifyingPin,
    googleClientId,
    primaryGoogleEmail,
    pinConfigured,
    submitPin,
    submitGoogleAuth,
    loading,
    data,
  } = useWorkspace();
  const [emailInput, setEmailInput] = useState(primaryGoogleEmail || 'spacepetbanhoetosa@gmail.com');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [googleBtnError, setGoogleBtnError] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (primaryGoogleEmail) {
      setEmailInput((prev) => prev || primaryGoogleEmail);
    }
  }, [primaryGoogleEmail]);

  useEffect(() => {
    if (!requiresPin || !googleClientId || !googleBtnRef.current) return;
    let cancelled = false;
    setGoogleBtnError(null);
    loadGoogleIdentityScript()
      .then((g) => {
        if (cancelled || !g.accounts?.id || !googleBtnRef.current) return;
        g.accounts.id.initialize({
          client_id: googleClientId,
          auto_select: true,
          cancel_on_tap_outside: true,
          login_hint: primaryGoogleEmail || 'spacepetbanhoetosa@gmail.com',
          callback: (resp) => {
            if (resp.credential) {
              void submitGoogleAuth({ credential: resp.credential });
            }
          },
        });
        googleBtnRef.current.innerHTML = '';
        g.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_blue',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          locale: 'pt-BR',
          width: 320,
        });
        try {
          g.accounts.id.prompt();
        } catch {
          // One Tap can be suppressed silently on cooldown
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setGoogleBtnError(err instanceof Error ? err.message : 'Login Google indisponível.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requiresPin, googleClientId, primaryGoogleEmail, submitGoogleAuth]);

  const handleGooglePopupFallback = async () => {
    if (!googleClientId) return;
    setGoogleBtnError(null);
    try {
      const accessToken = await requestGoogleAccessToken({
        clientId: googleClientId,
        scope: 'openid email profile',
        hint: emailInput || primaryGoogleEmail || 'spacepetbanhoetosa@gmail.com',
      });
      await submitGoogleAuth({ accessToken });
    } catch (err) {
      setGoogleBtnError(err instanceof Error ? err.message : 'Login Google cancelado.');
    }
  };

  // Prevent flashing AppShell before initial auth/bootstrap verification finishes
  if (loading && !data && !requiresPin) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 14,
          padding: 20,
          background: '#0b1b3a',
          color: '#f4f8ff',
        }}
      >
        <img
          src="/brand/logo.webp"
          alt="SpacePet Banho e Tosa"
          style={{ width: 68, height: 68, borderRadius: 16, objectFit: 'contain' }}
        />
        <p style={{ fontSize: '0.92rem', color: '#bdd1ee', fontWeight: 600 }}>
          Conectando à Estação SpacePet...
        </p>
      </div>
    );
  }

  if (!requiresPin) return <>{children}</>;

  const showPinForm = pinConfigured || !googleClientId;

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'radial-gradient(circle at top right, #123664 0%, #0b1b3a 62%)',
      }}
    >
      <div
        className="surface-card"
        style={{ width: 'min(420px, 100%)', display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="/brand/logo.webp"
            alt="SpacePet"
            style={{ width: 56, height: 56, borderRadius: 14, objectFit: 'contain' }}
          />
          <div>
            <h1 style={{ fontSize: '1.22rem', marginBottom: 2 }}>SpacePet · Acesso Equipe</h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
              Área restrita · {primaryGoogleEmail || 'spacepetbanhoetosa@gmail.com'}
            </p>
          </div>
        </div>

        {/* Official Google Sign-In button / One Tap when Google Client ID is configured */}
        {googleClientId ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
            <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center', width: '100%' }} />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{ width: '100%' }}
              disabled={verifyingPin}
              onClick={() => void handleGooglePopupFallback()}
            >
              Continuar com Google ({primaryGoogleEmail || 'spacepetbanhoetosa@gmail.com'})
            </button>
            {googleBtnError ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--brand-coral)', margin: 0, textAlign: 'center' }}>
                {googleBtnError}
              </p>
            ) : (
              <p style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', margin: 0, textAlign: 'center' }}>
                Sessão segura mantida por <strong>30 dias</strong> neste aparelho.
              </p>
            )}
          </div>
        ) : null}

        {googleClientId && showPinForm ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: 'var(--ink-muted)',
              fontSize: '0.76rem',
              fontWeight: 700,
            }}
          >
            <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
            ou entrar com PIN salvo no Google
            <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
          </div>
        ) : null}

        {showPinForm ? (
          <form
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              void submitPin(pinInput, emailInput);
            }}
          >
            <div className="field">
              <label htmlFor="station-account-email" className="field__label">
                <Mail size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                Conta Google / E-mail da Equipe
              </label>
              <input
                id="station-account-email"
                name="username"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                className="input"
                placeholder="spacepetbanhoetosa@gmail.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="team-pin-input" className="field__label">
                <Lock size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                PIN da Equipe
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="team-pin-input"
                  name="password"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  enterKeyHint="done"
                  className="input"
                  style={{
                    width: '100%',
                    paddingRight: 46,
                    fontSize: '1rem',
                    letterSpacing: showPin ? '0.08em' : '0.18em',
                  }}
                  placeholder="••••"
                  value={pinInput}
                  aria-invalid={pinError ? 'true' : undefined}
                  aria-describedby={pinError ? 'team-pin-error' : 'team-pin-hint'}
                  onChange={(e) => setPinInput(e.target.value)}
                  autoFocus={!googleClientId}
                  required
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-pressed={showPin}
                  aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                  onClick={() => setShowPin((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 4,
                    width: 36,
                    height: 36,
                    border: 'none',
                    background: 'transparent',
                  }}
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <span id="team-pin-hint" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                O Chrome/Android salva no Gerenciador de Senhas Google para entrar em 1 toque (sessão
                de 30 dias).
              </span>
            </div>

            {pinError ? (
              <div
                id="team-pin-error"
                role="alert"
                className="alert-banner alert-banner--error"
                style={{ marginBottom: 0, padding: '10px 12px', fontSize: '0.84rem', fontWeight: 700 }}
              >
                {pinError}
              </div>
            ) : null}

            <button type="submit" className="btn btn--primary" disabled={verifyingPin}>
              {verifyingPin ? 'Entrando...' : 'Entrar na Estação SpacePet'}
            </button>
          </form>
        ) : pinError ? (
          <div
            role="alert"
            className="alert-banner alert-banner--error"
            style={{ marginBottom: 0, padding: '10px 12px', fontSize: '0.84rem', fontWeight: 700 }}
          >
            {pinError}
          </div>
        ) : null}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'center' }}>
          <a
            href="/cadastro"
            style={{
              fontSize: '0.82rem',
              color: 'var(--brand-primary)',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            É cliente? Fazer auto-cadastro do pet →
          </a>
          <a
            href="/espera"
            style={{
              fontSize: '0.82rem',
              color: 'var(--ink-secondary)',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            Acompanhar meu pet na Sala de Espera &amp; Game →
          </a>
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public tutor self-registration & virtual waiting room routes (outside PinGate) */}
        <Route path="/cadastro" element={<PublicIntakePage />} />
        <Route path="/espera" element={<WaitingRoomPage />} />
        <Route path="/espera/:token" element={<WaitingRoomPage />} />

        {/* Protected SpacePet team workspace */}
        <Route
          path="/*"
          element={
            <WorkspaceProvider>
              <PinGate>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route index element={<AgendaPage />} />
                    <Route path="clientes" element={<ClientesPage />} />
                    <Route path="rotas" element={<RotasPage />} />
                    <Route path="pacotes" element={<PacotesPage />} />
                    <Route path="financeiro" element={<FinanceiroPage />} />
                    <Route path="ajustes" element={<AjustesPage />} />
                    <Route path="manual" element={<ManualValeriaPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </PinGate>
            </WorkspaceProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
