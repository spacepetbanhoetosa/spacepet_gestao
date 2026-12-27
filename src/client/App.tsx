import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AppShell } from './components/AppShell';
import { AgendaPage } from './pages/AgendaPage';
import { ClientesPage } from './pages/ClientesPage';
import { RotasPage } from './pages/RotasPage';
import { PacotesPage } from './pages/PacotesPage';
import { FinanceiroPage } from './pages/FinanceiroPage';
import { AjustesPage } from './pages/AjustesPage';

function PinGate({ children }: { children: React.ReactNode }) {
  const { requiresPin, submitPin } = useWorkspace();
  const [pinInput, setPinInput] = useState('');

  if (!requiresPin) return <>{children}</>;

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: '#0b1b3a',
      }}
    >
      <form
        className="surface-card"
        style={{ width: 'min(380px, 100%)', display: 'flex', flexDirection: 'column', gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          submitPin(pinInput.trim());
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="/brand/logo.webp"
            alt="SpacePet"
            style={{ width: 52, height: 52, borderRadius: 12, objectFit: 'contain' }}
          />
          <div>
            <h1 style={{ fontSize: '1.2rem' }}>SpacePet · Acesso Equipe</h1>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
              Informe o PIN interno da estação
            </p>
          </div>
        </div>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          className="input"
          placeholder="PIN da equipe"
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value)}
          autoFocus
          required
        />
        <button type="submit" className="btn btn--primary">
          Entrar na Estação
        </button>
      </form>
    </div>
  );
}

export function App() {
  return (
    <WorkspaceProvider>
      <PinGate>
        <BrowserRouter>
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
        </BrowserRouter>
      </PinGate>
    </WorkspaceProvider>
  );
}
