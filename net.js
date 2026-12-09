// MEGA GROUP SELISIH — akses BO + Google Sheet lewat ekstensi Jembatan (login profile Chrome / cookie tempel).
(function (G) {
'use strict';
const M = G.MGS;
const EXT_ID = 'peeeaaklklponchbbgdkeapgcdaabaek';
const VERSI_EXT_MIN = '1.2.0';   // v1.2.0: izin Credit Logs BO UG (/agent_credit_logs/<ID agent>) · v1.1.0: halaman BO UG (/transaction_summary, /transaction)
const VERSI_EXT_BARU = '1.2.0';
const html = t => new DOMParser().parseFromString(t, 'text/html');

// v1.3.6: pesan putus di tengah (BO lambat / service worker ekstensi di-restart Chrome) -> coba ulang 2x (semua perintah cuma baca)
async function kirim(pesan){
  for(let i = 0; ; i++){
    try{ return await kirim1(pesan); }
    catch(e){ if(!e.putus || i >= 2) throw e; await new Promise(r => setTimeout(r, 2000)); }
  }
}
function kirim1(pesan){
  return new Promise((res, rej) => {
    const rt = G.chrome && G.chrome.runtime;
    if(!rt || !rt.sendMessage) return rej(Object.assign(new Error('ekstensi Jembatan belum terpasang (atau bukan Chrome)'), {noExt:true}));
    try{
      rt.sendMessage(EXT_ID, pesan, b => {
        const le = rt.lastError;
        if(le){
          const msg = String(le.message || '');
          if(/maximum allowed size/i.test(msg)) return rej(new Error('data BO kegedean buat dikirim ekstensi (> 64 MB)'));
          if(/message channel closed/i.test(msg)) return rej(Object.assign(new Error('koneksi ke ekstensi putus 3x (BO lagi lambat banget) — coba lagi sebentar lagi'), {putus:true}));
          return rej(Object.assign(new Error('ekstensi Jembatan belum terpasang / mati di profile ini' + (msg ? ' (' + msg + ')' : '')), {noExt:true}));
        }
        if(!b) return rej(new Error('ekstensi nggak jawab'));
        if(!b.ok) return rej(new Error(b.err || 'ekstensi error'));
        res(b.data);
      });
    }catch(e){ rej(Object.assign(new Error('ekstensi Jembatan belum terpasang'), {noExt:true})); }
  });
}
const lebihBaru = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for(let i = 0; i < 3; i++) if((x[i]||0) !== (y[i]||0)) return (x[i]||0) > (y[i]||0); return false; };

function Bo(web){
  let tokP = null;
  async function f(path, method, body){
    const r = await kirim({op:'bo', web:web.id, path, method:method || 'GET', body});
    if(/\/(login|signin)\b/i.test(r.url || '')) throw new Error(web.mode === 'cookie' ? 'cookie BO habis / salah — tempel ulang' : 'belum login BO di profile Chrome ini (' + web.bo + ')');
    if(r.status === 404) throw Object.assign(new Error('BO HTTP 404 (' + path + ')'), {s404:true});
    if(r.status < 200 || r.status >= 300) throw new Error((r.status === 419 ? 'sesi BO habis (419)' : 'BO HTTP ' + r.status) + ' (' + path + ')');
    return r.text;
  }
  const tokDari = d => ((d.querySelector('meta[name="csrf-token"]') || {}).content) || ((d.querySelector('input[name="_token"]') || {}).value) || '';
  // v1.5.0: BO GIGA (/transactions/…) atau BO UG (/transaction_summary, /transaction). Dicoba GIGA dulu, nggak ada -> UG.
  const P_GIGA = {nama:'GIGA', sum:'/transactions/transaction', sumAjax:'/transactions/transaction_ajax', nr:'/transactions/transaction_new_record', nrAjax:'/transactions/transaction_new_record_ajax'};
  const P_UG = {nama:'UG', sum:'/transaction_summary', sumAjax:'/transaction_summary_ajax', nr:'/transaction', nrAjax:'/transaction_ajax'};
  const adaForm = t => /id=["']searchForm["']/.test(t);
  let pathP = null;
  function jenis(){
    if(!pathP){
      pathP = (async () => {
        let e0 = null;
        try{ if(adaForm(await f(P_GIGA.sum))) return P_GIGA; }
        catch(e){ if(!e.s404 && !/BO HTTP|path BO/.test(e.message)) throw e; e0 = e; }
        try{ if(adaForm(await f(P_UG.sum))) return P_UG; }
        catch(e){
          if(/path BO nggak diizinkan/.test(e.message)) throw new Error('BO UG butuh Jembatan v' + VERSI_EXT_MIN + ' — download ulang folder ext lalu klik ⟳ di chrome://extensions');
          throw e0 && !e0.s404 ? e0 : e;
        }
        throw new Error('halaman Transaction Summary nggak ketemu (bukan BO GIGA / UG, atau sesi BO habis)');
      })();
      pathP.catch(() => { pathP = null; });
    }
    return pathP;
  }
  const formSum = async () => html(await f((await jenis()).sum));
  function token(){
    if(!tokP){ tokP = formSum().then(d => { const k = tokDari(d); if(!k) throw new Error('token BO nggak ketemu (sesi habis?)'); return k; }); tokP.catch(() => { tokP = null; }); }
    return tokP;
  }
  async function summary(tgl, dari){
    const d0 = await formSum();
    const fm = [...d0.forms].find(x => /transaction(_summary)?_ajax/.test(x.getAttribute('action')||'')) || d0.getElementById('searchForm');
    if(!fm) throw new Error('form Transaction Summary nggak ketemu (sesi BO habis?)');
    const tok = tokDari(d0), body = new URLSearchParams();
    [...fm.elements].forEach(el => {
      if(!el.name || el.disabled) return;
      const t = (el.type||'').toLowerCase(); if(/^(submit|button|file)$/.test(t)) return;
      if((t === 'checkbox' || t === 'radio') && !el.checked) return;
      let v = el.tagName === 'SELECT' ? (([...el.options].find(o => o.selected) || el.options[0] || {}).value || '') : (el.value || '');
      if(el.name === '_token') v = tok || v;
      else if(el.name === 'daterange') v = (dari || tgl) + ' 00:00:00 - ' + tgl + ' 23:59:59';
      else if(el.name === 'status'){ const o = [...el.options].find(o => /^confirm/i.test(o.text.trim())); if(o) v = o.value; }
      if(!body.has(el.name)) body.append(el.name, v);   // form punya _token dobel
    });
    return M.parseSummary(html(await f((await jenis()).sumAjax, 'POST', body.toString())));
  }
  // v1.3.2: ditarik per hari (tgl & besoknya terpisah) — 2 hari sekaligus bisa > 64 MB, batas pesan Chrome ke ekstensi.
  // BO urut terbaru dulu, jadi besok ditaruh di depan.
  // v1.5.1 (WDM v2.77.1): BO UG nolak POST /agent_credit_logs (500 Method Not Allowed) -> halamannya POST ke
  // /agent_credit_logs/<ID agent>. ID dibaca dari halaman GET /agent_credit_logs (sekali). BO GIGA tetap /agent_credit_logs.
  let clPathP = null;
  function clPath(){
    if(!clPathP){
      clPathP = f('/agent_credit_logs').then(t => { const m = t.match(/agent_credit_logs\/(\d+)/); return m ? '/agent_credit_logs/' + m[1] : '/agent_credit_logs'; });
      clPathP.catch(() => { clPathP = null; });
    }
    return clPathP;
  }
  async function creditLog(tgl){
    const [tok, path] = await Promise.all([token(), clPath()]), besok = M.stGeser(tgl, 1);
    const hari = z => f(path, 'POST', new URLSearchParams({_token:tok, date:z, date_end:z}).toString());
    let tB, tH;
    try{ [tB, tH] = await Promise.all([besok <= M.stHariWIB(0) ? hari(besok) : Promise.resolve(''), hari(tgl)]); }
    catch(e){ if(/path BO nggak diizinkan/.test(e.message)) throw new Error('Credit Logs BO UG butuh Jembatan v' + VERSI_EXT_MIN + ' — download ulang folder ext lalu klik ⟳ di chrome://extensions'); throw e; }
    return M.parseCreditLog(tB + tH, tgl);
  }
  // Transaction New Record (status Confirm) tgl itu · pilihFm(options) -> option fund method · reRecord = recordType
  async function nr(tgl, pilihFm, reRecord, namaFm){
    const P = await jenis(), d0 = html(await f(P.nr)), fm = d0.getElementById('searchForm');
    if(!fm) throw new Error('form Transaction New Record nggak ketemu');
    const tok = tokDari(d0);
    const sel = n => fm.querySelector(`[name="${n}"]`);
    const opt = (n, re) => ([...((sel(n)||{}).options||[])].find(o => re.test(o.text.trim())) || {}).value;
    const fmOpt = pilihFm([...((sel('fund_methods[]')||{}).options||[])]);
    if(!fmOpt) throw new Error('fund method ' + namaFm + ' nggak ada di Transaction New Record');
    const body = new URLSearchParams();
    [...fm.elements].forEach(el => {
      if(!el.name || el.disabled || el.multiple) return;
      const t = (el.type||'').toLowerCase(); if(/^(submit|button|file|checkbox|radio)$/.test(t)) return;
      let v = el.tagName === 'SELECT' ? (([...el.options].find(o => o.selected) || el.options[0] || {}).value || '') : (el.value || '');
      if(el.name === '_token') v = tok || v;
      else if(el.name === 'daterange') v = tgl + ' 00:00:00 - ' + tgl + ' 23:59:59';
      else if(el.name === 'recordType') v = opt('recordType', reRecord) || v;
      else if(el.name === 'status') v = opt('status', /^confirm/i) || v;
      else if(el.name === 'form_option') v = 'Search';
      body.append(el.name, v);
    });
    body.append('fund_methods[]', fmOpt.value); body.append('promo_data', '');
    return html(await f(P.nrAjax, 'POST', body.toString()));
  }
  async function detail(tgl, label){
    return M.parseDetail(await nr(tgl, o => M.bkOpsiFm(o, label), /credit/i, label));
  }
  // WD Confirm semua fund method / Manual Adjustment tgl itu
  const wdList = tgl => nr(tgl, o => o.find(x => x.value === 'all' || /^all$/i.test(x.text.trim())), /debit/i, 'ALL').then(M.parseNR);
  const adjList = tgl => nr(tgl, o => o.find(x => /^all adjustment$/i.test(x.text.trim())), /^all$/i, 'ALL Adjustment').then(M.parseNR);
  async function wdAdjust(tgl){
    const [adj, wdD] = await Promise.all([adjList(tgl), wdList(tgl)]);
    let hasil = M.bkWdAdjust(adj, wdD, null);
    // refund WD yang di-confirm kemarin (lewat tengah malam)
    if(hasil.sisa.some(a => !/bronze|bonus|promo/i.test(a.notes))) hasil = M.bkWdAdjust(adj, wdD, await wdList(M.stGeser(tgl, -1)));
    hasil.wd = wdD || [];
    hasil.adj = (adj || []).filter(y => /adjust/i.test(y.fm) && (y.debit || y.credit));   // v1.3.3: buat cocokin UP / CUT buku
    return hasil;
  }
  // v1.4.0 (WDM v2.70 / v2.74): Transaction New Record · Confirm · Fund Method ALL, ditarik per jam (24 potong, 8 barengan), dibaca regex.
  // debit = true -> cuma Debit (WD), false -> semua jenis (Coin Log vs BO per TID)
  let formNRP = null;
  function formNR(){
    if(!formNRP){
      formNRP = jenis().then(P => f(P.nr).then(t => [P, t])).then(([P, t]) => {
        const d = html(t), fm = d.getElementById('searchForm');
        if(!fm) throw new Error('form Transaction New Record nggak ketemu');
        const opsi = n => [...((fm.querySelector(`[name="${n}"]`)||{}).options||[])];
        const debit = opsi('recordType').find(o => /debit/i.test(o.text)), confirm = opsi('status').find(o => /^confirm/i.test(o.text.trim()));
        const fmAll = opsi('fund_methods[]').find(o => /^all$/i.test(o.text.trim()) || o.value === 'all');
        if(!confirm) throw new Error('filter Confirm di BO nggak kebaca');
        const pairs = [];
        [...fm.elements].forEach(el => {
          if(!el.name || el.disabled || el.multiple) return;
          const ty = (el.type||'').toLowerCase(); if(/^(submit|button|file|checkbox|radio)$/.test(ty)) return;
          pairs.push([el.name, el.tagName === 'SELECT' ? (([...el.options].find(o => o.selected) || el.options[0] || {}).value || '') : (el.value || '')]);
        });
        return {pairs, tok:tokDari(d), debit:debit ? debit.value : '', confirm:confirm.value, fmAll:fmAll ? fmAll.value : 'all', ajax:P.nrAjax};
      });
      formNRP.catch(() => { formNRP = null; });
    }
    return formNRP;
  }
  async function nrJam(tgl, debit){
    const F = await formNR();
    if(debit && !F.debit) throw new Error('filter Debit di BO nggak kebaca');
    const [y, m, d] = tgl.split('-').map(Number), a0 = Date.UTC(y, m - 1, d) - 7 * 3600e3;
    const jam = []; for(let h = 0; h < 24; h++) if(a0 + h * 3600e3 <= Date.now()) jam.push(a0 + h * 3600e3);
    const out = []; let i = 0, gagal = '';
    const kerja = async () => {
      while(i < jam.length && !gagal){
        const a = jam[i++], body = new URLSearchParams();
        F.pairs.forEach(([k, v]) => {
          if(k === '_token') v = F.tok || v;
          else if(k === 'daterange') v = M.slWIB(a) + ' - ' + M.slWIB(a + 3600e3 - 1000);
          else if(k === 'recordType' && debit) v = F.debit;
          else if(k === 'status') v = F.confirm;
          else if(k === 'form_option') v = 'Search';
          body.append(k, v);
        });
        body.append('fund_methods[]', F.fmAll); body.append('promo_data', '');
        try{ out.push(...M.parseNRJam(await f(F.ajax, 'POST', body.toString()))); }
        catch(e){ gagal = gagal || e.message; }
      }
    };
    await Promise.all(Array.from({length:Math.min(8, jam.length)}, kerja));
    if(gagal) throw new Error(gagal);
    return out;
  }
  // WD Confirm per ID (Debit) -> [{tid, user, amt, fm, trxT, conf, jam, pg}]
  async function wdBO(tgl){
    const lihat = new Set();
    return (await nrJam(tgl, true)).filter(x => x.user && x.debit).map(x => ({tid:x.tid, user:x.user, amt:x.debit, fm:x.fm, trxT:x.trxT, conf:x.conf, jam:x.conf, pg:x.pg}))
      .filter(x => { const k = x.tid ? x.tid : x.user + '|' + x.amt + '|' + x.jam; if(lihat.has(k)) return false; lihat.add(k); return true; });   // baris dobel di batas jam
  }
  // semua jenis (Coin Log vs BO per TID) -> [{tid, user, debit, credit, fm, conf}]
  async function nrSemua(tgl){
    const lihat = new Set();
    return (await nrJam(tgl, false)).filter(x => x.tid && (x.debit || x.credit)).map(x => ({tid:x.tid, user:x.user, debit:x.debit, credit:x.credit, fm:x.fm, conf:x.conf}))
      .filter(x => { const k = x.tid.toLowerCase(); if(lihat.has(k)) return false; lihat.add(k); return true; });
  }
  async function tes(){ const d = await formSum(); if(!tokDari(d)) throw new Error('halaman BO kebuka tapi nggak ada token — sesi habis?'); return (d.title || '').trim() + ' · BO ' + (await jenis()).nama; }
  // v1.6.0: raw = request BO apa aja yang diizinkan Jembatan (dipakai 📒 Buku vs BO), jenis = BO GIGA / UG
  return {summary, creditLog, detail, wdAdjust, wdBO, nrSemua, tes, raw:f, jenis};
}

// ---------- Google Sheet ----------
async function bukuGoogle(sid){
  const r = await kirim({op:'gsheet', sid});
  if(/accounts\.google\.com|ServiceLogin/i.test(r.url || '')) throw new Error('belum login Google di profile Chrome ini (atau pakai Akun robot / File .xlsx)');
  if(r.status === 429) throw new Error('Google lagi nolak (terlalu banyak permintaan) — tunggu 1 menit lalu coba lagi');
  if(r.status === 401 || r.status === 403 || r.status === 404) throw new Error('akun Google di profile ini nggak punya akses ke buku (HTTP ' + r.status + ')');
  if(r.status < 200 || r.status >= 300) throw new Error('Google Sheet HTTP ' + r.status);
  if(!r.b64) throw new Error('Google minta login — akun Google di profile ini nggak punya akses ke buku');
  const bin = atob(r.b64), u8 = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return M.bkWorkbook(u8.buffer);
}
let saTok = null;
async function gapi(url){
  if(!saTok || saTok.exp < Date.now() + 60e3) saTok = await kirim({op:'saToken'});
  const r = await kirim({op:'gapi', url, token:saTok.token});
  let j = null; try{ j = JSON.parse(r.text); }catch(e){}
  if(r.status < 200 || r.status >= 300) throw new Error((j && j.error && (j.error.message || j.error)) || ('HTTP ' + r.status));
  return j;
}
async function bukuRobot(sid){
  const api = 'https://sheets.googleapis.com/v4/spreadsheets/' + sid, q = n => "'" + n.replace(/'/g, "''") + "'";
  let meta;
  try{ meta = await gapi(api + '?fields=' + encodeURIComponent('sheets(properties.title,protectedRanges.range)')); }
  catch(e){ throw new Error(/permission|404|not found/i.test(e.message) ? 'buku belum di-share ke ' + ((saTok && saTok.email) || 'email robot') + ' (Bagikan → Viewer)' : e.message); }
  const judul = (meta.sheets || []).map(x => x.properties.title), cari = n => judul.find(t => t.trim().toUpperCase() === n);
  const coin = cari('COIN HISTORY'); if(!coin) throw new Error('tab COIN HISTORY nggak ada di buku');
  const fx = await gapi(api + '/values/' + encodeURIComponent(q(coin) + '!A1:A3') + '?valueRenderOption=FORMULA');
  const kolA = (fx.values || []).map(r => String(r[0] || '').replace(/^=/, ''));
  const rumus = {'COIN HISTORY':{A1:kolA[0] || '', A3:kolA[2] || ''}}, note = {'COIN HISTORY':{}};
  try{
    const nt = await gapi(api + '?ranges=' + encodeURIComponent(q(coin) + '!A1:Z1') + '&fields=' + encodeURIComponent('sheets.data.rowData.values.note'));
    (((((nt.sheets || [])[0] || {}).data || [])[0] || {}).rowData || []).forEach((rw, i) => (rw.values || []).forEach((v, c) => {
      if(v && v.note){ let col = '', n = c + 1; while(n){ col = String.fromCharCode(65 + (n - 1) % 26) + col; n = Math.floor((n - 1) / 26); } note['COIN HISTORY'][col + (i + 1)] = v.note; }
    }));
  }catch(e){}
  // v1.2.0: semua tab, kecuali yang di-lock satu sheet penuh (COIN HISTORY tetap dibaca)
  const lock = (meta.sheets || []).filter(s => (s.protectedRanges || []).some(p => p.range && ['startRowIndex','endRowIndex','startColumnIndex','endColumnIndex'].every(k => p.range[k] == null)))
    .map(s => s.properties.title.trim().toUpperCase()).filter(n => n !== 'COIN HISTORY');
  const tab = judul.filter(t => { const n = t.trim().toUpperCase(); return n === 'COIN HISTORY' || (!lock.includes(n) && !/^(LOGIN|AKUN|NOMOR)/.test(n)); });
  const v = await gapi(api + '/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&' + tab.map(n => 'ranges=' + encodeURIComponent(q(n))).join('&'));
  const tabs = {};
  (v.valueRanges || []).forEach((x, i) => { tabs[tab[i].trim().toUpperCase()] = (x.values || []).map(r => r.map(c => c == null ? '' : c)); });
  return {tabs, rumus, note, lock};
}

G.NET = {EXT_ID, VERSI_EXT_MIN, VERSI_EXT_BARU, kirim, lebihBaru, Bo, bukuGoogle, bukuRobot};
})(globalThis);
