import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Eye, EyeOff, Lock } from 'lucide-react';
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

function PinGate({ children }: { children: React.ReactNode }) {
  const { requiresPin, pinError, verifyingPin, submitPin, loading, data } = useWorkspace();
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);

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
      <form
        className="surface-card"
        style={{ width: 'min(400px, 100%)', display: 'flex', flexDirection: 'column', gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          void submitPin(pinInput);
        }}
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
              Área restrita da Valéria &amp; equipe
            </p>
          </div>
        </div>

        <div className="field">
          <label htmlFor="team-pin-input" className="field__label">
            <Lock size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            PIN da Equipe
          </label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              id="team-pin-input"
              name="pin"
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              autoComplete="current-password"
              enterKeyHint="done"
              className="input"
              style={{ width: '100%', paddingRight: 46, fontSize: '1rem', letterSpacing: showPin ? '0.08em' : '0.18em' }}
              placeholder="••••"
              value={pinInput}
              aria-invalid={pinError ? 'true' : undefined}
              aria-describedby={pinError ? 'team-pin-error' : 'team-pin-hint'}
              onChange={(e) => setPinInput(e.target.value)}
              autoFocus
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
          <span id="team-pin-hint" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
            Solicite o código interno com Valéria Ladeira da Costa.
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
          {verifyingPin ? 'Verificando PIN...' : 'Entrar na Estação'}
        </button>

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
      </form>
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
