import ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
import { loginHost } from './regions';
import { log, redactText } from './logger';

/**
 * OAuth Authorization Code Grant with PKCE (public client, no client secret).
 *
 * The PKCE primitives (code verifier, S256 challenge, token exchange) come from the official
 * Platform SDK (`generatePKCECodeVerifier`, `computePKCECodeChallenge`, `authorizePKCEGrant`).
 * The authorization request is opened in a popup by default so that an active WebRTC call
 * survives a (re-)login. A full-page redirect is available as a fallback when no call is active.
 */

export type OrgRole = 'caller' | 'agent';

export const REDIRECT_PATH = '/oauth/callback';
export const redirectUri = () => `${window.location.origin}${REDIRECT_PATH}`;

const CHANNEL = 'gdc-oauth';
const MESSAGE_TYPE = 'gdc-oauth-result';
const REDIRECT_PENDING_KEY = 'gdc.oauth.pending';
const POPUP_TIMEOUT_MS = 5 * 60_000;

export interface LoginTarget {
  role: OrgRole;
  profileId: string;
  region: string;
  clientId: string;
  forceLogin?: boolean;
}

export interface TokenResult {
  accessToken: string;
  expiresAt?: number;
}

export class PopupBlockedError extends Error {
  constructor() {
    super('Das Anmeldefenster wurde vom Browser blockiert. Bitte Pop-ups für diese Seite erlauben.');
    this.name = 'PopupBlockedError';
  }
}

interface StatePayload {
  n: string;
  m: 'p' | 'r';
}

function createApiClient(region: string): ApiClient {
  const client = new ApiClient();
  client.setEnvironment(region);
  client.setPersistSettings(false);
  return client;
}

const encodeState = (s: StatePayload) => btoa(JSON.stringify(s)).replace(/=+$/, '');

function decodeState(raw: string | null): StatePayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(atob(raw)) as StatePayload;
    return typeof parsed.n === 'string' && (parsed.m === 'p' || parsed.m === 'r') ? parsed : null;
  } catch {
    return null;
  }
}

function randomNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function buildAuthorizeUrl(target: LoginTarget, challenge: string, state: string) {
  const query = new URLSearchParams({
    client_id: target.clientId.trim(),
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state
  });
  if (target.forceLogin) query.set('prompt', 'login');
  return `${loginHost(target.region)}/oauth/authorize?${query.toString()}`;
}

function oauthErrorMessage(error: string, description?: string | null): string {
  const hints: Record<string, string> = {
    invalid_client: 'Die OAuth Client ID ist in dieser Region unbekannt oder falsch.',
    unauthorized_client: 'Der OAuth-Client ist nicht für den Grant Type „Code Authorization“ konfiguriert.',
    access_denied: 'Die Anmeldung wurde abgebrochen oder der Client wurde nicht autorisiert.',
    invalid_request: 'Ungültige Anfrage – meist stimmt die Redirect URI nicht exakt mit dem OAuth-Client überein.',
    invalid_scope: 'Der OAuth-Client fordert ungültige Scopes an.',
    invalid_grant: 'Der Autorisierungscode ist ungültig oder abgelaufen. Bitte erneut anmelden.'
  };
  const hint = hints[error];
  const desc = description ? redactText(description.replace(/\+/g, ' ')) : '';
  return `${hint ?? 'OAuth-Fehler.'} (${error}${desc ? `: ${desc}` : ''})`;
}

