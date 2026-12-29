import type {
  Appointment,
  FinanceAppointmentRecord,
  FinancialEntry,
  LiveAlert,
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

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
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

export function hasStoredTeamPin(): boolean {
  return Boolean(sessionStorage.getItem(PIN_KEY) || localStorage.getItem(PIN_KEY));
}

export async function verifyTeamPin(pin: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const payload = await res.json().catch(() => ({ ok: false }));
  if (res.ok && payload.ok) {
    return { ok: true };
  }
  return { ok: false, error: payload.error || 'PIN incorreto. Confira com a Valéria.' };
}

function emitPinRequired(): void {
  clearStoredTeamPin();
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
        clearStoredTeamPin();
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
