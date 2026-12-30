import type {
  Appointment,
  FinanceAppointmentRecord,
  FinancialEntry,
  LiveAlert,
  OperatorProfile,
  PackagePlan,
  Pet,
  RouteOptimizationResult,
  RouteStopInput,
  ServiceCatalogItem,
  ShopSettings,
  SmartSuggestion,
  Subscription,
  Tutor,
} from '../../shared/types';
import { buildWaMeUrl } from '../../shared/whatsapp';

export interface AuthSessionResponse {
  authenticated: boolean;
  requiresPin: boolean;
  pinConfigured: boolean;
  pinManagedBySecret: boolean;
  googleClientId: string;
  googleLockEnabled: boolean;
  allowedGoogleEmails: string[];
  primaryGoogleEmail: string;
  operatorProfile: OperatorProfile | null;
  authMode: 'cloudflare_access' | 'google' | 'team_pin' | 'open_workspace';
  operator: string;
  cloudWhatsappConfigured: boolean;
}

export interface BootstrapPayload {
  todayIso: string;
  selectedDate: string;
  settings: ShopSettings;
  catalog: ServiceCatalogItem[];
  plans: PackagePlan[];
  tutors: Tutor[];
  pets: Pet[];
  appointments: Appointment[];
  financeAppointments?: FinanceAppointmentRecord[];
  weekCounts: Record<string, number>;
  subscriptions: Subscription[];
  financialEntries: FinancialEntry[];
  smartSuggestions: SmartSuggestion[];
  liveAlerts: LiveAlert[];
}

export interface RouteOptimizeResponse {
  base: { name: string; address: string; lat: number; lng: number };
  stops: RouteStopInput[];
  plan: RouteOptimizationResult;
}

interface OutboxItem {
  id: string;
  method: string;
  path: string;
  body: unknown;
  queuedAt: string;
}

const CACHE_KEY = 'spacepet_bootstrap_cache_v1';
const OUTBOX_KEY = 'spacepet_offline_outbox_v1';
const PIN_KEY = 'spacepet_team_pin';
const SESSION_TOKEN_KEY = 'spacepet_session_token_v1';
const OPERATOR_PROFILE_KEY = 'spacepet_operator_profile_v1';

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const sessionToken =
    localStorage.getItem(SESSION_TOKEN_KEY) || sessionStorage.getItem(SESSION_TOKEN_KEY);
  if (sessionToken) {
    headers['X-SpacePet-Session'] = sessionToken;
  }
  const pin = sessionStorage.getItem(PIN_KEY) || localStorage.getItem(PIN_KEY);
  if (pin) {
    headers['X-SpacePet-Pin'] = pin;
  }
  return headers;
}

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    ...getAuthHeaders(),
  };
}

export function setStoredTeamPin(pin: string): void {
  localStorage.setItem(PIN_KEY, pin);
  sessionStorage.setItem(PIN_KEY, pin);
}

export function clearStoredTeamPin(): void {
  localStorage.removeItem(PIN_KEY);
  sessionStorage.removeItem(PIN_KEY);
}

export function setStoredSession(token: string, profile: OperatorProfile | null): void {
  localStorage.setItem(SESSION_TOKEN_KEY, token);
  sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  if (profile) {
    const raw = JSON.stringify(profile);
    localStorage.setItem(OPERATOR_PROFILE_KEY, raw);
    sessionStorage.setItem(OPERATOR_PROFILE_KEY, raw);
  }
}

export function getStoredOperatorProfile(): OperatorProfile | null {
  try {
    const raw =
      sessionStorage.getItem(OPERATOR_PROFILE_KEY) || localStorage.getItem(OPERATOR_PROFILE_KEY);
    return raw ? (JSON.parse(raw) as OperatorProfile) : null;
  } catch {
    return null;
  }
}

export function clearAllStoredAuth(): void {
  clearStoredTeamPin();
  localStorage.removeItem(SESSION_TOKEN_KEY);
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
  localStorage.removeItem(OPERATOR_PROFILE_KEY);
  sessionStorage.removeItem(OPERATOR_PROFILE_KEY);
}

export function hasStoredTeamPin(): boolean {
  return Boolean(
    localStorage.getItem(SESSION_TOKEN_KEY) ||
      sessionStorage.getItem(SESSION_TOKEN_KEY) ||
      sessionStorage.getItem(PIN_KEY) ||
      localStorage.getItem(PIN_KEY)
  );
}

