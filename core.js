// MEGA GROUP SELISIH — logika Cek Buku (dipindah dari WD Auto Manager v2.75.5, hitungan sama persis).
// File ini murni hitungan (tanpa akses jaringan), bisa dites di Node.
(function (G) {
'use strict';

// ---------- util tanggal / angka ----------
const stHariWIB = mundur => new Date(Date.now() + 7 * 3600e3 - mundur * 864e5).toISOString().slice(0, 10);
const stGeser = (tgl, n) => { const [y, m, d] = tgl.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const stJamWIB = t => new Date(t + 7 * 3600e3).toISOString().slice(11, 16);
const slWIB = t => new Date(t + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
const formatRibuan = val => String(val).replace(/[^0-9]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const stRp = v => formatRibuan(Math.round(v)) || '0';
const clRp = v => { const neg = v < 0; v = Math.abs(Math.round(v * 100)); const r = Math.floor(v / 100), k = v % 100;
  return (neg ? '-' : '') + (formatRibuan(r) || '0') + (k ? ',' + String(k).padStart(2, '0') : ''); };
const angka = s => { const n = parseFloat(String(s).replace(/,/g, '')); return isNaN(n) ? null : n; };
const clAwal = t => t + ' 01:00:00', clAkhir = t => stGeser(t, 1) + ' 00:59:59';

// ---------- konstanta buku ----------
const BK_BLN = {jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,agt:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
const BK_ALIAS = {'QRIS HOKI':'QRISHOKI','QHOKI':'QRISHOKI','QRIS ANDA':'QRISANDA','ANDAPAY':'QRISANDA','ABCFASTPAY':'ABCFASTPY','ABC':'ABCFASTPY','OASIS':'OASISPAY','QRIS MVP':'NETZPAY','TSEL':'TELKOMSEL','CIMB':'CIMB NIAGA'};
// credit log yang udah ketutup buku / Transaction Summary (di luar ini + ada ID = calon selisih coin)
const BK_CL_BIASA = /^(deposit|qrishoki withdraw confirmed|promotion|reach to|cashrebate|refcomm|adjustment deposit|adjustment withdraw(al)?|withdraw)$/i;
const BK_CL_ADJ = /^(adjustment deposit|adjustment withdraw(al)?|withdraw)$/i;
const BK_TOL = 5;   // toleransi pembulatan coin (rebate BO pakai sen, buku dibulatkan)

// v1.3.3: adjNR = Transaction New Record "ALL Adjustment" (ada username). Manual Adjustment debit (tarik dari member)
// nggak pernah muncul di Credit Log, jadi UP / CUT buku dicocokkan ke sini dulu: UP (+) = debit, CUT (−) = credit.
function bkPasangAdj(upcut, cl, adjNR){
  const sisa = upcut.slice(), boSaja = [], low = v => String(v == null ? '' : v).trim().toLowerCase(), tidNR = new Set();
  let cocok = 0;
  for(const a of (adjNR || [])){
    const amt = a.debit || a.credit, arah = a.debit ? 1 : -1;
    const i = sisa.findIndex(y => Math.abs(y.amt) === amt && Math.sign(y.amt) === arah && low(y.user) && low(y.user) === low(a.user));
    if(i >= 0){ sisa.splice(i, 1); cocok++; if(a.tid) tidNR.add(a.tid); }
  }
  // WDM v2.72.2: 1 baris buku = gabungan beberapa Manual Adjustment 1 user (mis. tarik 121.500 − kembalikan 2.500 = UP 119.000)
  for(const y of sisa.slice()){
    if(!low(y.user)) continue;
    const L = (adjNR || []).filter(a => low(a.user) === low(y.user) && !(a.tid && tidNR.has(a.tid))).map(a => ({a, nilai:(a.debit || 0) - (a.credit || 0)}));
    if(L.length < 2) continue;
    const pas = bkSubset(L, y.amt);
    if(!pas || !pas.length) continue;
    sisa.splice(sisa.indexOf(y), 1); cocok++; pas.forEach(k => { if(k.a.tid) tidNR.add(k.a.tid); });
  }
  const userTid = {}; (adjNR || []).forEach(a => { if(a.tid) userTid[a.tid] = a.user; });
  for(const x of cl.filter(y => BK_CL_ADJ.test(y.tipe) && !tidNR.has(y.tid))){
    if(!x.user && userTid[x.tid]) x.user = userTid[x.tid];   // Credit Log nggak ada username -> ambil dari Transaction New Record
    // UP (+) = saldo agent tambah = Credit Log Credit · CUT (−) = saldo agent kurang = Credit Log Debit
    const arahOk = y => !x.arah || Math.sign(y.amt) === (/^credit$/i.test(x.arah) ? 1 : -1);
    let i = sisa.findIndex(y => Math.abs(y.amt) === x.amt && arahOk(y) && low(y.user) && (low(y.user) === low(x.tid) || low(y.user) === low(x.user)));
    if(i < 0 && !/^withdraw$/i.test(x.tipe)) i = sisa.findIndex(y => Math.abs(y.amt) === x.amt && arahOk(y));
    if(i >= 0){ sisa.splice(i, 1); cocok++; } else if(!/^withdraw$/i.test(x.tipe)) boSaja.push(x);   // WD biasa udah dicek di kartu Withdraw
  }
  return {bukuSaja:sisa, boSaja, cocok};
}
// tab transaksi = COIN HISTORY + tab yang baris 4-nya ada DATE & USER ID, nggak di-lock, bukan LOGIN / AKUN / NOMOR
function bkTabTrx(wb){
  const kunci = wb.lock || [];
  return Object.keys(wb.tabs).filter(n => n === 'COIN HISTORY' || (!kunci.includes(n) && !/^(LOGIN|AKUN|NOMOR)/.test(n) &&
    (h => h.includes('DATE') && h.includes('USER ID'))((wb.tabs[n][3] || []).map(bkUp))));
}
// kolom bank terakhir: dari G ke kanan sampai sebelum judul teks (NAME / BANK NAME / …) di baris 4
function bkKolAkhir(rows){
  const h = (rows || [])[3] || []; let c = 6;
  while(c + 1 < h.length && !(typeof h[c + 1] === 'string' && h[c + 1].trim() && isNaN(+h[c + 1].replace(/[.,]/g, '')))) c++;
  return c;
}
const bkSheetId = link => (String(link).match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/) || [])[1] || '';

// ---------- baca .xlsx (zip) tanpa library ----------
async function bkUnzip(buf, mau){
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = {}, dec = new TextDecoder();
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
const bkXml = s => String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,c)=>String.fromCharCode(+c)).replace(/&amp;/g,'&');
const bkKol = ref => { let n = 0; for(const ch of String(ref).replace(/[\d$]+/g,'')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
// semua tab: {tabs:{NAMA: rows[][]}, rumus:{NAMA:{A3:'…'}}, note} · angka tetap angka (tanggal = serial Excel)
async function bkWorkbook(buf){
  const f = await bkUnzip(buf, nm => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml|worksheets\/_rels\/[^/]+\.rels|comments[^/]*\.xml)$/.test(nm));
  const ss = [...(f['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => bkXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const rel = {};
  for(const m of (f['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship\b[^>]*>/g)){
    const id = (m[0].match(/Id="([^"]+)"/)||[])[1], tg = (m[0].match(/Target="([^"]+)"/)||[])[1];
    if(id && tg) rel[id] = 'xl/' + tg.replace(/^\/?xl\//,'').replace(/^\//,'');
  }
  const tabs = {}, rumus = {}, note = {};
  for(const m of (f['xl/workbook.xml'] || '').matchAll(/<sheet\b[^>]*>/g)){
    const nama = bkXml((m[0].match(/name="([^"]*)"/)||[])[1]||'').trim().toUpperCase(), path = rel[(m[0].match(/r:id="([^"]+)"/)||[])[1]], xml = f[path];
    if(!xml || /^(LOGIN|AKUN|NOMOR)/.test(nama)) continue;                       // tab login / akun nggak dibaca
    const srel = f[String(path).replace(/([^/]+)$/, '_rels/$1.rels')] || '';
    for(const cm of srel.matchAll(/Target="([^"]*comments[^"]*)"/g)){
      const cx = f['xl/' + cm[1].replace(/^(\.\.\/|\/?xl\/)/, '')] || '';
      for(const c of cx.matchAll(/<comment\b[^>]*ref="([A-Z]+\d+)"[^>]*>([\s\S]*?)<\/comment>/g))
        (note[nama] || (note[nama] = {}))[c[1]] = bkXml([...c[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
    }
    const rows = [], fr = {};
    for(const rm of xml.matchAll(/<row\b[^>]*?r="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)){
      const r = []; rows[+rm[1]-1] = r; if(!rm[2]) continue;
      for(const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
        const at = cm[1], ref = (at.match(/r="([A-Z]+\d+)"/)||[])[1]; if(!ref || !cm[2]) continue;
        const t = (at.match(/t="([^"]+)"/)||[])[1] || 'n', v = (cm[2].match(/<v>([\s\S]*?)<\/v>/)||[])[1], fx = (cm[2].match(/<f[^>]*>([\s\S]*?)<\/f>/)||[])[1];
        if(fx && +rm[1] <= 5) fr[ref] = bkXml(fx);
        let val = '';
        if(t === 's') val = ss[+v] || '';
        else if(t === 'inlineStr') val = bkXml([...cm[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
        else if(t === 'str' || t === 'e') val = bkXml(v || '');
        else if(t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else val = v == null ? '' : +v;
        r[bkKol(ref)] = val;
      }
    }
    for(let i = 0; i < rows.length; i++){ rows[i] = rows[i] || []; for(let k = 0; k < rows[i].length; k++) if(rows[i][k] === undefined) rows[i][k] = ''; }
    tabs[nama] = rows; rumus[nama] = fr;
  }
  return {tabs, rumus, note};
}
// rumus "G5:Q1052,WITHDRAW!G5:T1052,'SL WD BOT BCA'!G5:V1052" -> [{tab, c1, c2, r1, r2}]
function bkRange(fx, tabSendiri){
  const out = [];
  for(const m of String(fx||'').matchAll(/(?:(?:'([^']+)'|([A-Za-z][\w ]*?))!)?\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)/g)){
    const pre = m[0].includes('!') ? (m[1] || m[2] || '').trim().toUpperCase() : tabSendiri;
    out.push({tab:pre, c1:bkKol(m[3]), c2:bkKol(m[5]), r1:+m[4]-1, r2:+m[6]-1});
  }
  return out;
}
// tanggal buku: serial Excel / "2-Des-2026" / "02/12/2026" / "2026-12-02" -> "2026-12-02"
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
function bkKunci(s){
  let k = bkUp(s).replace(/[^A-Z0-9 \-]/g, '').replace(/^(BANK|E-?WALLET|PULSA|BCA BOT WD|BOT WD)\s+/, '').replace(/\s+\d+$/, '').trim();
  return BK_ALIAS[k] || k;
}
// v1.5.0 (WDM v2.77.0): BO UG -> "Payment Gateway / NETZPAY", "Promo / …" (GIGA: "Bank / BCA", "E-wallet / DANA")
const bkKunciBO = label => { const p = label.split(' / ').map(x => x.trim()); return bkKunci(/^(bank|e-?wallet|pulsa|crypto.*|payment gateway|promo)$/i.test(p[0]) ? (p[1] || p[0]) : p[0]); };
// label Transaction Summary -> option fund method Transaction New Record.
//   GIGA: value = label ("Bank / BCA") · UG: value kode (bank1268 / ewallet286 / pg_50), teksnya "BCA" / "OVO E-Wallet" / "ALL NETZPAY"
function bkOpsiFm(opts, label){
  const sama = opts.find(x => bkUp(x.value) === bkUp(label)); if(sama) return sama;
  const k = bkKunciBO(label), pg = /^payment gateway\s*\//i.test(label);
  const kOpt = o => bkKunci(bkUp(o.text).replace(/^ALL\s+/, '').replace(/\s+(E-?WALLET|PULSA)$/, ''));
  const cocok = opts.filter(o => !/^all$/i.test(o.value) && !/^\d+$/.test(o.value) && kOpt(o) === k);
  return cocok.find(o => pg === /^pg_/i.test(o.value)) || cocok[0];
}
const bkSama = (a, b) => { a = a.replace(/[\s-]/g,''); b = b.replace(/[\s-]/g,''); return a === b || (a.length >= 3 && b.startsWith(a)) || (b.length >= 3 && a.startsWith(b)); };

// baca buku tanggal tgl -> {kol:{KUNCI:{dep, wd, buku:[], luar:[], akun, tab}}, upcut:[], promo, rebate, info, tot, cum, coin}
function bkBaca(wb, tgl){
  const T = wb.tabs, coin = T['COIN HISTORY'];
  if(!coin) throw new Error('tab COIN HISTORY nggak ada di buku');
  const rA3 = (wb.rumus['COIN HISTORY'] || {}).A3 || '', rA1 = (wb.rumus['COIN HISTORY'] || {}).A1 || '';
  // v1.2.0: baca SEMUA tab transaksi (kecuali yang di-lock / LOGIN / AKUN / NOMOR) & SEMUA baris.
  // Rumus A3 / A1 cuma dipakai buat kolom bank; batas baris rumus (mis. 1334) diabaikan.
  const semua = bkTabTrx(wb);
  const rg = bkRange((rA3.split('-').slice(1).join('-')) || '', 'COIN HISTORY').filter(x => x.c1 > 0 && semua.includes(x.tab)).map(x => Object.assign(x, {r2:1e9}));
  semua.filter(n => !rg.some(x => x.tab === n)).forEach(n => rg.push({tab:n, c1:6, c2:bkKolAkhir(T[n]), r1:4, r2:1e9}));
  const rgA = semua.map(n => ({tab:n, c1:0, c2:0, r1:(rg.find(x => x.tab === n) || {r1:4}).r1, r2:1e9}));
  const kol = {}, upcut = [], info = {rumusA3:rA3, tab:[...new Set(rg.map(x => x.tab))]}, tot = {A:0, bank:0}, cum = {hari:{}}, batas = stGeser(tgl, -16);
  cum.semua = {};
  const kumul = (dt, k, v) => {
    if(!dt) return; const s = cum.semua[dt] || (cum.semua[dt] = {A:0, bank:0}); s[k] += v;
    if(dt < batas || dt > stHariWIB(0)) return; const h = cum.hari[dt] || (cum.hari[dt] = {A:0, bank:0}); h[k] += v;
  };
  let promo = null, rebate = null, reff = null;
  for(const g of rg){
    const rows = T[g.tab]; if(!rows) continue;
    const hi = Math.max(0, g.r1 - 1), H = (rows[hi] || []).map(bkUp);
    const ci = n => H.findIndex(c => c === n);
    const cD = ci('DATE') >= 0 ? ci('DATE') : 1, cU = ci('USER ID') >= 0 ? ci('USER ID') : 4, cT = ci('TIME'), cC = ci('CS');
    const cNama = H.findIndex((c, i) => i > g.c2 && /^(NAME|PHONE NUMBER|BANK NAME|TRANSACTION ID)$/.test(c));
    const r2 = rows[hi - 2] || [], r3 = rows[hi - 1] || [];
    let lbl = '';
    const label = [];
    for(let c = g.c1; c <= g.c2; c++){
      const a = bkUp(r2[c]); if(a) lbl = a;
      let L = lbl; if(!L || /^RATE$/.test(L)) L = bkUp(r3[c]) || L;
      label[c] = {kunci:bkKunci(L), akun:String(r3[c]||'').trim()};
    }
    for(let i = g.r1; i <= Math.min(g.r2, rows.length - 1); i++){
      const r = rows[i]; if(!r) continue;
      const dt = bkTgl(r[cD]); if(!dt) continue;
      if(dt !== tgl){ for(let c = g.c1; c <= g.c2; c++){ const v = Math.round(bkAngka(r[c])); if(v) kumul(dt, 'bank', v); } continue; }
      const user = String(r[cU] == null ? '' : r[cU]).trim();
      const nama = cNama >= 0 ? String(r[cNama]||'').trim() : String(r.filter(v => String(v).trim()).slice(-1)[0] || '').trim();
      const jam = cT >= 0 ? (typeof r[cT] === 'number' ? new Date(Math.round((r[cT] % 1) * 864e5)).toISOString().slice(11,19) : String(r[cT]||'').trim()) : '';
      const base = {tab:g.tab, row:i+1, user, jam, cs:cC >= 0 ? String(r[cC]||'').trim() : '', nama};
      for(let c = g.c1; c <= g.c2; c++){
        const v = Math.round(bkAngka(r[c])); if(!v) continue;
        tot.bank += v; kumul(tgl, 'bank', v);
        const L = label[c], x = kol[L.kunci] || (kol[L.kunci] = {kunci:L.kunci, dep:0, wd:0, wdRows:[], buku:[], luar:[], akun:new Set(), tab:new Set()});
        x.tab.add(g.tab); if(L.akun) x.akun.add(L.akun);
        const it = Object.assign({amt:Math.abs(v), akun:L.akun}, base);
        if(v < 0){ x.wd += -v; x.wdRows.push(it); continue; }
        if(user){ x.dep += v; x.buku.push(it); } else x.luar.push(it);
      }
    }
  }
  // kolom UP / CUT CREDIT (A) semua tab di rumus A1
  for(const g of rgA){
    const rows = T[g.tab]; if(!rows) continue;
    const H = (rows[Math.max(0, g.r1 - 1)] || []).map(bkUp), cD = H.indexOf('DATE') >= 0 ? H.indexOf('DATE') : 1, cU = H.indexOf('USER ID') >= 0 ? H.indexOf('USER ID') : 4;
    for(let i = g.r1; i <= Math.min(g.r2, rows.length - 1); i++){
      const r = rows[i]; if(!r) continue;
      const dt = bkTgl(r[cD]), v = Math.round(bkAngka(r[0])); if(!dt || !v) continue;
      kumul(dt, 'A', v);
      if(dt !== tgl) continue;
      tot.A += v;
      // UP / CUT yang langsung dipotong kolom bank di baris yang sama = efek coin 0 -> bukan credit log
      const kolBank = rg.filter(x => x.tab === g.tab).reduce((s, x) => { for(let c = x.c1; c <= x.c2; c++) s += Math.round(bkAngka(r[c])); return s; }, 0);
      if(v === kolBank) continue;
      const teks = r.map(bkUp).join(' | '), user = String(r[cU]||'').trim();
      const it = {tab:g.tab, row:i+1, amt:v, user, teks:r.filter(x => String(x).trim()).slice(1).map(x => String(x)).filter(x => !/^\d+(\.\d+)?$/.test(x)).join(' · ').slice(0, 120)};
      // v1.3.1: BONUS REFFERAL = Reff Comm BO (bukan promo); BONUS yang di-UP (+, ditarik balik: rek nggak valid / pelanggaran)
      // = Adjustment di BO (bukan promo) -> masuk UP / CUT biar dicocokkan ke Credit Log Adjustment.
      const tambah = (o, y) => ({amt:(o ? o.amt : 0) + v, rows:[...(o ? o.rows : []), y]});
      if(/REBATE/.test(teks)) rebate = tambah(rebate, it);
      else if(/REF+E?RR?AL|REFF\b|REFCOMM/.test(teks)) reff = tambah(reff, it);
      else if(/PROMOTION|PROMO\b/.test(teks) || (/BONUS/.test(teks) && v < 0)) promo = tambah(promo, it);
      else upcut.push(it);
    }
  }
  Object.values(kol).forEach(x => { x.akun = [...x.akun].join(' / '); x.tab = [...x.tab].join(', '); });
  return {kol, upcut, promo, rebate, reff, info, tot, cum, coin:bkCoinBuku(coin, rA3, cum.semua, tgl, (wb.note || {})['COIN HISTORY'] || {})};
}
// note di sel coin awal (E1) = catatan TOP UP, mis. "01/12 - 200JT / JUL"
function bkTopUp(teks, tgl){
  const out = [], th = +tgl.slice(0, 4), bl = +tgl.slice(5, 7);
  for(const m of String(teks || '').matchAll(/(\d{1,2})\s*[\/.]\s*(\d{1,2})(?:[\/.](\d{2,4}))?\s*[-–:=]?\s*(?:rp\.?\s*)?(\d[\d.,]*)\s*(jt|juta|m|miliar|rb|ribu|k)?\b([^\n]*)/gi)){
    const b = +m[2]; if(b < 1 || b > 12 || +m[1] < 1 || +m[1] > 31) continue;
    let y = m[3] ? +m[3] : th; if(y < 100) y += 2000; if(!m[3] && b - bl > 6) y--; if(!m[3] && bl - b > 6) y++;
    const u = (m[5] || '').toLowerCase(), x = u ? parseFloat(m[4].replace(',', '.')) : bkAngka(m[4]);
    const amt = Math.round(x * (/^(jt|juta)$/.test(u) ? 1e6 : /^(m|miliar)$/.test(u) ? 1e9 : /^(rb|ribu|k)$/.test(u) ? 1e3 : 1));
    if(amt) out.push({tgl:y + '-' + String(b).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0'), amt, ket:m[6].replace(/^[\s\/·-]+/, '').trim()});
  }
  return out;
}
// COIN BUKU per tanggal = rumus COIN HISTORY!A3 (E1 + A1 − SUM(kolom bank)) tapi cuma baris s/d tanggal itu
function bkCoinBuku(coin, rA3, semua, tgl, note){
  const pre = String(rA3 || '').replace(/^=/, '').split('-')[0], sel = ref => { const m = ref.match(/^([A-Z]+)(\d+)$/); return m ? bkAngka((coin[+m[2]-1] || [])[bkKol(m[1])]) : 0; };
  const refs = [...pre.replace(/\$/g, '').matchAll(/(^|[^A-Z0-9:!'])([A-Z]{1,3}\d+)(?![\d:(])/g)].map(m => m[2]).filter(x => x !== 'A1');
  const awalList = refs.length ? refs : ['E1'], awalRef = awalList.join(' + '), awal = awalList.reduce((s, x) => s + sel(x), 0);
  const topup = awalList.flatMap(x => bkTopUp((note || {})[x], tgl)), awalDi = z => awal - topup.reduce((s, t) => t.tgl > z ? s + t.amt : s, 0);
  const tglList = Object.keys(semua).filter(d => semua[d].A || semua[d].bank).sort();
  const sd = z => tglList.reduce((s, d) => d <= z ? s + semua[d].A - semua[d].bank : s, 0);
  const h = semua[tgl] || {A:0, bank:0};
  return {awal, awalRef, topup, awalTgl:awalDi(tgl), topupHari:topup.reduce((s, t) => t.tgl === tgl ? s + t.amt : s, 0),
    akhir:awalDi(tgl) + sd(tgl), kmrn:awalDi(stGeser(tgl, -1)) + sd(stGeser(tgl, -1)), gerak:h.A - h.bank,
    a3:bkAngka((coin[2] || [])[0]), a3Hitung:awal + sd('9999-12-31'), mulai:tglList[0] || '', sampai:tglList[tglList.length - 1] || ''};
}

// ---------- baca HTML BO (DOMParser dioper dari luar biar bisa dites) ----------
function parseSummary(doc){
  const tb = [...doc.querySelectorAll('table')].find(t => /fund method/i.test(t.textContent) && /total deposit/i.test(t.textContent));
  if(!tb) throw new Error('tabel Transaction Summary nggak ketemu (sesi BO habis?)');
  const th = [...tb.querySelectorAll('thead th')].map(x => x.textContent.trim().replace(/\s+/g,' ').toLowerCase());
  const k = re => th.findIndex(x => re.test(x));
  const K = {fm:k(/^fund method/), n:k(/^total transactions?/), dep:k(/^total deposit/), wd:k(/^total withdraw/), adjDep:k(/^total adj deposit/), adjWd:k(/^total adj withdraw/),
    cancel:k(/^total cancel promotion/), promo:k(/^total promotion/), rebate:k(/^total commi?ss?ion rebate/), winlose:k(/^total winlose rebate/), reff:k(/^total reff comm/), bonus:k(/^total bonus credit/)};
  if(K.fm < 0 || K.dep < 0 || K.wd < 0) throw new Error('kolom Transaction Summary berubah');
  const out = {fm:[], tot:null};
  tb.querySelectorAll('tr').forEach(tr => {
    const c = [...tr.children].map(x => x.textContent.trim().replace(/\s+/g,' '));
    if(c.length <= K.dep) return;
    const num = i => i >= 0 ? (angka(c[i]) || 0) : 0, label = c[K.fm];
    const x = {label, n:num(K.n), dep:num(K.dep), wd:num(K.wd), adjDep:num(K.adjDep), adjWd:num(K.adjWd), promo:num(K.promo), cancel:num(K.cancel), rebate:num(K.rebate), winlose:num(K.winlose), reff:num(K.reff), bonus:num(K.bonus)};
    if(/^total$/i.test(label)) out.tot = x;
    else if(label){ x.kunci = bkKunciBO(label.replace(/^\(QRISHOKI\)\s*/i, '')); x.qhWd = /^\(QRISHOKI\)/i.test(label); out.fm.push(x); }
  });
  if(!out.tot) throw new Error('baris Total di Transaction Summary nggak ketemu');
  return out;
}
// Credit Logs 1 hari buku (tgl 01:00:00 – besoknya 00:59:59), regex (sehari bisa 20 rb baris)
function parseCreditLog(s, tgl){
  const out = [], luar = [], a = clAwal(tgl), z = clAkhir(tgl);
  let saldo = null, lalu = null;
  for(const m of s.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)){
    const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => x[1].replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim());
    if(c.length < 8 || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(c[1])) continue;
    // v1.3.4: WD di luar window disimpen buat dicocokkan ke TID BO (WD confirm tgl ini, coin masuk tgl lain)
    if(c[1] < a || c[1] > z){ if(c[2] && /withdraw/i.test(c[3])) luar.push({t:c[1], tid:c[2], tipe:c[3], amt:Math.round(angka(c[4]) || angka(c[5]) || 0)}); continue; }
    const deb = angka(c[4]) || 0, kre = angka(c[5]) || 0, bal = angka(c[6]) || 0;
    if(!saldo) saldo = {akhir:bal, tAkhir:c[1], deb:0, kre:0, n:0, lompat:[], tanpaId:[]};
    // WDM v2.75.4: saldo loncat tanpa baris (top up) & baris tanpa TID
    if(lalu){ const j = lalu.bal - (bal - lalu.deb + lalu.kre); if(Math.abs(j) > 0.5) saldo.lompat.push({t:lalu.t, amt:j}); }
    lalu = {bal, deb, kre, t:c[1]};
    saldo.awal = bal + deb - kre; saldo.tAwal = c[1]; saldo.deb += deb; saldo.kre += kre; saldo.n++;
    if(!c[2]){ if(deb || kre) saldo.tanpaId.push({t:c[1], tipe:c[3], deb, kre, by:c[7]}); continue; }
    out.push({t:c[1], tid:c[2], tipe:c[3], amt:Math.round(deb || kre), arah:deb ? 'Debit' : 'Credit', by:c[7], biasa:BK_CL_BIASA.test(c[3])});
  }
  return {rows:out, luar, saldo, a, z, jalan:z > slWIB(Date.now())};
}
function parseDetail(doc){
  const t = [...doc.querySelectorAll('table')].sort((a,b) => b.querySelectorAll('tr').length - a.querySelectorAll('tr').length)[0];
  if(!t) return [];
  const th = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim().toLowerCase());
  const k = (re, def) => { const i = th.findIndex(x => re.test(x)); return i >= 0 ? i : def; };
  const K = {tid:k(/transaction id/,2), user:k(/^username/,4), bank:k(/bank details/,8), credit:k(/^credit/,12), jam:k(/co[mn]firmed.*time|rejected time/,14), trx:k(/transaction date/,1)};
  const c = (tr, i) => tr.children[i] ? tr.children[i].textContent.trim().replace(/\s+/g,' ') : '';
  const wkt = s => (String(s).match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/) || [''])[0];
  return [...t.querySelectorAll('tbody tr')].filter(tr => tr.children.length > 8).map(tr => ({
    tid:c(tr, K.tid).split(' ')[0], user:c(tr, K.user).split(' ')[0], amt:Math.round(angka(c(tr, K.credit)) || 0), akun:c(tr, K.bank), jam:c(tr, K.jam),
    trxT:wkt(c(tr, K.trx)), conf:wkt(c(tr, K.jam))
  })).filter(x => x.user && x.amt > 0);
}
// Transaction New Record apa adanya (semua fund method) -> [{tid, user, fm, debit, credit, conf, notes}]
function parseNR(doc){
  const t = [...doc.querySelectorAll('table')].sort((a,b) => b.querySelectorAll('tr').length - a.querySelectorAll('tr').length)[0];
  if(!t) return [];
  const th = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim().toLowerCase());
  const k = (re, def) => { const i = th.findIndex(x => re.test(x)); return i >= 0 ? i : def; };
  const K = {tid:k(/transaction id/,2), user:k(/^username/,4), fm:k(/fund method/,7), deb:k(/^debit/,11), kre:k(/^credit/,12), jam:k(/co[mn]firmed.*time|rejected time/,14), note:k(/^notes?/,15)};
  const c = (tr, i) => tr.children[i] ? tr.children[i].textContent.trim().replace(/\s+/g,' ') : '';
  return [...t.querySelectorAll('tbody tr')].filter(tr => tr.children.length > 8).map(tr => ({
    tid:c(tr, K.tid).split(' ')[0], user:c(tr, K.user).split(' ')[0], fm:c(tr, K.fm), debit:Math.round(angka(c(tr, K.deb)) || 0), credit:Math.round(angka(c(tr, K.kre)) || 0),
    conf:(c(tr, K.jam).match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/) || [''])[0], notes:c(tr, K.note)
  })).filter(x => x.user);
}
// WD yang udah di-confirm lalu di-adjust balik ke member (Manual Adjustment kredit, username + nominal sama) = bukan selisih.
// adj = Transaction New Record "ALL Adjustment" tgl D · wdD / wdD0 = WD Confirm tgl D / D-1 (wdD0 boleh null)
function bkWdAdjust(adj, wdD, wdD0){
  const kol = l => (l || []).filter(y => !/adjust/i.test(y.fm) && (y.debit || y.credit)).map(y => Object.assign({amt:y.debit || y.credit}, y));
  const kolam = [kol(wdD), kol(wdD0)], pairs = [], sisa = [];
  for(const a of (adj || []).filter(y => /adjust/i.test(y.fm) && y.credit > 0)){
    let p = null;
    for(const [i, L] of kolam.entries()){
      const j = L.findIndex(y => y.user.toLowerCase() === a.user.toLowerCase() && y.amt === a.credit && (!a.conf || !y.conf || y.conf <= a.conf));
      if(j >= 0){ p = Object.assign({hariIni:i === 0}, L.splice(j, 1)[0]); break; }
    }
    if(p) pairs.push({user:a.user, amt:a.credit, tid:a.tid, notes:a.notes, conf:a.conf, wdTid:p.tid, wdFm:p.fm, wdConf:p.conf, hariIni:p.hariIni});
    else sisa.push(a);
  }
  // dikembalikan lalu ditarik manual lagi (Adjustment kredit + debit, username + nominal sama) = saling nutup
  const tarik = (adj || []).filter(y => /adjust/i.test(y.fm) && y.debit > 0);
  for(const a of sisa.slice()){
    const j = tarik.findIndex(y => y.user.toLowerCase() === a.user.toLowerCase() && y.debit === a.credit);
    if(j < 0) continue;
    const t = tarik.splice(j, 1)[0]; sisa.splice(sisa.indexOf(a), 1);
    pairs.push({user:a.user, amt:a.credit, tid:a.tid, tid2:t.tid, notes:a.notes + ' + ' + t.notes, conf:a.conf, hariIni:false, netral:true});
  }
  return {pairs, sisa};
}
// pasang hasil bkWdAdjust ke kartu Withdraw. Refund yang udah dicatat di UP / CUT CREDIT buku (WD-nya tetap ada di buku) nggak dikurangin.
function bkWdPakaiAdjust(r, wa){
  const w = r.wd; if(!w) return;
  const upcut = ((r.coinH || {}).upcut || []).slice(), low = v => String(v == null ? '' : v).trim().toLowerCase();
  for(const p of wa.pairs){
    const i = upcut.findIndex(y => Math.abs(y.amt) === p.amt && low(y.user) === low(p.user));
    p.diBuku = i >= 0; if(i >= 0) upcut.splice(i, 1);
  }
  const pakai = wa.pairs.filter(x => !x.diBuku);
  wa.pakai = pakai; wa.tid = new Set(pakai.flatMap(x => x.tid2 ? [x.tid, x.tid2] : [x.tid]));
  wa.amt = pakai.filter(x => x.hariIni && !x.netral).reduce((s, x) => s + x.amt, 0); wa.n = pakai.filter(x => x.hariIni && !x.netral).length;
  w.wdAdj = wa; bkWdSel(w);
}
// Adj Withdraw bisa dicatat di kolom WD buku ATAU di UP / CUT CREDIT. Pilih yang selisihnya lebih kecil.
function bkWdSel(w){
  const bo = w.bo - (w.wdAdj ? w.wdAdj.amt : 0), s1 = w.buku - bo - w.adj, s2 = w.buku - bo;
  w.tanpaAdj = w.adj > 0 && Math.abs(s2) < Math.abs(s1);
  w.sel = w.tanpaAdj ? s2 : s1; w.pas = w.sel === 0;
}

// ---------- CARI ID SELISIH (v1.1.0) ----------
// BO ngitung deposit per tanggal CONFIRM. Trx yang dibuat jelang tengah malam & di-confirm lewat 00:00 = "nyebrang":
//   masuk  = ada di BO tgl D tapi Transaction Date-nya tgl sebelumnya -> buku biasanya udah nyatet di tgl sebelumnya (Buku − BO jadi minus)
//   keluar = Transaction Date tgl D tapi BO confirm tgl D+1          -> buku nyatet di D, BO baru ngitung besoknya (Buku − BO jadi plus)
const tglJam = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + ' ' + s.slice(11) : '-';
// cari user + nominal di buku (semua kolom deposit) di beberapa tanggal -> [{tgl, kunci, tab, row}]
function bkCariBuku(wb, tglList, user, amt){
  const out = [], u = String(user).trim().toLowerCase();
  for(const t of tglList){
    let B; try{ const C = wb._cache || (wb._cache = {}); B = C[t] || (C[t] = bkBaca(wb, t)); }catch(e){ continue; }
    for(const x of Object.values(B.kol)) for(const y of x.buku) if(y.amt === amt && String(y.user).trim().toLowerCase() === u) out.push({tgl:t, kunci:x.kunci, tab:y.tab, row:y.row});
  }
  return out;
}
const jarakTeks = (a, b) => {   // levenshtein kecil buat deteksi salah ketik ID
  a = a.toLowerCase(); b = b.toLowerCase(); if(Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({length:a.length + 1}, (_, i) => [i]); for(let j = 1; j <= b.length; j++) d[0][j] = j;
  for(let i = 1; i <= a.length; i++) for(let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return d[a.length][b.length];
};
// subset trx yang jumlahnya pas sama selisih (trx nyebrang biasanya sedikit)
function cariSubset(items, target){
  if(!items.length || items.length > 20) return null;
  const n = items.length;
  for(let m = 1; m < (1 << n); m++){
    let s = 0; for(let i = 0; i < n; i++) if(m & (1 << i)) s += items[i].nilai;
    if(s === target) return items.filter((_, i) => m & (1 << i));
  }
  return null;
}
// x = kartu deposit nggak pas · listD = BO tgl D · listD1 = BO tgl D+1 (null kalau D = hari ini) · perId = buku nyatet per ID
function bkCariSelisih(x, tgl, listD, listD1, wb, perId){
  const D0 = stGeser(tgl, -1), D1 = stGeser(tgl, 1), temuan = [], s = x.buku - x.bo;
  const masuk = listD.filter(y => y.trxT && y.trxT.slice(0, 10) < tgl);
  const keluar = (listD1 || []).filter(y => y.trxT && y.trxT.slice(0, 10) === tgl);
  const alasanMasuk = y => `Transaction Date ${tglJam(y.trxT)}, confirm BO ${tglJam(y.conf)} → BO hitung tgl ${tgl.slice(8)}, buku catat tgl ${y.trxT.slice(8, 10)}`;
  const alasanKeluar = y => `Transaction Date ${tglJam(y.trxT)}, confirm BO ${tglJam(y.conf)} → buku catat tgl ${tgl.slice(8)}, BO baru hitung tgl ${y.conf.slice(8, 10)}`;
  if(perId){
    // buku per ID: kasih alasan buat tiap baris yang nggak cocok
    const cc = bkCocok(x.bukuRows, listD);
    for(const y of cc.boSaja){
      const k = masuk.find(z => z.tid === y.tid);
      const bk = bkCariBuku(wb, [D0, tgl, D1], y.user, y.amt).filter(z => !(z.tgl === tgl && z.kunci === x.kunci));
      let alasan, yakin = true;
      if(k) alasan = alasanMasuk(k) + (bk.length ? ` (ada di buku tgl ${bk[0].tgl.slice(8)} ${bk[0].tab} baris ${bk[0].row})` : '');
      else if(bk.length) alasan = bk[0].tgl === tgl ? `di buku masuk kolom ${bk[0].kunci} (${bk[0].tab} baris ${bk[0].row}), bukan ${x.kunci}` : `di buku dicatat tgl ${bk[0].tgl.slice(8)} (${bk[0].kunci} · ${bk[0].tab} baris ${bk[0].row})`;
      else {
        const mirip = cc.bukuSaja.find(z => String(z.user).toLowerCase() === y.user.toLowerCase()) || cc.bukuSaja.find(z => z.amt === y.amt && jarakTeks(String(z.user), y.user) <= 2);
        if(mirip && String(mirip.user).toLowerCase() === y.user.toLowerCase()) alasan = `nominal beda: buku ${stRp(mirip.amt)} (${mirip.tab} baris ${mirip.row}), BO ${stRp(y.amt)}`;
        else if(mirip){ alasan = `kemungkinan salah ketik ID: buku "${mirip.user}" (${mirip.tab} baris ${mirip.row}), BO "${y.user}"`; yakin = false; }
        else { alasan = 'nggak ada di buku tgl ' + D0.slice(8) + '–' + D1.slice(8) + ' — belum diinput?'; yakin = false; }
      }
      temuan.push({arah:'bo', user:y.user, amt:y.amt, tid:y.tid, akun:y.akun, alasan, yakin, detail:'TID ' + y.tid + ' · confirm ' + tglJam(y.conf)});
    }
    let lewat = 0;
    for(const y of cc.bukuSaja){
      const k = keluar.find(z => z.user.toLowerCase() === String(y.user).toLowerCase() && z.amt === y.amt);
      const mirip = cc.boSaja.find(z => z.user.toLowerCase() === String(y.user).toLowerCase()) || cc.boSaja.find(z => z.amt === y.amt && jarakTeks(String(y.user), z.user) <= 2);
      let alasan, yakin = true;
      if(k) alasan = alasanKeluar(k);
      else if(mirip){ lewat += y.amt; continue; }   // udah dijelasin di baris BO-nya
      else {
        const lain = listD.find(z => z.user.toLowerCase() === String(y.user).toLowerCase() && z.amt === y.amt);
        if(lain){ alasan = 'di BO trx ini fund method lain / udah kepasang dobel di buku — cek manual'; yakin = false; }
        else { alasan = 'nggak ada di BO tgl ' + tgl.slice(8) + (listD1 ? ' / ' + D1.slice(8) : '') + ' (Confirm) — cek ID / nominal / status di BO'; yakin = false; }
      }
      temuan.push({arah:'buku', user:y.user, amt:y.amt, tid:k ? k.tid : '', akun:y.akun, alasan, yakin, detail:`${y.tab} baris ${y.row}${y.jam ? ' · ' + y.jam : ''}${y.cs ? ' · ' + y.cs : ''}`, nama:y.nama});
    }
    const jelas = lewat + temuan.reduce((t, z) => t + (z.arah === 'buku' ? z.amt : -z.amt), 0);
    return {perId:true, temuan, selisih:s, sisa:s - jelas, nMasuk:masuk.length, nKeluar:keluar.length};
  }
  // buku nyatet total (QRIS / PG): cari kombinasi trx nyebrang yang jumlahnya pas sama selisih
  const kand = masuk.map(y => ({y, nilai:-y.amt, arah:'masuk'})).concat(keluar.map(y => ({y, nilai:y.amt, arah:'keluar'})));
  const pas = s ? cariSubset(kand, s) : [];
  const pakai = pas || kand;
  for(const k of pakai) temuan.push({arah:k.arah === 'masuk' ? 'bo' : 'buku', user:k.y.user, amt:k.y.amt, tid:k.y.tid, akun:k.y.akun,
    alasan:(k.arah === 'masuk' ? alasanMasuk(k.y) : alasanKeluar(k.y)), yakin:!!pas, detail:'TID ' + k.y.tid});
  const jelas = pas ? s : 0;
  return {perId:false, temuan, selisih:s, sisa:s - jelas, ketemu:!!pas, nMasuk:masuk.length, nKeluar:keluar.length};
}
// ---------- WD Auto Manager v2.70 – v2.75.5 ----------
const normTid = s => String(s||'').trim().split('-',1)[0].trim().split(/\s+/)[0].toUpperCase();
// subset kandidat yang jumlahnya pas sama target (target 0 -> [])
function bkSubset(items, target){
  if(!target) return [];
  if(!items.length || items.length > 20) return null;
  for(let m = 1; m < (1 << items.length); m++){
    let t = 0; for(let i = 0; i < items.length; i++) if(m & (1 << i)) t += items[i].nilai;
    if(t === target) return items.filter((_, i) => m & (1 << i));
  }
  return null;
}
// HTML Transaction New Record (1 potong jam) dibaca pakai regex -> [{tid, user, debit, credit, fm, trxT, conf, pg}]
// pg = WD Payment Gateway (2 jam di kolom waktu "… <br> -: …" atau fund method "(QRISHOKI) …")
const NR_JAM2 = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\s*<br\s*\/?>\s*-:\s*\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/;
function parseNRJam(html){
  let s = String(html || ''); const i = s.indexOf('<tbody'); if(i < 0) return [];
  let z = s.indexOf('<tfoot', i); if(z < 0) z = s.lastIndexOf('</tbody>');
  s = s.slice(i, z > i ? z : s.length).replace(/<!--[\s\S]*?-->/g, '');
  const re = /<tr[^>]*>\s*<td[^>]*>\s*\d+\s*<\/td>/g, pos = [], out = []; let m; while((m = re.exec(s))) pos.push(m.index);
  for(let k = 0; k < pos.length; k++){
    const seg = s.slice(pos[k], k + 1 < pos.length ? pos[k + 1] : s.length);
    const a = [...seg.matchAll(/class="amount_font[^"]*"[^>]*>([^<]*)</g)].map(x => Math.round(parseFloat(x[1].replace(/,/g,'').trim()) || 0));   // [Debit, Credit]
    const um = seg.match(/member_details\/[^"'>]*["'][^>]*>([\s\S]*?)<\/a>/);
    const user = um ? (um[1].replace(/<[^>]+>/g,' ').trim().split(/\s+/).filter(w => !/^new$/i.test(w))[0] || '') : '';   // label "New" dibuang
    const tid = ((seg.match(/form\/[^"']*["'][^>]*>\s*([A-Za-z0-9]{5,})\s*<\/a>/) || seg.match(/>\s*(\d{5,})\s*<\/a>/) || [])[1] || '');
    let fm = (seg.match(/<td align="center">\s*([^<]+?)\s*<\/td>/) || [])[1];
    if(fm) fm = fm.trim();
    else { const c = seg.split(/<td\b/).slice(1); fm = c[7] ? c[7].slice(c[7].indexOf('>') + 1, c[7].indexOf('</td>')).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim() : ''; }
    const jam = seg.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/g) || [];
    out.push({tid, user, debit:a[0] || 0, credit:a[1] || 0, fm, trxT:jam[0] || '', conf:jam[jam.length - 1] || '', pg:NR_JAM2.test(seg) || /^\(QRISHOKI\)/i.test(fm)});
  }
  return out;
}
// WDM v2.74.0 COIN LOG vs BO PER TID. Coin Log tgl D (01:00:00 – besoknya 00:59:59) vs BO Transaction New Record semua jenis · Confirm · ALL.
// Credit Log PROMOTION / REACH TO / CASHREBATE / REFCOMM nggak ada di Transaction New Record -> dicek lewat total.
function bkLogVsBO(cl, bo){
  const lewat = /^(promotion|reach to|cashrebate|refcomm)$/i;
  bo = bo.filter(x => !/rebate|commission|promo|bonus|reff?\b|refer|refcomm|reach/i.test(x.fm));
  const C = cl.filter(x => x.tid && !lewat.test(x.tipe)), mB = new Map(bo.map(x => [normTid(x.tid), x])), mC = new Map();
  C.forEach(x => { const k = normTid(x.tid); (mC.get(k) || mC.set(k, []).get(k)).push(x); });
  const logLebih = [], boLebih = [], beda = [];
  for(const [k, L] of mC){
    const b = mB.get(k);
    if(!b){ logLebih.push(...L); continue; }
    const tot = L.reduce((t, x) => t + x.amt, 0), nb = b.debit || b.credit;
    if(Math.abs(tot - nb) > BK_TOL) beda.push({tid:L[0].tid, user:b.user, log:tot, bo:nb, tipe:L[0].tipe, t:L[0].t, fm:b.fm});
    if(L.length > 1) beda.push({tid:L[0].tid, user:b.user, log:tot, bo:nb, tipe:L.map(x => x.tipe).join(' + '), t:L[0].t, fm:b.fm, dobel:L.length});
  }
  for(const [k, b] of mB) if(!mC.has(k)) boLebih.push(b);
  const efek = x => /^debit$/i.test(x.arah) ? -x.amt : x.amt;   // Credit Log Credit = coin agent nambah
  return {logLebih, boLebih, beda, nLog:C.length, nBO:bo.length,
    logAmt:logLebih.reduce((t, x) => t + efek(x), 0), boAmt:boLebih.reduce((t, x) => t + (x.debit || 0) - (x.credit || 0), 0)};
}
// WDM v2.71 – v2.75.1 WD PER ID + NYEBRANG TENGAH MALAM. BO ngitung WD per tanggal CONFIRM, Coin Log per jam confirm
// (01:00:00 – besoknya 00:59:59), buku per tanggal transaksi.
// listD / listD1 / listD0 = BO WD Confirm tgl D / D+1 (null kalau D = hari ini) / D−1 (Transaction New Record Debit, per jam)
function bkWdCari(r, listD, listD1, wb, tgl, listD0){
  const low = v => String(v == null ? '' : v).trim().toLowerCase(), D0 = stGeser(tgl, -1), D1 = stGeser(tgl, 1), clZ = clAkhir(tgl);
  const wa = r.wdAdj, buang = new Set(wa && wa.pakai ? wa.pakai.filter(x => x.hariIni && !x.netral).map(x => x.wdTid) : []);
  let B = listD.filter(x => !(x.tid && buang.has(x.tid)));          // WD yang di-adjust balik udah dikurangin dari BO
  const cut = ((r.coinH || {}).upcut || []).filter(y => y.amt < 0).slice();   // Adj Withdraw yang dicatat di UP / CUT CREDIT
  B = B.filter(x => { if(!/adjust/i.test(x.fm)) return true; const j = cut.findIndex(y => -y.amt === x.amt && low(y.user) === low(x.user)); if(j < 0) return true; cut.splice(j, 1); return false; });
  if(r.wd.tanpaAdj) B = B.filter(x => !/adjust/i.test(x.fm));
  // buku: kolom WD yang isinya 1 baris total (mis. AUTOWD "WD QH") = WD Payment Gateway
  const per = {}; r.wd.rows.forEach(y => { (per[y.kunci] || (per[y.kunci] = [])).push(y); });
  const lump = Object.keys(per).filter(k => per[k].length <= 5 && per[k].reduce((s, y) => s + y.amt, 0) / per[k].length > 20e6);
  const pgD = B.filter(x => x.pg), pgD1 = (listD1 || []).filter(x => x.pg);
  B = B.filter(x => !x.pg);
  const temuan = [], nyb = {keluar:0, masuk:0, keluarLog:0, masukLog:0, nKeluar:0, nMasuk:0};
  const alasanK = y => `Transaction Date ${tglJam(y.trxT)}, confirm BO ${tglJam(y.conf)} → buku catat tgl ${tgl.slice(8)}, BO hitung tgl ${y.conf.slice(8, 10)}` + (y.conf > clZ ? ' · Coin Log juga masuk tgl ' + y.conf.slice(8, 10) : ' · Coin Log tetap tgl ' + tgl.slice(8));
  const alasanM = y => `Transaction Date ${tglJam(y.trxT)}, confirm BO ${tglJam(y.conf)} → BO hitung tgl ${tgl.slice(8)}, buku catat tgl ${y.trxT.slice(8, 10)}`;
  // ---- PG: buku 1 baris total. Dua cara hitung, dipakai yang pas: (1) per tanggal confirm = BO apa adanya,
  //      (2) per tanggal transaksi = BO − WD PG kemarin yang di-confirm hari ini + WD PG hari ini yang di-confirm besok
  const pgM = pgD.filter(y => y.trxT && y.trxT.slice(0, 10) < tgl), pgK = pgD1.filter(y => y.trxT && y.trxT.slice(0, 10) === tgl);
  const pg = {kunci:lump, buku:lump.reduce((s, k) => s + per[k].reduce((a, y) => a + y.amt, 0), 0), bo:pgD.reduce((s, x) => s + x.amt, 0), boN:pgD.length,
    masuk:pgM.reduce((s, y) => s + y.amt, 0), nMasuk:pgM.length, keluar:pgK.reduce((s, y) => s + y.amt, 0), nKeluar:pgK.length, adaD1:!!listD1};
  pg.selisih = pg.buku - pg.bo; pg.nyb = pg.keluar - pg.masuk; pg.selTrx = pg.selisih - pg.nyb;
  pg.pakaiTrx = !!pg.selisih && !!pg.nyb && Math.abs(pg.selTrx) < Math.abs(pg.selisih);
  if(pg.pakaiTrx){
    pgM.forEach(y => temuan.push({bagian:'WD PG', arah:'bo', user:y.user, amt:y.amt, yakin:true, nyebrang:true, alasan:alasanM(y), detail:'TID ' + y.tid + ' · ' + y.fm}));
    pgK.forEach(y => { if(y.conf > clZ) nyb.keluarLog += y.amt; temuan.push({bagian:'WD PG', arah:'buku', user:y.user, amt:y.amt, yakin:true, nyebrang:true, alasan:alasanK(y), detail:'TID ' + y.tid + ' · ' + y.fm}); });
  }
  // ---- per ID (WD manual / BOT)
  const bukuRows = r.wd.rows.filter(y => y.user && !lump.includes(y.kunci));
  const cc = bkCocok(bukuRows, B);
  const wdBuku = {};
  const bukuTgl = t => { if(wdBuku[t]) return wdBuku[t]; try{ const K = bkBaca(wb, t); wdBuku[t] = Object.values(K.kol).flatMap(x => (x.wdRows || []).map(y => Object.assign({kunci:x.kunci}, y))); }catch(e){ wdBuku[t] = []; } return wdBuku[t]; };
  const d1 = (listD1 || []).filter(x => !x.pg).slice();
  const d0 = (listD0 || []).filter(x => !x.pg).slice();
  for(const y of cc.bukuSaja.slice()){
    // buku tgl D, BO confirm kemarin (mis. confirm 23:59, buku nyatet besoknya)
    const k = d0.findIndex(z => low(z.user) === low(y.user) && z.amt === y.amt);
    if(k >= 0){
      const z = d0.splice(k, 1)[0]; cc.bukuSaja.splice(cc.bukuSaja.indexOf(y), 1); nyb.keluar += y.amt; nyb.nKeluar++;
      temuan.push({bagian:'WD ' + y.kunci, arah:'buku', user:y.user, amt:y.amt, yakin:true, nyebrang:true, alasan:`confirm BO ${tglJam(z.conf)} → BO hitung tgl ${z.conf.slice(8, 10)}, buku catat tgl ${tgl.slice(8)}`, detail:`${y.tab} baris ${y.row}${y.jam ? ' · ' + y.jam : ''} · TID ${z.tid}`, akun:y.akun, nama:y.nama});
      continue;
    }
    const j = d1.findIndex(z => low(z.user) === low(y.user) && z.amt === y.amt);
    if(j >= 0){
      const z = d1.splice(j, 1)[0]; cc.bukuSaja.splice(cc.bukuSaja.indexOf(y), 1);
      nyb.keluar += y.amt; nyb.nKeluar++; if(z.conf > clZ) nyb.keluarLog += y.amt;
      temuan.push({bagian:'WD ' + y.kunci, arah:'buku', user:y.user, amt:y.amt, yakin:true, nyebrang:true, alasan:alasanK(z), detail:`${y.tab} baris ${y.row}${y.jam ? ' · ' + y.jam : ''} · TID ${z.tid}`, akun:y.akun, nama:y.nama});
    }
  }
  for(const y of cc.boSaja.slice()){
    // BO confirm tgl D, tapi buku nyatet kemarin (Transaction Date kemarin) atau besok (confirm jelang tengah malam)
    let z = null, tB = '';
    for(const t of (y.trxT && y.trxT.slice(0, 10) < tgl ? [D0, D1] : [D1, D0])){
      const L = bukuTgl(t), j = L.findIndex(q => low(q.user) === low(y.user) && q.amt === y.amt);
      if(j >= 0){ z = L.splice(j, 1)[0]; tB = t; break; }
    }
    if(!z) continue;
    cc.boSaja.splice(cc.boSaja.indexOf(y), 1); nyb.masuk += y.amt; nyb.nMasuk++;
    if(tB > tgl && y.conf <= clZ) nyb.masukLog += y.amt;   // Coin Log udah tgl D, buku baru besok
    temuan.push({bagian:'WD ' + z.kunci, arah:'bo', user:y.user, amt:y.amt, yakin:true, nyebrang:true,
      alasan:`Transaction Date ${tglJam(y.trxT)}, confirm BO ${tglJam(y.conf)} → BO hitung tgl ${tgl.slice(8)}, buku catat tgl ${tB.slice(8)} (${z.tab} baris ${z.row}${z.jam ? ' · ' + z.jam : ''})`, detail:'TID ' + y.tid + ' · ' + y.fm});
  }
  // ID beda: buku & BO nominal sama, jam beda ≤ 30 menit (yang paling dekat), ID-nya lain -> 1 WD yang sama, saling nutup
  const dtk = v => { const m = String(v || '').match(/(\d{1,2}):(\d{2}):(\d{2})\s*$/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; };
  for(const b of cc.bukuSaja.slice()){
    const tb = dtk(b.jam); if(tb == null) continue;
    const jarak = y => { const d = Math.abs(dtk(y.conf) - tb); return Math.min(d, 86400 - d); };
    let j = -1;
    cc.boSaja.forEach((y, k) => { if(y.amt === b.amt && low(y.user) !== low(b.user) && dtk(y.conf) != null && jarak(y) <= 1800 && (j < 0 || jarak(y) < jarak(cc.boSaja[j]))) j = k; });
    if(j < 0) continue;
    const o = cc.boSaja.splice(j, 1)[0]; cc.bukuSaja.splice(cc.bukuSaja.indexOf(b), 1);
    temuan.push({bagian:'WD ' + b.kunci, arah:'id', user:b.user + ' → ' + o.user, amt:b.amt, yakin:false,
      alasan:`ID beda: buku "${b.user}" (${b.tab} baris ${b.row} · ${b.jam}), BO "${o.user}" (TID ${o.tid} · confirm ${tglJam(o.conf)}) — nominal & jam sama, saling nutup (selisih 0), cek ID di buku`, detail:`${b.tab} baris ${b.row}`, akun:b.akun, nama:b.nama});
  }
  // sisa: ID sama nominal beda / nggak ada pasangannya
  for(const b of cc.bukuSaja.slice()){
    const j = cc.boSaja.findIndex(y => low(y.user) === low(b.user)); if(j < 0) continue;
    const o = cc.boSaja.splice(j, 1)[0]; cc.bukuSaja.splice(cc.bukuSaja.indexOf(b), 1);
    temuan.push({bagian:'WD ' + b.kunci, arah:'beda', user:b.user, amt:b.amt - o.amt, yakin:true, alasan:`nominal beda: buku ${stRp(b.amt)} (${b.tab} baris ${b.row}), BO ${stRp(o.amt)} (TID ${o.tid})`, detail:`${b.tab} baris ${b.row}${b.jam ? ' · ' + b.jam : ''}`, akun:b.akun, nama:b.nama});
  }
  cc.bukuSaja.forEach(y => temuan.push({bagian:'WD ' + y.kunci, arah:'buku', user:y.user, amt:y.amt, yakin:false,
    alasan:'nggak ada di BO confirm tgl ' + tgl.slice(8) + (listD1 ? ' / ' + D1.slice(8) : '') + ' — cek ID / nominal / status', detail:`${y.tab} baris ${y.row}${y.jam ? ' · ' + y.jam : ''}${y.cs ? ' · ' + y.cs : ''}`, akun:y.akun, nama:y.nama}));
  cc.boSaja.forEach(y => temuan.push({bagian:'WD', arah:'bo', user:y.user, amt:y.amt, yakin:false,
    alasan:(y.trxT && y.trxT.slice(0, 10) < tgl ? 'Transaction Date ' + tglJam(y.trxT) + ', tapi nggak ada di buku tgl ' + D0.slice(8) + ' / ' + tgl.slice(8) : 'nggak ada di buku tgl ' + tgl.slice(8)) + ' — belum diinput?',
    detail:'TID ' + y.tid + ' · confirm ' + tglJam(y.conf) + ' · ' + y.fm}));
  // total nyebrang yang dipakai: manual / BOT (per ID, kebukti di buku) + PG (kalau cara hitung per tanggal transaksi yang pas)
  nyb.total = (nyb.keluar - nyb.masuk) + (pg.pakaiTrx ? pg.nyb : 0);
  return {temuan, pg, nyb, tanpaId:r.wd.rows.filter(y => !y.user), boN:B.length + pgD.length, sisa:r.wd.sel - nyb.total};
}
// WDM v2.73.0 SALING NUTUP PER USER (tanggal ini):
//   buku = WD (kolom bank, +) + UP / CUT CREDIT (UP + / CUT −) · BO = WD Confirm (+) + Manual Adjustment (debit + / credit −)
function bkNetUser(r, lD){
  const low = v => String(v == null ? '' : v).trim().toLowerCase(), net = {}, add = (u, k, v) => { u = low(u); if(!u) return; const x = net[u] || (net[u] = {buku:0, bo:0, user:u}); x[k] += v; };
  (r.wd.rows || []).forEach(y => add(y.user, 'buku', y.amt));
  ((r.coinH || {}).upcut || []).forEach(y => add(y.user, 'buku', y.amt));
  (lD || []).filter(y => !/adjust/i.test(y.fm)).forEach(y => add(y.user, 'bo', y.amt));
  ((r.wdAdj || {}).adj || []).forEach(y => add(y.user, 'bo', (y.debit || 0) - (y.credit || 0)));
  const ok = new Set(Object.values(net).filter(x => Math.abs(x.buku - x.bo) <= BK_TOL).map(x => x.user));
  return {ok, net};
}
// cek WD per ID lengkap (bkWdCari + saling nutup per user + efek ke Coin harian) -> isi r.wd.cek, r.netUser, r.wd.pasNyb, r.coinH.nyb
function bkWdNutup(r, lD, lD1, wb, tgl, lD0){
  r.wd.cek = bkWdCari(r, lD, lD1, wb, tgl, lD0);
  r.netUser = bkNetUser(r, lD);
  const low = v => String(v == null ? '' : v).trim().toLowerCase(), c = r.wd.cek;
  c.nutup = c.temuan.filter(z => !z.nyebrang && z.arah !== 'id' && r.netUser.ok.has(low(z.user)));
  c.temuan = c.temuan.filter(z => !c.nutup.includes(z));
  c.nutupAmt = c.nutup.reduce((t, z) => t + (z.arah === 'bo' ? -z.amt : z.amt), 0);
  c.sisa -= c.nutupAmt; r.wd.pasNyb = !Math.round(c.sisa);
  // WDM v2.72.1: WD nyebrang juga bikin Coin harian beda -> dikurangin
  const nT = c.nyb.total;
  if(nT && r.coinH){ r.coinH.nyb = nT; r.coinH.sisaNyb = r.coinH.selisih - nT; if(Math.abs(r.coinH.sisaNyb) <= BK_TOL) r.coinH.pas = true; }
}
// WDM v2.75.0 – v2.75.5 RINCIAN SELISIH COIN vs Coin Log per ID (saldo akhir hari = kumulatif). T = Transaction Summary total.
//   + : buku / BO udah nyatet tgl ini, Coin Log baru besok · − : Coin Log udah tgl ini, buku baru nyatet besok
function bkRinciCoin(r, T, tgl){
  const rinci = [], tidPakai = new Set(), low = v => String(v || '').trim().toLowerCase();
  ((r.wd && r.wd.cek && r.wd.cek.temuan) || []).filter(z => z.nyebrang).forEach(z => {
    const m = String(z.alasan).match(/buku catat tgl (\d{2})/), tB = m ? m[1] : '', tid = (String(z.detail).match(/TID (\S+)/) || [])[1] || '';
    if(z.arah === 'bo' && tB > tgl.slice(8)){ rinci.push({user:z.user, amt:-z.amt, tid, ket:'WD confirm BO tgl ' + tgl.slice(8) + ' (Coin Log tgl ' + tgl.slice(8) + '), buku catat tgl ' + tB}); if(tid) tidPakai.add(low(tid)); }
    if(z.arah === 'buku' && /Coin Log juga masuk/.test(z.alasan)){ rinci.push({user:z.user, amt:z.amt, tid, ket:'WD di buku tgl ' + tgl.slice(8) + ', Coin Log baru besok'}); if(tid) tidPakai.add(low(tid)); }
  });
  const nybSum = rinci.reduce((t, x) => t + x.amt, 0);
  if(r.logBO) r.logBO.boLebih.filter(x => !tidPakai.has(low(x.tid))).forEach(x => rinci.push({user:x.user, amt:(x.debit || 0) - (x.credit || 0), tid:x.tid,
    ket:x.fm + ' · confirm ' + tglJam(x.conf) + ' → buku & BO tgl ' + tgl.slice(8) + ', Coin Log baru tgl ' + (x.conf.slice(8, 10) || 'besok')}));
  // promo / rebate / reff nggak dicocokin per TID -> total Credit Log vs BO Summary (efek ke Buku − Coin Log = Log − BO)
  [['Promotion + Reach To', /^(promotion|reach to)$/i, T.promo - T.cancel], ['Commission Rebate', /^cashrebate$/i, T.rebate], ['Reff Comm', /^refcomm$/i, T.reff]].forEach(([nm, re, bo]) => {
    const L = r.coin.cl.filter(x => re.test(x.tipe)), log = L.reduce((t, x) => t + (/^debit$/i.test(x.arah) ? x.amt : -x.amt), 0), d = Math.round(log - bo);
    if(Math.abs(d) > BK_TOL) rinci.push({user:'(total ' + nm + ')', amt:d, tid:'', ket:`Credit Log ${nm} ${formatRibuan(L.length) || 0} trx Rp ${stRp(log)} vs BO Summary Rp ${stRp(Math.round(bo))} — beda total (pembulatan sen / ada yang nggak masuk Coin Log / beda jam)`});
  });
  // top up asli di Coin Log (saldo loncat tanpa baris) vs top up note E1 tgl ini · baris Credit Log tanpa TID
  const sl = r.cb.log || {}, kb = r.cb.buku || {};
  if(sl.lompat){
    // trx di detik yang sama sering urutannya kebalik di Coin Log -> saldo loncat +X lalu −X, saling nutup: dibuang
    const L = sl.lompat.slice();
    for(let i = 0; i < L.length - 1; i++) if(Math.abs(L[i].amt + L[i + 1].amt) < 1){ L.splice(i, 2); i = Math.max(-1, i - 2); }
    const ujung = L.filter(x => x.t === sl.tAkhir), naik = L.filter(x => x.t !== sl.tAkhir);
    const tTop = naik.reduce((t, x) => t + x.amt, 0), dT = Math.round((kb.topupHari || 0) - tTop);
    if(Math.abs(dT) > BK_TOL) rinci.push({user:'(top up)', amt:dT, tid:'', ket:`top up note ${kb.awalRef || 'E1'} tgl ini Rp ${stRp(kb.topupHari || 0)} vs top up masuk Coin Log Rp ${stRp(Math.round(tTop))}` + (naik.length ? ': ' + naik.slice(0, 8).map(x => x.t.slice(11) + ' ' + (x.amt < 0 ? '−' : '+') + stRp(Math.round(Math.abs(x.amt)))).join(' · ') : '')});
    ujung.forEach(x => rinci.push({user:'(urutan Coin Log)', amt:-Math.round(x.amt), tid:'', ket:`saldo akhir Coin Log diambil dari baris ${x.t.slice(11)}, tapi baris itu urutannya kebalik sama trx lain di detik yang sama → saldo akhir kebaca ${x.amt > 0 ? 'lebih' : 'kurang'} ${stRp(Math.round(Math.abs(x.amt)))}. Bukan selisih beneran.`}));
  }
  (sl.tanpaId || []).forEach(x => rinci.push({user:'(Coin Log tanpa TID)', amt:Math.round(x.deb - x.kre), tid:'', ket:`${x.tipe || '-'} · ${x.deb ? 'Debit ' + stRp(x.deb) : 'Credit ' + stRp(x.kre)} · ${x.t} · oleh ${x.by || '-'} — nggak ada di BO, cek ada di buku nggak`}));
  // selisih buku vs BO (Coin harian kumulatif s/d tgl ini) yang bukan WD nyebrang di atas
  const cum = ((r.coinH || {}).cum || []).find(x => x.z === tgl), bvb = cum ? cum.selisih : r.coinH && !r.coinH.harian ? r.coinH.selisih : 0;
  const sisaBvb = Math.round(bvb - nybSum);
  if(Math.abs(sisaBvb) > BK_TOL) rinci.push({user:'(buku vs BO)', amt:sisaBvb, tid:'', ket:'selisih buku vs BO Transaction Summary ' + (cum ? 'kumulatif ' + cum.awal.slice(5) + ' s/d ' + tgl.slice(5) : 'tgl ini') + ' yang belum kejelasin — lihat kartu Coin harian / Withdraw / tabel di bawah'});
  r.cb.rinci = rinci; r.cb.rinciTot = rinci.reduce((t, x) => t + x.amt, 0);
}
function bkCocok(buku, bo){
  const m = new Map();
  bo.forEach(b => { const k = b.user.toLowerCase() + '|' + b.amt; (m.get(k) || m.set(k, []).get(k)).push(b); });
  const bukuSaja = [];
  buku.forEach(x => { const l = m.get(x.user.toLowerCase() + '|' + x.amt); if(l && l.length) l.shift(); else bukuSaja.push(x); });
  return {bukuSaja, boSaja:[...m.values()].flat()};
}

// ---------- gabung buku + Transaction Summary -> hasil (tanpa kumulatif / credit log) ----------
const boDari = X => -(X.dep + X.adjDep + X.promo - X.cancel + X.rebate + X.winlose + X.reff + X.bonus) + X.wd + X.adjWd;
function bkGabung(B, sum, tgl){
  const T = sum.tot;
  const r = {tgl, dep:[], cb:{buku:B.coin, nunggu:true}};
  const dipakai = new Set();
  for(const x of Object.values(B.kol)){
    const fm = sum.fm.filter(f => !f.qhWd && f.dep && bkSama(x.kunci, f.kunci));
    fm.forEach(f => dipakai.add(f.label));
    if(!x.dep && !x.luar.length && !fm.length) continue;
    if(!x.dep && !fm.length) { r.dep.push({kunci:x.kunci, tab:x.tab, akun:x.akun, labels:'', bo:0, boN:0, buku:0, bukuN:0, bukuRows:[], luar:x.luar, pas:true}); continue; }
    const bo = Math.round(fm.reduce((s,f) => s + f.dep, 0));
    r.dep.push({kunci:x.kunci, tab:x.tab, akun:x.akun, labels:fm.map(f => f.label).join(' + '), fmLabels:fm.map(f => f.label), bo, boN:fm.reduce((s,f) => s + f.n, 0), buku:x.dep, bukuN:x.buku.length, bukuRows:x.buku, luar:x.luar, pas:bo === x.dep});
  }
  sum.fm.filter(f => !f.qhWd && f.dep && !dipakai.has(f.label)).forEach(f => r.dep.push({kunci:f.kunci, tab:'(nggak ada kolom di buku)', akun:'', labels:f.label, fmLabels:[f.label], bo:Math.round(f.dep), boN:f.n, buku:0, bukuN:0, bukuRows:[], luar:[], pas:false}));
  const per = Object.values(B.kol).filter(x => x.wd).map(x => ({kunci:x.kunci, wd:x.wd})), wdB = per.reduce((s,x) => s + x.wd, 0);
  r.wd = {buku:wdB, bo:Math.round(T.wd), adj:Math.round(T.adjWd), per, rows:Object.values(B.kol).flatMap(x => x.wdRows.map(y => Object.assign({kunci:x.kunci}, y)))}; bkWdSel(r.wd);
  r.promo = {ada:!!B.promo, buku:B.promo ? Math.abs(B.promo.amt) : 0, bo:Math.round(T.promo), cancel:Math.round(T.cancel)}; r.promo.pas = r.promo.buku === r.promo.bo - r.promo.cancel;
  r.reff = {ada:!!B.reff, buku:B.reff ? Math.abs(B.reff.amt) : 0, bo:T.reff}; r.reff.pas = Math.abs(r.reff.buku - r.reff.bo) <= BK_TOL;
  r.rebate = {ada:!!B.rebate, buku:B.rebate ? Math.abs(B.rebate.amt) : 0, bo:T.rebate}; r.rebate.pas = Math.abs(r.rebate.buku - r.rebate.bo) < 1;
  const bukuD = B.tot.A - B.tot.bank, boD = boDari(T), adjBuku = B.upcut.reduce((s, x) => s + x.amt, 0);
  r.coinH = {buku:bukuD, bo:boD, selisih:bukuD - boD, adjBuku, adjBO:-(T.adjDep), lain:T.winlose + T.reff + T.bonus, upcut:B.upcut};
  r.coinH.harian = Math.abs(r.coinH.selisih) <= BK_TOL;
  r.coinH.pas = r.coinH.harian;
  if(!r.promo.bo && !r.promo.ada) r.promo = null;
  if(!r.rebate.bo && !r.rebate.ada) r.rebate = null;
  if(!r.reff.bo && !r.reff.ada) r.reff = null;
  return r;
}
// rentang kumulatif yang perlu ditarik kalau coin harian beda
function bkRentangCum(B, tgl){
  const hari = Object.keys(B.cum.hari).filter(d => B.cum.hari[d].A || B.cum.hari[d].bank).sort(), awal = hari[0] || tgl;
  const akhir = hari.filter(d => d <= stHariWIB(1)).pop() || tgl;
  const jumlah = z => hari.filter(d => d >= awal && d <= z).reduce((s, d) => s + B.cum.hari[d].A - B.cum.hari[d].bank, 0);
  const rentang = [...new Set([awal < tgl ? tgl : null, akhir > tgl ? akhir : null].filter(Boolean))];
  return {awal, rentang, jumlah};
}
// COIN BUKU vs COIN LOG
function bkCoinLog(r, cl){
  r.cb.nunggu = false;
  if(cl instanceof Error){ r.coinErr = 'Credit Log gagal: ' + cl.message; r.cb.err = r.coinErr; return; }
  r.coin = {cl:cl.rows, raw:cl, aneh:cl.rows.filter(x => !x.biasa), buku:r.coinH ? r.coinH.upcut : []};
  const cb = r.cb, k = cb.buku, s = cl.saldo;
  Object.assign(cb, {a:cl.a, z:cl.z, jalan:cl.jalan, log:s});
  if(s){
    cb.selisih = k.akhir - s.akhir;
    cb.selisihAwal = k.kmrn - s.awal;
    cb.baru = cb.selisih - cb.selisihAwal;
    cb.gerakLog = s.akhir - s.awal;
    cb.pas = Math.abs(cb.selisih) <= BK_TOL;
  }
}

G.MGS = {stHariWIB, stGeser, stJamWIB, slWIB, formatRibuan, stRp, clRp, angka, clAwal, clAkhir, BK_TOL,
  bkSheetId, bkTabTrx, bkKolAkhir, bkWorkbook, bkRange, bkTgl, bkAngka, bkKunci, bkKunciBO, bkOpsiFm, bkSama, bkBaca, bkTopUp, bkCoinBuku, bkPasangAdj, bkCocok,
  parseSummary, parseCreditLog, parseNRJam, parseDetail, parseNR, bkWdAdjust, bkWdPakaiAdjust, bkWdSel, boDari, bkGabung, bkRentangCum, bkCoinLog, bkCariSelisih, tglJam,
  bkSubset, normTid, bkLogVsBO, bkWdCari, bkNetUser, bkWdNutup, bkRinciCoin};
})(typeof globalThis !== 'undefined' ? globalThis : this);
