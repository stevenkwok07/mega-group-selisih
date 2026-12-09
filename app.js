// MEGA GROUP SELISIH — tampilan + alur Cek Buku
(function () {
'use strict';
const VERSI_WEB = '1.6.1';
const M = window.MGS, N = window.NET, $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const {stRp, clRp, formatRibuan, clAwal, clAkhir, stHariWIB, stGeser, stJamWIB, BK_TOL} = M;
$('#v-web').textContent = VERSI_WEB;

let cfg = {webs:[], aktif:'', sa:null}, hasil = null, run = 0, fileBuku = {};   // fileBuku[webId] = {nama, wb, t}
const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2600); };
const salin = t => navigator.clipboard.writeText(t).catch(() => { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); });
const webAktif = () => cfg.webs.find(w => w.id === cfg.aktif) || null;
const status = (t, err) => { const el = $('#st'); el.textContent = t || ''; el.classList.toggle('err', !!err); };

// ---------- pengaturan web ----------
let draft = null;   // isian form web aktif (belum disimpan)
function segSet(id, v){ document.querySelectorAll(id + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }
function isiForm(){
  const w = webAktif();
  draft = w ? Object.assign({}, w) : {id:'', nama:'', bo:'', buku:'', sumber:'google', mode:'profile'};
  $('#f-nama').value = draft.nama || ''; $('#f-bo').value = draft.bo || ''; $('#f-buku').value = draft.buku || ''; $('#f-cookie').value = '';
  segSet('#f-mode', draft.mode); segSet('#f-sumber', draft.sumber);
  $('#cookie-box').hidden = draft.mode !== 'cookie'; $('#file-box').hidden = draft.sumber !== 'file';
  $('#cookie-info').innerHTML = draft.adaCookie ? '🍪 Cookie tersimpan di ekstensi. Tempel lagi buat ganti. <a href="#" id="cookie-hapus">Hapus cookie</a>' : 'Belum ada cookie tersimpan.';
  $('#f-hapus').hidden = !w; $('#f-tes').hidden = !w;
  $('#setup-judul').textContent = w ? '⚙ Pengaturan · ' + (w.nama || new URL(w.bo).host) : '⚙ Web baru';
  fileInfo(); $('#f-st').textContent = '';
}
function chips(){
  $('#chips').innerHTML = cfg.webs.map(w => `<button class="chip${w.id === cfg.aktif ? ' on' : ''}" type="button" data-id="${esc(w.id)}">${esc(w.nama || w.bo || '?')}</button>`).join('')
    || '<span class="hint">Belum ada web — isi pengaturan di bawah lalu Simpan.</span>';
  $('#robot-info').innerHTML = cfg.sa ? '🔑 Aktif: <b>' + esc(cfg.sa.client_email) + '</b> — share buku ke email ini (Viewer).' : 'Belum ada kunci robot.';
}
function fileInfo(){
  const w = webAktif(), f = w && fileBuku[w.id];
  $('#file-info').innerHTML = f ? `📂 <b>${esc(f.nama)}</b> (dibuka ${esc(stJamWIB(f.t))} WIB · ${Object.keys(f.wb.tabs).length} tab). Data = isi file pas di-download.`
    : 'Di Google Sheet: File → Download → Microsoft Excel (.xlsx). File cuma dipakai di tab ini, nggak disimpan.';
  $('#file-btn').textContent = f ? '📂 Ganti file' : '📂 Pilih file buku .xlsx';
}
async function simpanCfg(extra){
  const kirim = Object.assign({webs:cfg.webs.map(w => Object.assign({}, w)), aktif:cfg.aktif}, extra || {});
  cfg = await N.kirim({op:'simpanCfg', cfg:kirim});
  chips();
}
document.querySelector('#f-mode').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; draft.mode = b.dataset.v; segSet('#f-mode', draft.mode); $('#cookie-box').hidden = draft.mode !== 'cookie'; });
document.querySelector('#f-sumber').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; draft.sumber = b.dataset.v; segSet('#f-sumber', draft.sumber); $('#file-box').hidden = draft.sumber !== 'file'; });
$('#f-simpan').addEventListener('click', async () => {
  const bo = $('#f-bo').value.trim(), buku = $('#f-buku').value.trim(), st = $('#f-st');
  let origin = ''; try{ const u = new URL(bo); if(/^https?:$/.test(u.protocol)) origin = u.origin; }catch(e){}
  if(!origin){ st.innerHTML = '<span style="color:var(--bad)">⚠ Link BO nggak valid (contoh: https://1b.3m-admin.com/…)</span>'; return; }
  if(draft.sumber !== 'file' && !M.bkSheetId(buku)){ st.innerHTML = '<span style="color:var(--bad)">⚠ Link buku harus link Google Sheet (https://docs.google.com/spreadsheets/d/…)</span>'; return; }
  const ck = rapikanCookie($('#f-cookie').value);
  if(draft.mode === 'cookie' && !ck && !draft.adaCookie){ st.innerHTML = '<span style="color:var(--bad)">⚠ Tempel cookie BO dulu (atau pilih Profile Chrome ini)</span>'; return; }
  const w = {id:draft.id || Date.now().toString(36), nama:$('#f-nama').value.trim() || new URL(origin).host.split('.')[0].toUpperCase(), bo:origin, buku, sumber:draft.sumber, mode:draft.mode, cookie:ck};
  const i = cfg.webs.findIndex(x => x.id === w.id);
  if(i >= 0) cfg.webs[i] = Object.assign({}, cfg.webs[i], w); else cfg.webs.push(w);
  cfg.aktif = w.id;
  try{ await simpanCfg(); isiForm(); toast('Web ' + w.nama + ' disimpan'); $('#f-st').textContent = '✓ Disimpan. Klik 🔌 Tes koneksi buat ngecek BO & buku.'; }
  catch(e){ st.innerHTML = '<span style="color:var(--bad)">⚠ ' + esc(e.message) + '</span>'; }
});
function rapikanCookie(teks){
  const p = [];
  String(teks || '').split(/\r?\n/).forEach(b => b.replace(/^cookie\s*:\s*/i, '').split(';').forEach(x => { x = x.trim(); if(/^[^=\s]+=./.test(x)) p.push(x); }));
  return p.join('; ');
}
$('#setup').addEventListener('click', async e => {
  if(!e.target.closest('#cookie-hapus')) return;
  e.preventDefault();
  const w = webAktif(); if(!w) return;
  cfg.webs = cfg.webs.map(x => x.id === w.id ? Object.assign({}, x, {hapusCookie:true, mode:'profile'}) : x);
  await simpanCfg(); isiForm(); toast('Cookie dihapus — balik pakai login profile ini');
});
$('#f-hapus').addEventListener('click', async () => {
  const w = webAktif(); if(!w || !confirm('Hapus web ' + (w.nama || w.bo) + ' dari daftar?')) return;
  cfg.webs = cfg.webs.filter(x => x.id !== w.id); cfg.aktif = (cfg.webs[0] || {}).id || '';
  await simpanCfg(); hasil = null; render(); isiForm(); toast('Web dihapus');
});
$('#f-tes').addEventListener('click', async () => {
  const w = webAktif(), st = $('#f-st'); if(!w) return;
  st.textContent = '⏳ Tes BO + buku…';
  const [a, b] = await Promise.allSettled([N.Bo(w).tes(), ambilBuku(w)]);
  st.innerHTML = (a.status === 'fulfilled' ? `<span style="color:var(--ok)">✅ BO kebuka${a.value ? ' (' + esc(a.value) + ')' : ''}</span>` : `<span style="color:var(--bad)">⚠ BO: ${esc(a.reason.message)}</span>`)
    + ' · ' + (b.status === 'fulfilled' ? `<span style="color:var(--ok)">✅ Buku kebaca: ${Object.keys(b.value.tabs).map(esc).join(', ')}</span>` : `<span style="color:var(--bad)">⚠ Buku: ${esc(b.reason.message)}</span>`);
});
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if(!b || b.dataset.id === cfg.aktif) return;
  cfg.aktif = b.dataset.id; chips(); isiForm(); hasil = null; render(); status('');
  simpanCfg().catch(() => {});
});
$('#web-tambah').addEventListener('click', () => { cfg.aktif = ''; chips(); isiForm(); $('#setup-isi').hidden = false; $('#setup-toggle').textContent = '▾ Sembunyikan'; $('#f-nama').focus(); });
$('#setup-toggle').addEventListener('click', () => { const h = $('#setup-isi').hidden = !$('#setup-isi').hidden; $('#setup-toggle').textContent = h ? '▸ Tampilkan' : '▾ Sembunyikan'; });
$('#file-btn').addEventListener('click', () => { $('#file-in').value = ''; $('#file-in').click(); });
$('#file-in').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0], w = webAktif(); if(!f) return;
  if(!w){ toast('Simpan web dulu'); return; }
  try{
    const wb = await M.bkWorkbook(await f.arrayBuffer());
    if(!wb.tabs['COIN HISTORY']) throw new Error('tab COIN HISTORY nggak ada — bener file bukunya? (Download pakai Microsoft Excel .xlsx)');
    fileBuku[w.id] = {nama:f.name, wb, t:Date.now()}; fileInfo(); toast('File ' + f.name + ' kebaca');
  }catch(err){ $('#file-info').innerHTML = '<span style="color:var(--bad)">⚠ File nggak kebaca: ' + esc(err.message) + '</span>'; }
});
// akun robot
$('#robot-btn').addEventListener('click', () => { $('#robot').hidden = !$('#robot').hidden; });
$('#robot-simpan').addEventListener('click', async () => {
  let j; try{ j = JSON.parse($('#robot-json').value.trim()); }catch(e){ toast('Isi kunci bukan JSON yang bener'); return; }
  if(!j.client_email || !/BEGIN PRIVATE KEY/.test(j.private_key || '')){ toast('Ini bukan file kunci service account (.json)'); return; }
  try{ await simpanCfg({saBaru:{client_email:j.client_email, private_key:j.private_key, token_uri:j.token_uri || ''}}); $('#robot-json').value = ''; toast('Kunci robot disimpan: ' + j.client_email); }
  catch(e){ toast('Gagal: ' + e.message); }
});
$('#robot-hapus').addEventListener('click', async () => { await simpanCfg({saHapus:true}); toast('Kunci robot dihapus'); });

