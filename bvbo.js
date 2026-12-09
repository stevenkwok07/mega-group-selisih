// MEGA GROUP SELISIH — 📒 BUKU vs BO · 🪙 Coin Log per TID
// Port dari cs-helper/coin-log-vs-bo.user.js v0.2.12 (= WD Auto Manager v2.89.0 menu Selisih → 📒 Buku vs BO).
// BO lewat ekstensi Jembatan (NET.Bo), buku ikut Pengaturan web (Google / akun robot / file .xlsx).
(function (G) {
'use strict';
G.BVBO = { pasang(HOST){


// ---------- util ----------
const $ = (s, el = document) => el.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const angka = s => { const n = parseFloat(String(s).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
const rp = v => { const neg = v < 0; v = Math.abs(Math.round(v * 100)); const r = Math.floor(v / 100), k = v % 100;
  return (neg ? '-' : '') + String(r).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (k ? ',' + String(k).padStart(2, '0') : ''); };
const sgn = v => (Math.round(v) > 0 ? '+' : '') + rp(v);
// MEGA GROUP SELISIH: semua request BO lewat ekstensi Jembatan (HOST.bo() = NET.Bo(web aktif))
let BO = null, TOK = '';
const csrf = () => TOK;
async function fetchBO(url, opt){
  opt = opt || {};
  const t = await BO.raw(String(url).replace(/^https?:\/\/[^/]+/, ''), opt.method || 'GET', opt.body);
  return {ok: true, status: 200, redirected: false, url: '', text: async () => t};
}
const geser = (tgl, n) => { const [y, m, d] = tgl.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const hariWIB = mundur => new Date(Date.now() + 7 * 3600e3 - mundur * 864e5).toISOString().slice(0, 10);
const awalJam = (tgl, h) => { const [y, m, d] = tgl.split('-').map(Number); return Date.UTC(y, m - 1, d, h) - 7 * 3600e3; };   // epoch ms jam h WIB
const fmtWIB = t => new Date(t + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
const jamGeser = (s, jam) => { const t = Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13) + jam, +s.slice(14, 16), +s.slice(17, 19));
  return new Date(t).toISOString().slice(0, 19).replace('T', ' '); };
// TID: huruf besar, buang buntut "-xxx" / spasi, angka tanpa nol depan
const kTid = s => { const t = String(s || '').trim().split('-', 1)[0].trim().split(/\s+/)[0].toUpperCase(); return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, '') : t; };
const TOL = 5;   // pembulatan sen
async function paralel(list, n, fn){
  let i = 0; const kerja = async () => { while(i < list.length){ const x = list[i++]; await fn(x); } };
  await Promise.all(Array.from({length: Math.min(n, list.length)}, kerja));
}
function cekRes(r){
  if(r.redirected && /login|signin/i.test(r.url)) throw new Error('sesi BO habis — login ulang');
  if(!r.ok) throw new Error('HTTP ' + r.status);
}
async function salin(t){
  try{ await navigator.clipboard.writeText(t); }
  catch(e){ const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
}

// ---------- 1. COIN LOG ----------
const clAwal = t => t + ' 01:00:00', clAkhir = t => geser(t, 1) + ' 00:59:59';
let clUrlCache = null;
async function clUrl(){
  if(clUrlCache) return clUrlCache;
  let u = '/agent_credit_logs';
  try{ const g = await fetchBO(u); if(g.ok){ const m = (await g.text()).match(/agent_credit_logs\/(\d+)/); if(m) u += '/' + m[1]; } }catch(e){}
  return (clUrlCache = u);
}
// UG (/agent_credit_logs/<ID>): 1 tanggal = D 12:00 – D+1 11:59 -> tarik D−1 s/d D. BO lain: D s/d D+1.
async function clRange(tgl){ return /\/agent_credit_logs\/\d+$/.test(await clUrl()) ? {date: geser(tgl, -1), date_end: tgl} : {date: tgl, date_end: geser(tgl, 1)}; }
// Jembatan: 1 pesan maks 64 MB -> ditarik per hari (UG: D−1 & D, BO lain: D & D+1), yang lebih baru ditaruh di depan
async function tarikCoinLog(tgl){
  const url = await clUrl(), ug = /\/agent_credit_logs\/\d+$/.test(url);
  const hari = (ug ? [tgl, geser(tgl, -1)] : [geser(tgl, 1), tgl]).filter(d => d <= hariWIB(0) || d === tgl);
  const teks = await Promise.all(hari.map(z => fetchBO(url, {method: 'POST', body: new URLSearchParams({_token: csrf(), date: z, date_end: z}).toString()}).then(r => r.text())));
  const a = clAwal(tgl), z = clAkhir(tgl), rows = [], lihat = new Set();
  for(const tx of teks){
  const doc = new DOMParser().parseFromString(tx, 'text/html');
  const tb = doc.querySelector('#credit-logs') || doc.querySelector('table');
  if(!tb) throw new Error('tabel Credit Logs nggak ketemu (sesi BO habis?)');
  for(const tr of tb.querySelectorAll('tbody tr')){
    const c = tr.cells; if(c.length < 8) continue;
    const t = c[1].textContent.trim();
    if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(t) || t < a || t > z) continue;
    const k = [t, c[2].textContent.trim(), c[4].textContent.trim(), c[5].textContent.trim(), c[6].textContent.trim()].join('|'); if(lihat.has(k)) continue; lihat.add(k);   // overlap antar hari
    rows.push({t, tid: c[2].textContent.trim(), tipe: c[3].textContent.trim().replace(/\s+/g, ' '),
      deb: angka(c[4].textContent), kre: angka(c[5].textContent), bal: angka(c[6].textContent), by: c[7].textContent.trim()});
  }
  }
  rows.sort((p, q) => p.t < q.t ? 1 : p.t > q.t ? -1 : 0);
  return rows;   // paling baru di atas
}

// ---------- 2. BO Transaction New Record ----------
let GIGA = false;   // diisi tiap Cek dari NET.Bo().jenis()
const TRX = {get form(){ return GIGA ? '/transactions/transaction_new_record' : '/transaction'; }, get ajax(){ return GIGA ? '/transactions/transaction_new_record_ajax' : '/transaction_ajax'; }};
const HDR = {'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest'};
let formCache = null;
async function formBO(){
  if(formCache) return formCache;
  const r = await fetchBO(TRX.form); cekRes(r);
  const dF = new DOMParser().parseFromString(await r.text(), 'text/html'), f = dF.getElementById('searchForm');
  TOK = ((dF.querySelector('meta[name="csrf-token"]') || {}).content) || ((dF.querySelector('input[name="_token"]') || {}).value) || TOK;
  if(!f) throw new Error('form Transaction New Record nggak ketemu');
  const opsi = n => [...((f.querySelector(`[name="${n}"]`) || {}).options || [])];
  const confirm = opsi('status').find(o => /^confirm/i.test(o.text.trim()));
  const pgNama = opsi('fund_methods[]').filter(o => /^pg_/i.test(o.value)).map(o => o.text.trim().replace(/^all\s+/i, '').toUpperCase());
  const stAll = opsi('status').find(o => /^all$/i.test(o.text.trim()) || o.value === 'all');
  // v0.2.8: GIGA "ALL" nggak termasuk Promotion -> centang semua pilihan Fund Method satu-satu. UG tetap "all" (udah lengkap).
  const fmSemua = opsi('fund_methods[]').map(o => o.value).filter(v => v && !/^all$/i.test(v));
  const fmAll = opsi('fund_methods[]').find(o => /^all$/i.test(o.text.trim()) || o.value === 'all');
  const kolCari = f.querySelector('[name="form_option"]') ? 'form_option' : f.querySelector('[name="search_criteria"]') ? 'search_criteria' : '';
  const optTid = kolCari ? opsi(kolCari).find(o => /transaction\s*id/i.test(o.text)) : null;
  const optUser = kolCari ? opsi(kolCari).find(o => /^user\s*name$/i.test(o.text.trim())) || opsi(kolCari).find(o => /user\s*name|username/i.test(o.text)) : null;
  if(!confirm) throw new Error('filter status Confirm di BO nggak kebaca');
  const pairs = [];
  [...f.elements].forEach(el => {
    if(!el.name || el.disabled || el.multiple) return;
    // v0.2.7: checkbox ikut setelan bawaan form (GIGA: Show Promotion bawaannya dicentang -> promotion ikut ketarik; Show Subsidi nggak)
    if(/^(checkbox|radio)$/i.test(el.type || '')){ if(el.defaultChecked || el.hasAttribute('checked')) pairs.push([el.name, el.value || 'on']); return; }
    if(/^(submit|button|file)$/i.test(el.type || '')) return;
    pairs.push([el.name, el.tagName === 'SELECT' ? (([...el.options].find(o => o.selected) || el.options[0] || {}).value || '') : (el.value || '')]);
  });
  return (formCache = {pairs, confirm: confirm.value, pgNama, stAll: stAll ? stAll.value : '', fmAll: fmAll ? fmAll.value : 'all', fmList: GIGA && fmSemua.length ? fmSemua : [fmAll ? fmAll.value : 'all'], kolCari, optTid: optTid ? optTid.value : '', optUser: optUser ? optUser.value : ''});
}
// parser baris (UG & GIGA): [Debit, Credit] dari .amount_font, jam pertama = Transaction Date, jam terakhir = confirm
const tidDari = seg => ((seg.match(/form\/[^"']*["'][^>]*>\s*([A-Za-z0-9]{5,})\s*<\/a>/) || seg.match(/>\s*(\d{5,})\s*<\/a>/) || [])[1] || '');
const fmDari = seg => { const m = seg.match(/<td align="center">\s*([^<]+?)\s*<\/td>/); if(m) return m[1].trim();
  const c = seg.split(/<td\b/).slice(1); return c[7] ? c[7].slice(c[7].indexOf('>') + 1, c[7].indexOf('</td>')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ''; };
function bacaBO(s){
  const out = [], i = s.indexOf('<tbody'); if(i < 0) return out;
  let z = s.indexOf('<tfoot', i); if(z < 0) z = s.lastIndexOf('</tbody>');
  s = s.slice(i, z > i ? z : s.length).replace(/<!--[\s\S]*?-->/g, '');
  const re = /<tr[^>]*>\s*<td[^>]*>\s*\d+\s*<\/td>/g, pos = []; let m; while((m = re.exec(s))) pos.push(m.index);
  for(let k = 0; k < pos.length; k++){
    const seg = s.slice(pos[k], k + 1 < pos.length ? pos[k + 1] : s.length);
    const tid = tidDari(seg); if(!tid) continue;
    const a = [...seg.matchAll(/class="amount_font[^"]*"[^>]*>([^<]*)</g)].map(x => angka(x[1]));
    if(a.length < 2) continue;   // tanpa kolom Debit + Credit = arah nggak bisa dipastiin
    const um = seg.match(/member_details\/[^"'>]*["'][^>]*>([\s\S]*?)<\/a>/);
    // v0.2.2: <a member_details> isinya: level-icon · badge "New" · USERNAME · badge remark (mis. "9" = CLAIM BUKTI PALSU) -> ambil username aja
    const user = um ? (um[1].replace(/<(span|div)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(w => !/^new$/i.test(w))[0] || '') : '';
    const jam = seg.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/g) || [];
    const st = (seg.replace(/<[^>]+>/g, ' ').match(/\b(Confirmed|Confirm|In Progress|Rejected|Reject|Cancelled|Cancel)\b/i) || ['', ''])[1];
    const fm = fmDari(seg), tx = seg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    // v0.2.3: Notes BO = sel terakhir baris (sesudah jam confirm), mis. "BEDA NAMA"
    const sel = seg.split(/<td\b/).slice(1).map(x => x.slice(x.indexOf('>') + 1).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const nt = sel.length ? sel[sel.length - 1] : '', notes = nt && nt !== '-' && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(nt) ? nt.slice(0, 120) : '';
    // v0.2.1 payment gateway: WD "Payment Gateway -- QRISHOKI" · deposit fm "Payment Gateway" + Bank Details "NETZPAY / QRIS" · deposit QRISHOKI fm "Bank" + "Admin Deposit Transfer - QRISHOKI / QRISHOKI"
    let pg = '';
    if(!/adjust/i.test(fm)){
      const m1 = tx.match(/Payment Gateway\s*-+\s*([A-Za-z0-9]+)/i), m2 = tx.match(/Admin Deposit Transfer\s*-\s*([A-Za-z0-9]+)/i);
      // GIGA: WD PG "(QRISHOKI) Bank / BCA", deposit PG "Bank / QRISHOKI"
      const m3 = fm.match(/^\(\s*([A-Za-z0-9]+)\s*\)/), m4 = fm.match(/^(?:bank|e-?wallet)\s*\/\s*([A-Za-z0-9]+)\s*$/i);
      if(m1) pg = m1[1]; else if(m2) pg = m2[1]; else if(m3) pg = m3[1];
      else if(m4 && /QRIS|NETZ|OASIS|ZENPAY|ABCFAST|PAY\d*$/i.test(m4[1]) && !/^(SHOPEEPAY|GOPAY|LINKAJA|OVO|DANA)$/i.test(m4[1])) pg = m4[1];
      else if(/payment gateway/i.test(fm)){ const c = seg.split(/<td\b/).slice(1).map(x => x.slice(x.indexOf('>') + 1).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()); const i = c.findIndex(x => /^payment gateway$/i.test(x)); pg = ((c[i + 1] || '').match(/^([A-Za-z0-9]+)/) || [])[1] || 'PG'; }
    }
    out.push({tid, k: kTid(tid), user, debit: a[0], credit: a[1], fm, trxT: jam[0] || '', conf: jam[jam.length - 1] || '', status: st, pg: pg.toUpperCase(), notes});
  }
  return out;
}
async function postBO(isi){
  const F = await formBO(), body = new URLSearchParams();
  F.pairs.forEach(([k, v]) => { if(k === '_token') v = csrf() || v; if(k in isi) v = isi[k]; body.append(k, v); });
  F.fmList.forEach(v => body.append('fund_methods[]', v)); body.append('promo_data', '');
  let e0;
  for(let n = 0; n < 3; n++){
    try{ const r = await fetchBO(TRX.ajax, {method: 'POST', body: body.toString()}); cekRes(r); return bacaBO(await r.text()); }
    catch(e){ e0 = e; if(/sesi BO habis/.test(e.message)) break; await sleep(800 * (n + 1)); }
  }
  throw e0;
}
// potongan per jam: tgl 00–23 + kemarin 20–23
function potongan(tgl){
  const out = [];
  for(let h = 20; h < 24; h++) out.push(awalJam(geser(tgl, -1), h));
  for(let h = 0; h < 24; h++) out.push(awalJam(tgl, h));
  return out.filter(a => a <= Date.now());
}
async function tarikBO(tgl, prog){
  const F = await formBO(), pot = potongan(tgl), out = []; let selesai = 0, gagal = '';
  await paralel(pot, 6, async a => {
    if(gagal) return;
    try{
      const isi = {daterange: fmtWIB(a) + ' - ' + fmtWIB(a + 3600e3 - 1000), status: F.confirm, form_option: 'Search'};
      out.push(...await postBO(isi));
    }catch(e){ gagal = gagal || e.message; }
    prog(++selesai, pot.length);
  });
  if(gagal) throw new Error('BO: ' + gagal);
  const lihat = new Set();   // baris dobel di batas jam
  return out.filter(x => { if(lihat.has(x.k)) return false; lihat.add(x.k); return true; });
}
// cari 1 TID di BO (7 hari ke belakang s/d tgl, semua status)
async function cariTidBO(tid, tgl){
  const F = await formBO(); if(!F.kolCari || !F.optTid) return null;
  const isi = {daterange: geser(tgl, -7) + ' 00:00:00 - ' + geser(tgl, 1) + ' 23:59:59', status: F.stAll};
  isi[F.kolCari] = F.optTid;
  if(F.kolCari === 'form_option') isi.transaction_id = tid; else isi.search_field = tid;
  const L = await postBO(isi);
  return L.find(x => x.k === kTid(tid)) || null;
}

// v0.2.4: semua transaksi Confirm 1 username di rentang tanggal (WIB)
async function cariUserBO(user, dari, sampai){
  const F = await formBO(); if(!F.kolCari || !F.optUser) throw new Error('pencarian Username di BO nggak kebaca');
  const isi = {daterange: dari + ' 00:00:00 - ' + sampai + ' 23:59:59', status: F.confirm};
  isi[F.kolCari] = F.optUser;
  if(F.kolCari === 'form_option') isi[F.optUser] = user; else isi.search_field = user;
  return postBO(isi);
}

// ---------- 3. COCOKIN ----------
function cocokin(tgl, cl, bo){
  const wA = tgl + ' 00:00:00', wZ = tgl + ' 23:59:59';    // jam confirm BO = jam Coin Log − 1 jam
  const lewat = {}, C = new Map();
  for(const x of cl){
    if(!x.tid){ const o = lewat[x.tipe] || (lewat[x.tipe] = {n: 0, deb: 0, kre: 0}); o.n++; o.deb += x.deb; o.kre += x.kre; continue; }
    const k = kTid(x.tid); (C.get(k) || C.set(k, []).get(k)).push(x);
  }
  const B = new Map(), besok = [];
  for(const b of bo){
    if(!b.conf || b.conf < wA) continue;                    // confirm sebelum tgl -> Coin Log tgl kemarin
    if(b.conf > wZ){ if(b.trxT.slice(0, 10) === tgl) besok.push(b); continue; }   // confirm sesudah -> Coin Log besok
    B.set(b.k, b);
  }
  const cocok = [], arah = [], beda = [], logSaja = [], boSaja = [], nol = [];
  for(const [k, L] of C){
    const b = B.get(k), logNet = L.reduce((t, x) => t + x.kre - x.deb, 0);
    const info = {tid: L[0].tid, tipe: [...new Set(L.map(x => x.tipe))].join(' + '), t: L[0].t, n: L.length,
      logDeb: L.reduce((t, x) => t + x.deb, 0), logKre: L.reduce((t, x) => t + x.kre, 0), logNet};
    if(!b){ (Math.abs(logNet) <= TOL ? nol : logSaja).push(info); continue; }   // v0.2.12: net 0 (mis. PROMOTION + PROMOTION CANCEL) = bukan selisih
    const boNet = b.debit - b.credit, y = Object.assign(info, {user: b.user, fm: b.fm, boDeb: b.debit, boKre: b.credit, boNet, conf: b.conf, trxT: b.trxT});
    if(b.batal) y.ket = 'BO Cancelled — dihitung ikut Coin Log (cancel di periode lain)';
    if(Math.abs(logNet - boNet) <= TOL) (L.length > 1 ? beda : cocok).push(Object.assign(y, L.length > 1 ? {ket: 'TID ' + L.length + '× di Coin Log (net pas)'} : {}));
    else if(Math.abs(logNet + boNet) <= TOL && boNet) arah.push(Object.assign(y, {ket: 'BO ' + (b.credit ? 'Credit' : 'Debit') + ' → Coin Log harusnya ' + (b.credit ? 'Debit' : 'Credit') + ', tapi ' + (y.logKre ? 'Credit' : 'Debit')}));
    else beda.push(Object.assign(y, {ket: (L.length > 1 ? 'TID ' + L.length + '× di Coin Log · ' : '') + 'selisih ' + sgn(logNet - boNet)}));
  }
  for(const [k, b] of B) if(!C.has(k)) boSaja.push(b);
  const sum = (L, f) => L.reduce((t, x) => t + f(x), 0);
  const akhir = cl[0], awal = cl[cl.length - 1];
  return {tgl, cocok, arah, beda, logSaja, boSaja, besok, lewat, B, C, nol,
    nLog: cl.length, nLogTid: C.size, nBO: B.size,
    saldoAwal: awal ? awal.bal - awal.kre + awal.deb : 0, saldoAkhir: akhir ? akhir.bal : 0, gerak: sum(cl, x => x.kre - x.deb),
    efLogSaja: sum(logSaja, x => x.logNet), efBoSaja: sum(boSaja, x => x.debit - x.credit), efBeda: sum(beda, x => x.logNet - x.boNet), efArah: sum(arah, x => x.logNet - x.boNet)};
}

// ---------- 5. BUKU (Google Sheet) ----------
// Cara baca buku sama kayak 📒 Cek Buku di WD Manager: download .xlsx utuh pakai login Google Chrome ini
// (atau kunci akun robot / Service Account lewat Sheets API). Semua tab transaksi (baris 4 ada DATE & USER ID), semua baris.
const BK_BLN = {jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,agt:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
const BK_ALIAS = {'QRIS HOKI':'QRISHOKI','QHOKI':'QRISHOKI','QRIS ANDA':'QRISANDA','ANDAPAY':'QRISANDA','ABCFASTPAY':'ABCFASTPY','ABC':'ABCFASTPY','OASIS':'OASISPAY','QRIS MVP':'NETZPAY','TSEL':'TELKOMSEL','CIMB':'CIMB NIAGA'};
const gmGet = (k, d) => { try{ return typeof GM_getValue === 'function' ? GM_getValue(k, d) : JSON.parse(localStorage.getItem(k) || 'null') ?? d; }catch(e){ return d; } };
const gmSet = (k, v) => { try{ if(typeof GM_setValue === 'function') GM_setValue(k, v); else localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const LINK_KEY = 'clvb_buku_link', SA_KEY = 'clvb_buku_sa';
const linkBaca = () => (gmGet(LINK_KEY, {}) || {})[location.host] || '';
const linkSimpan = v => { const m = gmGet(LINK_KEY, {}) || {}; if(v) m[location.host] = v; else delete m[location.host]; gmSet(LINK_KEY, m); };
const sheetId = link => (String(link).match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/) || [])[1] || '';
function gmBuf(url){
  return new Promise((res, rej) => {
    if(typeof GM_xmlhttpRequest !== 'function') return rej(new Error('GM_xmlhttpRequest nggak ada — install ulang script'));
    GM_xmlhttpRequest({method: 'GET', url, timeout: 90000, anonymous: false, responseType: 'arraybuffer',
      onload: r => {
        if(/accounts\.google\.com|ServiceLogin/i.test(r.finalUrl || '')) return rej(new Error('belum login Google di Chrome ini (atau pakai kunci akun robot)'));
        if(r.status === 429) return rej(new Error('Google lagi nolak (terlalu banyak permintaan) — tunggu 1 menit'));
        if(r.status === 401 || r.status === 403 || r.status === 404) return rej(new Error('akun Google di Chrome ini nggak punya akses ke buku (HTTP ' + r.status + ')'));
        if(r.status < 200 || r.status >= 300) return rej(new Error('Google Sheet HTTP ' + r.status));
        res(r.response);
      },
      onerror: () => rej(new Error('Google Sheet nggak bisa dihubungi — izinkan docs.google.com di pop-up Tampermonkey')),
      ontimeout: () => rej(new Error('Google Sheet timeout'))});
  });
}
async function unzipBuku(buf, mau){
  const u8 = new Uint8Array(buf), dv = new DataView(buf), out = {}, dec = new TextDecoder();
  let e = u8.length - 22; while(e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if(e < 0) throw new Error('buku nggak kebaca (bukan xlsx — akun Google nggak punya akses?)');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for(let i = 0; i < n; i++){
    const met = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const nama = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if(!mau(nama)) continue;
    const a = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), data = u8.subarray(a, a + cs);
    out[nama] = met === 0 ? dec.decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  return out;
}
const unXml = s => String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,c)=>String.fromCharCode(+c)).replace(/&amp;/g,'&');
const kolIdx = ref => { let n = 0; for(const ch of String(ref).replace(/[\d$]+/g,'')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
async function workbook(buf){
  const f = await unzipBuku(buf, nm => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml|worksheets\/_rels\/[^/]+\.rels|comments[^/]*\.xml)$/.test(nm));
  const ss = [...(f['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => unXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const rel = {};
  for(const m of (f['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship\b[^>]*>/g)){
    const id = (m[0].match(/Id="([^"]+)"/)||[])[1], tg = (m[0].match(/Target="([^"]+)"/)||[])[1];
    if(id && tg) rel[id] = 'xl/' + tg.replace(/^\/?xl\//,'').replace(/^\//,'');
  }
  const tabs = {}, rumus = {}, note = {};
  for(const m of (f['xl/workbook.xml'] || '').matchAll(/<sheet\b[^>]*>/g)){
    const nama = unXml((m[0].match(/name="([^"]*)"/)||[])[1]||'').trim().toUpperCase(), path = rel[(m[0].match(/r:id="([^"]+)"/)||[])[1]], xml = f[path];
    if(!xml || /^(LOGIN|AKUN|NOMOR)/.test(nama)) continue;
    const srel = f[String(path).replace(/([^/]+)$/, '_rels/$1.rels')] || '';
    for(const cm of srel.matchAll(/Target="([^"]*comments[^"]*)"/g)){
      const cx = f['xl/' + cm[1].replace(/^(\.\.\/|\/?xl\/)/, '')] || '';
      for(const c of cx.matchAll(/<comment\b[^>]*ref="([A-Z]+\d+)"[^>]*>([\s\S]*?)<\/comment>/g))
        (note[nama] || (note[nama] = {}))[c[1]] = unXml([...c[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
    }
    const rows = [], fr = {};
    for(const rm of xml.matchAll(/<row\b[^>]*?r="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)){
      const r = []; rows[+rm[1]-1] = r; if(!rm[2]) continue;
      for(const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
        const at = cm[1], ref = (at.match(/r="([A-Z]+\d+)"/)||[])[1]; if(!ref || !cm[2]) continue;
        const t = (at.match(/t="([^"]+)"/)||[])[1] || 'n', v = (cm[2].match(/<v>([\s\S]*?)<\/v>/)||[])[1], fx = (cm[2].match(/<f[^>]*>([\s\S]*?)<\/f>/)||[])[1];
        if(fx && +rm[1] <= 5) fr[ref] = unXml(fx);
        let val = '';
        if(t === 's') val = ss[+v] || '';
        else if(t === 'inlineStr') val = unXml([...cm[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
        else if(t === 'str' || t === 'e') val = unXml(v || '');
        else if(t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else val = v == null ? '' : +v;
        r[kolIdx(ref)] = val;
      }
    }
    for(let i = 0; i < rows.length; i++){ rows[i] = rows[i] || []; for(let k = 0; k < rows[i].length; k++) if(rows[i][k] === undefined) rows[i][k] = ''; }
    tabs[nama] = rows; rumus[nama] = fr;
  }
  return {tabs, rumus, note};
}
// ---- akun robot (Service Account) -> Sheets API readonly ----
let saToken = null;
const saBaca = () => { const j = gmGet(SA_KEY, null); return j && j.client_email && j.private_key ? j : null; };
const b64u = b => btoa(typeof b === 'string' ? unescape(encodeURIComponent(b)) : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function gmJson(opt){
  return new Promise((res, rej) => GM_xmlhttpRequest(Object.assign({timeout: 60000, anonymous: true,
    onload: r => { let j = null; try{ j = JSON.parse(r.responseText); }catch(e){}
      if(r.status < 200 || r.status >= 300) return rej(new Error((j && j.error && (j.error.message || j.error_description || j.error)) || ('HTTP ' + r.status)));
      res(j); },
    onerror: () => rej(new Error('Google API nggak bisa dihubungi — izinkan googleapis.com di pop-up Tampermonkey')),
    ontimeout: () => rej(new Error('Google API timeout'))}, opt)));
}
async function saAkses(sa){
  if(saToken && saToken.email === sa.client_email && saToken.exp > Date.now() + 60e3) return saToken.t;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)).buffer, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign']);
  const now = Math.floor(Date.now() / 1000), aud = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const isi = b64u(JSON.stringify({alg: 'RS256', typ: 'JWT'})) + '.' + b64u(JSON.stringify({iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud, iat: now, exp: now + 3600}));
  const jwt = isi + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(isi)));
  const j = await gmJson({method: 'POST', url: aud, headers: {'Content-Type': 'application/x-www-form-urlencoded'}, data: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt}).toString()});
  if(!j || !j.access_token) throw new Error('akun robot ditolak Google (kunci salah / dihapus?)');
  saToken = {t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: sa.client_email};
  return saToken.t;
}
async function workbookSA(sid, sa){
  const H = {Authorization: 'Bearer ' + await saAkses(sa)}, api = 'https://sheets.googleapis.com/v4/spreadsheets/' + sid, q = n => "'" + n.replace(/'/g, "''") + "'";
  let meta;
  try{ meta = await gmJson({method: 'GET', url: api + '?fields=' + encodeURIComponent('sheets(properties.title,protectedRanges.range)'), headers: H}); }
  catch(e){ throw new Error(/permission|404|not found/i.test(e.message) ? 'buku belum di-share ke ' + sa.client_email + ' (Bagikan → Viewer)' : e.message); }
  const judul = (meta.sheets || []).map(x => x.properties.title), coin = judul.find(t => t.trim().toUpperCase() === 'COIN HISTORY');
  if(!coin) throw new Error('tab COIN HISTORY nggak ada di buku');
  const fx = await gmJson({method: 'GET', url: api + '/values/' + encodeURIComponent(q(coin) + '!A1:A3') + '?valueRenderOption=FORMULA', headers: H});
  const kolA = (fx.values || []).map(r => String(r[0] || '').replace(/^=/, ''));
  const rumus = {'COIN HISTORY': {A1: kolA[0] || '', A3: kolA[2] || ''}}, note = {'COIN HISTORY': {}};
  try{
    const nt = await gmJson({method: 'GET', headers: H, url: api + '?ranges=' + encodeURIComponent(q(coin) + '!A1:Z1') + '&fields=' + encodeURIComponent('sheets.data.rowData.values.note')});
    (((((nt.sheets || [])[0] || {}).data || [])[0] || {}).rowData || []).forEach((rw, i) => (rw.values || []).forEach((v, c) => {
      if(v && v.note){ let col = '', n = c + 1; while(n){ col = String.fromCharCode(65 + (n - 1) % 26) + col; n = Math.floor((n - 1) / 26); } note['COIN HISTORY'][col + (i + 1)] = v.note; }
    }));
  }catch(e){}
  const lock = (meta.sheets || []).filter(x => (x.protectedRanges || []).some(p => p.range && ['startRowIndex','endRowIndex','startColumnIndex','endColumnIndex'].every(k => p.range[k] == null)))
    .map(x => x.properties.title.trim().toUpperCase()).filter(n => n !== 'COIN HISTORY');
  const tab = judul.filter(t => { const n = t.trim().toUpperCase(); return n === 'COIN HISTORY' || (!lock.includes(n) && !/^(LOGIN|AKUN|NOMOR)/.test(n)); });
  const v = await gmJson({method: 'GET', headers: H, url: api + '/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&' + tab.map(n => 'ranges=' + encodeURIComponent(q(n))).join('&')});
  const tabs = {}; (v.valueRanges || []).forEach((x, i) => { tabs[tab[i].trim().toUpperCase()] = (x.values || []).map(r => r.map(c => c == null ? '' : c)); });
  return {tabs, rumus, note, lock};
}
async function ambilBuku(){
  const sid = sheetId(linkBaca()); if(!sid) return null;
  const sa = saBaca();
  return sa ? workbookSA(sid, sa) : workbook(await gmBuf('https://docs.google.com/spreadsheets/d/' + sid + '/export?format=xlsx'));
}
// ---- baca isi buku ----
function bkRange(fx, tabSendiri){
  const out = [];
  // v0.2.2: range terbuka Google Sheet ("G5:Y", "WITHDRAW!G5:AC") juga kebaca
  for(const m of String(fx||'').matchAll(/(?:(?:'([^']+)'|([A-Za-z][\w ]*?))!)?\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d*)/g)){
    const pre = m[0].includes('!') ? (m[1] || m[2] || '').trim().toUpperCase() : tabSendiri;
    out.push({tab: pre, c1: kolIdx(m[3]), c2: kolIdx(m[5]), r1: +m[4]-1, r2: m[6] ? +m[6]-1 : 1e9});
  }
  return out;
}
function bkTgl(s){
  if(typeof s === 'number') return s > 30000 && s < 80000 ? new Date(Date.UTC(1899,11,30) + Math.floor(s) * 864e5).toISOString().slice(0,10) : '';
  s = String(s||'').trim(); let m;
  if((m = s.match(/^(\d{1,2})[-\s\/]([A-Za-z]{3,})[-\s\/](\d{4})$/))){ const b = BK_BLN[m[2].slice(0,3).toLowerCase()]; return b ? m[3] + '-' + String(b).padStart(2,'0') + '-' + m[1].padStart(2,'0') : ''; }
  if((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return m[3] + '-' + m[2].padStart(2,'0') + '-' + m[1].padStart(2,'0');
  if((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[0];
  return '';
}
function bkAngka(s){
  if(typeof s === 'number') return isFinite(s) ? s : 0;
  s = String(s||'').trim(); if(!s) return 0;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s);
  s = s.replace(/[^\d,.]/g, '');
  if(/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,]/g, '');
  const n = parseFloat(s) || 0; return neg ? -n : n;
}
const bkUp = s => String(s == null ? '' : s).trim().toUpperCase().replace(/\s+/g, ' ');
const bkKunci = s => { const k = bkUp(s).replace(/[^A-Z0-9 \-]/g, '').replace(/^(BANK|E-?WALLET|PULSA|BCA BOT WD|BOT WD)\s+/, '').replace(/\s+\d+$/, '').trim(); return BK_ALIAS[k] || k; };
const bkTabTrx = wb => Object.keys(wb.tabs).filter(n => n === 'COIN HISTORY' || (!(wb.lock || []).includes(n) && !/^(LOGIN|AKUN|NOMOR)/.test(n) &&
  (h => h.includes('DATE') && h.includes('USER ID'))((wb.tabs[n][3] || []).map(bkUp))));
function bkKolAkhir(rows){
  const h = (rows || [])[3] || []; let c = 6;
  while(c + 1 < h.length && !(typeof h[c + 1] === 'string' && h[c + 1].trim() && isNaN(+h[c + 1].replace(/[.,]/g, '')))) c++;
  return c;
}
// top up di note sel coin awal (mis. "01/12 - 200JT / JUL", "04/12 - (-500JT)/ANT")
function bkTopUp(teks, tgl){
  const out = [], th = +tgl.slice(0, 4), bl = +tgl.slice(5, 7);
  for(const m0 of String(teks || '').matchAll(/(\d{1,2})\s*[\/.]\s*(\d{1,2})(?!\d)(?:[\/.](\d{2,4}))?\s*[-–:=]?\s*\(?\s*([-−])?\s*(?:rp\.?\s*)?(\d[\d.,]*)\s*(jt|juta|m|miliar|rb|ribu|k)?\b\)?([^\n]*)/gi)){
    const neg = m0[4] ? -1 : 1, b = +m0[2]; if(b < 1 || b > 12 || +m0[1] < 1 || +m0[1] > 31) continue;
    let y = m0[3] ? +m0[3] : th; if(y < 100) y += 2000; if(!m0[3] && b - bl > 6) y--; if(!m0[3] && bl - b > 6) y++;
    const u = (m0[6] || '').toLowerCase(), x = u ? parseFloat(m0[5].replace(',', '.')) : bkAngka(m0[5]);
    const amt = Math.round(x * (/^(jt|juta)$/.test(u) ? 1e6 : /^(m|miliar)$/.test(u) ? 1e9 : /^(rb|ribu|k)$/.test(u) ? 1e3 : 1));
    if(amt) out.push({tgl: y + '-' + String(b).padStart(2, '0') + '-' + String(+m0[1]).padStart(2, '0'), amt: neg * amt, ket: m0[7].replace(/^[\s\/·-]+/, '').trim()});
  }
  return out;
}
// v0.2.5: UP / CUT yang CS-nya "QH" (atau ada sel "QH") = urusan QRISHOKI (mis. CUT WD QRISHOKI gagal / refund) -> masuk total QRISHOKI, nggak per ID
const QH_UC = (r, cs, tab) => (/^QH$/i.test(String(cs || '').trim()) || r.some(x => /^QH$/i.test(String(x == null ? '' : x).trim()))) ? 'pg:QRISHOKI:' + (/WITHDRAW|\bWD\b/i.test(tab) ? 'wd' : 'dep') : '';
const PROMO_BK = t => /PROMOTION|PROMO\b/.test(t), REBATE_BK = t => /REBATE/.test(t), REFF_BK = t => /REF+E?RR?AL|REFF\b|REFCOMM/.test(t);
// semua baris buku tanggal tgl -> rows [{tab,row,tgl,user,jam,cs,kunci,jenis:'dep'|'wd'|'up'|'cut'|'luar', nominal, coin}]
// coin = efek ke coin agent: kolom bank +v (deposit) = coin −v, kolom bank −v (WD) = coin +v, UP / CUT (kolom A) = coin ±v
function bacaBuku(wb, tgl){
  const T = wb.tabs, coin = T['COIN HISTORY'];
  if(!coin) throw new Error('tab COIN HISTORY nggak ada di buku');
  const rA3 = (wb.rumus['COIN HISTORY'] || {}).A3 || '', semua = bkTabTrx(wb);
  const rg = bkRange(rA3.split('-').slice(1).join('-'), 'COIN HISTORY').filter(x => x.c1 > 0 && semua.includes(x.tab)).map(x => Object.assign(x, {r2: 1e9}));
  semua.filter(n => !rg.some(x => x.tab === n)).forEach(n => rg.push({tab: n, c1: 6, c2: bkKolAkhir(T[n]), r1: 4, r2: 1e9}));
  const per = {}, rows = [], lain = [], tambah = (dt, v) => { if(dt) per[dt] = (per[dt] || 0) + v; };
  const dA = geser(tgl, -3), dZ = geser(tgl, 7), dekat = dt => dt !== tgl && dt >= dA && dt <= dZ;   // v0.2.4: baris buku tanggal lain (buat lintas tanggal)
  const kolom = rows => { const H = (rows || []).map(bkUp), ci = n => H.indexOf(n);
    return {cD: ci('DATE') >= 0 ? ci('DATE') : 1, cU: ci('USER ID') >= 0 ? ci('USER ID') : 4, cT: ci('TIME'), cC: ci('CS')}; };
  const jamDari = v => typeof v === 'number' ? new Date(Math.round((v % 1) * 864e5)).toISOString().slice(11, 19) : String(v || '').trim();
  // kolom bank / PG
  for(const g of rg){
    const R = T[g.tab]; if(!R) continue;
    const hi = Math.max(0, g.r1 - 1), K = kolom(R[hi]);
    const r2 = R[hi - 2] || [], r3 = R[hi - 1] || [], label = []; let lbl = '';
    for(let c = g.c1; c <= g.c2; c++){ const a = bkUp(r2[c]); if(a) lbl = a; let L = lbl; if(!L || /^RATE$/.test(L)) L = bkUp(r3[c]) || L; label[c] = {kunci: bkKunci(L), akun: String(r3[c] || '').trim()}; }
    for(let i = g.r1; i < R.length; i++){
      const r = R[i]; if(!r) continue; const dt = bkTgl(r[K.cD]); if(!dt) continue;
      for(let c = g.c1; c <= g.c2; c++){
        const v = Math.round(bkAngka(r[c])); if(!v) continue;
        tambah(dt, -v);
        if(dt !== tgl){ if(dekat(dt)){ const u2 = String(r[K.cU] == null ? '' : r[K.cU]).trim(); if(u2) lain.push({tab: g.tab, row: i + 1, tgl: dt, user: u2, jam: K.cT >= 0 ? jamDari(r[K.cT]) : '', kunci: label[c].kunci, jenis: v < 0 ? 'wd' : 'dep', nominal: v, coin: -v}); } continue; }
        const user = String(r[K.cU] == null ? '' : r[K.cU]).trim();
        rows.push({tab: g.tab, row: i + 1, tgl: dt, user, jam: K.cT >= 0 ? jamDari(r[K.cT]) : '', cs: K.cC >= 0 ? String(r[K.cC] || '').trim() : '',
          kunci: label[c].kunci, akun: label[c].akun, jenis: v < 0 ? 'wd' : user ? 'dep' : 'luar', nominal: v, coin: -v});
      }
    }
  }
  // kolom A (UP / CUT CREDIT) semua tab transaksi
  for(const n of semua){
    const R = T[n]; if(!R) continue;
    const r1 = (rg.find(x => x.tab === n) || {r1: 4}).r1, K = kolom(R[Math.max(0, r1 - 1)]);
    for(let i = r1; i < R.length; i++){
      const r = R[i]; if(!r) continue; const dt = bkTgl(r[K.cD]), v = Math.round(bkAngka(r[0])); if(!dt || !v) continue;
      tambah(dt, v);
      if(dt !== tgl){ const u2 = String(r[K.cU] == null ? '' : r[K.cU]).trim(); if(dekat(dt) && u2){ const tk = r.map(bkUp).join(' | ');
        if(!(REBATE_BK(tk) || REFF_BK(tk) || PROMO_BK(tk) || (/BONUS/.test(tk) && v < 0) || QH_UC(r, K.cC >= 0 ? r[K.cC] : '', n))) lain.push({tab: n, row: i + 1, tgl: dt, user: u2, jam: K.cT >= 0 ? jamDari(r[K.cT]) : '', kunci: 'UP / CUT', jenis: v > 0 ? 'up' : 'cut', nominal: v, coin: v,
          ket: r.filter(x => String(x).trim()).slice(1).map(String).filter(x => !/^\d+(\.\d+)?$/.test(x)).join(' · ').slice(0, 80)}); } continue; }
      const teks = r.map(bkUp).join(' | ');
      rows.push({tab: n, row: i + 1, tgl: dt, user: String(r[K.cU] == null ? '' : r[K.cU]).trim(), jam: K.cT >= 0 ? jamDari(r[K.cT]) : '', cs: K.cC >= 0 ? String(r[K.cC] || '').trim() : '',
        kunci: 'UP / CUT', jenis: v > 0 ? 'up' : 'cut', nominal: v, coin: v,
        kat: REBATE_BK(teks) ? 'rebate' : REFF_BK(teks) ? 'reff' : (PROMO_BK(teks) || (/BONUS/.test(teks) && v < 0)) ? 'promo' : QH_UC(r, K.cC >= 0 ? r[K.cC] : '', n),
        ket: r.filter(x => String(x).trim()).slice(1).map(String).filter(x => !/^\d+(\.\d+)?$/.test(x)).join(' · ').slice(0, 100)});
    }
  }
  // v0.2.2: A1 = SUM(kolom A semua tab) + SUM(B1 tiap tab). B1 = SUMIFS(F5:F; E5:E; ""; F5:F; ">"&0) = NOMINAL baris tanpa USER ID (> 0) dibalikin ke coin.
  const rA1 = (wb.rumus['COIN HISTORY'] || {}).A1 || '';
  const tabB1 = [...new Set([...String(rA1).matchAll(/(?:(?:'([^']+)'|([A-Za-z][\w ]*?))!)?\$?B\$?1(?![\d:])/g)].map(m => (m[1] || m[2] || 'COIN HISTORY').trim().toUpperCase()))].filter(n => T[n]);
  let b1Tanpa = 0;
  for(const n of tabB1){
    const R = T[n], fx = String((wb.rumus[n] || {}).B1 || ''), mm = fx.match(/SUMIFS\(\s*\$?([A-Z]+)\$?(\d+):\$?[A-Z]+\$?\d*\s*[;,]\s*\$?([A-Z]+)/i);
    const cN = mm ? kolIdx(mm[1]) : 5, cE = mm ? kolIdx(mm[3]) : 4, r1 = mm ? +mm[2] - 1 : 4;
    const K = kolom(R[3]);
    for(let i = r1; i < R.length; i++){
      const r = R[i]; if(!r) continue; const v = Math.round(bkAngka(r[cN])); if(!(v > 0) || String(r[cE] == null ? '' : r[cE]).trim()) continue;
      const dt = bkTgl(r[K.cD]); if(!dt){ b1Tanpa += v; continue; }
      tambah(dt, v); if(dt !== tgl) continue;
      rows.push({tab: n, row: i + 1, tgl: dt, user: '', jam: K.cT >= 0 ? jamDari(r[K.cT]) : '', cs: K.cC >= 0 ? String(r[K.cC] || '').trim() : '',
        kunci: 'NOMINAL tanpa ID (B1)', jenis: 'b1', nominal: v, coin: v});
    }
  }
  // coin buku per tanggal = rumus A3 (coin awal + UP / CUT − kolom bank) dipotong s/d tanggal itu
  const pre = String(rA3).replace(/^=/, '').split('-')[0];
  const sel = ref => { const m = ref.match(/^([A-Z]+)(\d+)$/); return m ? bkAngka((coin[+m[2]-1] || [])[kolIdx(m[1])]) : 0; };
  const refs = [...pre.replace(/\$/g, '').matchAll(/(^|[^A-Z0-9:!'])([A-Z]{1,3}\d+)(?![\d:(])/g)].map(m => m[2]).filter(x => x !== 'A1');
  const awalList = refs.length ? refs : ['E1'], awal = awalList.reduce((s, x) => s + sel(x), 0) + b1Tanpa;
  const topup = awalList.flatMap(x => bkTopUp(((wb.note || {})['COIN HISTORY'] || {})[x], tgl));
  const awalDi = z => awal - topup.reduce((s, t) => t.tgl > z ? s + t.amt : s, 0);
  const sd = z => Object.keys(per).reduce((s, d) => d <= z ? s + per[d] : s, 0);
  const a3 = String((coin[2] || [])[0] ?? '').trim() === '' ? null : bkAngka((coin[2] || [])[0]);
  return {rows, lain, awalRef: awalList.join(' + ') + (tabB1.length ? ' + B1 (' + tabB1.length + ' tab)' : ''), topup, topupHari: topup.filter(t => t.tgl === tgl).reduce((s, t) => s + t.amt, 0),
    akhir: awalDi(tgl) + sd(tgl), kmrn: awalDi(geser(tgl, -1)) + sd(geser(tgl, -1)), a3, a3Hitung: awal + sd('9999-12-31'), tab: semua};
}

// ---------- 6. BUKU vs BO ----------
// BO = baris Transaction New Record yang jam confirm-nya masuk Coin Log tgl ini (sama persis kayak Coin Log, udah dicek per TID).
//   QRISHOKI (deposit & WD) : total aja, nggak dicek per ID
//   Promotion / Rebate / Reff: total aja
//   sisanya                 : per USER ID (kayak PAGE CARI SELISIH) — efek coin buku vs BO, yang nggak 0 ditampilin
// Selisih per baris = coin buku − coin BO (+ = buku kelebihan coin). Semua dijumlah = selisih baru coin hari ini.
const QH_BK = k => /QRISHOKI|QRIS HOKI|^QH\b|AUTO ?WD|WD QH/i.test(k);
async function bukuVsBO(r, K){
  const C = r.C, low = v => { let x = String(v == null ? '' : v).trim().toLowerCase(); if(/^\d[\d.,\s]*$/.test(x)) x = x.replace(/[.,\s]/g, '').replace(/^0+/, ''); return x; };
  const tipeLog = b => (C.get(b.k) || []).map(x => x.tipe + ' ' + x.by).join(' ');
  // nama PG: dari filter Fund Method BO (ALL NETZPAY, ALL QRISHOKI, …) + yang kebaca di baris BO
  let F = {pgNama: []}; try{ F = await formBO(); }catch(e){}
  const PG = new Set([...F.pgNama, ...[...r.B.values()].map(b => b.pg).filter(x => x && x !== 'PG'), 'QRISHOKI'].map(bkKunci));
  const pgBuku = k => { const x = bkKunci(k).replace(/[\s-]/g, ''); return QH_BK(k) ? 'QRISHOKI' : [...PG].find(p => { const q = p.replace(/[\s-]/g, ''); return x === q || (x.length >= 4 && q.startsWith(x)) || (q.length >= 4 && x.startsWith(q)); }) || ''; };
  const katBO = b => { const t = tipeLog(b), f = b.fm || '';
    // v0.2.6: Adjustment yang notes-nya QRISHOKI / QH (mis. "QRISHOKI WD PENDING" = tarik saldo WD QRISHOKI pending) = urusan QRISHOKI -> total QRISHOKI
    if(/adjust/i.test(t + ' ' + f)) return /qrishoki|qris\s*hoki|q\s*hoki|\bqh\b/i.test(b.notes || '') ? 'pg:QRISHOKI:' + (b.debit ? 'wd' : 'dep') : '';
    if(/cashrebate|rebate/i.test(t) || (!t && /rebate/i.test(f))) return 'rebate';
    if(/refcomm|referral/i.test(t) || (!t && /refcomm|referral|reff\b/i.test(f))) return 'reff';
    if(/promotion|turnover reached|reach to/i.test(t) || (!t && /promo|bonus/i.test(f))) return 'promo';
    if(b.pg || /qrishoki/i.test(t)) return 'pg:' + (b.pg && b.pg !== 'PG' ? bkKunci(b.pg) : /qrishoki/i.test(t) ? 'QRISHOKI' : 'PG') + (b.credit ? ':dep' : ':wd');
    return ''; };
  const efBO = b => b.debit - b.credit;
  const BO = [...r.B.values()].map(b => Object.assign({kat: katBO(b), coin: efBO(b)}, b));
  // buku: kolom PG (nama kolom = nama PG / QRISHOKI / AUTOWD), atau kolom WD yang isinya cuma beberapa baris gede (1 baris total PG)
  const perK = {}; K.rows.filter(y => y.jenis === 'wd').forEach(y => (perK[y.kunci] || (perK[y.kunci] = [])).push(y));
  const lump = new Set(Object.keys(perK).filter(k => perK[k].length <= 5 && perK[k].reduce((s, y) => s - y.nominal, 0) / perK[k].length > 20e6));
  const klas = y => { if(y.kat || /up|cut|b1/.test(y.jenis)) return; const p = pgBuku(y.kunci) || (y.jenis === 'wd' && lump.has(y.kunci) ? 'QRISHOKI' : '');
    if(p) y.kat = 'pg:' + p + (y.jenis === 'wd' ? ':wd' : ':dep'); };
  K.rows.forEach(klas); (K.lain || []).forEach(y => { klas(y); if(!y.kat && QH_BK(y.kunci)) y.kat = 'pg'; });
  // v0.2.11: Adjustment BO dipasangin dulu per ID ke baris buku di kolom PG (mis. "PENDING WD QHOKI" dicatat di kolom QRISHOKI tab JMPAY, ada ID-nya).
  // ID + efek coin sama -> dua-duanya keluar dari total PG, masuk tabel per ID (= pas). Nggak ada pasangan -> adjustment notes QRISHOKI tetap ke total QRISHOKI.
  BO.filter(b => /adjust/i.test(b.fm || '') && (!b.kat || /^pg:/.test(b.kat))).forEach(b => {
    const y = K.rows.find(z => !z.pasAdj && /^pg:/.test(z.kat || '') && z.user && low(z.user) === low(b.user) && Math.abs(z.coin - b.coin) <= TOL);
    if(!y) return;
    y.pasAdj = true; y.kunci = y.kunci + ' (kolom PG)'; y.kat = ''; b.kat = '';
  });
  const perBaris = new Map(); K.rows.forEach(y => { if(!/up|cut|b1/.test(y.jenis)) { const k = y.tab + '|' + y.row; if(!perBaris.has(k)) perBaris.set(k, y); } });
  K.rows.forEach(y => { if(y.jenis === 'b1'){ const z = perBaris.get(y.tab + '|' + y.row); if(z){ y.kat = z.kat; y.kunci = z.kunci + ' · NOMINAL (B1)'; } } });
  const pgKat = [...new Set([...BO, ...K.rows].map(x => x.kat).filter(k => /^pg:/.test(k || '')))].sort((a, b) => (b.includes('QRISHOKI') - a.includes('QRISHOKI')) || a.localeCompare(b));
  const total = (kat, judul) => { const bk = K.rows.filter(y => y.kat === kat), bo = BO.filter(b => b.kat === kat);
    const o = {kat, judul, buku: bk.reduce((s, y) => s + y.coin, 0), bo: bo.reduce((s, b) => s + b.coin, 0), nBuku: bk.length, nBO: bo.length,
      kol: [...new Set(bk.map(y => y.kunci + ' (' + y.tab + ')'))].join(', ')};
    o.selisih = o.buku - o.bo; return o; };
  const tot = [...pgKat.map(k => { const [, n, d] = k.split(':'); return total(k, n + (d === 'wd' ? ' Withdraw' : ' Deposit')); }), total('promo', 'Promotion'), total('rebate', 'Rebate'), total('reff', 'Reff Comm')];
  // per USER ID
  const U = new Map(), u = id => { const k = low(id) || '(tanpa ID)'; return U.get(k) || U.set(k, {user: id || '(tanpa ID)', buku: [], bo: [], sBuku: 0, sBO: 0}).get(k); };
  K.rows.filter(y => !y.kat).forEach(y => { const x = u(y.user); x.buku.push(y); x.sBuku += y.coin; });
  BO.filter(b => !b.kat).forEach(b => { const x = u(b.user); x.bo.push(b); x.sBO += b.coin; });
  // v0.2.6: di dalam 1 ID, baris BO & buku yang nominal + arahnya sama dipasangin (= pas, nggak selisih); yang sisa ditaruh di atas
  U.forEach(x => { const sisa = x.buku.slice();
    x.bo.forEach(b => { const j = sisa.findIndex(y => Math.abs(y.coin - b.coin) <= TOL); if(j >= 0){ b.pas = true; sisa[j].pas = true; sisa.splice(j, 1); } });
    x.bo.sort((a, c) => !!a.pas - !!c.pas); x.buku.sort((a, c) => !!a.pas - !!c.pas); });
  const user = [...U.values()].map(x => Object.assign(x, {selisih: x.sBuku - x.sBO})).filter(x => Math.abs(x.selisih) > TOL)
    .sort((a, b) => (a.user === '(tanpa ID)') - (b.user === '(tanpa ID)') || Math.abs(b.selisih) - Math.abs(a.selisih));
  // v0.2.3 DOUBLE ADJUST: Adjustment (credit) yang ID + nominal-nya sama kayak deposit payment gateway (NETZPAY, QRISHOKI, …) / adjustment lain di hari itu
  const pgDep = new Map(); BO.filter(b => /^pg:.*:dep$/.test(b.kat || '') || /adjust/i.test(b.fm)).forEach(b => { const k = low(b.user) + '|' + Math.round(b.credit || b.debit) + '|' + (b.credit ? 'c' : 'd'); (pgDep.get(k) || pgDep.set(k, []).get(k)).push(b); });
  user.forEach(x => x.bo.forEach(b => { if(!/adjust/i.test(b.fm)) return;
    const L = (pgDep.get(low(b.user) + '|' + Math.round(b.credit || b.debit) + '|' + (b.credit ? 'c' : 'd')) || []).filter(z => z !== b);
    if(L.length){ b.dobel = L.map(z => (z.kat && /^pg:/.test(z.kat) ? z.kat.split(':')[1] : z.fm) + ' TID ' + z.tid + ' · confirm ' + z.conf.slice(5, 16) + (z.notes ? ' · ' + z.notes : '')).join(' / '); x.dobel = true; } }));
  user.forEach(x => { const lain = x.bo.filter(b => b.trxT && b.trxT.slice(0, 10) !== r.tgl); if(lain.length) x.ket = 'BO Transaction Date ' + [...new Set(lain.map(b => b.trxT.slice(0, 10)))].join(', ') + ' (nyebrang?)'; });
  // rekonsiliasi coin
  const sTot = tot.reduce((s, o) => s + o.selisih, 0), sUser = user.reduce((s, x) => s + x.selisih, 0);
  const luarLog = r.saldoAkhir - r.saldoAwal - r.gerak;   // top up / mutasi di luar trx Coin Log
  const boTot = BO.reduce((s, b) => s + b.coin, 0), logTid = r.gerak;   // Coin Log trx = BO + Coin Log tanpa TID / tanpa pasangan
  const coin = {buku: K.akhir, log: r.saldoAkhir, selisih: K.akhir - r.saldoAkhir, kmrn: K.kmrn - r.saldoAwal};
  coin.baru = coin.selisih - coin.kmrn;
  coin.topup = K.topupHari - luarLog;
  coin.logLain = -(logTid - boTot);
  coin.sisa = coin.baru - sTot - sUser - coin.topup - coin.logLain;
  return {tot, user, coin, sTot, sUser, K};
}

// ---------- 6b. LINTAS TANGGAL (v0.2.4) ----------
// ID yang selisih dicari di tanggal lain: BO (per username, Confirm, tgl−2 s/d tgl+7, maks hari ini) + buku (tgl−3 s/d tgl+7).
// Ketemu baris yang jumlahnya persis nutup selisih (maks 3 baris) -> ID itu ✓ ijo + note (mis. "Adjustment 03-12 Dr 100.000 · 📝 TARIK").
//   BO tanggal lain efek coin e  -> ditambah ke selisih "BO"   (buku udah nyatet di tgl ini, BO-nya di tanggal lain)
//   buku tanggal lain efek coin c -> dikurang                 (BO di tgl ini, buku nyatet di tanggal lain)
function subsetPas(cand, target){
  const n = cand.length;
  for(let i = 0; i < n; i++){ if(Math.abs(cand[i].v - target) <= TOL) return [cand[i]]; }
  for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++) if(Math.abs(cand[i].v + cand[j].v - target) <= TOL) return [cand[i], cand[j]];
  for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++) for(let k = j + 1; k < n; k++) if(Math.abs(cand[i].v + cand[j].v + cand[k].v - target) <= TOL) return [cand[i], cand[j], cand[k]];
  return null;
}
async function lintasTanggal(B, r, prog){
  const low = v => { let x = String(v == null ? '' : v).trim().toLowerCase(); if(/^\d[\d.,\s]*$/.test(x)) x = x.replace(/[.,\s]/g, '').replace(/^0+/, ''); return x; };
  const tgl = r.tgl, dari = geser(tgl, -2), sampai = [geser(tgl, 7), hariWIB(0)].sort()[0];
  const L = B.user.filter(x => x.user !== '(tanpa ID)').slice(0, 150), dekat = new Map();
  (B.K.lain || []).filter(y => !y.kat).forEach(y => { const k = low(y.user); (dekat.get(k) || dekat.set(k, []).get(k)).push(y); });
  const tidHariIni = new Set([...r.B.keys()]); let n = 0;
  await paralel(L, 4, async x => {
    let bo = [];
    try{ bo = (await cariUserBO(x.user, dari, sampai)).filter(b => low(b.user) === low(x.user) && !tidHariIni.has(b.k) && !b.pg); }
    catch(e){ x.ltErr = e.message; }
    const tg = b => (b.conf || '').slice(0, 10);
    const cand = [
      ...bo.map(b => ({v: b.debit - b.credit, t: tg(b), txt: (b.fm || 'BO') + ' ' + tg(b).slice(5) + ' ' + boNom(b) + ' · TID ' + b.tid + (b.notes ? ' · 📝 ' + b.notes : '')})),
      ...(dekat.get(low(x.user)) || []).map(y => ({v: -y.coin, t: y.tgl, txt: 'buku ' + y.tgl.slice(5) + ' ' + y.kunci + ' ' + rp(y.nominal) + ' (' + y.tab + ' baris ' + y.row + (y.ket ? ' · ' + y.ket : '') + ')'}))
    ].sort((a, b) => Math.abs(Date.parse(a.t) - Date.parse(tgl)) - Math.abs(Date.parse(b.t) - Date.parse(tgl))).slice(0, 16);
    // selisih = buku − BO: BO tanggal lain nambah sisi BO (v), buku tanggal lain ngurangin sisi buku (v = −coin)
    const S = subsetPas(cand, x.selisih);
    if(S){ x.lintas = S.map(c => c.txt).join(' + '); x.lintasTgl = [...new Set(S.map(c => c.t))].join(', '); }
    else if(cand.length) x.lintasCalon = cand.slice(0, 4).map(c => c.txt).join(' · ');
    prog(++n, L.length);
  });
  B.sLintas = B.user.filter(x => x.lintas).reduce((t, x) => t + x.selisih, 0);
  B.ltSelesai = true;
}

// ---------- 4. UI ----------
const css = document.createElement('style');
css.textContent = `
#clvb-btn{position:fixed;left:14px;bottom:14px;z-index:2147483000;background:#2a2550;color:#fff;border:1px solid #6d5dfc;border-radius:20px;padding:8px 14px;font:600 13px system-ui;cursor:pointer;box-shadow:0 4px 14px #0006}
#clvb{position:fixed;left:14px;bottom:58px;z-index:2147483000;width:min(1100px,calc(100vw - 28px));max-height:calc(100vh - 80px);overflow:auto;background:#15132a;color:#e8e6ff;border:1px solid #3b3670;border-radius:12px;padding:14px 16px;font:13px/1.45 system-ui;box-shadow:0 10px 40px #000a;display:none}
#clvb h3{margin:0 0 2px;font-size:16px}#clvb small{color:#9a96c0}
#clvb .bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}
#clvb button{background:#2a2550;color:#e8e6ff;border:1px solid #4b4590;border-radius:6px;padding:5px 10px;cursor:pointer;font:inherit}
#clvb button:hover{background:#3a3470}#clvb button:disabled{opacity:.5;cursor:default}
#clvb input[type=date]{background:#0e0c20;color:#e8e6ff;border:1px solid #4b4590;border-radius:6px;padding:4px 6px;font:inherit}
#clvb .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin:8px 0}
#clvb .c{background:#1d1a38;border:1px solid #2f2a5c;border-radius:8px;padding:8px 10px;cursor:default}
#clvb .c.klik{cursor:pointer}#clvb .c.on{outline:2px solid #6d5dfc}
#clvb .c b{display:block;font-size:17px}#clvb .ok{color:#4ade80}#clvb .bad{color:#f87171}#clvb .warn{color:#fbbf24}
#clvb table{width:100%;border-collapse:collapse;margin-top:6px;font-size:12px}
#clvb th,#clvb td{border-bottom:1px solid #2a2650;padding:4px 6px;text-align:left;vertical-align:top}
#clvb th{position:sticky;top:-14px;background:#15132a;color:#9a96c0;font-weight:600}
#clvb td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}#clvb td.m{font-family:ui-monospace,monospace}
#clvb .x{float:right;background:none;border:none;font-size:18px;color:#9a96c0}`;

const btn = document.createElement('button'); btn.id = 'clvb-btn'; btn.textContent = '🪙 Coin Log vs BO';
const pn = document.createElement('div'); pn.id = 'clvb';
pn.innerHTML = `<button class="x" type="button" id="clvb-x">×</button>
  <h3>📒 Buku vs BO · 🪙 Coin Log <small>web</small></h3>
  <small>Coin Log <b>D 01:00:00 – D+1 00:59:59</b> vs BO Transaction New Record <b>Confirm</b>, jam confirm <b>D 00:00 – 23:59</b> WIB.
  Arah harus kebalik: <b>BO Credit = Coin Log Debit</b>, <b>BO Debit = Coin Log Credit</b>.</small>
  <div class="bar"><button type="button" id="clvb-prev">◀</button><input type="date" id="clvb-tgl"><button type="button" id="clvb-next">▶</button>
    <button type="button" id="clvb-go">🔍 Cek</button><span id="clvb-st"></span></div>
  <div class="bar"><span>📒 Buku:</span><input type="text" id="clvb-link" placeholder="Link Google Sheet buku web ini (https://docs.google.com/spreadsheets/d/…)" style="flex:1;min-width:260px;background:#0e0c20;color:#e8e6ff;border:1px solid #4b4590;border-radius:6px;padding:4px 6px;font:inherit">
    <button type="button" id="clvb-link-ok">💾 Simpan</button><button type="button" id="clvb-sa-t">🤖 Akun robot</button></div>
  <div id="clvb-sa" style="display:none;margin:-4px 0 8px"><small>Profile Chrome ini nggak login Google? Paste isi file kunci <b>.json</b> service account, terus buku di-<b>Bagikan</b> ke email robotnya (Viewer). Disimpan di browser ini aja.</small>
    <textarea id="clvb-sa-isi" rows="3" style="width:100%;background:#0e0c20;color:#e8e6ff;border:1px solid #4b4590;border-radius:6px;font:11px ui-monospace,monospace" placeholder='{"type":"service_account", …}'></textarea>
    <div class="bar" style="margin:4px 0"><button type="button" id="clvb-sa-ok">💾 Simpan kunci</button><button type="button" id="clvb-sa-del">🗑 Hapus kunci</button><small id="clvb-sa-inf"></small></div></div>
  <div id="clvb-buku"></div>
  <details id="clvb-det" style="margin-top:10px"><summary style="cursor:pointer;color:#9a96c0">🪙 Coin Log vs BO per TID</summary><div id="clvb-hasil"></div></details>`;
css.textContent += `#bv #clvb{position:static;display:block;width:auto;max-height:none;overflow:visible;box-shadow:none;margin-top:14px}#bv #clvb-x,#bv #clvb-link,#bv #clvb-link-ok,#bv #clvb-sa-t,#bv #clvb-sa{display:none!important}#bv #clvb-link-bar{display:none!important}`;
pn.prepend(css); HOST.mount.appendChild(pn); pn.style.display = 'block';
const linkBar = $('#clvb-link'); if(linkBar && linkBar.parentElement) linkBar.parentElement.id = 'clvb-link-bar';
const tglEl = $('#clvb-tgl'), st = $('#clvb-st'), hasilEl = $('#clvb-hasil'), bukuEl = $('#clvb-buku');
$('#clvb-link').value = linkBaca();
$('#clvb-link-ok').onclick = () => { const v = $('#clvb-link').value.trim(); if(v && !sheetId(v)){ st.className = 'bad'; st.textContent = '⚠ Link bukan Google Sheet'; return; } linkSimpan(v); st.className = ''; st.textContent = v ? '✓ Link buku disimpan buat ' + location.host : 'Link buku dihapus'; };
const saInfo = () => { const sa = saBaca(); $('#clvb-sa-inf').textContent = sa ? '✓ pakai robot: ' + sa.client_email : 'belum ada kunci (pakai login Google Chrome ini)'; };
$('#clvb-sa-t').onclick = () => { const d = $('#clvb-sa'); d.style.display = d.style.display === 'none' ? 'block' : 'none'; saInfo(); };
$('#clvb-sa-ok').onclick = () => { try{ const j = JSON.parse($('#clvb-sa-isi').value); if(!j.client_email || !j.private_key) throw 0; gmSet(SA_KEY, j); saToken = null; $('#clvb-sa-isi').value = ''; }catch(e){ $('#clvb-sa-inf').textContent = '⚠ bukan file kunci service account'; return; } saInfo(); };
$('#clvb-sa-del').onclick = () => { gmSet(SA_KEY, null); saToken = null; saInfo(); };
tglEl.value = hariWIB(1);
btn.onclick = () => { pn.style.display = pn.style.display === 'block' ? 'none' : 'block'; };
$('#clvb-x').onclick = () => { pn.style.display = 'none'; };
const setTgl = t => { if(t > hariWIB(0)) t = hariWIB(0); tglEl.value = t; };
$('#clvb-prev').onclick = () => setTgl(geser(tglEl.value || hariWIB(1), -1));
$('#clvb-next').onclick = () => setTgl(geser(tglEl.value || hariWIB(1), 1));
$('#clvb-go').onclick = () => jalan();

let H = null, HB = null, run = 0, tab = 'masalah';
async function jalan(){
  const tgl = tglEl.value; if(!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return;
  const id = ++run, t0 = Date.now(), aktif = () => id === run;
  $('#clvb-go').disabled = true; st.className = ''; H = null; HB = null; hasilEl.innerHTML = ''; bukuEl.innerHTML = '';
  try{ BO = HOST.bo(); GIGA = (await BO.jenis()).nama === 'GIGA'; }catch(e){ st.className = 'bad'; st.textContent = '⚠ ' + e.message; $('#clvb-go').disabled = false; return; }
  formCache = null; clUrlCache = null; TOK = '';
  await formBO().catch(() => {});
  let pLog = '⏳', pBO = '0/?', pBk = '⏳';
  const pBuku = HOST.buku ? HOST.buku().then(w => { pBk = '✓'; tulis(); return w; }, e => { pBk = '⚠'; tulis(); return e; }) : Promise.resolve(null);
  const tulis = () => { if(aktif()) st.textContent = `Coin Log ${pLog} · BO ${pBO} · Buku ${pBk}`; };
  tulis();
  try{
    const [cl, bo] = await Promise.all([
      tarikCoinLog(tgl).then(r => { pLog = '✓ ' + r.length + ' baris'; tulis(); return r; }),
      tarikBO(tgl, (a, b) => { pBO = a + '/' + b + ' jam'; tulis(); })
    ]);
    if(!aktif()) return;
    let r = cocokin(tgl, cl, bo);
    // Coin Log saja -> cari per TID di BO (maks 60). Ketemu + Confirm + jam confirm masuk tgl ini (trx lebih lama dari kemarin 20:00) -> ikut dicocokin.
    const cari = r.logSaja.slice(0, 60), hasilCari = new Map(); let n = 0;
    if(cari.length){
      await paralel(cari, 4, async x => {
        let v; try{ const b = await cariTidBO(x.tid, tgl); v = b ? b : 'nggak ada'; }catch(e){ v = 'gagal: ' + e.message; }
        hasilCari.set(kTid(x.tid), v);
        if(aktif()) st.textContent = `Cari TID Coin Log saja di BO ${++n}/${cari.length}…`;
      });
      if(!aktif()) return;
      const tambah = [...hasilCari.values()].filter(b => typeof b === 'object' && /^confirm/i.test(b.status));
      // v0.2.12: BO Cancelled (mis. promo yang cancel-nya lewat periode Coin Log) -> coin tgl ini beneran gerak, BO dianggap ikut Coin Log
      r.logSaja.forEach(x => { const b = hasilCari.get(kTid(x.tid)); if(!b || typeof b !== 'object' || !/cancel/i.test(b.status) || Math.abs(x.logNet) <= TOL) return;
        tambah.push(Object.assign({}, b, {debit: x.logNet > 0 ? x.logNet : 0, credit: x.logNet < 0 ? -x.logNet : 0, conf: jamGeser(x.t, -1), batal: true,
          notes: ((b.notes ? b.notes + ' · ' : '') + 'BO Cancelled, cancel-nya di luar periode Coin Log ini')})); });
      if(tambah.length) r = cocokin(tgl, cl, bo.concat(tambah));
      r.logSaja.forEach(x => { if(hasilCari.has(kTid(x.tid))) x.cari = hasilCari.get(kTid(x.tid)); });
    }
    if(!aktif()) return;
    const wb = await pBuku;
    if(!aktif()) return;
    if(wb && !wb.tabs && wb.message != null) HB = {err: wb.message};
    else if(wb){ try{ HB = await bukuVsBO(r, bacaBuku(wb, tgl)); }catch(e){ HB = {err: e.message}; } }
    else HB = {err: 'Buku belum kebaca — cek Link buku / cara baca buku di ⚙ Pengaturan web.'};
    if(HB && !HB.err && HB.user.length){
      H = r; renderBuku();
      try{ await lintasTanggal(HB, r, (a, b) => { if(aktif()) st.textContent = `🔁 Cari ID selisih di tanggal lain ${a}/${b}…`; }); }catch(e){ HB.ltErr = e.message; }
      if(!aktif()) return;
    }
    r.detik = ((Date.now() - t0) / 1000).toFixed(1);
    H = r; renderBuku(); tab = (r.arah.length + r.beda.length + r.logSaja.length + r.boSaja.length) ? 'masalah' : 'cocok';
    render();
    st.textContent = `✓ ${tgl} · ${r.detik} dtk`;
  }catch(e){
    if(!aktif()) return;
    st.className = 'bad'; st.textContent = '⚠ ' + e.message + ' — klik Cek lagi';
  }finally{ if(aktif()) $('#clvb-go').disabled = false; }
}
const ketCari = x => !x.cari ? '' : typeof x.cari === 'string' ? 'BO: ' + x.cari
  : `BO: ${x.cari.status || '?'} · confirm ${x.cari.conf} (Coin Log ${jamGeser(x.cari.conf, 1)}) · ${x.cari.user} · Dr ${rp(x.cari.debit)} / Cr ${rp(x.cari.credit)}`
    + (Math.abs((x.cari.debit - x.cari.credit) + x.logNet) <= TOL && x.logNet ? ' · ⚠ arah nggak kebalik' : '');
function baris(){
  const r = H, L = [];
  const p = (jenis, x) => L.push(Object.assign({jenis}, x));
  if(tab === 'masalah' || tab === 'arah') r.arah.forEach(x => p('Arah nggak kebalik', x));
  if(tab === 'masalah' || tab === 'beda') r.beda.forEach(x => p('Nominal beda', x));
  if(tab === 'masalah' || tab === 'log') r.logSaja.forEach(x => p('Coin Log saja', Object.assign({}, x, {ket: ketCari(x)})));
  if(tab === 'masalah' || tab === 'bo') r.boSaja.forEach(b => p('BO saja', {tid: b.tid, user: b.user, fm: b.fm, boDeb: b.debit, boKre: b.credit, boNet: b.debit - b.credit, conf: b.conf, trxT: b.trxT, ket: 'nggak ada di Coin Log ' + clAwal(r.tgl).slice(5) + ' – ' + clAkhir(r.tgl).slice(5)}));
  if(tab === 'besok') r.besok.forEach(b => p('Confirm besok', {tid: b.tid, user: b.user, fm: b.fm, boDeb: b.debit, boKre: b.credit, boNet: b.debit - b.credit, conf: b.conf, trxT: b.trxT, ket: 'Transaction Date ' + r.tgl + ', confirm ' + b.conf + ' → Coin Log tgl berikutnya'}));
  if(tab === 'cocok') r.cocok.forEach(x => p('Cocok', x));
  if(tab === 'nol') r.nol.forEach(x => p('Batal / net 0', Object.assign({}, x, {ket: 'Coin Log ' + x.n + ' baris, net 0 (BO nggak Confirm)'})));
  return L;
}
function render(){
  const r = H; if(!r){ hasilEl.innerHTML = ''; return; }
  const kartu = (k, judul, v, kls, sub) => `<div class="c klik${tab === k ? ' on' : ''}" data-tab="${k}"><small>${judul}</small><b class="${kls}">${v}</b>${sub ? '<small>' + sub + '</small>' : ''}</div>`;
  const nMasalah = r.arah.length + r.beda.length + r.logSaja.length + r.boSaja.length;
  const lewat = Object.entries(r.lewat).map(([t, o]) => `${esc(t)} ${o.n}× (${sgn(o.kre - o.deb)})`).join(' · ');
  const L = baris();
  hasilEl.innerHTML = `
    <div class="grid">
      <div class="c"><small>Coin Log ${esc(clAwal(r.tgl).slice(5))} – ${esc(clAkhir(r.tgl).slice(5))}</small><b>${r.nLog} baris</b><small>${r.nLogTid} TID dicocokin</small></div>
      <div class="c"><small>Saldo Coin Log</small><b>${rp(r.saldoAkhir)}</b><small>awal ${rp(r.saldoAwal)} · naik ${sgn(r.saldoAkhir - r.saldoAwal)}<br>trx Credit − Debit ${sgn(r.gerak)}${Math.abs(r.saldoAkhir - r.saldoAwal - r.gerak) > TOL ? ' · di luar trx (top up dll) ' + sgn(r.saldoAkhir - r.saldoAwal - r.gerak) : ''}</small></div>
      <div class="c"><small>BO confirm ${esc(r.tgl.slice(5))} 00:00 – 23:59</small><b>${r.nBO} TID</b></div>
      ${kartu('masalah', 'Total masalah', nMasalah, nMasalah ? 'bad' : 'ok', nMasalah ? 'efek coin ' + sgn(r.efArah + r.efBeda + r.efLogSaja - r.efBoSaja) : 'semua pas ✓')}
      ${kartu('cocok', 'Cocok (arah kebalik ✓)', r.cocok.length, 'ok')}
      ${kartu('arah', 'Arah nggak kebalik', r.arah.length, r.arah.length ? 'bad' : 'ok', r.arah.length ? sgn(r.efArah) : '')}
      ${kartu('beda', 'Nominal beda / dobel', r.beda.length, r.beda.length ? 'bad' : 'ok', r.beda.length ? sgn(r.efBeda) : '')}
      ${kartu('log', 'Coin Log saja', r.logSaja.length, r.logSaja.length ? 'warn' : 'ok', r.logSaja.length ? sgn(r.efLogSaja) : '')}
      ${kartu('bo', 'BO saja', r.boSaja.length, r.boSaja.length ? 'warn' : 'ok', r.boSaja.length ? 'efek ' + sgn(r.efBoSaja) : '')}
      ${kartu('besok', 'BO confirm besok (info)', r.besok.length, '', 'trx tgl ini, masuk Coin Log besok')}
      ${kartu('nol', 'Batal / net 0 (info)', r.nol.length, '', 'mis. PROMOTION + CANCEL, TID sama')}
    </div>
    ${lewat ? `<small>Coin Log tanpa TID (nggak dicocokin): ${lewat}</small>` : ''}
    <div class="bar"><b>${esc({masalah: 'Semua masalah', nol: 'Batal / net 0', cocok: 'Cocok', arah: 'Arah nggak kebalik', beda: 'Nominal beda / dobel', log: 'Coin Log saja', bo: 'BO saja', besok: 'BO confirm besok'}[tab])}</b> <small>(${L.length})</small>
      <span style="flex:1"></span><button type="button" id="clvb-copy">⧉ Salin tabel</button><button type="button" id="clvb-xlsx">⬇ Excel</button></div>
    ${L.length ? `<table><thead><tr><th>Jenis</th><th>TID</th><th>User</th><th>Coin Log</th><th class="n">CL Debit</th><th class="n">CL Credit</th><th>BO</th><th class="n">BO Debit</th><th class="n">BO Credit</th><th>Keterangan</th></tr></thead><tbody>
      ${L.slice(0, 1000).map(x => `<tr><td class="${/Cocok|Batal/.test(x.jenis) ? 'ok' : /saja|besok/.test(x.jenis) ? 'warn' : 'bad'}">${esc(x.jenis)}</td><td class="m">${esc(x.tid)}</td><td>${esc(x.user || '')}</td>
        <td>${x.t ? esc(x.tipe) + '<br><small>' + esc(x.t) + '</small>' : '-'}</td><td class="n">${x.logDeb ? rp(x.logDeb) : ''}</td><td class="n">${x.logKre ? rp(x.logKre) : ''}</td>
        <td>${x.conf ? esc(x.fm || '') + '<br><small>confirm ' + esc(x.conf) + '</small>' : '-'}</td><td class="n">${x.boDeb ? rp(x.boDeb) : ''}</td><td class="n">${x.boKre ? rp(x.boKre) : ''}</td>
        <td><small>${esc(x.ket || '')}</small></td></tr>`).join('')}
      </tbody></table>${L.length > 1000 ? '<small>… ditampilin 1.000 baris pertama, sisanya ada di Excel / Salin</small>' : ''}` : '<div class="ok" style="margin:6px 0">Nggak ada baris.</div>'}`;
}
const kolom = ['Jenis', 'TID', 'User', 'Coin Log tipe', 'Coin Log jam', 'CL Debit', 'CL Credit', 'BO fund method', 'BO confirm', 'BO Debit', 'BO Credit', 'Keterangan'];
const keBaris = x => [x.jenis, x.tid, x.user || '', x.tipe || '', x.t || '', x.logDeb || '', x.logKre || '', x.fm || '', x.conf || '', x.boDeb || '', x.boKre || '', x.ket || ''];
hasilEl.addEventListener('click', e => {
  const c = e.target.closest('.c.klik'); if(c){ tab = c.dataset.tab; render(); return; }
  if(e.target.closest('#clvb-copy')){ const L = baris(); salin([kolom, ...L.map(keBaris)].map(b => b.join('\t')).join('\n')); st.textContent = '✓ ' + L.length + ' baris disalin'; }
  if(e.target.closest('#clvb-xlsx')){
    const sh = (nama, L) => ({nama, kolom, baris: L.map(keBaris), uang: [5, 6, 9, 10]});
    const simpan = tab; const ambil = t => { tab = t; const L = baris(); tab = simpan; return L; };
    unduh(xlsx([sh('Masalah', ambil('masalah')), sh('Cocok', ambil('cocok')), sh('Confirm besok', ambil('besok'))]),
      'coinlog-vs-bo_' + HOST.nama() + '_' + H.tgl + '.xlsx');
  }
});

// ---------- 7. TAMPILAN BUKU ----------
const NOM = {promo: -1, rebate: -1, reff: -1};   // efek coin -> nominal (deposit / promo = coin keluar)
const boNom = b => b.credit ? 'Cr ' + rp(b.credit) : 'Dr ' + rp(b.debit);
function renderBuku(){
  const B = HB; if(!B){ bukuEl.innerHTML = ''; return; }
  if(B.err){ bukuEl.innerHTML = `<div class="c" style="margin:6px 0"><b class="bad" style="font-size:14px">📒 Buku: ${esc(B.err)}</b></div>`; return; }
  const c = B.coin, tgl = H.tgl, pas = Math.abs(c.selisih) <= TOL;
  const ln = (a, b, kls) => `<div style="display:flex;justify-content:space-between;gap:10px"><span>${a}</span><b class="${kls || ''}" style="font-size:13px;display:inline">${b}</b></div>`;
  const rek = [
    ...B.tot.map(o => [o.judul + (o.nBuku || o.nBO ? ` <small>(buku ${o.nBuku} · BO ${o.nBO})</small>` : ''), o.selisih]),
    ...(B.ltSelesai ? [['Per USER ID — lintas tanggal ✓ <small>(' + B.user.filter(x => x.lintas).length + ' ID)</small>', B.sLintas], ['Per USER ID — belum ketemu <small>(' + B.user.filter(x => !x.lintas).length + ' ID)</small>', B.sUser - B.sLintas]]
      : [['Per USER ID <small>(' + B.user.length + ' ID, tabel di bawah)</small>', B.sUser]]),
    ['Top up buku vs saldo Coin Log di luar trx', c.topup],
    ['Coin Log tanpa pasangan BO', c.logLain],
    ['Lain-lain / pembulatan', c.sisa]].filter(x => Math.abs(x[1]) > TOL);
  const kartuTot = o => { const k = NOM[o.kat] || (/:wd$/.test(o.kat) ? 1 : -1), bk = o.buku * k, bo = o.bo * k;
    return `<div class="c"><small>${esc(o.judul)}</small><b class="${Math.abs(o.selisih) <= TOL ? 'ok' : 'bad'}">${Math.abs(o.selisih) <= TOL ? 'PAS' : sgn(bk - bo)}</b>
      <small>buku ${rp(bk)} · BO ${rp(bo)}${o.kol ? '<br>' + esc(o.kol) : ''}</small></div>`; };
  const L = B.ltSelesai ? [...B.user].sort((a, b) => !!a.lintas - !!b.lintas) : B.user, MX = 300;
  const tr = x => { const n = Math.max(x.bo.length, x.buku.length, 1), out = [];
    for(let i = 0; i < n; i++){ const b = x.bo[i], y = x.buku[i];
      const dim = c => c && c.pas ? ' style="opacity:.45"' : '';
      out.push(`<tr style="${i ? '' : 'border-top:2px solid #3b3670;'}${x.lintas ? 'background:#0f2a1c' : ''}"><td${dim(b)}>${b ? esc(b.user) + (b.pas ? ' <small>= pas</small>' : '') : ''}</td><td class="n"${dim(b)}>${b ? boNom(b) : ''}</td>
        <td>${i ? '' : '<b class="' + (x.lintas ? 'ok' : '') + '" style="display:inline;font-size:13px">' + (x.lintas ? '✓ ' : '') + esc(x.user) + '</b>'}</td><td class="n ${x.lintas ? 'ok' : x.selisih > 0 ? 'warn' : 'bad'}">${i ? '' : '<b>' + sgn(x.selisih) + '</b>'}</td>
        <td class="n"${dim(y)}>${y && /up|cut/.test(y.jenis) ? rp(y.nominal) : ''}</td><td${dim(y)}>${y ? esc(y.tgl.slice(5)) : ''}</td><td${dim(y)}>${y ? esc(y.jam) : ''}</td><td${dim(y)}>${y ? esc(y.cs) : ''}</td>
        <td${dim(y)}>${y ? esc(y.user) + (y.pas ? ' <small>= pas</small>' : '') : ''}</td><td class="n"${dim(y)}>${y && !/up|cut/.test(y.jenis) ? rp(y.nominal) : ''}</td>
        <td><small>${y ? esc(y.kunci + ' · ' + y.tab + ' baris ' + y.row) + (y.ket ? ' · ' + esc(y.ket) : '') : ''}${b ? (y ? '<br>' : '') + 'BO TID ' + esc(b.tid) + ' · ' + esc(b.fm) + ' · confirm ' + esc(b.conf.slice(5)) + (b.notes ? ' · <b style="display:inline;font-size:11px;color:#c4b5fd">📝 ' + esc(b.notes) + '</b>' : '') + (b.dobel ? '<br><b style="display:inline;font-size:11px" class="bad">⚠ DOUBLE? sama ID + nominal: ' + esc(b.dobel) + '</b>' : '') : ''}${!i && x.ket && !x.lintas ? '<br><span class="warn">' + esc(x.ket) + '</span>' : ''}${!i && x.lintas ? '<br><b class="ok" style="display:inline;font-size:11px">✓ lintas tanggal ' + esc(x.lintasTgl) + ': ' + esc(x.lintas) + '</b>' : ''}${!i && !x.lintas && x.lintasCalon ? '<br><span style="color:#9a96c0">tanggal lain (nggak pas): ' + esc(x.lintasCalon) + '</span>' : ''}</small></td></tr>`); }
    return out.join(''); };
  bukuEl.innerHTML = `
    <div class="grid">
      <div class="c" style="grid-column:span 2"><small>🪙 COIN buku s/d ${esc(tgl)} vs Coin Log saldo akhir ${esc(clAkhir(tgl).slice(5))}</small><b class="${pas ? 'ok' : 'bad'}">${pas ? 'COIN PAS (0) ✓' : 'Selisih ' + sgn(c.selisih)}</b>
        ${ln('Coin buku', rp(c.buku))}${ln('Coin Log saldo akhir', rp(c.log))}${ln('Selisih kemarin (awal hari)', sgn(c.kmrn), Math.abs(c.kmrn) > TOL ? 'warn' : 'ok')}${ln('Selisih baru ' + esc(tgl.slice(5)), sgn(c.baru), Math.abs(c.baru) > TOL ? 'bad' : 'ok')}
        <small>Coin buku = ${esc(B.K.awalRef)} + UP / CUT − kolom bank, s/d ${esc(tgl)}${B.K.topup.length ? ' · top up: ' + B.K.topup.map(t => esc(t.tgl.slice(5)) + ' ' + sgn(t.amt)).join(', ') : ''}</small></div>
      <div class="c" style="grid-column:span 2"><small>Selisih baru ${esc(tgl.slice(5))} dari mana (coin, + = buku kelebihan coin)</small>
        ${rek.length ? rek.map(x => ln(x[0], sgn(x[1]), 'bad')).join('') : '<b class="ok" style="font-size:13px">nggak ada ✓</b>'}</div>
      ${B.tot.filter(o => o.nBuku || o.nBO).map(kartuTot).join('')}
    </div>
    <div class="bar"><b>🔎 Cari selisih per USER ID</b>${B.ltSelesai ? ' <b class="ok" style="display:inline;font-size:13px">✓ ' + L.filter(x => x.lintas).length + ' ID lintas tanggal (' + sgn(B.sLintas) + ')</b> · <b class="' + (L.some(x => !x.lintas) ? 'bad' : 'ok') + '" style="display:inline;font-size:13px">' + L.filter(x => !x.lintas).length + ' ID belum ketemu (' + sgn(B.sUser - B.sLintas) + ')</b>' : ' <small>🔁 nyari di tanggal lain…</small>'}${B.ltErr ? ' <small class="bad">⚠ ' + esc(B.ltErr) + '</small>' : ''}${L.some(x => x.dobel) ? ' <b class="bad" style="display:inline;font-size:13px">⚠ ' + L.filter(x => x.dobel).length + ' ID kemungkinan double adjust</b>' : ''} <small>(${L.length} ID · selisih ${sgn(B.sUser)} · semua selain payment gateway (QRISHOKI, WD QRISHOKI, NETZPAY, …) & promo / rebate / reff · adjustment ikut)</small><span style="flex:1"></span>
      <button type="button" id="clvb-bk-copy">⧉ Salin</button><button type="button" id="clvb-bk-xlsx">⬇ Excel</button></div>
    ${L.length ? `<table><thead><tr><th colspan="2" style="text-align:center">BO (confirm ${esc(tgl.slice(5))})</th><th>USER ID</th><th class="n">Selisih</th><th colspan="6" style="text-align:center">BUKU ${esc(tgl.slice(5))}</th><th></th></tr>
      <tr><th>Username</th><th class="n">Nominal</th><th></th><th class="n">Buku − BO</th><th class="n">UP / CUT</th><th>Date</th><th>Time</th><th>CS</th><th>User ID</th><th class="n">Nominal</th><th>Ket</th></tr></thead>
      <tbody>${L.slice(0, MX).map(tr).join('')}</tbody></table>${L.length > MX ? '<small>… ' + MX + ' ID pertama, sisanya di Excel / Salin</small>' : ''}`
      : '<div class="ok" style="margin:6px 0">✓ Semua USER ID pas (buku = BO).</div>'}`;
}
const bkKolom = ['BO Username', 'BO Nominal', 'BO TID', 'BO Notes', 'Double?', 'USER ID', 'Selisih (Buku − BO)', 'UP / CUT CREDIT', 'DATE', 'TIME', 'CS', 'USER ID', 'NOMINAL', 'Kolom / Tab', 'Lintas tanggal'];
const bkBaris = () => HB.user.flatMap(x => Array.from({length: Math.max(x.bo.length, x.buku.length, 1)}, (_, i) => { const b = x.bo[i], y = x.buku[i];
  return [b ? b.user : '', b ? (b.credit ? b.credit : -b.debit) : '', b ? b.tid : '', b ? b.notes || '' : '', b && b.dobel ? b.dobel : '', i ? '' : x.user, i ? '' : Math.round(x.selisih),
    y && /up|cut/.test(y.jenis) ? y.nominal : '', y ? y.tgl : '', y ? y.jam : '', y ? y.cs : '', y ? y.user : '', y && !/up|cut/.test(y.jenis) ? y.nominal : '', y ? y.kunci + ' · ' + y.tab + ' ' + y.row : '', i ? '' : x.lintas ? '✓ ' + x.lintasTgl + ': ' + x.lintas : '']; }));
bukuEl.addEventListener('click', e => {
  if(!HB || HB.err) return;
  if(e.target.closest('#clvb-bk-copy')){ const L = bkBaris(); salin([bkKolom, ...L].map(b => b.join('\t')).join('\n')); st.textContent = '✓ ' + L.length + ' baris disalin'; }
  if(e.target.closest('#clvb-bk-xlsx')){
    const ring = [['COIN buku s/d ' + H.tgl, Math.round(HB.coin.buku)], ['Coin Log saldo akhir', Math.round(HB.coin.log)], ['Selisih', Math.round(HB.coin.selisih)], ['Selisih kemarin', Math.round(HB.coin.kmrn)], ['Selisih baru', Math.round(HB.coin.baru)], ['', ''],
      ...HB.tot.map(o => [o.judul + ' (buku − BO, coin)', Math.round(o.selisih)]), ['Per USER ID', Math.round(HB.sUser)], ['Top up vs di luar trx', Math.round(HB.coin.topup)], ['Coin Log tanpa pasangan BO', Math.round(HB.coin.logLain)], ['Lain-lain', Math.round(HB.coin.sisa)]];
    unduh(xlsx([{nama: 'Ringkasan', kolom: ['', 'Coin'], baris: ring, uang: [1]}, {nama: 'Cari selisih', kolom: bkKolom, baris: bkBaris(), uang: [1, 6, 7, 12]}]),
      'buku-vs-bo_' + HOST.nama() + '_' + H.tgl + '.xlsx');
  }
});

// ---------- xlsx mini (zip STORE, tanpa library) ----------
const CRC = (() => { const t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return b => { let c = 0xFFFFFFFF; for(let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
function zip(files){
  const enc = new TextEncoder(), parts = [], cent = []; let off = 0;
  for(const [nama, isi] of files){
    const nm = enc.encode(nama), d = enc.encode(isi), crc = CRC(d), lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, nm.length, true);
    parts.push(lh.buffer, nm, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    cent.push(ch.buffer, nm); off += 30 + nm.length + d.length;
  }
  const cLen = cent.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cLen, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cent, e.buffer], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xlsx(sheets){
  const x = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const kol = i => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
  const sel = (v, i, n, s) => v === '' || v == null ? '' : typeof v === 'number' ? `<c r="${kol(i)}${n}"${s ? ' s="' + s + '"' : ''}><v>${v}</v></c>` : `<c r="${kol(i)}${n}" t="inlineStr"${s ? ' s="' + s + '"' : ''}><is><t>${x(v)}</t></is></c>`;
  const sheetXml = sh => { const u = new Set(sh.uang || []);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>`
      + [sh.kolom, ...sh.baris].map((b, j) => `<row r="${j + 1}">` + b.map((v, i) => sel(v, i, j + 1, j === 0 ? 1 : (u.has(i) && typeof v === 'number' ? 2 : 0))).join('') + '</row>').join('') + '</sheetData></worksheet>'; };
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>';
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + ns + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + ns + '"><sheets>'
      + sheets.map((sh, i) => `<sheet name="${x(sh.nama)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="${ns}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', styles],
    ...sheets.map((sh, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sh)])
  ]);
}
function unduh(blob, nama){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

} };
})(globalThis);
