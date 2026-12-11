import { randomBytes, toBase64Url } from '../core/crypto.js';
import { kvDel, kvGet, kvSet } from '../core/db.js';
import { openOAuthPopup } from './oauthPopup.js';

const MS_AUTH_ENDPOINT = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
const MS_TOKEN_ENDPOINT = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const GRAPH_ME = 'https://graph.microsoft.com/v1.0/me';
const GRAPH_APPROOT_FILE =
  'https://graph.microsoft.com/v1.0/me/drive/special/approot:/babel-echo-data.json:/content';
const SESSION_KV_KEY = 'onedrive_session';

let accessToken = null;
let tokenExpiresAt = 0;
let cachedEmail = null;

function getRedirectUri() {
  return window.location.origin + window.location.pathname;
}

export async function restoreOneDriveSession() {
  try {
    const saved = await kvGet(SESSION_KV_KEY, null);
    if (!saved) return getOneDriveSession();
    if (saved.email) cachedEmail = saved.email;
    if (saved.accessToken && Number(saved.tokenExpiresAt) > Date.now()) {
      accessToken = saved.accessToken;
      tokenExpiresAt = Number(saved.tokenExpiresAt);
    } else {
      accessToken = null;
      tokenExpiresAt = 0;
    }
  } catch {
    // Ignore restore failure
  }
  return getOneDriveSession();
}

export function getOneDriveSession() {
  const valid = Boolean(accessToken && Date.now() < tokenExpiresAt);
  return {
    connected: valid,
    email: valid ? cachedEmail : null,
    knownEmail: cachedEmail || null,
    expiresAt: tokenExpiresAt || 0
  };
}

export async function disconnectOneDrive() {
  accessToken = null;
  tokenExpiresAt = 0;
  cachedEmail = null;
  try {
    await kvDel(SESSION_KV_KEY);
  } catch {
    // Ignore
  }
}

async function generatePkcePair() {
  const verifier = toBase64Url(randomBytes(32));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = toBase64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

const MS_SCOPES = 'openid profile User.Read Files.ReadWrite.AppFolder';

export async function connectOneDrive(clientId) {
  const cleanId = String(clientId || '').trim();
  if (!cleanId) {
    throw new Error('Client ID Microsoft Entra / Azure requis pour OneDrive');
  }

  const { verifier, challenge } = await generatePkcePair();
  // Prefix with becho_ so index.html OAuth redirect handler forwards the callback
  const state = 'becho_od_' + Math.random().toString(36).slice(2);
  const redirectUri = getRedirectUri();

  const params = new URLSearchParams({
    client_id: cleanId,
    response_type: 'code',
    redirect_uri: redirectUri,
    response_mode: 'query',
    scope: MS_SCOPES,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
    state
  });

  // Use RFC 3986 %20 encoding (account.live.com/Consent/Update can reject '+' in scope)
  const authUrl = `${MS_AUTH_ENDPOINT}?${params.toString().replace(/\+/g, '%20')}`;
  const codeResult = await openOAuthPopup(authUrl, state);
  const code = codeResult.code;
  if (!code) throw new Error("Code d'autorisation Microsoft manquant");

  const tokenBody = new URLSearchParams({
    client_id: cleanId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
    scope: MS_SCOPES
  });

  const tokenRes = await fetch(MS_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString()
  });

  if (!tokenRes.ok) {
    let detail = '';
    try {
      const errJson = await tokenRes.json();
      detail = errJson.error_description || errJson.error || '';
    } catch {
      // Ignore parse error
    }
    throw new Error(`Échange de jeton OneDrive échoué (${tokenRes.status})${detail ? ` : ${detail}` : ''}`);
  }
  const tokenJson = await tokenRes.json();
  accessToken = tokenJson.access_token;
  tokenExpiresAt = Date.now() + Math.max(120, Number(tokenJson.expires_in || 3600) - 60) * 1000;

  const meRes = await fetch(GRAPH_ME, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (meRes.ok) {
    const me = await meRes.json();
    cachedEmail = me.mail || me.userPrincipalName || null;
  }

  try {
    await kvSet(SESSION_KV_KEY, {
      accessToken,
      tokenExpiresAt,
      email: cachedEmail
    });
  } catch {
    // Ignore quota errors
  }

  return getOneDriveSession();
}

export async function readEchoStateFromOneDrive() {
  if (!getOneDriveSession().connected) throw new Error('OneDrive non connecté');
  const res = await fetch(GRAPH_APPROOT_FILE, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Lecture OneDrive échouée (${res.status})`);
  return await res.json();
}

export async function writeEchoStateToOneDrive(payload) {
  if (!getOneDriveSession().connected) throw new Error('OneDrive non connecté');
  const res = await fetch(GRAPH_APPROOT_FILE, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload, null, 2)
  });
  if (!res.ok) throw new Error(`Écriture OneDrive échouée (${res.status})`);
}
