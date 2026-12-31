/* ============================================================
   SIM KGB — Menu "Cetak SK Berkala" (js/sk.js) — khusus Admin
   • Daftar usulan (bawaan: Disetujui) → Cetak satuan atau pilih banyak → satu PDF gabungan
   • Pratinjau di jendela popup, lalu Unduh PDF
   • Format SK (kop, logo, tujuan, pejabat, tindasan) dapat diatur di tab "Format SK"
   • Tombol "Cetak SK" juga muncul di jendela detail usulan
   PDF dibuat di browser (js/sk-pdf.js + jsPDF), tidak membebani server.
   ============================================================ */
(function () {
'use strict';
const K = window.KGB; if (!K) return;
const { S, api, esc, toast, openModal, closeModal, mHead, empty, tgl, rp, badge, debounce, saveBlob, ACT, $, $$, store, jparse, isAdmin, namaLengkap, refresh } = K;
const P = () => window.KGB_SKPDF;
const STATUS = ['Semua', 'Dikirim', 'Diperiksa', 'Disetujui', 'Ditolak', 'Perlu Perbaikan'];
const SK = { tab: 'cetak', set: null, ada: false, muat: false, pm: null, f: { status: 'Disetujui', q: '', pg: 1, per: 10 }, pilih: new Set(), ids: [], blob: null, nama: '', logoBaru: undefined };
const spin = '<span class="spin sm"></span>';

// ───────────── Pengaturan format (bawaan + simpanan server) ─────────────
const klon = o => JSON.parse(JSON.stringify(o));
function gabung(bawaan, s) {
  const o = klon(bawaan); if (!s || typeof s !== 'object') return o;
  Object.keys(s).forEach(k => { if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && o[k] && typeof o[k] === 'object') Object.assign(o[k], s[k]); else if (s[k] !== undefined) o[k] = s[k]; });
  return o;
}
function pulihLokal() { SK.set = gabung(P().DEFAULT, jparse(store.get('kgb_sk'))); }
function muatSetting() {
  if (!SK.set) pulihLokal();
  if (!S.token || !isAdmin()) return Promise.resolve(SK.set);
  if (SK.muat) return SK.pm; SK.muat = true;
  SK.pm = api('apiSkPengaturanBaca', S.token).then(r => { SK.set = gabung(P().DEFAULT, r.data.set); SK.ada = r.data.ada; store.set('kgb_sk', JSON.stringify(r.data.set || null)); SK.galat = ''; })
    .catch(e => { SK.galat = e.message; }).then(() => { SK.muat = false; return SK.set; });
  return SK.pm;
}
function muatJsPdf() {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = './js/vendor/jspdf.umd.min.js';
    s.onload = () => (window.jspdf && window.jspdf.jsPDF) ? res(window.jspdf.jsPDF) : rej(new Error('Pustaka PDF tidak termuat.'));
    s.onerror = () => rej(new Error('Pustaka PDF gagal dimuat. Periksa koneksi internet lalu coba lagi.')); document.head.appendChild(s);
  });
}

// ───────────── Data usulan → bahan SK ─────────────
const userDari = nip => S.users.find(u => u.NIP === nip) || {};
function ctxUsulan(us, u) {
  const G = window.KGB_GAJI, gol = us.GolonganBaru || us.GolonganLama || u.Gol || '', jenis = us.JenisASN || (G && G.jenisDariGol(gol)) || '';
  let reg = ''; if (G && jenis) { const r = G.regulasi(jenis, us.TMTBerkalaBaru || ''); if (r) reg = r.nama; }
  if (!reg) { const m = String(us.CekGaji || '').match(/\((PP[^)]*|Perpres[^)]*)\)/); if (m) reg = m[1]; }
  return { regulasiBaru: reg };
}
async function bangunPdf(ids, f) {
  const jsPDF = await muatJsPdf(); await muatSetting(); const set = SK.set || P().DEFAULT;
  const daftar = ids.map((id, i) => {
    const us = S.usulan.find(x => x.IDUsulan === id), u = userDari(us.NIP), o = {};
    if (f.tunggal) { o.pangkat = f.pangkat; o.instansi = f.instansi; o.ppLama = f.ppLama; o.ppBaru = f.ppBaru; }
    if (f.nomor !== '' && f.nomor != null) o.nomorUrut = String(Number(f.nomor) + i);
    if (f.tanggal) o.tanggalSurat = f.tanggal;
    return { us: us, u: u, o: o, ctx: ctxUsulan(us, u) };
  });
  const doc = P().buat(jsPDF, daftar, set, { kertas: f.kertas, judul: 'SK Berkala', barcode: f.barcode });
  return doc.output('blob');
}
const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
function namaBerkas(ids) {
  if (ids.length === 1) { const us = S.usulan.find(x => x.IDUsulan === ids[0]), u = userDari(us.NIP); return 'SK_Berkala_' + us.NIP + '_' + slug(u.Nama) + '.pdf'; }
  const d = new Date(); return 'SK_Berkala_' + ids.length + '_surat_' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.pdf';
}
function catat(ids) { api('apiSkCatat', S.token, { ids: ids }).then(() => refresh(true)).catch(() => { /* pencatatan bersifat tambahan */ }); }