// ---------- ambil buku ----------
function ambilBuku(w){
  if(w.sumber === 'file'){ const f = fileBuku[w.id]; return f ? Promise.resolve(f.wb) : Promise.reject(new Error('pilih file buku .xlsx dulu (📂 di Pengaturan)')); }
  const sid = M.bkSheetId(w.buku); if(!sid) return Promise.reject(new Error('link buku belum diisi'));
  if(w.sumber === 'robot'){ if(!cfg.sa) return Promise.reject(new Error('kunci akun robot belum disimpan (🔑 Akun robot)')); return N.bukuRobot(sid); }
  return N.bukuGoogle(sid);
}

// ---------- CEK BUKU ----------
async function hitung(){
  const w = webAktif(), tgl = $('#t-tgl').value;
  if(!w){ status('⚠ Simpan web dulu (Link BO + Link buku)', true); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return;
  const id = ++run, aktif = () => id === run, t0 = Date.now(), bo = N.Bo(w);
  hasil = null; render(); $('#go').disabled = true; status('');
  try{
    status('⏳ Download buku + BO Transaction Summary + Credit Log ' + tgl + ' (barengan)…');
    const pCl = bo.creditLog(tgl).catch(e => e);
    const [wb, sum] = await Promise.all([ambilBuku(w), bo.summary(tgl)]);
    if(!aktif()) return;
    const B = M.bkBaca(wb, tgl), r = M.bkGabung(B, sum, tgl), T = sum.tot;
    // kumulatif: coin harian beda -> cek awal periode s/d tanggal ini & s/d tanggal terakhir buku
    if(!r.coinH.harian){
      const {awal, rentang, jumlah} = M.bkRentangCum(B, tgl);
      if(rentang.length){
        status('⏳ Coin harian beda — cek kumulatif ' + awal + ' s/d ' + rentang.join(' & ') + '…');
        try{
          const S = await Promise.all(rentang.map(z => bo.summary(z, awal)));
          r.coinH.cum = rentang.map((z, i) => { const x = {awal, z, buku:jumlah(z), bo:M.boDari(S[i].tot)}; x.selisih = x.buku - x.bo; return x; });
          r.coinH.pas = r.coinH.cum.some(x => Math.abs(x.selisih) <= BK_TOL);
        }catch(e){ r.coinH.cumErr = e.message; }
      }
    }
    if(!aktif()) return;
    hasil = r; render();
    status('⏳ Credit Log ' + tgl + '…');
    const cl = await pCl; if(!aktif()) return;
    M.bkCoinLog(r, cl); render();
    // v1.3.0: WD yang di-confirm lalu di-adjust balik ke member -> bukan selisih
    if(T.adjDep > 0 || T.adjWd > 0 || r.coinH.upcut.length){
      status('⏳ Cek WD yang di-confirm lalu di-adjust balik (Transaction New Record)…');
      try{ r.wdAdj = await bo.wdAdjust(tgl); if(!aktif()) return; M.bkWdPakaiAdjust(r, r.wdAdj); }
      catch(e){ r.wdAdjErr = e.message; }
      render();
    }
    const besok = stGeser(tgl, 1), adaBesok = besok <= stHariWIB(0);
    // v1.4.0 (WDM v2.71 – v2.73): WD nggak pas -> cek per ID, termasuk WD nyebrang tengah malam (BO kemarin / besok) + saling nutup per user
    if(r.wd && !r.wd.pas){
      status('⏳ Withdraw nggak pas — cek per ID di Transaction New Record ' + stGeser(tgl, -1) + ' s/d ' + (adaBesok ? besok : tgl) + ' (Debit · Confirm, per jam)…');
      try{
        const [lD, lD1, lD0] = await Promise.all([bo.wdBO(tgl), adaBesok ? bo.wdBO(besok) : Promise.resolve(null), bo.wdBO(stGeser(tgl, -1)).catch(() => null)]);
        if(!aktif()) return; M.bkWdNutup(r, lD, lD1, wb, tgl, lD0);
      }catch(e){ r.wd.cekErr = e.message; }
      render();
    }
    // v1.1.0: deposit yang nggak pas -> cari ID + nominal + alasan (Transaction New Record tgl ini & besoknya, barengan)
    for(const x of r.dep.filter(x => !x.pas && (x.fmLabels || []).length && x.bo)){
      if(!aktif()) return;
      const perId = (x.fmLabels || []).some(l => /^(bank|e-?wallet|pulsa) \//i.test(l) && !/qris/i.test(l)) && x.bukuRows.length > 0;
      x.cariJalan = true; render();
      status('⏳ ' + x.kunci + ' nggak pas — cari ID selisih di Transaction New Record ' + tgl + (adaBesok ? ' & ' + besok : '') + '…');
      try{
        const tarik = t => Promise.all(x.fmLabels.map(l => bo.detail(t, l))).then(a => a.flat());
        const [lD, lD1] = await Promise.all([tarik(tgl), adaBesok ? tarik(besok) : Promise.resolve(null)]);
        if(!aktif()) return;
        x.cari = M.bkCariSelisih(x, tgl, lD, lD1, wb, perId);
      }catch(e){ x.err = e.message; }
      x.cariJalan = false; render();
    }
    // v1.4.0 (WDM v2.74 – v2.75.5): COIN vs Coin Log nggak pas -> Coin Log vs BO per TID + rincian selisih
    if(r.cb && r.cb.log && !r.cb.pas && r.coin){
      if(!aktif()) return;
      status('⏳ COIN vs Coin Log nggak pas — cocokin Coin Log vs BO per TID (Transaction New Record ' + tgl + ', per jam)…');
      try{ const nr = await bo.nrSemua(tgl); if(!aktif()) return; r.logBO = M.bkLogVsBO(r.coin.cl, nr); }
      catch(e){ r.logBOErr = e.message; }
      M.bkRinciCoin(r, T, tgl);
      render();
    }
    if(!aktif()) return;
    const nOk = r.dep.filter(x => x.pas).length, cek = [r.cb.log && ['COIN vs Coin Log', r.cb.pas], r.coinH && ['coin harian', r.coinH.pas], r.wd && ['WD', r.wd.pas || r.wd.pasNyb], r.promo && ['promo', r.promo.pas], r.rebate && ['rebate', r.rebate.pas], r.reff && ['reff', r.reff.pas], r.coin && ['coin', !r.coin.aneh.length]].filter(Boolean);
    status('✓ ' + (w.nama || '') + ' · ' + tgl + ' · ' + cek.map(([a,b]) => a + (b ? ' ✓' : ' ✗')).join(' · ') + ' · deposit ' + nOk + '/' + r.dep.length + ' pas · ' + ((Date.now()-t0)/1000).toFixed(1) + ' dtk');
  }catch(e){
    if(!aktif()) return;
    status('⚠ Gagal: ' + e.message, true);
  }finally{ if(id === run) $('#go').disabled = false; }
}

// ---------- tampilan hasil ----------
function render(){
  const g = $('#grid'), h = $('#hasil'), r = hasil;
  if(!r){ g.innerHTML = ''; h.innerHTML = ''; return; }
  const ok = x => x ? '<b class="pas">✅ PAS</b>' : '<b class="nopas">❌ NGGAK PAS</b>';
  const sgn = v => (v > 0 ? '+' : v < 0 ? '-' : '') + stRp(Math.abs(v));
  const kartu = (judul, sub, lines, pas, extra, main) => `<div class="card${pas ? '' : ' bad'}${main ? ' main' : ''}"><h4>${judul}</h4><small>${sub}</small>${lines.map(([a,b,kc]) => `<div class="ln${kc?' kc':''}"><span>${a}</span><b>${b}</b></div>`).join('')}<div class="ln"><span></span>${ok(pas)}</div>${extra||''}</div>`;
  let html = '';
  const cb = r.cb, k = cb && cb.buku;
  if(k){
    const subCb = `COIN HISTORY!A3 (${esc(k.awalRef)} + UP / CUT − kolom bank) s/d ${esc(r.tgl)} vs Coin Log ${esc(clAwal(r.tgl).slice(5))} – ${esc(clAkhir(r.tgl).slice(5))}`;
    if(cb.nunggu) html += `<div class="card main"><h4>🪙 COIN Buku vs Coin Log</h4><small>${subCb}</small><div class="ln"><span>Coin buku akhir</span><b>${clRp(k.akhir)}</b></div><div class="ln"><span>Coin Log</span><b>⏳ narik…</b></div></div>`;
    else if(cb.err || !cb.log) html += `<div class="card main bad"><h4>🪙 COIN Buku vs Coin Log</h4><small>${subCb}</small><div class="ln"><span>Coin buku akhir</span><b>${clRp(k.akhir)}</b></div><div class="ln"><span>Coin Log</span><b style="color:var(--bad)">${cb.err ? '⚠ ' + esc(cb.err) : 'nggak ada transaksi di periode ini'}</b></div></div>`;
    else {
      const info = [];
      if(cb.jalan) info.push('⚠ Periode Coin Log belum selesai (s/d ' + esc(cb.z) + ') — angka masih berjalan.');
      if(k.mulai && r.tgl < k.mulai) info.push('⚠ Tanggal ini sebelum periode buku (mulai ' + esc(k.mulai) + ') — coin buku = coin awal ' + esc(k.awalRef) + '.');
      if(k.sampai && r.tgl > k.sampai) info.push('⚠ Buku belum ada baris tanggal ini (terakhir ' + esc(k.sampai) + ').');
      if(!cb.pas) info.push(Math.abs(cb.baru) <= BK_TOL
        ? `Selisih ${clRp(cb.selisih)} udah ada dari sebelum ${esc(r.tgl)} (bawaan hari sebelumnya) — gerak coin tanggal ini sendiri PAS. Cek tanggal sebelumnya.`
        : `Selisih baru muncul di ${esc(r.tgl)}: <b>${clRp(cb.baru)}</b> → cek UP / CUT CREDIT buku & Credit Log tipe nggak dikenal di bawah.`);
      if(k.topup.length) info.push('Top up di note ' + esc(k.awalRef) + ': ' + k.topup.map(t => esc(t.tgl.slice(5)) + ' ' + clRp(t.amt) + (t.ket ? ' (' + esc(t.ket) + ')' : '')).join(' · '));
      if(k.a3 && Math.abs(k.a3 - k.a3Hitung) > BK_TOL) info.push(`ℹ A3 buku ${clRp(k.a3)} ≠ hitungan ${clRp(k.a3Hitung)} — rumus A3 di buku nggak nyakup semua baris / tab (web baca semua), atau ada baris tanpa tanggal.`);
      html += kartu('🪙 COIN Buku vs Coin Log', subCb,
        [['Coin buku akhir ' + esc(r.tgl.slice(5)), clRp(k.akhir)], ['Coin Log saldo akhir', `${clRp(cb.log.akhir)} <small style="display:inline;color:var(--dim)">(${esc(cb.log.tAkhir.slice(5))})</small>`],
         ['Selisih (Buku − Coin Log)', sgn(Math.round(cb.selisih)), 1], ['Selisih awal hari (kemarin)', sgn(Math.round(cb.selisihAwal)), 1], ['Selisih baru tanggal ini', sgn(Math.round(cb.baru)), 1],
         ['Coin awal (' + esc(k.awalRef) + ' − top up sesudah ' + esc(r.tgl.slice(5)) + ')', clRp(k.awalTgl), 1]]
         .concat(k.topup.length ? [['Top up tanggal ini (note ' + esc(k.awalRef) + ')', sgn(k.topupHari), 1]] : [])
         .concat([['Gerak coin buku' + (k.topupHari ? ' + top up' : ''), sgn(Math.round(k.gerak + k.topupHari)), 1], ['Gerak Coin Log (saldo akhir − awal)', sgn(Math.round(cb.gerakLog)), 1]]),
        cb.pas, (info.length ? `<div class="hint">${info.join('<br>')}</div>` : '')
        + (!cb.pas && cb.rinci ? `<div class="hint" style="color:var(--tx)"><b>🔎 Rincian selisih ${sgn(Math.round(cb.selisih))}:</b><br>`
          + (cb.rinci.length ? cb.rinci.slice(0, 30).map(x => `${x.amt > 0 ? '+' : '−'}${stRp(Math.abs(x.amt))} · <b>${esc(x.user || '-')}</b>${x.tid ? ' · TID ' + esc(x.tid) : ''}<br><small style="display:inline;color:var(--dim)">${esc(x.ket)}</small>`).join('<br>') + (cb.rinci.length > 30 ? '<br>… ' + (cb.rinci.length - 30) + ' lagi' : '') : 'nggak ada transaksi nyebrang yang ketemu')
          + `<br>Total ${sgn(cb.rinciTot)} · <b style="color:${Math.abs(cb.selisih - cb.rinciTot) <= BK_TOL ? 'var(--ok)' : 'var(--bad)'}">sisa ${sgn(Math.round(cb.selisih - cb.rinciTot))}${Math.abs(cb.selisih - cb.rinciTot) <= BK_TOL ? ' ✓ semua kejelasin (cuma beda tanggal, balik pas besok)' : ' belum kejelasin'}</b></div>` : !cb.pas && !r.logBOErr ? '<div class="hint">⏳ nyari ID selisih…</div>' : ''), true);
    }
  }
  html += r.dep.map(x => kartu(esc(x.kunci), `Deposit · buku ${esc(x.tab || '-')}${x.akun ? ' (' + esc(x.akun) + ')' : ''} · BO ${esc(x.labels || '-')}`,
    [['BO Total Deposit', `${stRp(x.bo)} <small style="display:inline;color:var(--dim)">(${formatRibuan(x.boN)||0})</small>`], ['Buku', `${stRp(x.buku)} <small style="display:inline;color:var(--dim)">(${formatRibuan(x.bukuN)||0})</small>`], ['Selisih (Buku − BO)', sgn(x.buku - x.bo), 1]],
    x.pas, x.luar.length ? `<div class="hint">ℹ ${x.luar.length} baris tanpa User ID nggak dihitung: Rp ${stRp(x.luar.reduce((s,y)=>s+y.amt,0))}</div>` : '')).join('');
  const wa = r.wd && r.wd.wdAdj, waAmt = wa ? wa.amt : 0;
  if(r.wd) html += kartu('💸 Withdraw', 'buku: semua kolom angka minus · BO: Total Withdraw − WD yang di-adjust balik + Adj Withdraw',
    [['BO Total Withdraw', stRp(r.wd.bo)]].concat(wa ? [['− WD di-confirm lalu di-adjust balik (' + wa.n + ' trx)', stRp(waAmt), 1]] : [])
    .concat([[r.wd.tanpaAdj ? 'Adj Withdraw (di UP / CUT, nggak dihitung)' : '+ Adj Withdraw', stRp(r.wd.adj), 1], ['Buku', stRp(r.wd.buku)], ['Selisih (Buku − BO)', sgn(r.wd.sel), 1]]
    .concat(r.wd.cek && r.wd.cek.nyb.total ? [['🌙 Total nyebrang tengah malam', sgn(r.wd.cek.nyb.total), 1]] : [])
    .concat(r.wd.cek && r.wd.cek.nutupAmt ? [['🔁 Saling nutup per user (WD + adjustment)', sgn(r.wd.cek.nutupAmt), 1]] : [])
    .concat(r.wd.cek && (r.wd.cek.nyb.total || r.wd.cek.nutupAmt) ? [['Selisih setelah dihitung', sgn(Math.round(r.wd.cek.sisa)), 1]] : [])), r.wd.pas || r.wd.pasNyb,
    (r.wdAdjErr ? `<div class="hint" style="color:var(--bad)">WD yang di-adjust gagal dicek: ${esc(r.wdAdjErr)}</div>` : '')
    + (r.wd.pasNyb ? `<div class="hint" style="color:var(--ok)">✓ PAS setelah dihitung WD nyebrang tengah malam / saling nutup per user.</div>` : '')
    + (wa && wa.pakai.length ? `<div class="hint">ℹ ${wa.pakai.length} WD di-confirm lalu di-adjust balik ke member (Rp ${stRp(wa.pakai.reduce((s, y) => s + y.amt, 0))}) nggak dihitung selisih: ` + wa.pakai.slice(0, 8).map(y => esc(y.user) + ' ' + stRp(y.amt) + (y.netral ? ' (dikembalikan + tarik manual)' : y.hariIni ? '' : ' (WD kemarin)')).join(' · ') + (wa.pakai.length > 8 ? ' · …' : '') + '</div>' : '')
    + (wa && wa.pairs.length > wa.pakai.length ? `<div class="hint">✓ ${wa.pairs.length - wa.pakai.length} refund WD udah dicatat di UP / CUT CREDIT buku — dihitung normal.</div>` : '')
    + (r.wd.per.length ? `<div class="hint">Buku: ${r.wd.per.map(y => esc(y.kunci) + ' ' + stRp(y.wd)).join(' · ')}</div>` : '')
    + (r.wd.tanpaAdj ? `<div class="hint">Adj Withdraw ${stRp(r.wd.adj)} nggak ada di kolom WD buku (biasanya tarik WD pending, dicatat di UP / CUT CREDIT) — dicek di kartu Coin.</div>` : ''));
  if(r.promo) html += kartu('🎁 Promotion', 'buku: PROMOTION + BONUS yang dikasih (CUT −) di UP / CUT CREDIT · BO: Total Promotion − Cancel',
    [['BO Total Promotion', stRp(r.promo.bo)], ['− Cancel Promotion', stRp(r.promo.cancel), 1], ['Buku', r.promo.ada ? stRp(r.promo.buku) : '<span style="color:var(--bad)">nggak ada barisnya</span>'], ['Selisih (Buku − BO)', sgn(r.promo.buku - (r.promo.bo - r.promo.cancel)), 1]], r.promo.pas);
  if(r.rebate) html += kartu('♻ Rebate', 'buku: baris REBATE (UP / CUT CREDIT) · BO: Total Commission Rebate',
    [['BO Commission Rebate', clRp(r.rebate.bo)], ['Buku', r.rebate.ada ? stRp(r.rebate.buku) : '<span style="color:var(--bad)">nggak ada barisnya</span>'], ['Selisih (Buku − BO)', sgn(Math.round(r.rebate.buku - r.rebate.bo)), 1]], r.rebate.pas);
  if(r.reff) html += kartu('🤝 Reff Comm', 'buku: baris BONUS REFFERAL (UP / CUT CREDIT) · BO: Total Reff Comm',
    [['BO Reff Comm', clRp(r.reff.bo)], ['Buku', r.reff.ada ? stRp(r.reff.buku) : '<span style="color:var(--bad)">nggak ada barisnya</span>'], ['Selisih (Buku − BO)', sgn(Math.round(r.reff.buku - r.reff.bo)), 1]], r.reff.pas);
  if(r.coinH) html += kartu('📊 Coin harian', 'rumus coin buku (UP / CUT − kolom bank) tanggal ini vs BO Transaction Summary',
    [['Buku (coin ±)', sgn(Math.round(r.coinH.buku))], ['BO (coin ±)', sgn(Math.round(r.coinH.bo))], ['Selisih (Buku − BO)', sgn(Math.round(r.coinH.selisih)), 1],
     ['UP / CUT lain buku', sgn(r.coinH.adjBuku), 1], ['Adj Deposit BO', sgn(Math.round(r.coinH.adjBO)), 1]].concat(r.coinH.lain ? [['Winlose / Reff / Bonus Credit BO', stRp(r.coinH.lain), 1]] : [])
     .concat(r.coinH.nyb ? [['− 🌙 WD nyebrang tengah malam', sgn(r.coinH.nyb), 1], ['Selisih setelah nyebrang', sgn(Math.round(r.coinH.sisaNyb)) + (Math.abs(r.coinH.sisaNyb) <= BK_TOL ? ' ✓' : ''), 1]] : [])
     .concat((r.coinH.cum || []).map(x => ['Kumulatif ' + x.awal.slice(5) + ' s/d ' + x.z.slice(5) + ' (Buku − BO)', sgn(Math.round(x.selisih)) + (Math.abs(x.selisih) <= BK_TOL ? ' ✓' : '')])), r.coinH.pas,
    r.coinH.nyb && Math.abs(r.coinH.sisaNyb) <= BK_TOL ? `<div class="hint" style="color:var(--ok)">✓ PAS setelah dihitung WD nyebrang tengah malam (${sgn(r.coinH.nyb)}) — detail di kartu Withdraw / tabel 🌙.</div>`
    : r.coinH.cum && r.coinH.pas && !r.coinH.harian ? `<div class="hint">Harian beda ${sgn(Math.round(r.coinH.selisih))}, tapi kumulatif PAS → ada adjustment / refund yang dicatat beda tanggal di buku vs BO (mis. tarik tgl 1, refund tgl 2). Aman.</div>`
    : r.coinH.cumErr ? `<div class="hint" style="color:var(--bad)">Kumulatif gagal dicek: ${esc(r.coinH.cumErr)}</div>` : '');
  if(r.coin) html += kartu('🧾 Coin (Credit Log ber-ID)', 'BO Credit Logs ' + esc(clAwal(r.tgl).slice(5)) + ' – ' + esc(clAkhir(r.tgl).slice(5)) + ' · tipe di luar Deposit / WD / Promotion / Reach To / Rebate / Adjustment',
    [['Credit Log ber-ID', `${formatRibuan(r.coin.cl.length)||0} trx`], ['Tipe nggak dikenal', `${r.coin.aneh.length}`, 1]], !r.coin.aneh.length);
  else if(r.coinErr) html += `<div class="card bad"><h4>🧾 Coin (Credit Log)</h4><small style="color:var(--bad)">⚠ ${esc(r.coinErr)}</small></div>`;
  g.innerHTML = html;
  // ---- rincian ----
  const salah = r.dep.filter(x => !x.pas);
  const semuaPas = !salah.length && (!cb || cb.nunggu || !cb.log || cb.pas) && (!r.coinH || r.coinH.pas) && (!r.wd || r.wd.pas || r.wd.pasNyb) && (!r.promo || r.promo.pas) && (!r.rebate || r.rebate.pas) && (!r.reff || r.reff.pas) && (!r.coin || !r.coin.aneh.length);
  let out = '';
  if(cb && !cb.nunggu && cb.log) out += cb.pas
    ? `<div class="banner-ok">✅ COIN buku ${esc(r.tgl)} = Coin Log (${clRp(cb.log.akhir)})</div>`
    : `<div class="banner-bad">❌ COIN buku ${esc(r.tgl)} beda sama Coin Log: selisih ${sgn(Math.round(cb.selisih))}${Math.abs(cb.baru) > BK_TOL ? ' (baru di tanggal ini ' + sgn(Math.round(cb.baru)) + ')' : ' (bawaan hari sebelumnya)'}</div>`;
  if(semuaPas) out += `<div class="banner-ok">✓ Semua pas — buku ${esc(r.tgl)} sama dengan BO.</div>`;
  // v1.4.0 (WDM v2.74.0): Coin Log vs BO per TID
  if(r.logBOErr) out += `<div class="hint" style="color:var(--bad);margin-top:10px">⚠ Coin Log vs BO per TID gagal: ${esc(r.logBOErr)}</div>`;
  else if(r.logBO){
    const L = r.logBO, MX = 300;
    const ada = L.logLebih.length || L.boLebih.length || L.beda.length;
    out += `<div class="${ada ? 'hint' : 'banner-ok'}" style="margin-top:10px">🪙 Coin Log vs BO per TID (${esc(clAwal(r.tgl).slice(5))} – ${esc(clAkhir(r.tgl).slice(5))} vs BO Transaction Date ${esc(r.tgl)}): Coin Log ${formatRibuan(L.nLog) || 0} trx · BO ${formatRibuan(L.nBO) || 0} trx`
      + (ada ? ` · <b style="color:var(--warn)">Coin Log lebih ${L.logLebih.length} (${sgn(L.logAmt)})</b> · <b style="color:var(--bad)">BO lebih ${L.boLebih.length} (${sgn(L.boAmt)})</b>${L.beda.length ? ' · nominal beda ' + L.beda.length : ''}` : ' · ✓ semua TID cocok') + ' <small style="display:inline;color:var(--dim)">(promo / reach to / rebate / reff dicek lewat total)</small></div>';
    if(ada){
      const rows = []
        .concat(L.logLebih.slice(0, MX).map(x => `<tr><td>Coin Log lebih</td><td class="m">${esc(x.tid)}</td><td>${esc(x.tipe)} · ${x.arah}</td><td class="n">${stRp(x.amt)}</td><td class="m" style="font-size:11px">${esc(x.t)} · oleh ${esc(x.by || '-')}</td></tr>`))
        .concat(L.boLebih.slice(0, MX).map(x => `<tr><td style="color:var(--bad)">BO lebih</td><td class="m">${esc(x.user || '-')}</td><td>${esc(x.fm)} · ${x.debit ? 'Debit' : 'Credit'}</td><td class="n">${stRp(x.debit || x.credit)}</td><td class="m" style="font-size:11px">TID ${esc(x.tid)} · confirm ${esc(x.conf)}</td></tr>`))
        .concat(L.beda.slice(0, MX).map(x => `<tr><td style="color:var(--bad)">${x.dobel ? 'Coin Log dobel ×' + x.dobel : 'Nominal beda'}</td><td class="m">${esc(x.user || x.tid)}</td><td>${esc(x.tipe)} · ${esc(x.fm)}</td><td class="n">${stRp(x.log)} vs ${stRp(x.bo)}</td><td class="m" style="font-size:11px">TID ${esc(x.tid)} · ${esc(x.t)}</td></tr>`));
      out += `<div class="bar"><span class="hint" style="margin:0">Coin Log lebih = TID (biasanya trx kemarin, confirm hari ini) · BO lebih = ID member (biasanya confirm-nya lewat jam Coin Log, masuk Coin Log besok).</span><span class="grow"></span><button class="btn sm" type="button" id="copy-log">⧉ Salin</button></div><div class="tbl-wrap"><table><thead><tr><th>Jenis</th><th>TID / ID</th><th>Tipe</th><th style="text-align:right">Nominal</th><th>Detail</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
      if(Math.max(L.logLebih.length, L.boLebih.length) > MX) out += `<div class="hint" style="color:var(--warn)">⚠ Ditampilin max ${MX} per jenis.</div>`;
      r.salinLog = L.logLebih.map(x => ['Coin Log lebih', x.tid, stRp(x.amt), x.tipe + ' ' + x.arah, x.t].join('\t'))
        .concat(L.boLebih.map(x => ['BO lebih', x.user || '-', stRp(x.debit || x.credit), x.fm + ' ' + (x.debit ? 'Debit' : 'Credit'), 'TID ' + x.tid + ' ' + x.conf].join('\t')))
        .concat(L.beda.map(x => [x.dobel ? 'Coin Log dobel' : 'Nominal beda', x.user || x.tid, stRp(x.log) + ' vs ' + stRp(x.bo), x.tipe, 'TID ' + x.tid].join('\t'))).join('\n');
    }
  } else if(cb && cb.log && !cb.pas) out += `<div class="hint" style="margin-top:10px">⏳ Coin Log vs BO per TID — nunggu…</div>`;
  const baris = [];
  const kTemu = z => z.arah === 'id' ? '<span class="k" style="color:var(--warn)">🔁 ID beda (saling nutup)</span>' : z.arah === 'beda' ? '<span class="k" style="color:var(--bad)">Nominal beda</span>'
    : `<span class="k" style="color:${z.arah === 'bo' ? 'var(--warn)' : 'var(--bad)'}">${z.nyebrang ? '🌙 Nyebrang tengah malam' : z.arah === 'bo' ? 'Ada di BO · buku nggak' : 'Ada di buku · BO nggak'}${z.yakin ? '' : ' <small style="display:inline;color:var(--dim)">(kandidat)</small>'}</span>`;
  salah.forEach(x => {
    if(x.err){ out += `<div class="hint" style="color:var(--bad);margin-top:10px">⚠ ${esc(x.kunci)}: cari ID gagal — ${esc(x.err)}</div>`; return; }
    if(x.cariJalan){ out += `<div class="hint" style="margin-top:10px">⏳ ${esc(x.kunci)}: nyari ID selisih…</div>`; return; }
    const c = x.cari;
    if(!c){ if(!x.bo) out += `<div class="hint" style="margin-top:10px">${esc(x.kunci)}: nggak ada di BO — selisih ${sgn(x.buku - x.bo)}, cek kolom buku.</div>`; return; }
    // ringkasan per kartu
    const jelas = c.temuan.filter(z => z.yakin);
    const ringkas = jelas.map(z => `<b>${esc(z.user)} ${stRp(z.amt)}</b>`).join(', ');
    if(!c.perId){
      out += c.ketemu
        ? `<div class="banner-ok" style="color:var(--warn);border-color:rgba(251,191,36,.55);background:rgba(120,80,0,.18)">🔎 ${esc(x.kunci)} selisih ${sgn(c.selisih)} ketemu: ${ringkas} — trx nyebrang tengah malam (BO hitung per tanggal confirm).</div>`
        : `<div class="hint" style="margin-top:10px;color:var(--bad)">🔎 ${esc(x.kunci)} selisih ${sgn(c.selisih)}: ${c.temuan.length ? 'trx nyebrang tengah malam nggak ada yang jumlahnya pas — di tabel cuma kandidat.' : 'nggak ada trx nyebrang tengah malam.'} Buku nyatet total (bukan per ID) → kemungkinan salah input total di buku, cek manual.</div>`;
    } else {
      out += `<div class="hint" style="margin-top:10px">🔎 ${esc(x.kunci)} selisih ${sgn(c.selisih)}: ${c.temuan.length} baris beda${Math.round(c.sisa) ? ' · sisa belum kejelasin ' + sgn(c.sisa) : ' · semua kejelasin'}.</div>`;
      if(!c.temuan.length) out += `<div class="hint">${esc(x.kunci)}: semua ID + nominal cocok, tapi total beda — cek nominal salah kolom.</div>`;
    }
    c.temuan.forEach(z => baris.push([x.kunci,
      `<span class="k" style="color:${z.arah === 'bo' ? 'var(--warn)' : 'var(--bad)'}">${z.arah === 'bo' ? 'Ada di BO · buku nggak' : 'Ada di buku · BO nggak'}${z.yakin ? '' : ' <small style="display:inline;color:var(--dim)">(kandidat)</small>'}</span><br><small style="color:var(--tx)">${esc(z.alasan)}</small>`,
      z.user, z.amt, esc(z.detail || ''), z.akun || '', z.nama || '', z.alasan]));
  });
  // v1.4.0 (WDM v2.71 – v2.75.1): rincian WD per ID + nyebrang tengah malam + saling nutup per user
  if(r.wd && !r.wd.pas){
    const w = r.wd, c = w.cek, MAX = 400;
    if(w.cekErr) out += `<div class="hint" style="color:var(--bad);margin-top:10px">⚠ Withdraw: cek per ID gagal — ${esc(w.cekErr)}</div>`;
    else if(!c) out += `<div class="hint" style="margin-top:10px">⏳ Withdraw nggak pas — lagi dicek per ID…</div>`;
    else {
      const n = c.nyb, p = c.pg;
      out += `<div class="${Math.round(c.sisa) ? 'hint' : 'banner-ok'}" style="margin-top:10px">💸 Withdraw selisih ${sgn(w.sel)}${n.total ? ` − 🌙 nyebrang tengah malam ${sgn(n.total)}` : ''}${c.nutupAmt ? ` − 🔁 saling nutup per user ${sgn(c.nutupAmt)}` : ''}${n.total || c.nutupAmt ? ` = <b>${sgn(Math.round(c.sisa))}</b>` : ''}${Math.round(c.sisa) ? ' · sisa belum kejelasin' : ' ✅ PAS (cuma beda tanggal buku vs BO)'}</div>`;
      const tl = [];
      if(n.keluar || n.masuk) tl.push(`WD manual / BOT: ada di buku tgl ${esc(r.tgl.slice(8))}, BO hitung tanggal lain <b>${stRp(n.keluar)}</b> (${n.nKeluar} trx) · BO hitung tgl ${esc(r.tgl.slice(8))}, buku catat tanggal lain <b>${stRp(n.masuk)}</b> (${n.nMasuk} trx) → ${sgn(n.keluar - n.masuk)} ✓ dipakai`);
      if(p.nMasuk || p.nKeluar) tl.push(`WD PG (QRISHOKI): Transaction Date hari ini, confirm besok <b>${stRp(p.keluar)}</b> (${formatRibuan(p.nKeluar) || 0} trx) · Transaction Date kemarin, confirm hari ini <b>${stRp(p.masuk)}</b> (${formatRibuan(p.nMasuk) || 0} trx) → ${sgn(p.nyb)} `
        + (p.pakaiTrx ? '✓ dipakai (buku PG nyatet per tanggal transaksi)' : p.selisih ? '— nggak dipakai (buku PG nyatet per tanggal confirm, selisih jadi makin jauh)' : '— nggak dipakai (buku PG udah sama dengan BO per tanggal confirm)'));
      if(!p.adaD1) tl.push('⚠ Besok belum ada data BO — WD yang di-confirm besok belum kehitung.');
      if(tl.length) out += `<div class="hint">🌙 <b>Total nyebrang tengah malam</b><br>${tl.join('<br>')}</div>`;
      const cLog = n.keluarLog - n.masukLog;
      if(n.keluarLog || n.masukLog) out += `<div class="hint">🪙 Efek WD nyebrang ke COIN buku vs Coin Log tgl ${esc(r.tgl.slice(8))}: <b>${sgn(cLog)}</b>${n.keluarLog ? ' (buku udah nyatet, Coin Log baru besok ' + stRp(n.keluarLog) + ')' : ''}${n.masukLog ? ' (Coin Log udah masuk, buku baru nyatet besok ' + stRp(n.masukLog) + ')' : ''} — balik pas di tanggal berikutnya.${r.cb && r.cb.log && !r.cb.pas ? ' Selisih COIN ' + sgn(Math.round(r.cb.selisih)) + ' − ' + sgn(cLog) + ' = sisa <b>' + sgn(Math.round(r.cb.selisih - cLog)) + '</b>' : ''}</div>`;
      if(p.boN || p.buku) out += `<div class="hint" style="${p.selisih && !(p.pakaiTrx && !p.selTrx) ? 'color:var(--bad)' : ''}">${!p.selisih ? '✓' : p.pakaiTrx && !p.selTrx ? '🌙' : '❌'} WD Payment Gateway (QRISHOKI): buku ${esc(p.kunci.join(' + ') || '-')} Rp ${stRp(p.buku)} vs BO confirm hari ini ${formatRibuan(p.boN) || 0} trx Rp ${stRp(p.bo)} · selisih ${sgn(p.selisih)}${p.pakaiTrx ? ` · per tanggal transaksi (BO ${stRp(p.bo - p.masuk + p.keluar)}) selisih ${sgn(p.selTrx)}` : ''}${p.selisih && !(p.pakaiTrx && !p.selTrx) ? ' — buku nyatet total, cek manual' : ''}</div>`;
      const TM = c.temuan;
      TM.slice(0, MAX).forEach(z => baris.push([z.bagian, kTemu(z) + `<br><small style="color:var(--tx)">${esc(z.alasan)}</small>`, z.user, Math.abs(z.amt), esc(z.detail || ''), z.akun || '', z.nama || '', z.alasan]));
      if(TM.length > MAX) out += `<div class="hint" style="color:var(--warn)">⚠ Withdraw: ${TM.length} baris beda, ditampilin ${MAX} — kemungkinan tanggal / tab buku nggak sesuai.</div>`;
      const nT = c.tanpaId.reduce((t, y) => t + y.amt, 0);
      if(c.tanpaId.length) out += `<div class="hint">ℹ Withdraw: ${c.tanpaId.length} baris minus di buku tanpa User ID (Rp ${stRp(nT)}) — ikut total tapi nggak bisa dicocokin: ` + c.tanpaId.slice(0, 10).map(y => `${esc(y.tab)} baris ${y.row} Rp ${stRp(y.amt)}`).join(' · ') + (c.tanpaId.length > 10 ? ' · …' : '') + '</div>';
    }
  }
  if(r.coinH && (!r.coinH.pas || (cb && cb.log && !cb.pas))){
    const pas = r.coin ? M.bkPasangAdj(r.coinH.upcut, r.wdAdj ? r.coin.cl.filter(y => !r.wdAdj.tid.has(y.tid)) : r.coin.cl, r.wdAdj ? (r.wdAdj.adj || []).filter(y => !r.wdAdj.tid.has(y.tid)) : null) : null;
    const nOk = u => !!(r.netUser && r.netUser.ok.has(String(u == null ? '' : u).trim().toLowerCase()));
    const lewatU = new Set();
    (pas ? pas.bukuSaja : r.coinH.upcut).filter(y => !(nOk(y.user) && lewatU.add(y.user))).forEach(y => baris.push(['COIN', '<span class="k" style="color:var(--bad)">UP / CUT CREDIT buku</span><br><small style="color:var(--dim)">' + (pas ? 'nggak ada Adjustment / WD manual di BO' : 'cek: ada di BO (Adjustment) nggak?') + '</small>', y.user, Math.abs(y.amt), `${esc(y.tab)} baris ${y.row} · ${y.amt < 0 ? 'CUT (−)' : 'UP (+)'}`, '', y.teks]));
    if(pas) pas.boSaja.filter(y => !(nOk(y.user) && lewatU.add(y.user))).forEach(y => baris.push(['COIN', `<span class="k" style="color:var(--warn)">Ada di BO · buku nggak</span><br><small style="color:var(--dim)">Credit Log ${esc(y.tipe)} · ${y.arah} · belum dicatat di UP / CUT CREDIT</small>`, y.user || y.tid, y.amt, 'TID ' + esc(y.tid) + ' · ' + esc(y.t), '', 'oleh ' + y.by]));
    const nutupU = [...new Set([...lewatU, ...((r.wd && r.wd.cek && r.wd.cek.nutup) || []).map(z => z.user)])];
    if(nutupU.length) out += `<div class="hint" style="margin-top:10px">🔁 PAS per user (total WD + Manual Adjustment + UP / CUT buku sama dengan BO) — nggak masuk tabel: ${nutupU.map(u => { const x = r.netUser && r.netUser.net[String(u).toLowerCase()]; return '<b>' + esc(u) + '</b>' + (x ? ' ' + sgn(x.buku) : ''); }).join(' · ')}</div>`;
    if(pas && pas.cocok) out += `<div class="hint" style="margin-top:10px">✓ ${pas.cocok} UP / CUT CREDIT buku cocok sama Manual Adjustment (Transaction New Record) / Credit Log (ID / nominal) — nggak masuk tabel.</div>`;
  }
  if(r.coin) r.coin.aneh.forEach(y => baris.push(['COIN', `<span class="k" style="color:var(--warn)">Credit Log tipe nggak dikenal</span><br><small style="color:var(--dim)">${esc(y.tipe)} · ${y.arah}</small>`, '', y.amt, 'ID ' + esc(y.tid) + ' · ' + esc(y.t), '', 'oleh ' + y.by]));
  if(baris.length){
    out += `<div class="bar"><span class="hint" style="margin:0">${baris.length} baris selisih. Salin = Bagian · ID · Nominal · Alasan · Detail.</span><span class="grow"></span><button class="btn sm" type="button" id="copy">⧉ Salin selisih</button></div>
    <div class="tbl-wrap"><table><thead><tr><th>#</th><th>Bagian</th><th>Keterangan</th><th>ID Member</th><th style="text-align:right">Nominal</th><th>Detail</th><th>Rekening</th><th>Nama / Info</th></tr></thead><tbody>`
    + baris.map((x,i) => `<tr><td>${i+1}</td><td>${esc(x[0])}</td><td>${x[1]}</td><td class="m">${esc(x[2]||'-')}</td><td class="n">${stRp(x[3])}</td><td class="m" style="font-size:11px">${x[4]}</td><td class="m" style="font-size:11px;color:var(--dim)">${esc(x[5]||'-')}</td><td style="font-size:12px;color:var(--dim)">${esc(x[6]||'-')}</td></tr>`).join('')
    + '</tbody></table></div>';
    r.salin = baris.map(x => [x[0], x[2] || '-', stRp(x[3]), x[7] || x[1].replace(/<br>/g,' · ').replace(/<[^>]+>/g,''), String(x[4]).replace(/<[^>]+>/g,'')].join('\t')).join('\n');
  } else r.salin = '';
  const luar = r.dep.flatMap(x => x.luar.map(y => Object.assign({k:x.kunci}, y)));
  if(luar.length) out += `<div class="hint" style="margin-top:12px">ℹ Baris buku tanpa User ID (nggak dihitung): ` + luar.map(y => `${esc(y.k)} · ${esc(y.tab)} baris ${y.row} · ${esc(y.nama || '-')} · Rp ${stRp(y.amt)}`).join(' · ') + '</div>';
  if(r.coin && r.coin.cl.length) out += `<div class="hint">Credit Log ${esc(clAwal(r.tgl))} – ${esc(clAkhir(r.tgl))}: ` + Object.entries(r.coin.cl.reduce((m,y) => { const k = y.tipe; m[k] = m[k] || [0,0]; m[k][0] += y.amt; m[k][1]++; return m; }, {})).map(([k,v]) => `${esc(k)} ${formatRibuan(v[1])} trx Rp ${stRp(v[0])}`).join(' · ') + '</div>';
  if(r.coin && r.coin.buku.length) out += `<div class="hint">UP / CUT CREDIT buku ${esc(r.tgl)} (selain promo / rebate): ` + r.coin.buku.map(y => `${esc(y.tab)} baris ${y.row} · ${esc(y.teks || '-')} · ${y.amt < 0 ? '-' : ''}Rp ${stRp(Math.abs(y.amt))}`).join(' · ') + '</div>';
  h.innerHTML = out;
}
$('#hasil').addEventListener('click', e => {
  if(e.target.closest('#copy-log') && hasil && hasil.salinLog){ salin(hasil.salinLog); toast(hasil.salinLog.split('\n').length + ' baris Coin Log vs BO disalin'); return; }
  if(!e.target.closest('#copy') || !hasil || !hasil.salin) return;
  salin(hasil.salin); toast(hasil.salin.split('\n').length + ' baris selisih disalin');
});

// ---------- tanggal ----------
const setTgl = t => { if(t > stHariWIB(0)) t = stHariWIB(0); $('#t-tgl').value = t; hitung(); };
$('#t-tgl').value = stHariWIB(1);
$('#t-tgl').addEventListener('change', () => hitung());
$('#t-prev').addEventListener('click', () => setTgl(stGeser($('#t-tgl').value || stHariWIB(1), -1)));
$('#t-next').addEventListener('click', () => setTgl(stGeser($('#t-tgl').value || stHariWIB(1), 1)));
$('#t-yday').addEventListener('click', () => setTgl(stHariWIB(1)));
$('#t-today').addEventListener('click', () => setTgl(stHariWIB(0)));
$('#go').addEventListener('click', () => hitung());

// ---------- mulai ----------
(async function mulai(){
  const pill = $('#ext-pill');
  try{
    const p = await N.kirim({op:'ping'});
    $('#v-ext').textContent = p.versi;
    pill.textContent = '🟢 Jembatan v' + p.versi; pill.className = 'pill ok';
    if(N.lebihBaru(N.VERSI_EXT_MIN, p.versi)){ pill.textContent = '⚠ Jembatan v' + p.versi + ' — update ke v' + N.VERSI_EXT_MIN; pill.className = 'pill bad'; }
    cfg = await N.kirim({op:'cfg'});
    if(!cfg.aktif && cfg.webs.length) cfg.aktif = cfg.webs[0].id;
    $('#app').hidden = false; chips(); isiForm();
    // v1.6.0: 📒 Buku vs BO (sama kayak WD Auto Manager v2.89.0) — BO & buku ikut web yang dipilih
    window.BVBO.pasang({mount: $('#bv'), bo: () => { const w = webAktif(); if(!w) throw new Error('Simpan web dulu (Link BO + Link buku)'); return N.Bo(w); },
      buku: () => { const w = webAktif(); return w ? ambilBuku(w) : Promise.reject(new Error('Simpan web dulu')); },
      nama: () => { const w = webAktif(); return String((w && (w.nama || w.bo)) || 'web').replace(/[^A-Za-z0-9]+/g, '-'); }});
    if(webAktif()){ $('#setup-isi').hidden = true; $('#setup-toggle').textContent = '▸ Tampilkan'; }
  }catch(e){
    pill.textContent = '🔴 Jembatan belum terpasang'; pill.className = 'pill bad';
    $('#no-ext').hidden = false;
    if(!e.noExt){ $('#no-ext').insertAdjacentHTML('beforeend', '<p class="hint" style="color:var(--bad)">⚠ ' + esc(e.message) + '</p>'); }
  }
})();
})();