async function exchangeCode(target: LoginTarget, verifier: string, code: string): Promise<TokenResult> {
  const client = createApiClient(target.region);
  try {
    const auth = await client.authorizePKCEGrant(target.clientId.trim(), verifier, code, redirectUri());
    if (!auth?.accessToken) throw new Error('Kein Access Token erhalten.');
    log.info('oauth', `Token erhalten (${target.role})`, { expiresAt: auth.tokenExpiryTimeString });
    return { accessToken: auth.accessToken, expiresAt: auth.tokenExpiryTime };
  } catch (error) {
    const data = (error as { response?: { data?: { error?: string; error_description?: string; description?: string } } })?.response?.data;
    const raw = redactText((error as Error)?.message ?? String(error));
    // Genesys sends no CORS headers on failed token requests, so the browser only reports a network error.
    const message = data?.error
      ? oauthErrorMessage(data.error, data.error_description ?? data.description)
      : /network error/i.test(raw)
        ? 'Token-Austausch abgelehnt. Meist ist die Client ID unbekannt, gehört zu einer anderen Region, der Grant Type ist nicht „Code Authorization“ oder die Redirect URI weicht ab.'
        : `Token-Austausch fehlgeschlagen: ${raw}`;
    log.error('oauth', message);
    throw new Error(message);
  }
}

let activePopupLogin: { cancel: () => void } | null = null;

export function cancelPopupLogin() {
  activePopupLogin?.cancel();
}

/**
 * Must be invoked synchronously from a click handler: the popup is opened before any `await`
 * so that popup blockers treat it as user initiated.
 */
