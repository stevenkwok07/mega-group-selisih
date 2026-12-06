// MEGA GROUP SELISIH — Jembatan (dipasang sekali, jarang berubah).
// Web (GitHub Pages) kirim pesan ke sini -> ekstensi ngambil data BO / Google pakai login profile Chrome ini,
// atau pakai cookie tempel (login di profile lain) lewat aturan declarativeNetRequest.
// Keamanan: cuma nerima pesan dari web yang terdaftar (externally_connectable + cek origin),
// cuma boleh ke domain BO yang udah disimpan + Google. Cookie / kunci robot disimpan di ekstensi (PC ini), bukan di web.
const VERSI = chrome.runtime.getManifest().version;
const WEB = 'https://stevenkwok07.github.io/mega-group-selisih/';
const ASAL_OK = /^(https:\/\/stevenkwok07\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const RULE0 = 7000;

chrome.action.onClicked.addListener(async () => {
  const [ada] = await chrome.tabs.query({ url: WEB + '*' });
  if (ada) { await chrome.tabs.update(ada.id, { active: true }); await chrome.windows.update(ada.windowId, { focused: true }); }
  else await chrome.tabs.create({ url: WEB });
});

// ---------- penyimpanan ----------
// cfg = { webs:[{id, nama, bo (origin), buku (link), sumber:'google'|'robot'|'file', mode:'profile'|'cookie', cookie}], aktif, sa:{client_email, private_key, token_uri} }
const ambilCfg = async () => (await chrome.storage.local.get('cfg')).cfg || { webs: [], aktif: '', sa: null };
const host = o => { try { return new URL(o).hostname; } catch (e) { return ''; } };

async function pasangAturan(cfg) {
  const lama = (await chrome.declarativeNetRequest.getSessionRules()).map(r => r.id).filter(id => id >= RULE0 && id < RULE0 + 500);
  const add = [];
  (cfg.webs || []).forEach((w, i) => {
    if (w.mode !== 'cookie' || !w.cookie || !host(w.bo)) return;
    add.push({ id: RULE0 + i, priority: 1,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: 'cookie', operation: 'set', value: w.cookie }] },
      // TAB_ID_NONE = request dari ekstensi ini sendiri (bukan dari tab BO) -> login BO di tab biasa nggak kesentuh
      condition: { requestDomains: [host(w.bo)], tabIds: [chrome.tabs.TAB_ID_NONE], resourceTypes: ['xmlhttprequest', 'other'] } });
  });
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: lama, addRules: add });
}
let aturanSiap = null;
const siapkanAturan = () => aturanSiap || (aturanSiap = ambilCfg().then(pasangAturan).catch(e => { aturanSiap = null; throw e; }));

// cfg buat web: cookie & private key nggak pernah dikirim balik (cuma tanda ada / nggak)
const cfgBuatWeb = c => ({ webs: (c.webs || []).map(w => Object.assign({}, w, { cookie: '', adaCookie: !!w.cookie })), aktif: c.aktif || '',
  sa: c.sa ? { client_email: c.sa.client_email } : null });

const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

