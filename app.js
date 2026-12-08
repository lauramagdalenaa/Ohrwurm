/* Ohrwurm – Spotify-QR-Ratespiel
 * Scannt QR-Codes mit Spotify-Liedlinks und spielt das Lied auf dem
 * Spotify-Gerät des Handys ab, ohne Titel oder Interpret anzuzeigen.
 */
'use strict';

const SCOPES = 'user-modify-playback-state user-read-playback-state';
const API = 'https://api.spotify.com/v1';
const LS = {
  clientId: 'ow.clientId',
  verifier: 'ow.pkceVerifier',
  token: 'ow.token',
  opts: 'ow.options',
};

/* ---------- Link-Erkennung (auch für Tests exportiert) ---------- */
const TRACK_RE = /(?:open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/i;

function parseTrackId(text) {
  if (!text) return null;
  const m = String(text).match(TRACK_RE);
  return m ? m[1] : null;
}

function isShortLink(text) {
  return /spotify\.link\/|spotify\.app\.link\//i.test(text || '');
}

if (typeof module !== 'undefined') {
  module.exports = { parseTrackId, isShortLink };
}

/* ---------- Ab hier nur im Browser ---------- */
if (typeof document !== 'undefined') {

const $ = (id) => document.getElementById(id);
const store = {
  get(k, fallback = null) {
    try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

const state = {
  trackId: null,
  track: null,        // Metadaten (nur fürs Auflösen)
  playing: false,
  deviceId: null,
  deviceName: null,
  scanning: false,
  stream: null,
  wakeLock: null,
};

const opts = Object.assign(
  { randomStart: false, repeat: true, confirmReveal: true },
  store.get(LS.opts, {})
);

function redirectUri() {
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

/* ---------- UI-Helfer ---------- */
function show(screenId) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== screenId;
}
let toastTimer;
function toast(msg, ms = 3500) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}
function setStatus(text) { $('status').textContent = text; }
function setStage(mode) { $('stage').className = 'stage ' + mode; }

/* ---------- PKCE-Login ---------- */
function randomString(len) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const arr = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}
async function sha256b64url(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function login() {
  const clientId = store.get(LS.clientId);
  const verifier = randomString(64);
  store.set(LS.verifier, verifier);
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: await sha256b64url(verifier),
  });
  location.href = 'https://accounts.spotify.com/authorize?' + params;
}

async function tokenRequest(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || 'Token-Fehler ' + res.status);
  const old = store.get(LS.token, {});
  const tok = {
    access: data.access_token,
    refresh: data.refresh_token || old.refresh,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  store.set(LS.token, tok);
  return tok;
}

async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return;
  history.replaceState(null, '', redirectUri());
  if (p.has('error')) {
    toast('Spotify-Anmeldung abgebrochen: ' + p.get('error'));
    return;
  }
  try {
    await tokenRequest({
      grant_type: 'authorization_code',
      code: p.get('code'),
      redirect_uri: redirectUri(),
      client_id: store.get(LS.clientId),
      code_verifier: store.get(LS.verifier),
    });
    store.del(LS.verifier);
  } catch (e) {
    toast('Anmeldung fehlgeschlagen: ' + e.message, 6000);
  }
}

async function accessToken() {
  let tok = store.get(LS.token);
  if (!tok) throw new Error('NOT_LOGGED_IN');
  if (Date.now() > tok.expiresAt) {
    tok = await tokenRequest({
      grant_type: 'refresh_token',
      refresh_token: tok.refresh,
      client_id: store.get(LS.clientId),
    });
  }
  return tok.access;
}

/* ---------- Spotify-API ---------- */
class ApiError extends Error {
  constructor(status, message, reason) { super(message); this.status = status; this.reason = reason; }
}

async function api(method, path, body, retried = false) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + (await accessToken()),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && !retried) {
    const tok = store.get(LS.token, {});
    tok.expiresAt = 0; store.set(LS.token, tok);
    return api(method, path, body, true);
  }
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const err = (data && data.error) || {};
    throw new ApiError(res.status, err.message || 'HTTP ' + res.status, err.reason);
  }
  return data;
}

async function pickDevice() {
  const { devices = [] } = (await api('GET', '/me/player/devices')) || {};
  const usable = devices.filter((d) => !d.is_restricted);
  const dev =
    usable.find((d) => d.id === state.deviceId) ||
    usable.find((d) => d.is_active) ||
    usable.find((d) => d.type === 'Smartphone') ||
    usable[0];
  if (!dev) return null;
  state.deviceId = dev.id;
  state.deviceName = dev.name;
  $('device-name').textContent = dev.name;
  return dev;
}

