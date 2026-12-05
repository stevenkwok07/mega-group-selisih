// MEGA GROUP SELISIH — tampilan + alur Cek Buku
(function () {
'use strict';
const VERSI_WEB = '1.3.4';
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
    const B = M.bkBaca(wb, tgl), r = M.bkGabung(B, sum, tgl);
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
    {
      status('⏳ Cek WD yang di-confirm lalu di-adjust balik (Transaction New Record)…');
      try{
        r.wdAdj = await bo.wdAdjust(tgl); if(!aktif()) return; M.bkWdPakaiAdjust(r, r.wdAdj);
        if(r.coin && r.coin.raw) r.tidWd = M.bkCekTidWd(r.coin.raw, r.wdAdj.wd, new Set(r.wdAdj.pairs.map(p => p.wdTid)));
      }
      catch(e){ r.wdAdjErr = e.message; }
      render();
    }
    // v1.1.0: deposit yang nggak pas -> cari ID + nominal + alasan (Transaction New Record tgl ini & besoknya, barengan)
    const besok = stGeser(tgl, 1), adaBesok = besok <= stHariWIB(0);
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
    if(!aktif()) return;
    const nOk = r.dep.filter(x => x.pas).length, cek = [r.cb.log && ['COIN vs Coin Log', r.cb.pas], r.coinH && ['coin harian', r.coinH.pas], r.wd && ['WD', r.wd.pas], r.promo && ['promo', r.promo.pas], r.rebate && ['rebate', r.rebate.pas], r.reff && ['reff', r.reff.pas], r.coin && ['coin', !r.coin.aneh.length]].filter(Boolean);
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
        cb.pas, info.length ? `<div class="hint">${info.join('<br>')}</div>` : '', true);
    }
  }
  html += r.dep.map(x => kartu(esc(x.kunci), `Deposit · buku ${esc(x.tab || '-')}${x.akun ? ' (' + esc(x.akun) + ')' : ''} · BO ${esc(x.labels || '-')}`,
    [['BO Total Deposit', `${stRp(x.bo)} <small style="display:inline;color:var(--dim)">(${formatRibuan(x.boN)||0})</small>`], ['Buku', `${stRp(x.buku)} <small style="display:inline;color:var(--dim)">(${formatRibuan(x.bukuN)||0})</small>`], ['Selisih (Buku − BO)', sgn(x.buku - x.bo), 1]],
    x.pas, x.luar.length ? `<div class="hint">ℹ ${x.luar.length} baris tanpa User ID nggak dihitung: Rp ${stRp(x.luar.reduce((s,y)=>s+y.amt,0))}</div>` : '')).join('');
  const wa = r.wd && r.wd.wdAdj, waAmt = wa ? wa.amt : 0;
  if(r.wd) html += kartu('💸 Withdraw', 'buku: semua kolom angka minus · BO: Total Withdraw − WD yang di-adjust balik + Adj Withdraw',
    [['BO Total Withdraw', stRp(r.wd.bo)]].concat(wa ? [['− WD di-confirm lalu di-adjust balik (' + wa.n + ' trx)', stRp(waAmt), 1]] : [])
    .concat([['+ Adj Withdraw', stRp(r.wd.adj), 1], ['Buku', stRp(r.wd.buku)], ['Selisih (Buku − BO)', sgn(r.wd.tanpaAdj ? 0 : r.wd.buku - (r.wd.bo - waAmt) - r.wd.adj), 1]]), r.wd.pas,
    (r.wdAdjErr ? `<div class="hint" style="color:var(--bad)">WD yang di-adjust gagal dicek: ${esc(r.wdAdjErr)}</div>` : '')
    + (wa && wa.pakai.length ? `<div class="hint">ℹ ${wa.pakai.length} WD di-confirm lalu di-adjust balik ke member (Rp ${stRp(wa.pakai.reduce((s, y) => s + y.amt, 0))}) nggak dihitung selisih: ` + wa.pakai.slice(0, 8).map(y => esc(y.user) + ' ' + stRp(y.amt) + (y.netral ? ' (dikembalikan + tarik manual)' : y.hariIni ? '' : ' (WD kemarin)')).join(' · ') + (wa.pakai.length > 8 ? ' · …' : '') + '</div>' : '')
    + (wa && wa.pairs.length > wa.pakai.length ? `<div class="hint">✓ ${wa.pairs.length - wa.pakai.length} refund WD udah dicatat di UP / CUT CREDIT buku — dihitung normal.</div>` : '')
    + (r.wd.per.length ? `<div class="hint">Buku: ${r.wd.per.map(y => esc(y.kunci) + ' ' + stRp(y.wd)).join(' · ')}</div>` : '')
    + (r.wd.tanpaAdj ? `<div class="hint">Adj Withdraw ${stRp(r.wd.adj)} nggak ada di tab WITHDRAW (biasanya tarik WD pending, dicatat di UP / CUT CREDIT) — dicek di kartu Coin.</div>` : ''));
  if(r.promo) html += kartu('🎁 Promotion', 'buku: PROMOTION + BONUS yang dikasih (CUT −) di UP / CUT CREDIT · BO: Total Promotion − Cancel',
    [['BO Total Promotion', stRp(r.promo.bo)], ['− Cancel Promotion', stRp(r.promo.cancel), 1], ['Buku', r.promo.ada ? stRp(r.promo.buku) : '<span style="color:var(--bad)">nggak ada barisnya</span>'], ['Selisih (Buku − BO)', sgn(r.promo.buku - (r.promo.bo - r.promo.cancel)), 1]], r.promo.pas);
  if(r.rebate) html += kartu('♻ Rebate', 'buku: baris REBATE (UP / CUT CREDIT) · BO: Total Commission Rebate',
    [['BO Commission Rebate', clRp(r.rebate.bo)], ['Buku', r.rebate.ada ? stRp(r.rebate.buku) : '<span style="color:var(--bad)">nggak ada barisnya</span>'], ['Selisih (Buku − BO)', sgn(Math.round(r.rebate.buku - r.rebate.bo)), 1]], r.rebate.pas);
  if(r.reff) html += kartu('🤝 Reff Comm', 'buku: baris BONUS REFFERAL (UP / CUT CREDIT) · BO: Total Reff Comm',
    [['BO Reff Comm', clRp(r.reff.bo)], ['Buku', r.reff.ada ? stRp(r.reff.buku) : '<span style="color:var(--bad)">nggak ada barisnya</span>'], ['Selisih (Buku − BO)', sgn(Math.round(r.reff.buku - r.reff.bo)), 1]], r.reff.pas);
  if(r.coinH) html += kartu('📊 Coin harian', 'rumus coin buku (UP / CUT − kolom bank) tanggal ini vs BO Transaction Summary',
    [['Buku (coin ±)', sgn(Math.round(r.coinH.buku))], ['BO (coin ±)', sgn(Math.round(r.coinH.bo))], ['Selisih (Buku − BO)', sgn(Math.round(r.coinH.selisih)), 1],
     ['UP / CUT lain buku', sgn(r.coinH.adjBuku), 1], ['Adj Deposit BO', sgn(Math.round(r.coinH.adjBO)), 1]].concat(r.coinH.lain ? [['Winlose / Reff / Bonus Credit BO', stRp(r.coinH.lain), 1]] : [])
     .concat((r.coinH.cum || []).map(x => ['Kumulatif ' + x.awal.slice(5) + ' s/d ' + x.z.slice(5) + ' (Buku − BO)', sgn(Math.round(x.selisih)) + (Math.abs(x.selisih) <= BK_TOL ? ' ✓' : '')])), r.coinH.pas,
    r.coinH.cum && r.coinH.pas && !r.coinH.harian ? `<div class="hint">Harian beda ${sgn(Math.round(r.coinH.selisih))}, tapi kumulatif PAS → ada adjustment / refund yang dicatat beda tanggal di buku vs BO (mis. tarik tgl 1, refund tgl 2). Aman.</div>`
    : r.coinH.cumErr ? `<div class="hint" style="color:var(--bad)">Kumulatif gagal dicek: ${esc(r.coinH.cumErr)}</div>` : '');
  if(r.coin) html += kartu('🧾 Coin (Credit Log ber-ID)', 'BO Credit Logs ' + esc(clAwal(r.tgl).slice(5)) + ' – ' + esc(clAkhir(r.tgl).slice(5)) + ' · tipe di luar Deposit / WD / Promotion / Reach To / Rebate / Adjustment',
    [['Credit Log ber-ID', `${formatRibuan(r.coin.cl.length)||0} trx`], ['Tipe nggak dikenal', `${r.coin.aneh.length}`, 1]], !r.coin.aneh.length);
  else if(r.coinErr) html += `<div class="card bad"><h4>🧾 Coin (Credit Log)</h4><small style="color:var(--bad)">⚠ ${esc(r.coinErr)}</small></div>`;
  g.innerHTML = html;
  // ---- rincian ----
  const salah = r.dep.filter(x => !x.pas);
  const semuaPas = !salah.length && (!cb || cb.nunggu || !cb.log || cb.pas) && (!r.coinH || r.coinH.pas) && (!r.wd || r.wd.pas) && (!r.promo || r.promo.pas) && (!r.rebate || r.rebate.pas) && (!r.reff || r.reff.pas) && (!r.coin || !r.coin.aneh.length);
  let out = '';
  if(cb && !cb.nunggu && cb.log) out += cb.pas
    ? `<div class="banner-ok">✅ COIN buku ${esc(r.tgl)} = Coin Log (${clRp(cb.log.akhir)})</div>`
    : `<div class="banner-bad">❌ COIN buku ${esc(r.tgl)} beda sama Coin Log: selisih ${sgn(Math.round(cb.selisih))}${Math.abs(cb.baru) > BK_TOL ? ' (baru di tanggal ini ' + sgn(Math.round(cb.baru)) + ')' : ' (bawaan hari sebelumnya)'}</div>`;
  if(semuaPas) out += `<div class="banner-ok">✓ Semua pas — buku ${esc(r.tgl)} sama dengan BO.</div>`;
  const baris = [];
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
  if(r.coinH && (!r.coinH.pas || (cb && cb.log && !cb.pas))){
    const pas = r.coin ? M.bkPasangAdj(r.coinH.upcut, r.wdAdj ? r.coin.cl.filter(y => !r.wdAdj.tid.has(y.tid)) : r.coin.cl, r.wdAdj ? (r.wdAdj.adj || []).filter(y => !r.wdAdj.tid.has(y.tid)) : null) : null;
    (pas ? pas.bukuSaja : r.coinH.upcut).forEach(y => baris.push(['COIN', '<span class="k" style="color:var(--bad)">UP / CUT CREDIT buku</span><br><small style="color:var(--dim)">' + (pas ? 'nggak ada Adjustment / WD manual di BO' : 'cek: ada di BO (Adjustment) nggak?') + '</small>', y.user, Math.abs(y.amt), `${esc(y.tab)} baris ${y.row} · ${y.amt < 0 ? 'CUT (−)' : 'UP (+)'}`, '', y.teks]));
    if(pas) pas.boSaja.forEach(y => baris.push(['COIN', `<span class="k" style="color:var(--warn)">Ada di BO · buku nggak</span><br><small style="color:var(--dim)">Credit Log ${esc(y.tipe)} · ${y.arah} · belum dicatat di UP / CUT CREDIT</small>`, y.tid, y.amt, esc(y.t), '', 'oleh ' + y.by]));
    if(tw) out += `<div class="hint" style="margin-top:10px">🔁 TID WD BO (${tw.nBO}) vs Coin Log (${tw.nCL}): ${tw.boSaja.length + tw.clSaja.length ? tw.boSaja.length + ' cuma di BO · ' + tw.clSaja.length + ' cuma di Coin Log · efek ke Coin Log ' + sgn(tw.efek) : 'semua cocok ✓'}</div>`;
    if(pas && pas.cocok) out += `<div class="hint" style="margin-top:10px">✓ ${pas.cocok} UP / CUT CREDIT buku cocok sama Manual Adjustment (Transaction New Record) / Credit Log (ID / nominal) — nggak masuk tabel.</div>`;
  }
  // v1.3.4: TID WD BO vs Coin Log
  const tw = r.tidWd;
  if(tw){
    tw.boSaja.forEach(y => baris.push(['WD', `<span class="k" style="color:var(--warn)">WD confirm di BO · Coin Log tgl ini nggak ada</span><br><small style="color:var(--tx)">${y.clLuar ? 'coin masuk Coin Log ' + esc(y.clLuar.t) + ' (di luar ' + esc(clAwal(r.tgl).slice(5)) + ' – ' + esc(clAkhir(r.tgl).slice(5)) + ')' : 'TID nggak ketemu di Coin Log tgl ini / besok'}${y.refund ? ' · WD ini di-adjust balik' : ''}</small>`,
      y.user, y.debit, 'TID ' + esc(y.tid) + ' · confirm ' + esc(y.conf), esc(y.fm), '', (y.clLuar ? 'Coin Log ' + y.clLuar.t : 'nggak ada di Coin Log') + ' · confirm BO ' + y.conf]));
    tw.clSaja.forEach(y => baris.push(['WD', `<span class="k" style="color:var(--warn)">WD di Coin Log tgl ini · BO confirm tgl lain</span><br><small style="color:var(--tx)">${esc(y.tipe)} · ${esc(y.t)}</small>`,
      y.tid, y.amt, 'Coin Log ' + esc(y.t), '', '', 'Coin Log ' + y.t + ' · TID nggak ada di WD confirm BO ' + r.tgl]));
  }
  if(r.coin) r.coin.aneh.forEach(y => baris.push(['COIN', `<span class="k" style="color:var(--warn)">Credit Log tipe nggak dikenal</span><br><small style="color:var(--dim)">${esc(y.tipe)} · ${y.arah}</small>`, '', y.amt, 'ID ' + esc(y.tid) + ' · ' + esc(y.t), '', 'oleh ' + y.by]));
  if(baris.length){
    out += `<div class="bar"><span class="hint" style="margin:0">${baris.length} baris selisih. Salin = Bagian · ID · Nominal · Alasan · Detail.</span><span class="grow"></span><button class="btn sm" type="button" id="copy">⧉ Salin selisih</button></div>
    <div class="tbl-wrap"><table><thead><tr><th>#</th><th>Bagian</th><th>Keterangan</th><th>ID Member</th><th style="text-align:right">Nominal</th><th>Detail</th><th>Rekening</th><th>Nama / Info</th></tr></thead><tbody>`
    + baris.map((x,i) => `<tr><td>${i+1}</td><td>${esc(x[0])}</td><td>${x[1]}</td><td class="m">${esc(x[2]||'-')}</td><td class="n">${stRp(x[3])}</td><td class="m" style="font-size:11px">${x[4]}</td><td class="m" style="font-size:11px;color:var(--dim)">${esc(x[5]||'-')}</td><td style="font-size:12px;color:var(--dim)">${esc(x[6]||'-')}</td></tr>`).join('')
    + '</tbody></table></div>';
    r.salin = baris.map(x => [x[0], x[2] || '-', stRp(x[3]), x[7] || x[1].replace(/<br>/g,' · ').replace(/<[^>]+>/g,''), x[4].replace(/<[^>]+>/g,'')].join('\t')).join('\n');
  } else r.salin = '';
  const luar = r.dep.flatMap(x => x.luar.map(y => Object.assign({k:x.kunci}, y)));
  if(luar.length) out += `<div class="hint" style="margin-top:12px">ℹ Baris buku tanpa User ID (nggak dihitung): ` + luar.map(y => `${esc(y.k)} · ${esc(y.tab)} baris ${y.row} · ${esc(y.nama || '-')} · Rp ${stRp(y.amt)}`).join(' · ') + '</div>';
  if(r.coin && r.coin.cl.length) out += `<div class="hint">Credit Log ${esc(clAwal(r.tgl))} – ${esc(clAkhir(r.tgl))}: ` + Object.entries(r.coin.cl.reduce((m,y) => { const k = y.tipe; m[k] = m[k] || [0,0]; m[k][0] += y.amt; m[k][1]++; return m; }, {})).map(([k,v]) => `${esc(k)} ${formatRibuan(v[1])} trx Rp ${stRp(v[0])}`).join(' · ') + '</div>';
  if(r.coin && r.coin.buku.length) out += `<div class="hint">UP / CUT CREDIT buku ${esc(r.tgl)} (selain promo / rebate): ` + r.coin.buku.map(y => `${esc(y.tab)} baris ${y.row} · ${esc(y.teks || '-')} · ${y.amt < 0 ? '-' : ''}Rp ${stRp(Math.abs(y.amt))}`).join(' · ') + '</div>';
  h.innerHTML = out;
}
$('#hasil').addEventListener('click', e => {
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
    if(webAktif()){ $('#setup-isi').hidden = true; $('#setup-toggle').textContent = '▸ Tampilkan'; }
  }catch(e){
    pill.textContent = '🔴 Jembatan belum terpasang'; pill.className = 'pill bad';
    $('#no-ext').hidden = false;
    if(!e.noExt){ $('#no-ext').insertAdjacentHTML('beforeend', '<p class="hint" style="color:var(--bad)">⚠ ' + esc(e.message) + '</p>'); }
  }
})();
})();