// ───────────── Halaman ─────────────
function render() {
  const sec = $('#p-sk');
  if (!sec.dataset.ready) {
    sec.dataset.ready = '1';
    sec.innerHTML = '<div class="page-head"><div><h1>Cetak SK Berkala</h1><p class="muted sm">Cetak surat Kenaikan Gaji Berkala (PDF) sesuai format dinas. Data diambil otomatis dari usulan.</p></div></div><div class="card"><div id="skTabs" class="tabs" role="tablist" aria-label="Menu SK"></div><div id="skBody"></div></div>';
    isiTab(); isiBody();
  } else { isiTab(); if (!$('#skBody').firstChild) isiBody(); else if (SK.tab === 'cetak') isiDaftar(); }
  muatSetting(); if (window.KGB_GAJI) window.KGB_GAJI.muat(false);
}
function isiTab() { $('#skTabs').innerHTML = [['cetak', 'bi-file-earmark-pdf', 'Cetak SK'], ['format', 'bi-sliders', 'Format SK']].map(t => '<button class="tab" role="tab" aria-selected="' + (SK.tab === t[0]) + '" data-act="skTab" data-t="' + t[0] + '"><i class="bi ' + t[1] + '"></i> ' + t[2] + '</button>').join(''); }
function isiBody() { if (SK.tab === 'cetak') tabCetak(); else tabFormat(); }