async function getTrack(id) {
  if (state.track && state.track.id === id) return state.track;
  state.track = await api('GET', '/tracks/' + id);
  return state.track;
}

async function playTrack(id) {
  state.trackId = id;
  state.track = null;
  $('reveal').hidden = true;
  $('btn-reveal').disabled = true;
  $('btn-toggle').disabled = true;
  setStage('idle');
  setStatus('Verbinde mit Spotify …');

  try {
    const dev = await pickDevice();
    if (!dev) {
      setStatus('Kein Spotify-Gerät gefunden.');
      toast('Öffne kurz die Spotify-App (z. B. über ⚙︎), dann scanne nochmal.', 6000);
      return;
    }

    let position = 0;
    if (opts.randomStart) {
      const t = await getTrack(id);
      const max = Math.max(0, t.duration_ms - 45000);
      const min = Math.min(15000, max);
      position = Math.floor(min + Math.random() * (max - min));
    }

    const body = { uris: ['spotify:track:' + id], position_ms: position };
    try {
      await api('PUT', '/me/player/play?device_id=' + dev.id, body);
    } catch (e) {
      // Schlafendes Gerät: erst aufwecken (Wiedergabe übertragen), dann nochmal
      if (e.status === 404 || e.reason === 'NO_ACTIVE_DEVICE') {
        await api('PUT', '/me/player', { device_ids: [dev.id], play: false });
        await new Promise((r) => setTimeout(r, 700));
        await api('PUT', '/me/player/play?device_id=' + dev.id, body);
      } else {
        throw e;
      }
    }

    api('PUT', `/me/player/repeat?state=${opts.repeat ? 'track' : 'off'}&device_id=${dev.id}`).catch(() => {});

    state.playing = true;
    setStage('playing');
    setStatus('Welches Lied ist das? 🤔');
    $('btn-toggle').textContent = '⏸ Pause';
    $('btn-toggle').disabled = false;
    $('btn-reveal').disabled = false;
    requestWakeLock();
  } catch (e) {
    handleError(e);
  }
}

async function togglePlay() {
  if (!state.deviceId) return;
  try {
    if (state.playing) {
      await api('PUT', '/me/player/pause?device_id=' + state.deviceId);
      state.playing = false;
      setStage('paused');
      $('btn-toggle').textContent = '▶︎ Weiter';
    } else {
      await api('PUT', '/me/player/play?device_id=' + state.deviceId);
      state.playing = true;
      setStage('playing');
      $('btn-toggle').textContent = '⏸ Pause';
    }
  } catch (e) {
    handleError(e);
  }
}

async function reveal() {
  if (!state.trackId) return;
  if (opts.confirmReveal && !confirm('Lied wirklich auflösen?')) return;
  try {
    const t = await getTrack(state.trackId);
    const imgs = (t.album && t.album.images) || [];
    const img = imgs[1] || imgs[0];
    $('reveal-cover').src = img ? img.url : '';
    $('reveal-cover').style.visibility = img ? 'visible' : 'hidden';
    $('reveal-year').textContent = ((t.album && t.album.release_date) || '').slice(0, 4);
    $('reveal-title').textContent = t.name;
    $('reveal-artist').textContent = (t.artists || []).map((a) => a.name).join(', ');
    $('reveal').hidden = false;
    $('btn-reveal').disabled = true;
  } catch (e) {
    handleError(e);
  }
}

function handleError(e) {
  console.error(e);
  setStage('idle');
  if (e.message === 'NOT_LOGGED_IN') { show('screen-login'); return; }
  if (e.status === 403 || e.reason === 'PREMIUM_REQUIRED') {
    setStatus('Spotify hat die Wiedergabe abgelehnt.');
    toast('Zum Steuern der Wiedergabe braucht dein Spotify-Konto Premium. (' + e.message + ')', 7000);
  } else if (e.status === 404 || e.reason === 'NO_ACTIVE_DEVICE') {
    setStatus('Spotify-App schläft gerade.');
    toast('Öffne kurz die Spotify-App, komm zurück und scanne nochmal.', 6000);
  } else if (e.status === 429) {
    setStatus('Zu viele Anfragen – kurz warten.');
  } else {
    setStatus('Fehler: ' + e.message);
  }
}

