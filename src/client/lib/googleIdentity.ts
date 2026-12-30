export interface GoogleCredentialResponse {
  credential?: string;
}

export interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (resp: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    login_hint?: string;
    context?: 'signin' | 'signup' | 'use';
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      locale?: string;
      width?: number | string;
    }
  ) => void;
  prompt: () => void;
  disableAutoSelect: () => void;
  cancel: () => void;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

interface GoogleOAuth2Api {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    hint?: string;
    callback: (resp: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
}

interface GoogleGlobal {
  accounts?: {
    id?: GoogleAccountsIdApi;
    oauth2?: GoogleOAuth2Api;
  };
}

declare global {
  interface Window {
    google?: GoogleGlobal;
  }
}

let gsiLoadPromise: Promise<GoogleGlobal> | null = null;

export function loadGoogleIdentityScript(): Promise<GoogleGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity só está disponível no navegador.'));
  }
  if (window.google?.accounts?.id || window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<GoogleGlobal>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.google?.accounts) resolve(window.google);
        else reject(new Error('SDK Google Identity não inicializou.'));
      });
      existing.addEventListener('error', () => {
        gsiLoadPromise = null;
        reject(new Error('Falha ao carregar login Google. Verifique sua conexão.'));
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts) resolve(window.google);
      else {
        gsiLoadPromise = null;
        reject(new Error('SDK Google Identity não inicializou.'));
      }
    };
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Falha ao carregar login Google. Verifique sua conexão.'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export async function requestGoogleAccessToken(opts: {
  clientId: string;
  scope: string;
  hint?: string;
  prompt?: string;
}): Promise<string> {
  const g = await loadGoogleIdentityScript();
  const oauth2 = g.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('OAuth2 do Google indisponível neste navegador.');
  }
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: opts.clientId,
      scope: opts.scope,
      hint: opts.hint,
      callback: (resp) => {
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error || 'Login Google cancelado.'));
          return;
        }
        if (!resp.access_token) {
          reject(new Error('Google não retornou token de acesso.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Janela Google fechada ou bloqueada.'));
      },
    });
    client.requestAccessToken({
      prompt: opts.prompt ?? 'select_account',
      hint: opts.hint,
    });
  });
}

export function disableGoogleAutoSelect(): void {
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch {
    // ignore if SDK not loaded
  }
}
