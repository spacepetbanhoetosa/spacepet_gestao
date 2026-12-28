import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearStoredTeamPin,
  fetchBootstrap,
  flushOfflineOutbox,
  getOutboxQueue,
  setStoredTeamPin,
  verifyTeamPin,
  type BootstrapPayload,
} from '../lib/api';
import type { PerfumeLevel, TaxiMode } from '../../shared/types';

export interface NewMissionPrefill {
  petId?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  taxiMode?: TaxiMode;
  perfumeLevel?: PerfumeLevel;
  rawQuickText?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface WorkspaceContextValue {
  data: BootstrapPayload | null;
  loading: boolean;
  error: string | null;
  requiresPin: boolean;
  pinError: string | null;
  verifyingPin: boolean;
  submitPin: (pin: string) => Promise<void>;
  lockStation: () => void;
  selectedDate: string;
  setSelectedDate: (iso: string) => void;
  isOnline: boolean;
  fromOfflineCache: boolean;
  pendingOutboxCount: number;
  refresh: (silent?: boolean) => Promise<void>;
  notifyToast: (message: string) => void;
  toasts: Array<{ id: string; message: string }>;
  dismissToast: (id: string) => void;
  newMissionOpen: boolean;
  newMissionPrefill: NewMissionPrefill | null;
  openNewMission: (prefill?: NewMissionPrefill) => void;
  closeNewMission: () => void;
  activeAppointmentId: string | null;
  openMissionDetail: (appointmentId: string) => void;
  closeMissionDetail: () => void;
  canInstallPwa: boolean;
  promptInstallPwa: () => Promise<void>;
  theme: 'system' | 'light' | 'dark';
  cycleTheme: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [selectedDate, setSelectedDateState] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [requiresPin, setRequiresPin] = useState<boolean>(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [fromOfflineCache, setFromOfflineCache] = useState<boolean>(false);
  const [pendingOutboxCount, setPendingOutboxCount] = useState<number>(() => getOutboxQueue().length);
  const [toasts, setToasts] = useState<Array<{ id: string; message: string }>>([]);

  const [newMissionOpen, setNewMissionOpen] = useState(false);
  const [newMissionPrefill, setNewMissionPrefill] = useState<NewMissionPrefill | null>(null);
  const [activeAppointmentId, setActiveAppointmentId] = useState<string | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(() => {
    const saved = localStorage.getItem('spacepet_theme');
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
    localStorage.setItem('spacepet_theme', theme);
  }, [theme]);

  const cycleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'system' ? 'dark' : prev === 'dark' ? 'light' : 'system'));
  }, []);

  const notifyToast = useCallback((message: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(
    async (dateArg?: string, silent?: boolean) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetchBootstrap(dateArg);
        setData(res.payload);
        if (!dateArg) {
          setSelectedDateState(res.payload.selectedDate);
        }
        setFromOfflineCache(res.fromOfflineCache);
        setRequiresPin(false);
        setPinError(null);
        setPendingOutboxCount(getOutboxQueue().length);
      } catch (err) {
        if ((err as { requiresPin?: boolean })?.requiresPin) {
          setRequiresPin(true);
          setData(null);
        } else {
          setError((err as Error).message || 'Erro ao carregar dados da estação');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadData(selectedDate || undefined);
  }, [selectedDate, loadData]);

  useEffect(() => {
    const onPinRequired = () => {
      setRequiresPin(true);
      setData(null);
      setPinError('Sessão bloqueada. Informe o PIN da equipe SpacePet.');
    };
    window.addEventListener('spacepet:pin-required', onPinRequired);
    return () => window.removeEventListener('spacepet:pin-required', onPinRequired);
  }, []);

  // Handle Android PWA Share Target & Shortcut query params (?shared_text=... or ?quick=new-mission)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get('shared_text') || params.get('shared_title');
    const quick = params.get('quick');
    const focusId = params.get('focus');
    if (sharedText) {
      setNewMissionPrefill({ rawQuickText: sharedText });
      setNewMissionOpen(true);
    } else if (quick === 'new-mission') {
      setNewMissionOpen(true);
    } else if (focusId) {
      setActiveAppointmentId(focusId);
    }
  }, []);

  // Online / Offline listeners + outbox sync
  useEffect(() => {
    const onOnline = async () => {
      setIsOnline(true);
      const flushed = await flushOfflineOutbox();
      setPendingOutboxCount(getOutboxQueue().length);
      if (flushed > 0) {
        notifyToast(`${flushed} ação(ões) offline sincronizada(s) com sucesso!`);
      }
      void loadData(selectedDate || undefined, true);
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadData, notifyToast, selectedDate]);

  // Android PWA install prompt capture
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const promptInstallPwa = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }, [installEvent]);

  const setSelectedDate = useCallback((iso: string) => {
    setSelectedDateState(iso);
  }, []);

  const refresh = useCallback(
    async (silent?: boolean) => {
      setPendingOutboxCount(getOutboxQueue().length);
      await loadData(selectedDate || undefined, silent);
    },
    [loadData, selectedDate]
  );

  const submitPin = useCallback(
    async (pin: string) => {
      const clean = pin.trim();
      if (!clean) {
        setPinError('Digite o PIN da equipe SpacePet.');
        return;
      }
      setVerifyingPin(true);
      setPinError(null);
      try {
        const res = await verifyTeamPin(clean);
        if (!res.ok) {
          clearStoredTeamPin();
          setPinError(res.error || 'PIN incorreto. Confira com a Valéria ou equipe SpacePet.');
          return;
        }
        setStoredTeamPin(clean);
        await loadData(selectedDate || undefined);
      } catch {
        setPinError('Não foi possível validar o PIN agora. Verifique sua conexão.');
      } finally {
        setVerifyingPin(false);
      }
    },
    [loadData, selectedDate]
  );

  const lockStation = useCallback(() => {
    clearStoredTeamPin();
    setData(null);
    setPinError(null);
    setRequiresPin(true);
  }, []);

  const openNewMission = useCallback((prefill?: NewMissionPrefill) => {
    setNewMissionPrefill(prefill || null);
    setNewMissionOpen(true);
  }, []);

  const closeNewMission = useCallback(() => {
    setNewMissionOpen(false);
    setNewMissionPrefill(null);
  }, []);

  const openMissionDetail = useCallback((appointmentId: string) => {
    setActiveAppointmentId(appointmentId);
  }, []);

  const closeMissionDetail = useCallback(() => {
    setActiveAppointmentId(null);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        loading,
        error,
        requiresPin,
        pinError,
        verifyingPin,
        submitPin,
        lockStation,
        selectedDate: selectedDate || data?.todayIso || '',
        setSelectedDate,
        isOnline,
        fromOfflineCache,
        pendingOutboxCount,
        refresh,
        notifyToast,
        toasts,
        dismissToast,
        newMissionOpen,
        newMissionPrefill,
        openNewMission,
        closeNewMission,
        activeAppointmentId,
        openMissionDetail,
        closeMissionDetail,
        canInstallPwa: Boolean(installEvent),
        promptInstallPwa,
        theme,
        cycleTheme,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
