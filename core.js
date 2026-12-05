// MEGA GROUP SELISIH — logika Cek Buku (dipindah dari WD Auto Manager v2.65.1, hitungan sama persis).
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
  for(const x of cl.filter(y => BK_CL_ADJ.test(y.tipe) && !tidNR.has(y.tid))){
    let i = sisa.findIndex(y => Math.abs(y.amt) === x.amt && low(y.user) && low(y.user) === low(x.tid));
    if(i < 0 && !/^withdraw$/i.test(x.tipe)) i = sisa.findIndex(y => Math.abs(y.amt) === x.amt);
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
const bkKunciBO = label => { const p = label.split(' / ').map(x => x.trim()); return bkKunci(/^(bank|e-?wallet|pulsa|crypto.*)$/i.test(p[0]) ? (p[1] || p[0]) : p[0]); };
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
  let saldo = null;
  for(const m of s.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)){
    const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => x[1].replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim());
    if(c.length < 8 || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(c[1])) continue;
    // v1.3.4: WD di luar window disimpen buat dicocokkan ke TID BO (WD confirm tgl ini, coin masuk tgl lain)
    if(c[1] < a || c[1] > z){ if(c[2] && /withdraw/i.test(c[3])) luar.push({t:c[1], tid:c[2], tipe:c[3], amt:Math.round(angka(c[4]) || angka(c[5]) || 0)}); continue; }
    const deb = angka(c[4]) || 0, kre = angka(c[5]) || 0, bal = angka(c[6]) || 0;
    if(!saldo) saldo = {akhir:bal, tAkhir:c[1], deb:0, kre:0, n:0};
    saldo.awal = bal + deb - kre; saldo.tAwal = c[1]; saldo.deb += deb; saldo.kre += kre; saldo.n++;
    if(!c[2]) continue;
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
  wa.amt = pakai.filter(x => x.hariIni && !x.netral).reduce((s, x) => s + x.amt, 0); wa.n = pakai.filter(x => x.hariIni).length;
  w.wdAdj = wa; const bo = w.bo - wa.amt;
  w.pas = w.buku === bo + w.adj || (w.adj > 0 && w.buku === bo);
  w.tanpaAdj = w.adj > 0 && w.buku === bo;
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
// v1.3.4: TID WD BO (Transaction New Record, tanggal confirm) vs TID WD Coin Log (window tgl 01:00 – besok 00:59).
// Beda = WD yang coin-nya masuk Coin Log di tanggal lain -> bikin COIN buku vs Coin Log selisih.
function bkCekTidWd(cl, wdBO, refundTid){
  const wd = (wdBO || []).filter(y => !/adjust/i.test(y.fm) && y.debit && y.tid);
  const clWd = (cl.rows || []).filter(x => /withdraw/i.test(x.tipe));
  const diCL = new Set(clWd.map(x => x.tid)), diBO = new Set(wd.map(x => x.tid)), luar = new Map((cl.luar || []).map(x => [x.tid, x]));
  const boSaja = wd.filter(y => !diCL.has(y.tid)).map(y => Object.assign({clLuar:luar.get(y.tid) || null, refund:!!(refundTid && refundTid.has(y.tid))}, y));
  const clSaja = clWd.filter(x => !diBO.has(x.tid));
  const jml = (l, k) => l.reduce((t, x) => t + x[k], 0);
  return {boSaja, clSaja, nBO:wd.length, nCL:clWd.length, efek:jml(clSaja, 'amt') - jml(boSaja, 'debit')};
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
  r.wd = {buku:wdB, bo:Math.round(T.wd), adj:Math.round(T.adjWd), per}; r.wd.pas = r.wd.buku === r.wd.bo + r.wd.adj || (r.wd.adj > 0 && r.wd.buku === r.wd.bo);
  r.wd.tanpaAdj = r.wd.adj > 0 && r.wd.buku === r.wd.bo;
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
  bkSheetId, bkTabTrx, bkKolAkhir, bkWorkbook, bkRange, bkTgl, bkAngka, bkKunci, bkKunciBO, bkSama, bkBaca, bkTopUp, bkCoinBuku, bkPasangAdj, bkCocok,
  parseSummary, parseCreditLog, bkCekTidWd, parseDetail, parseNR, bkWdAdjust, bkWdPakaiAdjust, boDari, bkGabung, bkRentangCum, bkCoinLog, bkCariSelisih, tglJam};
})(typeof globalThis !== 'undefined' ? globalThis : this);