export function loginWithPopup(target: LoginTarget): Promise<TokenResult> {
  activePopupLogin?.cancel();
  const width = 520;
  const height = 720;
  const left = Math.max(0, window.screenX + (window.outerWidth - width) / 2);
  const top = Math.max(0, window.screenY + (window.outerHeight - height) / 2);
  const popup = window.open('about:blank', `gdc-oauth-${target.role}`, `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
  if (!popup) return Promise.reject(new PopupBlockedError());

  const nonce = randomNonce();
  log.info('oauth', `Anmeldung gestartet (${target.role}, Popup)`, { region: target.region });

  return new Promise<TokenResult>((resolve, reject) => {
    const client = createApiClient(target.region);
    const verifier = client.generatePKCECodeVerifier(128);
    let settled = false;
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;

    const cleanup = () => {
      settled = true;
      window.clearTimeout(timeout);
      window.removeEventListener('message', onWindowMessage);
      channel?.close();
      activePopupLogin = null;
    };

    const handle = (search: string) => {
      if (settled) return;
      const params = new URLSearchParams(search);
      const state = decodeState(params.get('state'));
      if (!state || state.n !== nonce) return;
      cleanup();
      try {
        if (!popup.closed) popup.close();
      } catch {
        /* cross-origin */
      }
      const error = params.get('error');
      if (error) {
        const message = oauthErrorMessage(error, params.get('error_description'));
        log.error('oauth', message);
        reject(new Error(message));
        return;
      }
      const code = params.get('code');
      if (!code) {
        reject(new Error('Die Antwort des Login-Servers enthält keinen Autorisierungscode.'));
        return;
      }
      exchangeCode(target, verifier, code).then(resolve, reject);
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; search?: string } | null;
      if (data?.type === MESSAGE_TYPE && typeof data.search === 'string') handle(data.search);
    };
    window.addEventListener('message', onWindowMessage);
    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; search?: string } | null;
        if (data?.type === MESSAGE_TYPE && typeof data.search === 'string') handle(data.search);
      };
    }

    const timeout = window.setTimeout(() => {
      if (settled) return;
      cleanup();
      log.warn('oauth', 'Anmeldung: Zeitüberschreitung');
      reject(new Error('Zeitüberschreitung bei der Anmeldung. Bitte erneut versuchen.'));
    }, POPUP_TIMEOUT_MS);

    activePopupLogin = {
      cancel: () => {
        if (settled) return;
        cleanup();
        try {
          popup.close();
        } catch {
          /* ignore */
        }
        reject(new Error('Anmeldung abgebrochen.'));
      }
    };

    client
      .computePKCECodeChallenge(verifier)
      .then((challenge) => {
        if (settled) return;
        popup.location.href = buildAuthorizeUrl(target, challenge, encodeState({ n: nonce, m: 'p' }));
      })
      .catch((error: unknown) => {
        cleanup();
        popup.close();
        reject(error instanceof Error ? error : new Error(String(error)));
      });
  });
}

interface PendingRedirect extends LoginTarget {
  nonce: string;
  verifier: string;
  createdAt: number;
}

/** Full-page redirect variant. Ends any active call, so the UI only offers it when idle. */
export async function loginWithRedirect(target: LoginTarget) {
  const client = createApiClient(target.region);
  const verifier = client.generatePKCECodeVerifier(128);
  const challenge = await client.computePKCECodeChallenge(verifier);
  const nonce = randomNonce();
  const pending: PendingRedirect = { ...target, nonce, verifier, createdAt: Date.now() };
  sessionStorage.setItem(REDIRECT_PENDING_KEY, JSON.stringify(pending));
  log.info('oauth', `Anmeldung gestartet (${target.role}, Weiterleitung)`, { region: target.region });
  window.location.assign(buildAuthorizeUrl(target, challenge, encodeState({ n: nonce, m: 'r' })));
}

export type CallbackOutcome =
  | { kind: 'none' }
  | { kind: 'direct' }
  | { kind: 'popup-relayed'; error?: string }
  | { kind: 'redirect-complete'; target: LoginTarget; token: TokenResult }
  | { kind: 'error'; message: string };

/**
 * Runs before the React app renders. Handles every way the callback route can be reached:
 *  - as login popup → hands the result to the opening window and closes itself
 *  - after a full-page redirect → exchanges the code in this tab
 *  - direct navigation (bookmark, reload, no parameters) → falls back to the normal app
 */
export async function handleOAuthCallback(): Promise<CallbackOutcome> {
  if (window.location.pathname.replace(/\/+$/, '') !== REDIRECT_PATH) return { kind: 'none' };
  const search = window.location.search;
  const params = new URLSearchParams(search);
  const state = decodeState(params.get('state'));
  const hasResult = params.has('code') || params.has('error');
  const clearUrl = () => window.history.replaceState(null, '', '/');

  if (!hasResult) {
    clearUrl();
    return { kind: 'direct' };
  }

  if (state?.m === 'p') {
    const message = { type: MESSAGE_TYPE, search };
    try {
      if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel(CHANNEL);
        channel.postMessage(message);
        channel.close();
      }
    } catch {
      /* ignore */
    }
    try {
      window.opener?.postMessage(message, window.location.origin);
    } catch {
      /* opener not reachable (e.g. COOP) – BroadcastChannel covers this case */
    }
    clearUrl();
    window.setTimeout(() => window.close(), 400);
    const error = params.get('error');
    return { kind: 'popup-relayed', error: error ? oauthErrorMessage(error, params.get('error_description')) : undefined };
  }

  clearUrl();
  let pending: PendingRedirect | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(REDIRECT_PENDING_KEY) ?? 'null') as PendingRedirect | null;
  } catch {
    pending = null;
  }
  sessionStorage.removeItem(REDIRECT_PENDING_KEY);

  const error = params.get('error');
  if (error) return { kind: 'error', message: oauthErrorMessage(error, params.get('error_description')) };
  if (!pending || !state || pending.nonce !== state.n) {
    log.warn('oauth', 'Callback ohne passenden Anmeldevorgang aufgerufen');
    return { kind: 'error', message: 'Kein passender Anmeldevorgang gefunden (abgelaufen oder in einem anderen Tab gestartet). Bitte erneut anmelden.' };
  }
  if (Date.now() - pending.createdAt > 15 * 60_000) {
    return { kind: 'error', message: 'Der Anmeldevorgang ist abgelaufen. Bitte erneut anmelden.' };
  }
  try {
    const token = await exchangeCode(pending, pending.verifier, params.get('code')!);
    const { nonce: _n, verifier: _v, createdAt: _c, ...target } = pending;
    return { kind: 'redirect-complete', target, token };
  } catch (e) {
    return { kind: 'error', message: (e as Error).message };
  }
}
