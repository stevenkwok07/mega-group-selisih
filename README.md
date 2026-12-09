# MEGA GROUP SELISIH

Web **Cek Buku**: buku (Google Sheet) vs BO. Isinya COIN buku vs Coin Log, deposit per fund method, withdraw, promotion, rebate, coin harian (+ kumulatif), dan Credit Log ber-ID. Bisa buat BO **GIGA** dan BO **UG** (dideteksi otomatis). Hitungannya sama persis dengan Cek Buku di WD Auto Manager v2.77.0: WD per ID + nyebrang tengah malam, saling nutup per user, Coin Log vs BO per TID, dan rincian selisih COIN.

**Web:** https://stevenkwok07.github.io/mega-group-selisih/

## 📒 Buku vs BO (v1.6.0)

Bagian bawah web (sama kayak WD Auto Manager v2.89.0 menu Selisih → 📒 Buku vs BO). Pakai web, BO & buku yang dipilih di atas, tanggal & tombol 🔍 Cek sendiri.
- COIN buku s/d tanggal (rumus A3, range terbuka, B1 tiap tab) vs saldo akhir Coin Log → target **0**, plus "selisih baru dari mana".
- Payment gateway (QRISHOKI, WD QRISHOKI, NETZPAY, …), Promotion, Rebate, Reff = total. Sisanya **per USER ID** (kayak PAGE CARI SELISIH), adjustment ikut, Notes BO, ⚠ DOUBLE?, ✓ lintas tanggal.
- Coin Log vs BO per TID (arah kebalik: BO Credit = Coin Log Debit).
- Nggak perlu update ekstensi (path BO-nya udah diizinin Jembatan v1.2.0).

## Pasang (sekali per profile Chrome)

1. Download ZIP repo ini (Code → Download ZIP), lalu ekstrak.
2. Buka `chrome://extensions` dan nyalakan **Developer mode**.
3. Klik **Load unpacked**, lalu pilih folder `ext`.
4. Buka web di atas, atau klik ikon ekstensi **MEGA GROUP SELISIH**.

Folder `ext` jangan dihapus atau dipindah setelah dipasang.

## Pakai

1. Klik **＋ Tambah web**, lalu isi Nama, **Link BO** (halaman BO mana saja), dan **Link buku**.
2. **Login BO**
   - *Profile Chrome ini*: BO sudah login di profile ini.
   - *Cookie tempel*: BO login di profile lain. Tempel isi Cookie dari F12 → Network.
3. **Baca buku pakai**
   - *Login Google profile ini*
   - *Akun robot* (service account, buku di-share ke email robot sebagai Viewer)
   - *File .xlsx*
4. Klik **💾 Simpan**, lalu **🔌 Tes koneksi**.
5. Pilih tanggal, lalu klik **⚡ CEK BUKU**.

Cookie dan kunci robot disimpan di ekstensi (PC itu saja), tidak di web dan tidak di repo.

## Update

- **Web** (`index.html`, `app.css`, `core.js`, `net.js`, `app.js`): edit, naikkan versi `?v=` di `index.html` dan `VERSI_WEB` di `app.js`, lalu commit/push. GitHub Pages update dalam 1–2 menit, semua PC tinggal refresh.
- **Ekstensi** (`ext/`): jarang. Perlu diubah hanya kalau butuh halaman BO baru (daftar path di `ext/background.js`) atau izin baru. Setelah itu tiap PC download ulang folder `ext` lalu klik ⟳ di `chrome://extensions`. Naikkan `VERSI_EXT_MIN` di `net.js` supaya web memberi tahu kalau jembatan di PC tertentu masih versi lama.

## Isi

| File | Isi |
|---|---|
| `core.js` | logika Cek Buku (baca .xlsx, rumus coin A1/A3, top up note E1, cocokkan BO, WD per ID, Coin Log vs BO per TID) |
| `net.js` | ambil BO / Google lewat ekstensi |
| `app.js`, `app.css`, `index.html` | tampilan |
| `ext/` | ekstensi Jembatan (ID tetap `peeeaaklklponchbbgdkeapgcdaabaek`) |

Jembatan hanya menerima perintah dari web ini, dan hanya bisa **membaca** halaman BO yang dipakai Cek Buku: Transaction Summary, Transaction New Record, dan Credit Logs (GIGA & UG; Credit Logs UG butuh Jembatan v1.2.0).