/* ---------- Wake Lock: Bildschirm bleibt an ---------- */
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && !state.wakeLock) {
      state.wakeLock = await navigator.wakeLock.request('screen');
      state.wakeLock.addEventListener('release', () => (state.wakeLock = null));
    }
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.trackId) requestWakeLock();
});

/* ---------- QR-Scanner ---------- */
let lastWarn = 0;
async function startScan() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Kamera nicht verfügbar. Die App muss über https:// geöffnet werden.');
    return;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    toast('Kein Kamerazugriff: ' + (e.name === 'NotAllowedError' ? 'bitte in den Einstellungen erlauben.' : e.message), 6000);
    return;
  }
  const video = $('video');
  video.srcObject = state.stream;
  $('scanner').hidden = false;
  state.scanning = true;
  await video.play().catch(() => {});
  requestAnimationFrame(scanFrame);
}

function stopScan() {
  state.scanning = false;
  $('scanner').hidden = true;
  if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  state.stream = null;
  $('video').srcObject = null;
}

function scanFrame() {
  if (!state.scanning) return;
  const video = $('video');
  if (video.readyState >= 2 && video.videoWidth) {
    const canvas = $('canvas');
    const scale = Math.min(1, 640 / video.videoWidth);
    const w = (canvas.width = Math.round(video.videoWidth * scale));
    const h = (canvas.height = Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const code = jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (code && code.data) {
      const id = parseTrackId(code.data);
      if (id) {
        if (navigator.vibrate) navigator.vibrate(60);
        stopScan();
        playTrack(id);
        return;
      }
      if (Date.now() - lastWarn > 2500) {
        lastWarn = Date.now();
        toast(isShortLink(code.data)
          ? 'Kurzlinks (spotify.link) gehen nicht – bitte den vollständigen open.spotify.com-Link verwenden.'
          : 'Das ist kein Spotify-Lied-Code.');
      }
    }
  }
  requestAnimationFrame(scanFrame);
}

/* ---------- Einstellungen ---------- */
function bindOption(elId, key) {
  const el = $(elId);
  el.checked = !!opts[key];
  el.addEventListener('change', () => { opts[key] = el.checked; store.set(LS.opts, opts); });
}

/* ---------- Start ---------- */
async function init() {
  $('redirect-uri').textContent = redirectUri();
  $('redirect-uri').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(redirectUri()); toast('Kopiert ✓'); } catch {}
  });
  $('client-id').value = store.get(LS.clientId, '');

  $('btn-save-client').addEventListener('click', () => {
    const v = $('client-id').value.trim();
    if (!/^[0-9a-f]{32}$/i.test(v)) { toast('Die Client ID hat 32 Zeichen (0–9, a–f).'); return; }
    store.set(LS.clientId, v);
    show('screen-login');
  });
  $('btn-login').addEventListener('click', login);
  $('btn-reset-client').addEventListener('click', () => show('screen-setup'));
  $('btn-scan').addEventListener('click', startScan);
  $('btn-cancel-scan').addEventListener('click', stopScan);
  $('btn-toggle').addEventListener('click', togglePlay);
  $('btn-reveal').addEventListener('click', reveal);
  $('btn-settings').addEventListener('click', () => ($('settings').hidden = false));
  $('btn-close-settings').addEventListener('click', () => ($('settings').hidden = true));
  $('settings').addEventListener('click', (e) => { if (e.target.id === 'settings') $('settings').hidden = true; });
  $('btn-open-spotify').addEventListener('click', () => (location.href = 'spotify:'));
  $('btn-logout').addEventListener('click', () => {
    store.del(LS.token);
    $('settings').hidden = true;
    show('screen-login');
  });
  bindOption('opt-random-start', 'randomStart');
  bindOption('opt-repeat', 'repeat');
  bindOption('opt-confirm-reveal', 'confirmReveal');

  if (!store.get(LS.clientId)) { show('screen-setup'); return; }
  await handleRedirect();
  show(store.get(LS.token) ? 'screen-game' : 'screen-login');
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();

// Zum Testen ohne Kamera, z. B. in der Browser-Konsole: ohrwurm.play('https://open.spotify.com/track/…')
window.ohrwurm = { play: (link) => { const id = parseTrackId(link); if (id) playTrack(id); } };

} // Ende Browser-Teil