export async function fetchAuthSession(): Promise<AuthSessionResponse | null> {
  try {
    const res = await fetch('/api/auth/session', {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as AuthSessionResponse;
  } catch {
    return null;
  }
}

export async function verifyTeamPin(
  pin: string,
  email?: string
): Promise<{
  ok: boolean;
  error?: string;
  sessionToken?: string;
  operatorProfile?: OperatorProfile;
}> {
  const res = await fetch('/api/auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, email }),
  });
  const payload = (await res.json().catch(() => ({ ok: false }))) as {
    ok?: boolean;
    error?: string;
    sessionToken?: string;
    operatorProfile?: OperatorProfile;
  };
  if (res.ok && payload.ok) {
    if (payload.sessionToken) {
      setStoredSession(payload.sessionToken, payload.operatorProfile || null);
    }
    return {
      ok: true,
      sessionToken: payload.sessionToken,
      operatorProfile: payload.operatorProfile,
    };
  }
  return { ok: false, error: payload.error || 'PIN incorreto. Confira com a Valéria.' };
}

export async function verifyGoogleAuth(payload: {
  credential?: string;
  accessToken?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  sessionToken?: string;
  operatorProfile?: OperatorProfile;
}> {
  const res = await fetch('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({ ok: false }))) as {
    ok?: boolean;
    error?: string;
    sessionToken?: string;
    operatorProfile?: OperatorProfile;
  };
  if (res.ok && data.ok && data.sessionToken) {
    setStoredSession(data.sessionToken, data.operatorProfile || null);
    return {
      ok: true,
      sessionToken: data.sessionToken,
      operatorProfile: data.operatorProfile,
    };
  }
  return {
    ok: false,
    error: data.error || 'Não foi possível validar sua conta Google agora.',
  };
}

export async function saveGoogleAuthConfig(config: {
  googleClientId: string;
  allowedGoogleEmails: string[];
  googleLockEnabled: boolean;
}): Promise<{ settings: ShopSettings } | null> {
  const { data } = await apiRequest<{ ok: boolean; settings: ShopSettings }>(
    'POST',
    '/api/auth/google/config',
    config
  );
  return data ? { settings: data.settings } : null;
}

function emitPinRequired(): void {
  clearAllStoredAuth();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('spacepet:pin-required'));
  }
}

export function getOutboxQueue(): OutboxItem[] {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    return raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  } catch {
    return [];
  }
}

function saveOutboxQueue(items: OutboxItem[]): void {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export async function flushOfflineOutbox(): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  const queue = getOutboxQueue();
  if (queue.length === 0) return 0;

  const remaining: OutboxItem[] = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      const res = await fetch(item.path, {
        method: item.method,
        headers: getHeaders(),
        body: item.body != null ? JSON.stringify(item.body) : undefined,
      });
      if (res.status === 401) {
        remaining.push(item);
        emitPinRequired();
        continue;
      }
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        flushed++;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveOutboxQueue(remaining);
  return flushed;
}

export async function fetchBootstrap(date?: string): Promise<{
  payload: BootstrapPayload;
  fromOfflineCache: boolean;
}> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  try {
    await flushOfflineOutbox();
    const res = await fetch(`/api/bootstrap${qs}`, {
      headers: getHeaders(),
    });
    if (res.status === 401) {
      const err = await res.json().catch(() => ({}));
      if (err.requiresPin) {
        clearAllStoredAuth();
      }
      throw Object.assign(new Error(err.error || 'Não autorizado'), {
        requiresPin: Boolean(err.requiresPin),
      });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as BootstrapPayload;
    try {
      localStorage.setItem(`${CACHE_KEY}:${payload.selectedDate}`, JSON.stringify(payload));
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota
    }
    return { payload, fromOfflineCache: false };
  } catch (err) {
    if ((err as { requiresPin?: boolean })?.requiresPin) throw err;
    const cached =
      (date && localStorage.getItem(`${CACHE_KEY}:${date}`)) || localStorage.getItem(CACHE_KEY);
    if (cached) {
      return { payload: JSON.parse(cached) as BootstrapPayload, fromOfflineCache: true };
    }
    throw err;
  }
}

export async function apiRequest<T = unknown>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  options?: { allowOfflineQueue?: boolean }
): Promise<{ data: T | null; queuedOffline: boolean }> {
  try {
    const res = await fetch(path, {
      method,
      headers: getHeaders(),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      if (res.status === 401 && errBody.requiresPin) {
        emitPinRequired();
      }
      throw new Error(errBody.error || `Falha na requisição (${res.status})`);
    }
    const data = (await res.json()) as T;
    return { data, queuedOffline: false };
  } catch (err) {
    if (
      options?.allowOfflineQueue &&
      method !== 'GET' &&
      (typeof navigator === 'undefined' || !navigator.onLine)
    ) {
      const q = getOutboxQueue();
      q.push({
        id: crypto.randomUUID(),
        method,
        path,
        body,
        queuedAt: new Date().toISOString(),
      });
      saveOutboxQueue(q);
      return { data: null, queuedOffline: true };
    }
    throw err;
  }
}

export async function dispatchWhatsapp(params: {
  phone: string;
  messageText: string;
  templateKind?: string;
  tutorId?: string;
  petId?: string;
  appointmentId?: string;
}): Promise<{ mode: 'wa_me' | 'cloud_api'; cloudDelivered: boolean }> {
  const fallbackUrl = buildWaMeUrl(params.phone, params.messageText);
  try {
    const { data } = await apiRequest<{
      mode: 'wa_me' | 'cloud_api';
      cloudDelivered: boolean;
      waUrl: string;
    }>('POST', '/api/whatsapp/send', params);

    if (data?.cloudDelivered) {
      return { mode: 'cloud_api', cloudDelivered: true };
    }
    window.open(data?.waUrl || fallbackUrl, '_blank', 'noopener,noreferrer');
    return { mode: 'wa_me', cloudDelivered: false };
  } catch {
    window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    return { mode: 'wa_me', cloudDelivered: false };
  }
}

export async function triggerBrowserNotification(
  title: string,
  body: string,
  url = '/'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') return false;

  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: { url },
      });
      return true;
    }
  }
  new Notification(title, { body, icon: '/icons/icon-192.png' });
  return true;
}