function tersaring() {
  const q = SK.f.q.trim().toLowerCase();
  return S.usulan.filter(us => { if (SK.f.status !== 'Semua' && us.Status !== SK.f.status) return false; if (!q) return true; const u = userDari(us.NIP); return (us.IDUsulan + ' ' + us.NIP + ' ' + namaLengkap(u) + ' ' + (u.UnitKerja || '')).toLowerCase().indexOf(q) > -1; })
    .sort((a, b) => String(b.TanggalKeputusan || b.TanggalKirim).localeCompare(String(a.TanggalKeputusan || a.TanggalKirim)));
}
function tabCetak() {
  $('#skBody').innerHTML = '<div class="toolbar"><select id="skStatus" class="select" aria-label="Filter status">' + STATUS.map(s => '<option' + (s === SK.f.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
    '<input id="skQ" class="input" type="search" placeholder="Cari nama, NIP, unit, atau nomor usulan…" aria-label="Cari" value="' + esc(SK.f.q) + '" style="flex:1 1 220px">' +
    '<button class="btn btn-primary" id="skMassal" data-act="skCetakTerpilih" disabled><i class="bi bi-file-earmark-pdf"></i> <span id="skMassalT">Unduh PDF terpilih</span></button></div>' +
    '<p class="hint" style="padding:0 18px 8px">Pilih satu atau lebih usulan untuk dicetak dalam satu PDF (satu surat per halaman), atau klik <b>Cetak</b> pada baris untuk satu surat.</p><div id="skDaftar"></div>';
  $('#skStatus').onchange = e => { SK.f.status = e.target.value; SK.f.pg = 1; isiDaftar(); };
  $('#skQ').oninput = debounce(e => { SK.f.q = e.target.value; SK.f.pg = 1; isiDaftar(); }, 200);
  isiDaftar();
}
function isiDaftar() {
  const box = $('#skDaftar'); if (!box) return;
  const semua = tersaring(), ada = new Set(S.usulan.map(x => x.IDUsulan)); SK.pilih.forEach(id => { if (!ada.has(id)) SK.pilih.delete(id); });
  const pages = Math.max(1, Math.ceil(semua.length / SK.f.per)); SK.f.pg = Math.min(SK.f.pg, pages); const dari = (SK.f.pg - 1) * SK.f.per, hal = semua.slice(dari, dari + SK.f.per);
  const semuaDipilih = semua.length > 0 && semua.every(x => SK.pilih.has(x.IDUsulan));
  if (!semua.length) box.innerHTML = empty('bi-file-earmark-pdf', 'Tidak ada usulan', SK.f.status === 'Disetujui' ? 'Belum ada usulan berstatus Disetujui. Ubah filter status untuk mencetak usulan lain.' : 'Tidak ada usulan yang cocok dengan filter.');
  else box.innerHTML = '<div class="tbl-wrap"><table class="tbl stack-sm"><thead><tr><th style="width:44px"><input type="checkbox" data-act="skPilihSemua" aria-label="Pilih semua hasil filter"' + (semuaDipilih ? ' checked' : '') + '></th><th>Pegawai</th><th>Golongan</th><th>Gaji pokok baru</th><th>TMT berkala baru</th><th>Status</th><th></th></tr></thead><tbody>' +
    hal.map(us => { const u = userDari(us.NIP); return '<tr><td class="first" data-l="Pilih"><input type="checkbox" data-act="skPilih" data-id="' + esc(us.IDUsulan) + '" aria-label="Pilih ' + esc(namaLengkap(u)) + '"' + (SK.pilih.has(us.IDUsulan) ? ' checked' : '') + '></td>' +
      '<td data-l="Pegawai"><b>' + esc(namaLengkap(u) || us.NIP) + '</b><br><span class="mono xs muted">' + esc(us.NIP) + ' • ' + esc(us.IDUsulan) + '</span></td><td data-l="Golongan">' + esc(us.GolonganBaru || us.GolonganLama || u.Gol || '—') + '</td>' +
      '<td data-l="Gaji pokok baru">' + (us.GajiPokokBaru ? '<b>' + rp(us.GajiPokokBaru) + '</b>' : '—') + '</td><td data-l="TMT berkala baru">' + tgl(us.TMTBerkalaBaru) + '</td><td data-l="Status">' + badge(us.Status) + '</td>' +
      '<td data-l=""><button class="btn btn-secondary btn-sm" data-act="skCetak" data-id="' + esc(us.IDUsulan) + '"><i class="bi bi-file-earmark-pdf"></i> Cetak</button></td></tr>'; }).join('') + '</tbody></table></div>' + pagerSk(semua.length, SK.f.pg, SK.f.per);
  perbaruiPilihan();
}
/** Perbarui hitungan & kotak "pilih semua" TANPA membangun ulang tabel (fokus papan ketik tidak hilang) */
function perbaruiPilihan() {
  const semua = tersaring(), n = SK.pilih.size, b = $('#skMassal'); if (b) { b.disabled = n === 0; $('#skMassalT').textContent = n ? 'Unduh PDF terpilih (' + n + ')' : 'Unduh PDF terpilih'; }
  const h = $('[data-act="skPilihSemua"]'); if (h) h.checked = semua.length > 0 && semua.every(x => SK.pilih.has(x.IDUsulan));
}
function pagerSk(total, pg, per) {
  const pages = Math.max(1, Math.ceil(total / per)), dari = total ? (pg - 1) * per + 1 : 0, ke = Math.min(total, pg * per);
  return '<div class="pager"><span class="muted">Menampilkan <b>' + dari + '–' + ke + '</b> dari <b>' + total + '</b></span><div class="pages"><button class="pg" data-act="skPg" data-pg="' + (pg - 1) + '"' + (pg <= 1 ? ' disabled' : '') + ' aria-label="Halaman sebelumnya"><i class="bi bi-chevron-left"></i></button><span class="pg" aria-current="page">' + pg + ' / ' + pages + '</span><button class="pg" data-act="skPg" data-pg="' + (pg + 1) + '"' + (pg >= pages ? ' disabled' : '') + ' aria-label="Halaman berikutnya"><i class="bi bi-chevron-right"></i></button></div></div>';
}

// ───────────── Dialog cetak ─────────────
function dialogCetak(ids) {
  const items = ids.map(id => S.usulan.find(x => x.IDUsulan === id)).filter(Boolean); if (!items.length) { toast('Usulan tidak ditemukan.', 'warn'); return; }
  if (!SK.set) pulihLokal();
  const tunggal = items.length === 1, us = items[0], u = userDari(us.NIP), d = tunggal ? P().susunData(us, u, SK.set, {}, ctxUsulan(us, u)) : null, bukan = items.filter(x => x.Status !== 'Disetujui').length;
  SK.ids = items.map(x => x.IDUsulan);
  openModal(mHead('Cetak SK Berkala', tunggal ? esc(namaLengkap(u)) + ' • <span class="mono">' + esc(us.IDUsulan) + '</span>' : items.length + ' usulan dipilih — satu PDF, satu surat per halaman') + '<form id="skForm" novalidate><div class="modal-body">' +
    (bukan ? '<div class="alert warn-a"><i class="bi bi-exclamation-triangle"></i><span>' + (tunggal ? 'Usulan ini belum berstatus <b>Disetujui</b> (' + esc(us.Status) + ').' : '<b>' + bukan + '</b> dari ' + items.length + ' usulan belum berstatus <b>Disetujui</b>.') + ' SK tetap dapat dicetak sebagai konsep.</span></div>' : '') +
    '<div class="row3"><div class="field"><label for="sk-no">' + (tunggal ? 'Nomor urut surat' : 'Nomor urut awal') + '</label><input class="input" id="sk-no" type="number" min="0" inputmode="numeric" placeholder="kosong = diisi tulis tangan"><p class="hint">' + (tunggal ? 'Bagian tengah nomor surat.' : 'Bertambah 1 untuk tiap surat.') + '</p></div>' +
    '<div class="field"><label for="sk-tgl">Tanggal surat</label><input class="input" id="sk-tgl" type="date"><p class="hint">Kosong = diisi tulis tangan.</p></div>' +
    '<div class="field"><label for="sk-kertas">Kertas</label><select class="select" id="sk-kertas"><option value="F4"' + (SK.set.kertas === 'F4' ? ' selected' : '') + '>F4 (215 × 330 mm)</option><option value="A4"' + (SK.set.kertas === 'A4' ? ' selected' : '') + '>A4 (210 × 297 mm)</option></select></div></div>' +
    (SK.set.ttd && SK.set.ttd.barcode ? '<label class="check" style="margin:0 0 12px"><input type="checkbox" id="sk-bc" checked> Sertakan barcode pejabat penandatangan</label>' : '') +
    (tunggal ? '<div class="row2"><div class="field"><label for="sk-pangkat">Pangkat / Golongan</label><input class="input" id="sk-pangkat" value="' + esc(d.pangkat) + '"></div><div class="field"><label for="sk-instansi">Instansi</label><input class="input" id="sk-instansi" value="' + esc(d.instansi) + '"></div></div>' +
      '<div class="row2"><div class="field"><label for="sk-pplama">Peraturan gaji lama</label><input class="input" id="sk-pplama" value="' + esc(d.ppLama) + '" placeholder="mis. PP. 15 Th. 2019"><p class="hint">Dicetak di samping gaji pokok lama.</p></div><div class="field"><label for="sk-ppbaru">Peraturan gaji baru</label><input class="input" id="sk-ppbaru" value="' + esc(d.ppBaru) + '" placeholder="mis. PP. 5 Th. 2024"><p class="hint">Dari Tabel Gaji bila tersedia.</p></div></div>' : '<p class="hint">Pangkat, instansi, dan peraturan gaji diambil otomatis. Untuk mengubah per surat, cetak satuan.</p>') +
    '<div id="skErr" class="alert err-a" role="alert" hidden><i class="bi bi-exclamation-circle"></i><span></span></div></div><div class="modal-foot"><button type="button" class="btn btn-secondary" data-act="closeModal">Tutup</button><button type="button" class="btn btn-outline" data-act="skProses" data-mode="pratinjau"><i class="bi bi-eye"></i> Pratinjau</button><button type="button" class="btn btn-primary" data-act="skProses" data-mode="unduh"><i class="bi bi-download"></i> Unduh PDF</button></div></form>', { size: 'lg' });
  $('#skForm').addEventListener('submit', ev => ev.preventDefault());       // Enter tidak membuat PDF dua kali; aksi hanya lewat tombol
}
function bacaForm() {
  const v = id => ($('#' + id) ? $('#' + id).value.trim() : null);
  return { tunggal: SK.ids.length === 1, nomor: v('sk-no'), tanggal: v('sk-tgl'), kertas: v('sk-kertas'), barcode: $('#sk-bc') ? $('#sk-bc').checked : false, pangkat: v('sk-pangkat'), instansi: v('sk-instansi'), ppLama: v('sk-pplama'), ppBaru: v('sk-ppbaru') };
}
async function proses(mode) {
  const er = $('#skErr'), tombol = $$('#skForm [data-act="skProses"]'); if (er) er.hidden = true; tombol.forEach(b => { b.disabled = true; });
  const asli = tombol.map(b => b.innerHTML); tombol[mode === 'pratinjau' ? 0 : 1].innerHTML = spin + ' Membuat PDF…';
  try {
    const ids = SK.ids.slice(), blob = await bangunPdf(ids, bacaForm()); SK.blob = blob; SK.nama = namaBerkas(ids);
    if (mode === 'pratinjau') pratinjau(blob); else { saveBlob(blob, SK.nama); toast('PDF diunduh: ' + SK.nama); catat(ids); }
  } catch (e) { if (er) { er.hidden = false; er.querySelector('span').textContent = e.message || 'Gagal membuat PDF.'; } }
  tombol.forEach((b, i) => { b.disabled = false; b.innerHTML = asli[i]; });
}
function pratinjau(blob) {
  const url = URL.createObjectURL(blob); (S.blobs = S.blobs || []).push(url);
  openModal(mHead('Pratinjau SK Berkala', esc(SK.nama)) + '<div class="modal-body" style="padding:0"><iframe class="pdf-frame" src="' + url + '" title="Pratinjau SK Berkala"></iframe></div><div class="modal-foot"><button class="btn btn-secondary" data-act="closeModal">Tutup</button><button class="btn btn-primary" data-act="skUnduhBlob"><i class="bi bi-download"></i> Unduh PDF</button></div>', { size: 'xl' });
}

// ───────────── Tab Format SK ─────────────
const baris = a => (a || []).join('\n'), pecah = s => String(s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
function tabFormat() {
  if (!SK.set) pulihLokal(); const s = SK.set, k = s.kop, t = s.ttd; SK.logoBaru = undefined; SK.barcodeBaru = undefined;
  const fl = (id, lbl, val, extra) => '<div class="field"><label for="' + id + '">' + lbl + '</label><input class="input" id="' + id + '" value="' + esc(val) + '" ' + (extra || '') + '></div>';
  const ta = (id, lbl, val, hint, rows) => '<div class="field"><label for="' + id + '">' + lbl + '</label><textarea class="input" id="' + id + '" rows="' + (rows || 3) + '" style="height:auto;padding:10px 12px;line-height:1.5">' + esc(val) + '</textarea>' + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>';
  $('#skBody').innerHTML = '<form id="skFmt" class="card-pad" novalidate>' + (SK.galat ? '<div class="alert warn-a"><i class="bi bi-exclamation-triangle"></i><span>' + esc(SK.galat) + ' — pastikan berkas backend <b>Sk.gs</b> sudah ditempel dan dideploy versi baru.</span></div>' : '') +
    '<p class="hint" style="margin:0 0 14px">Pengaturan ini dipakai untuk semua SK. Isian bawaan mengikuti format surat dinas; ubah sesuai instansi Anda lalu <b>Simpan</b>.</p>' +
    '<h3 style="margin:0 0 10px">Kop surat</h3><div class="row2">' + fl('sf-kop1', 'Baris 1 (instansi induk)', k.baris1) + fl('sf-kop2', 'Baris 2 (nama dinas/badan)', k.baris2) + '</div>' + ta('sf-alamat', 'Alamat, telepon, email (satu baris per baris)', baris(k.alamat), '', 4) +
    '<div class="field"><label>Logo</label><div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><img id="sf-logo" alt="Logo kop surat" style="width:64px;height:64px;object-fit:contain;border:1px solid var(--border);border-radius:10px;background:#fff;' + (k.logo ? '' : 'display:none') + '" src="' + (k.logo || '') + '"><input class="input" type="file" id="sf-logofile" accept="image/png,image/jpeg" style="max-width:280px"><button type="button" class="btn btn-secondary btn-sm" data-act="skHapusLogo">Hapus logo</button></div><p class="hint">PNG atau JPG; otomatis diperkecil. Tanpa logo, kop dicetak rata tengah.</p></div>' +
    '<h3 style="margin:18px 0 10px">Nomor dan tujuan surat</h3><div class="row3">' + fl('sf-kota', 'Kota (tanggal surat)', s.kota) + fl('sf-noawal', 'Nomor surat: bagian awal', s.nomorAwalan) + fl('sf-noakhir', 'Nomor surat: bagian akhir', s.nomorAkhiran) + '</div><p class="hint" style="margin-top:-6px">Hasil: <b>awal / nomor urut / akhir</b>. Gunakan <code>{tahun}</code> pada bagian akhir.</p>' +
    '<div class="row2">' + fl('sf-lamp', 'Lampiran', s.lampiran) + fl('sf-perihal', 'Perihal', s.perihal) + '</div>' + ta('sf-kepada', 'Ditujukan kepada (satu baris per baris)', baris(s.kepada), 'Contoh baris terakhir berhuruf renggang: N G A W I', 4) +
    '<h3 style="margin:18px 0 10px">Isi surat</h3>' + ta('sf-pembuka', 'Kalimat pembuka', s.pembuka, '', 2) + ta('sf-penutup', 'Kalimat penutup', s.penutup, 'Gunakan <code>{ppBaru}</code> untuk menyisipkan peraturan gaji baru, mis. “PP 5 Th 2024”.', 3) +
    '<h3 style="margin:18px 0 10px">Pejabat penandatangan</h3>' + fl('sf-atas', 'Atas nama', t.atasNama) + ta('sf-jab', 'Jabatan (satu baris per baris)', baris(t.jabatan), '', 3) + '<div class="row3">' + fl('sf-tnama', 'Nama', t.nama) + fl('sf-tpangkat', 'Pangkat', t.pangkat) + fl('sf-tnip', 'NIP', t.nip) + '</div>' +
    '<div class="field"><label>Barcode / QR pejabat penandatangan</label><div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><img id="sf-bc" alt="Barcode pejabat penandatangan" style="width:72px;height:72px;object-fit:contain;border:1px solid var(--border);border-radius:10px;background:#fff;' + (t.barcode ? '' : 'display:none') + '" src="' + (t.barcode || '') + '"><input class="input" type="file" id="sf-bcfile" accept="image/png,image/jpeg" style="max-width:280px"><button type="button" class="btn btn-secondary btn-sm" data-act="skHapusBc">Hapus barcode</button></div>' +
    '<div class="row3" style="margin-top:10px">' + fl('sf-bcuk', 'Ukuran barcode (mm)', t.barcodeUkuran || 17, 'type="number" min="10" max="35" step="1" inputmode="numeric"') + '</div><p class="hint">Unggah gambar barcode atau QR milik pejabat (mis. hasil tanda tangan elektronik). Dicetak di ruang tanda tangan, di atas nama pejabat, dan dapat dimatikan per cetak. Ukuran 17 mm muat pada format bawaan. Surat tetap satu halaman sampai ±28 mm (F4) atau ±22 mm (A4); ukuran lebih besar menurunkan nama pejabat dan dapat menambah halaman.</p></div>' +
    '<h3 style="margin:18px 0 10px">Tindasan / tembusan</h3><div class="row2">' + fl('sf-temjudul', 'Judul', s.tembusanJudul) + fl('sf-temintro', 'Kalimat pengantar', s.tembusanIntro) + '</div>' + ta('sf-tembusan', 'Daftar (satu baris per baris)', baris(s.tembusan), 'Dapat memakai <code>{nama}</code> <code>{nip}</code> <code>{instansi}</code> <code>{unit}</code> <code>{kecamatan}</code>, mis. “Yth. Sdr. Kepala {instansi};”', 10) +
    '<div class="field" style="max-width:260px"><label for="sf-kertas">Ukuran kertas bawaan</label><select class="select" id="sf-kertas"><option value="F4"' + (s.kertas === 'F4' ? ' selected' : '') + '>F4 (215 × 330 mm)</option><option value="A4"' + (s.kertas === 'A4' ? ' selected' : '') + '>A4 (210 × 297 mm)</option></select></div>' +
    '<div id="sf-err" class="alert err-a" role="alert" hidden style="margin-top:12px"><i class="bi bi-exclamation-circle"></i><span></span></div><div class="head-actions" style="margin-top:16px;justify-content:flex-end"><button type="button" class="btn btn-secondary" data-act="skBawaan">Kembalikan ke bawaan</button><button type="submit" class="btn btn-primary" id="sf-simpan"><i class="bi bi-check2"></i> Simpan format</button></div></form>';
  $('#skFmt').addEventListener('submit', simpanFormat);
  $('#sf-bcfile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const er = $('#sf-err'); er.hidden = true; try { SK.barcodeBaru = await perkecilBarcode(f); const im = $('#sf-bc'); im.src = SK.barcodeBaru; im.style.display = ''; } catch (x) { er.hidden = false; er.querySelector('span').textContent = x.message; e.target.value = ''; } });
  $('#sf-logofile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const er = $('#sf-err'); er.hidden = true; try { SK.logoBaru = await perkecilLogo(f); const im = $('#sf-logo'); im.src = SK.logoBaru; im.style.display = ''; } catch (x) { er.hidden = false; er.querySelector('span').textContent = x.message; e.target.value = ''; } });
}
function perkecilLogo(file) {
  return new Promise((res, rej) => {
    if (!/^image\/(png|jpeg)$/.test(file.type)) return rej(new Error('Logo harus berformat PNG atau JPG.'));
    const fr = new FileReader(); fr.onerror = () => rej(new Error('Gagal membaca berkas.'));
    fr.onload = () => { const img = new Image(); img.onerror = () => rej(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => { const pilihan = [[160, 'image/png'], [128, 'image/png'], [160, 'image/jpeg'], [110, 'image/jpeg'], [80, 'image/jpeg']];
        for (let i = 0; i < pilihan.length; i++) { const sisi = pilihan[i][0], mime = pilihan[i][1], k = Math.min(1, sisi / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = c.getContext('2d');
          if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height); const url = c.toDataURL(mime, 0.88); if (url.length <= 41000) return res(url); }
        rej(new Error('Logo terlalu rumit untuk diperkecil. Gunakan gambar yang lebih sederhana.')); };
      img.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
/** Barcode/QR: latar putih, tidak dipertajam/dikaburkan berlebih; PNG dulu (tajam), JPG hanya bila terlalu besar */
function perkecilBarcode(file) {
  return new Promise((res, rej) => {
    if (!/^image\/(png|jpeg)$/.test(file.type)) return rej(new Error('Barcode harus berformat PNG atau JPG.'));
    const fr = new FileReader(); fr.onerror = () => rej(new Error('Gagal membaca berkas.'));
    fr.onload = () => { const img = new Image(); img.onerror = () => rej(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => { const pilihan = [[420, 'image/png'], [340, 'image/png'], [280, 'image/png'], [220, 'image/png'], [340, 'image/jpeg'], [260, 'image/jpeg'], [200, 'image/jpeg']];
        for (let i = 0; i < pilihan.length; i++) { const k = Math.min(1, pilihan[i][0] / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); const url = c.toDataURL(pilihan[i][1], 0.92); if (url.length <= 41000) return res(url); }
        rej(new Error('Barcode terlalu rumit untuk diperkecil. Gunakan gambar yang lebih sederhana.')); };
      img.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
function bacaFormat() {
  const v = id => $('#' + id).value.trim(), lama = SK.set.kop.logo;
  return { kertas: v('sf-kertas'), kop: { baris1: v('sf-kop1'), baris2: v('sf-kop2'), alamat: pecah($('#sf-alamat').value), logo: SK.logoBaru === undefined ? lama : SK.logoBaru }, kota: v('sf-kota'), nomorAwalan: v('sf-noawal'), nomorAkhiran: v('sf-noakhir'), lampiran: v('sf-lamp'), perihal: v('sf-perihal'),
    kepada: pecah($('#sf-kepada').value), pembuka: v('sf-pembuka'), penutup: v('sf-penutup'), ttd: { atasNama: v('sf-atas'), jabatan: pecah($('#sf-jab').value), nama: v('sf-tnama'), pangkat: v('sf-tpangkat'), nip: v('sf-tnip'), barcode: SK.barcodeBaru === undefined ? ((SK.set.ttd && SK.set.ttd.barcode) || '') : SK.barcodeBaru, barcodeUkuran: Number(v('sf-bcuk')) || 17 },
    tembusanJudul: v('sf-temjudul'), tembusanIntro: v('sf-temintro'), tembusan: pecah($('#sf-tembusan').value) };
}
function simpanFormat(ev) {
  ev.preventDefault(); const er = $('#sf-err'), b = $('#sf-simpan'), isi = bacaFormat(); er.hidden = true; b.disabled = true; b.innerHTML = spin + ' Menyimpan…';
  api('apiSkPengaturanSimpan', S.token, isi).then(r => { SK.set = gabung(P().DEFAULT, r.data.set); SK.ada = true; store.set('kgb_sk', JSON.stringify(r.data.set)); SK.logoBaru = undefined; SK.barcodeBaru = undefined; toast(r.message);
      if (isi.ttd.barcode && !(r.data.set.ttd && r.data.set.ttd.barcode)) { er.hidden = false; er.querySelector('span').textContent = 'Format tersimpan, tetapi barcode TIDAK ikut tersimpan: berkas backend Sk.gs belum diperbarui. Tempel Sk.gs terbaru, buat Versi baru di Kelola deployment, lalu unggah barcode lagi.'; } })
    .catch(e => { er.hidden = false; er.querySelector('span').textContent = e.message; er.scrollIntoView({ block: 'center' }); }).then(() => { b.disabled = false; b.innerHTML = '<i class="bi bi-check2"></i> Simpan format'; });
}

// ───────────── Aksi ─────────────
Object.assign(ACT, {
  skTab: el => { SK.tab = el.dataset.t; isiTab(); isiBody(); },
  skPg: el => { SK.f.pg = Number(el.dataset.pg); isiDaftar(); },
  skPilih: el => { if (el.checked) SK.pilih.add(el.dataset.id); else SK.pilih.delete(el.dataset.id); perbaruiPilihan(); },
  skPilihSemua: el => { tersaring().forEach(x => { if (el.checked) SK.pilih.add(x.IDUsulan); else SK.pilih.delete(x.IDUsulan); }); $$('[data-act="skPilih"]').forEach(cb => { cb.checked = SK.pilih.has(cb.dataset.id); }); perbaruiPilihan(); },
  skCetak: el => dialogCetak([el.dataset.id]),
  skCetakTerpilih: () => { const ids = tersaring().filter(x => SK.pilih.has(x.IDUsulan)).map(x => x.IDUsulan); if (!ids.length) return toast('Pilih minimal satu usulan.', 'warn'); dialogCetak(ids); },
  skProses: el => { if (el.dataset.mode === 'pratinjau') proses('pratinjau'); else proses('unduh'); },
  skUnduhBlob: () => { if (SK.blob) { saveBlob(SK.blob, SK.nama); toast('PDF diunduh: ' + SK.nama); catat(SK.ids.slice()); } },
  skHapusBc: () => { SK.barcodeBaru = ''; const im = $('#sf-bc'); if (im) { im.removeAttribute('src'); im.style.display = 'none'; } const f = $('#sf-bcfile'); if (f) f.value = ''; },
  skHapusLogo: () => { SK.logoBaru = ''; const im = $('#sf-logo'); if (im) { im.removeAttribute('src'); im.style.display = 'none'; } const f = $('#sf-logofile'); if (f) f.value = ''; },
  skBawaan: () => { SK.set = klon(P().DEFAULT); SK.set.kop.logo = ''; tabFormat(); toast('Isian dikembalikan ke bawaan. Klik Simpan format untuk menerapkan.', 'info'); }
});
// tombol "Cetak SK" pada jendela detail usulan (admin)
function suntikDetail(mdl) {
  if (!isAdmin() || mdl.querySelector('.sk-btn')) return; const t = $('#mdTitle', mdl), m = t && t.textContent.match(/KGB-\d{4}-\d{3}/), foot = mdl.querySelector('.modal-foot'); if (!m || !foot) return;
  const b = document.createElement('button'); b.className = 'btn btn-secondary sk-btn'; b.setAttribute('data-act', 'skCetak'); b.setAttribute('data-id', m[0]); b.innerHTML = '<i class="bi bi-file-earmark-pdf"></i> Cetak SK'; foot.insertBefore(b, foot.firstChild);
}
const mr = $('#modalRoot'); if (mr) new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.querySelector && n.querySelector('.modal')) setTimeout(() => suntikDetail(n.querySelector('.modal')), 0); }))).observe(mr, { childList: true });

K.registerPage('sk', render);
K.addNav('Admin', ['sk', 'bi-file-earmark-pdf', 'Cetak SK Berkala'], 'pegawai');
window.KGB_SK = { SK: SK, bangunPdf: bangunPdf, gabung: gabung, ctxUsulan: ctxUsulan };
})();
