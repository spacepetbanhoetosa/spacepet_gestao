import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearAllStoredAuth,
  fetchAuthSession,
  fetchBootstrap,
  flushOfflineOutbox,
  getOutboxQueue,
  getStoredOperatorProfile,
  setStoredTeamPin,
  verifyGoogleAuth,
  verifyTeamPin,
  type BootstrapPayload,
} from '../lib/api';
import { disableGoogleAutoSelect } from '../lib/googleIdentity';
import type { OperatorProfile, PerfumeLevel, TaxiMode } from '../../shared/types';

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

const DEFAULT_PRIMARY_GOOGLE_EMAIL = 'spacepetbanhoetosa@gmail.com';

interface WorkspaceContextValue {
  data: BootstrapPayload | null;
  loading: boolean;
  error: string | null;
  requiresPin: boolean;
  pinError: string | null;
  verifyingPin: boolean;
  pinConfigured: boolean;
  googleClientId: string;
  googleLockEnabled: boolean;
  primaryGoogleEmail: string;
  operatorProfile: OperatorProfile | null;
  submitPin: (pin: string, email?: string) => Promise<void>;
  submitGoogleAuth: (payload: { credential?: string; accessToken?: string }) => Promise<void>;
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
  const [pinConfigured, setPinConfigured] = useState<boolean>(false);
  const [googleClientId, setGoogleClientId] = useState<string>('');
  const [googleLockEnabled, setGoogleLockEnabled] = useState<boolean>(false);
  const [primaryGoogleEmail, setPrimaryGoogleEmail] = useState<string>(DEFAULT_PRIMARY_GOOGLE_EMAIL);
  const [operatorProfile, setOperatorProfile] = useState<OperatorProfile | null>(() =>
    getStoredOperatorProfile()
  );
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

  const syncAuthMetadata = useCallback(async () => {
    const info = await fetchAuthSession();
    if (!info) return;
    setPinConfigured(Boolean(info.pinConfigured));
    setGoogleClientId(info.googleClientId || '');
    setGoogleLockEnabled(Boolean(info.googleLockEnabled));
    setPrimaryGoogleEmail(info.primaryGoogleEmail || DEFAULT_PRIMARY_GOOGLE_EMAIL);
    if (info.operatorProfile) {
      setOperatorProfile(info.operatorProfile);
    }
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
        setPinConfigured(Boolean(res.payload.settings.pinConfigured));
        if (res.payload.settings.googleClientId !== undefined) {
          setGoogleClientId(res.payload.settings.googleClientId || '');
        }
        if (res.payload.settings.googleLockEnabled !== undefined) {
          setGoogleLockEnabled(Boolean(res.payload.settings.googleLockEnabled));
        }
        if (res.payload.settings.allowedGoogleEmails?.[0]) {
          setPrimaryGoogleEmail(res.payload.settings.allowedGoogleEmails[0]);
        }
        setRequiresPin(false);
        setPinError(null);
        setPendingOutboxCount(getOutboxQueue().length);
      } catch (err) {
        if ((err as { requiresPin?: boolean })?.requiresPin) {
          setRequiresPin(true);
          setData(null);
          void syncAuthMetadata();
        } else {
          setError((err as Error).message || 'Erro ao carregar dados da estação');
        }
      } finally {
        setLoading(false);
      }
    },
    [syncAuthMetadata]
  );

  useEffect(() => {
    void syncAuthMetadata();
  }, [syncAuthMetadata]);

  useEffect(() => {
    void loadData(selectedDate || undefined);
  }, [selectedDate, loadData]);

  useEffect(() => {
    const onPinRequired = () => {
      setRequiresPin(true);
      setData(null);
      setOperatorProfile(null);
      setPinError(`Sessão bloqueada. Entre com ${DEFAULT_PRIMARY_GOOGLE_EMAIL} ou informe o PIN da equipe.`);
      void syncAuthMetadata();
    };
    window.addEventListener('spacepet:pin-required', onPinRequired);
    return () => window.removeEventListener('spacepet:pin-required', onPinRequired);
  }, [syncAuthMetadata]);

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
    async (pin: string, email?: string) => {
      const clean = pin.trim();
      if (!clean) {
        setPinError('Digite o PIN da equipe SpacePet.');
        return;
      }
      setVerifyingPin(true);
      setPinError(null);
      try {
        const res = await verifyTeamPin(clean, email);
        if (!res.ok) {
          clearAllStoredAuth();
          setPinError(res.error || 'PIN incorreto. Confira com a Valéria ou equipe SpacePet.');
          return;
        }
        setStoredTeamPin(clean);
        if (res.operatorProfile) {
          setOperatorProfile(res.operatorProfile);
        }
        await loadData(selectedDate || undefined);
      } catch {
        setPinError('Não foi possível validar o PIN agora. Verifique sua conexão.');
      } finally {
        setVerifyingPin(false);
      }
    },
    [loadData, selectedDate]
  );

  const submitGoogleAuth = useCallback(
    async (payload: { credential?: string; accessToken?: string }) => {
      setVerifyingPin(true);
      setPinError(null);
      try {
        const res = await verifyGoogleAuth(payload);
        if (!res.ok) {
          setPinError(res.error || 'Falha ao validar login Google.');
          return;
        }
        if (res.operatorProfile) {
          setOperatorProfile(res.operatorProfile);
        }
        await loadData(selectedDate || undefined);
        notifyToast(`Bem-vinda, ${res.operatorProfile?.name || 'Valéria'}! Sessão salva por 30 dias.`);
      } catch {
        setPinError('Não foi possível validar sua conta Google agora.');
      } finally {
        setVerifyingPin(false);
      }
    },
    [loadData, notifyToast, selectedDate]
  );

  const lockStation = useCallback(() => {
    clearAllStoredAuth();
    disableGoogleAutoSelect();
    setData(null);
    setOperatorProfile(null);
    setPinError(null);
    setRequiresPin(true);
    void syncAuthMetadata();
  }, [syncAuthMetadata]);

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
        pinConfigured,
        googleClientId,
        googleLockEnabled,
        primaryGoogleEmail,
        operatorProfile,
        submitPin,
        submitGoogleAuth,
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