async function proses(m) {
  switch (m.op) {
    case 'ping': return { versi: VERSI };
    case 'cfg': return cfgBuatWeb(await ambilCfg());
    case 'simpanCfg': {
      const lama = await ambilCfg(), baru = m.cfg || {};
      const webs = (baru.webs || []).map(w => {
        const asal = (lama.webs || []).find(x => x.id === w.id) || {};
        let bo = ''; try { const u = new URL(String(w.bo || '').trim()); if (/^https?:$/.test(u.protocol)) bo = u.origin; } catch (e) { /* */ }
        // cookie: kosong dari web = pakai yang lama, kecuali hapusCookie
        const cookie = w.hapusCookie ? '' : (w.cookie ? String(w.cookie) : (asal.cookie || ''));
        return { id: String(w.id), nama: String(w.nama || '').slice(0, 40), bo, buku: String(w.buku || '').trim(), sumber: w.sumber || 'google', mode: w.mode === 'cookie' ? 'cookie' : 'profile', cookie };
      });
      let sa = lama.sa;
      if (baru.saHapus) sa = null;
      else if (baru.saBaru && baru.saBaru.client_email && /BEGIN PRIVATE KEY/.test(baru.saBaru.private_key || '')) sa = { client_email: baru.saBaru.client_email, private_key: baru.saBaru.private_key, token_uri: baru.saBaru.token_uri || '' };
      const cfg = { webs, aktif: String(baru.aktif || ''), sa };
      await chrome.storage.local.set({ cfg });
      aturanSiap = null; await siapkanAturan();
      return cfgBuatWeb(cfg);
    }
    case 'bo': {
      // request ke BO punya web id -> {status, url, text}
      await siapkanAturan();
      const cfg = await ambilCfg(), w = (cfg.webs || []).find(x => x.id === m.web);
      if (!w || !w.bo) throw new Error('web belum disimpan / link BO kosong');
      // cuma halaman yang dipakai Cek Buku (baca data) — jembatan nggak bisa dipakai buat confirm / ubah apa pun di BO
      // v1.2.0: + /agent_credit_logs/<ID agent> (Credit Logs BO UG)
      // v1.1.0: + BO UG (/transaction_summary(_ajax), /transaction(_ajax) = Transaction New Record)
      if (!/^\/(transactions\/transaction(_ajax|_new_record|_new_record_ajax)?|transaction(_summary)?(_ajax)?|agent_credit_logs(\/\d+)?)$/.test(m.path || '')) throw new Error('path BO nggak diizinkan: ' + m.path);
      if (w.mode === 'cookie' && !w.cookie) throw new Error('login BO = cookie tempel, tapi cookie belum ditempel');
      const res = await fetch(w.bo + m.path, { method: m.method || 'GET', credentials: w.mode === 'cookie' ? 'omit' : 'include', cache: 'no-store',
        headers: m.method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' } : {},
        body: m.method === 'POST' ? String(m.body || '') : undefined });
      return { status: res.status, url: res.url, text: await res.text() };
    }
    case 'gsheet': {
      // export .xlsx pakai login Google profile ini
      if (!/^[A-Za-z0-9_-]{20,}$/.test(m.sid || '')) throw new Error('ID Google Sheet nggak valid');
      const res = await fetch('https://docs.google.com/spreadsheets/d/' + m.sid + '/export?format=xlsx', { credentials: 'include', cache: 'no-store' });
      const ctype = res.headers.get('content-type') || '';
      return { status: res.status, url: res.url, ctype, b64: res.ok && !/text\/html/i.test(ctype) ? b64(await res.arrayBuffer()) : '' };
    }
    case 'saToken': {
      // akun robot: tanda tangan JWT pakai kunci yang disimpan di ekstensi -> access token (readonly)
      const cfg = await ambilCfg(), sa = cfg.sa;
      if (!sa) throw new Error('kunci akun robot belum disimpan');
      const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
      const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
      const key = await crypto.subtle.importKey('pkcs8', der.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
      const u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const now = Math.floor(Date.now() / 1000), aud = sa.token_uri || 'https://oauth2.googleapis.com/token';
      const isi = u(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud, iat: now, exp: now + 3600 }));
      const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(isi)));
      const jwt = isi + '.' + btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const res = await fetch(aud, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, credentials: 'omit',
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }).toString() });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j || !j.access_token) throw new Error('akun robot ditolak Google: ' + ((j && (j.error_description || j.error)) || 'HTTP ' + res.status));
      return { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: sa.client_email };
    }
    case 'gapi': {
      // Sheets API (readonly) pakai token akun robot
      if (!/^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\//.test(m.url || '')) throw new Error('alamat Google API nggak valid');
      const res = await fetch(m.url, { credentials: 'omit', cache: 'no-store', headers: { Authorization: 'Bearer ' + m.token } });
      return { status: res.status, text: await res.text() };
    }
  }
  throw new Error('perintah nggak dikenal');
}

chrome.runtime.onMessageExternal.addListener((m, sender, balas) => {
  if (!ASAL_OK.test(sender.origin || '')) { balas({ ok: false, err: 'web ini nggak diizinkan' }); return false; }
  // v1.0.1: Chrome matiin service worker kalau 30 dtk nggak ada panggilan API ekstensi — BO lambat bikin pesan putus.
  // Selama nunggu, panggil API ringan tiap 20 dtk biar tetap hidup.
  const hidup = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20e3);
  proses(m || {}).then(data => balas({ ok: true, data }), e => balas({ ok: false, err: String(e && e.message || e) })).finally(() => clearInterval(hidup));
  return true;
});
chrome.runtime.onStartup.addListener(() => { siapkanAturan().catch(() => {}); });
chrome.runtime.onInstalled.addListener(() => { siapkanAturan().catch(() => {}); });
