/* ============================================================
   SIM KGB — Mesin PDF "SK Berkala" (js/sk-pdf.js)
   Membuat surat Kenaikan Gaji Berkala sesuai format dinas (kop surat, nomor/tujuan, 10 butir data,
   tanda tangan "A.n.", dan daftar tindasan). Murni fungsi: tidak menyentuh DOM maupun server,
   sehingga dapat diuji di Node. Dipakai oleh js/sk.js (menu Cetak SK Berkala) di browser.
   ============================================================ */
(function (root) {
'use strict';
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const PANGKAT = { 'I/a': 'Juru Muda', 'I/b': 'Juru Muda Tingkat I', 'I/c': 'Juru', 'I/d': 'Juru Tingkat I', 'II/a': 'Pengatur Muda', 'II/b': 'Pengatur Muda Tingkat I', 'II/c': 'Pengatur', 'II/d': 'Pengatur Tingkat I',
  'III/a': 'Penata Muda', 'III/b': 'Penata Muda Tingkat I', 'III/c': 'Penata', 'III/d': 'Penata Tingkat I', 'IV/a': 'Pembina', 'IV/b': 'Pembina Tingkat I', 'IV/c': 'Pembina Utama Muda', 'IV/d': 'Pembina Utama Madya', 'IV/e': 'Pembina Utama' };

// ── Pemformat ──
function tglPanjang(iso, kapital) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return '';
  const b = BULAN[Number(m[2]) - 1]; if (!b) return '';
  return m[3] + ' ' + (kapital ? b.toUpperCase() : b) + ' ' + m[1];
}
function fmtNip(n) { n = String(n || '').replace(/\D/g, ''); return n.length === 18 ? n.slice(0, 8) + ' ' + n.slice(8, 14) + ' ' + n.slice(14, 15) + ' ' + n.slice(15) : n; }
function rupiah(n) { const s = String(n == null ? '' : n).replace(/\D/g, ''); return s ? 'Rp. ' + s.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''; }
function masaSingkat(s) { const m = String(s || '').match(/^(\d+) Tahun (\d+) Bulan$/); return m ? m[1] + ' th ' + ('0' + m[2]).slice(-2) + ' bln' : String(s || ''); }
/** "PP 5/2024" → "PP. 5 Th. 2024"; "Perpres 11/2024" → "Perpres. 11 Th. 2024" */
function labelPP(nama) { const m = String(nama || '').trim().match(/^(PP|Perpres)\s*(\d+)\s*\/\s*(\d{4})$/i); return m ? m[1] + '. ' + m[2] + ' Th. ' + m[3] : String(nama || ''); }
function labelPPPendek(nama) { const m = String(nama || '').trim().match(/^(PP|Perpres)\s*(\d+)\s*\/\s*(\d{4})$/i); return m ? m[1] + ' ' + m[2] + ' Th ' + m[3] : String(nama || ''); }
/** peraturan gaji sebelumnya yang lazim (dapat diubah di dialog cetak) */
function ppSebelumnya(nama) { const n = String(nama || '').toUpperCase().replace(/\s+/g, ''); return n === 'PP5/2024' ? 'PP. 15 Th. 2019' : n === 'PERPRES11/2024' ? 'Perpres. 98 Th. 2020' : ''; }
function namaSk(u) { return ((u.GelarDepan ? u.GelarDepan + ' ' : '') + String(u.Nama || '').toUpperCase() + (u.GelarBelakang ? ', ' + u.GelarBelakang : '')).trim(); }
function pangkatDefault(u, gol) { const p = String(u.PangkatGol || '').trim(); if (p) return /\//.test(p) ? p : p + (gol ? ', ' + gol : ''); return PANGKAT[gol] ? PANGKAT[gol] + ', ' + gol : (gol || ''); }
function tutupBrace(s, d) { return String(s || '').replace(/\{(\w+)\}/g, (x, k) => (d[k] == null ? '' : d[k])); }

/** us = baris Usulan, u = baris Pengguna, o = isian dialog cetak (opsional), ctx = { regulasiBaru } */
function susunData(us, u, set, o, ctx) {
  o = o || {}; ctx = ctx || {};
  const gol = us.GolonganBaru || us.GolonganLama || u.Gol || '', regB = ctx.regulasiBaru || '';
  const instansi = (u.UnitKerja || '') + (u.Kecamatan ? ', Kec. ' + u.Kecamatan : '');
  const d = {
    nama: namaSk(u), tglLahir: tglPanjang(u.TglLahir), nip: fmtNip(us.NIP || u.NIP), pangkat: o.pangkat != null ? o.pangkat : pangkatDefault(u, gol), instansi: o.instansi != null ? o.instansi : instansi,
    gajiLama: rupiah(us.GajiPokokLama), ppLama: o.ppLama != null ? o.ppLama : ppSebelumnya(regB), oleh: us.AtasDasarSurat || '', tglSkLama: tglPanjang(us.TanggalBerkalaLama), nomorSkLama: us.NomorBerkalaLama || '',
    tmtLama: tglPanjang(us.TMTBerkalaLama), mkLama: masaSingkat(us.MasaKerjaBerkalaLama), gajiBaru: rupiah(us.GajiPokokBaru), ppBaru: o.ppBaru != null ? o.ppBaru : labelPP(regB),
    mkBaru: masaSingkat(us.MasaKerjaBaru), golongan: gol, mulaiTanggal: tglPanjang(us.TMTBerkalaBaru, true), unit: u.UnitKerja || '', kecamatan: u.Kecamatan || ''
  };
  d.ppBaruPendek = o.ppBaruPendek != null ? o.ppBaruPendek : (o.ppBaru != null ? o.ppBaru.replace(/\./g, '').replace(/\s+/g, ' ') : labelPPPendek(regB));
  d.nomorUrut = o.nomorUrut || ''; d.tanggalSurat = o.tanggalSurat || '';
  d.tahun = (o.tanggalSurat || '').slice(0, 4) || String(new Date().getFullYear());
  return d;
}

// ── Penggambar ──
/* Koordinat mengikuti format surat dinas (diukur dari contoh, lebar kertas F4 = 215 mm).
   Posisi kiri dipatok dari tepi kiri; blok kanan, tanda tangan, dan batas kanan bergeser mengikuti lebar kertas (A4 = 210 mm).
   Jarak vertikal berupa kursor: bila ada baris yang dibungkus, semua yang di bawahnya turun otomatis. */
function render(doc, d, set, opsi) {
  opsi = opsi || {};
  const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), dx = pw - 215, V = ph < 320 ? 0.88 : 1, F = 'helvetica', BAWAH = 8, UK = 10;
  const KIRI = 18.4, X_NO = 44.8, X_LB = 51.1, X_KL = 99.9, X_VL = 106.2, X_SL = 51.1, X_SB = 57.3, X_IND = 57.8, BATAS = pw - 22;
  const XR = 128.1 + dx, XRT = 146.9 + dx, XT = 113.3 + dx, XTA = 105.7 + dx;
  let y = 0;
  const f = (gaya, ukuran) => { doc.setFont(F, gaya || 'normal'); doc.setFontSize(ukuran || UK); };
  const t = (s, x, yy, op) => doc.text(String(s), x, yy, op || {});
  const gb = (s, x, yy) => { const w = doc.getTextWidth(String(s)); doc.setLineWidth(0.2); doc.line(x, yy + 0.75, x + w, yy + 0.75); };
  const bungkus = (s, lebar) => doc.splitTextToSize(String(s), lebar);
  const ruang = h => { if (y + h > ph - BAWAH) { doc.addPage(); y = 20; f('normal'); } };
  const ctxd = Object.assign({}, d);
  doc.setTextColor(0, 0, 0); doc.setDrawColor(0, 0, 0);

  // ── Kop surat: logo 37 × 32 mm di kiri; teks berpusat di sisa lebar ──
  const kop = set.kop || {}, alamat = (kop.alamat || []).filter(Boolean);
  let xKop = 121.7 + dx / 2;
  if (kop.logo) { try { const tipe = /^data:image\/png/i.test(kop.logo) ? 'PNG' : 'JPEG', p = doc.getImageProperties(kop.logo), k = Math.min(37.2 / p.width, 32.2 / p.height), w = p.width * k, h = p.height * k; doc.addImage(kop.logo, tipe, KIRI, 7.2 + (32.2 - h) / 2, w, h); } catch (e) { xKop = pw / 2; } }
  else xKop = pw / 2;
  f('bold', 14.3); t(kop.baris1 || '', xKop, 13.4, { align: 'center' });
  f('bold', 18.4); t(kop.baris2 || '', xKop, 21.5, { align: 'center' });
  f('normal', 11.2); alamat.forEach((a, i) => t(a, xKop, 27.0 + i * 4.9, { align: 'center' }));
  const yg = 40.3; doc.setLineWidth(0.3); doc.line(17.5, yg, pw - 14.3, yg); doc.line(17.5, yg + 0.95, pw - 14.3, yg + 0.95);

  // ── Tanggal surat (kanan) ──
  f('normal'); const kota = (set.kota || '') + ',';
  if (d.tanggalSurat) t(kota + ' ' + tglPanjang(d.tanggalSurat), XR + 0.5, 48.2);
  else { t(kota, XR + 0.5, 48.2); t('-', 153.6 + dx, 48.2); t('-', 169.8 + dx, 48.2); t(d.tahun, 178.3 + dx, 48.2); }

  // ── Nomor / lampiran / perihal | tujuan ──
  const P = 5.03 * V, y0 = 56.7; y = y0;
  const nomorAkhir = tutupBrace(set.nomorAkhiran || '', { tahun: d.tahun });
  const wKiri = XR - X_NO - 3; let n = 0;
  const baris = (label, nilai, opt) => { opt = opt || {}; const ls = bungkus(nilai, wKiri), yy = y0 + n * P; if (label) { t(label, KIRI, yy); t(':', 41.2, yy); } ls.forEach((x, k) => { t(x, opt.x || X_NO, yy + k * P); if (opt.garis) gb(x, opt.x || X_NO, yy + k * P); }); n += ls.length; };
  { // Nomor: nomor urut menempati ruang kosong di antara awalan dan akhiran
    const yy = y0 + n * P; t('Nomor', KIRI, yy); t(':', 41.2, yy); const aw = (set.nomorAwalan || '') + ' /'; t(aw, X_NO, yy); const xs = X_NO + doc.getTextWidth(aw), slot = 9.4;
    if (d.nomorUrut) t(String(d.nomorUrut), xs + slot / 2, yy, { align: 'center' }); t(nomorAkhir, xs + slot, yy); n++; }
  baris('Lampiran', set.lampiran || '-'); baris('Perihal', set.perihal || ''); baris('', 'A.n. Sdr. ' + d.nama); baris('', 'NIP. ' + d.nip, { garis: true, x: 44.3 });
  t('K e p a d a', XR, y0);
  (set.kepada || []).forEach((s, i) => { const yy = y0 + (i + 1) * P;
    if (i === 0 && /^Yth\. Sdr\. /.test(s)) { t('Yth. Sdr.', XR, yy); t(s.replace(/^Yth\. Sdr\. /, ''), XRT, yy); }
    else if (i === 0) t(s, XR, yy); else if (/^(\S ){2,}\S$/.test(s)) t(s, XRT + 13, yy); else t(s, XRT, yy); });
  y = y0 + (Math.max(n, (set.kepada || []).length + 1) - 1) * P + 13.0 * V;

  // ── Pembuka: rata kiri-kanan (justify), baris pertama menjorok; baris terakhir rata kiri ──
  const PU = 10.5, jus = (str, x, yy, w) => { const k = str.split(' ');
    if (k.length < 2) { t(str, x, yy); return; } const lk = k.reduce((m, kt) => m + doc.getTextWidth(kt), 0), cel = (w - lk) / (k.length - 1); let xx = x; k.forEach(kt => { t(kt, xx, yy); xx += doc.getTextWidth(kt) + cel; }); };
  const para = txt => { f('normal', PU); const w1 = BATAS - X_IND, w2 = BATAS - X_NO, semua = bungkus(txt, w1 * 0.96), pertama = semua[0] || '', sisa = txt.slice(pertama.length).trim(), lain = sisa ? bungkus(sisa, w2 * 0.96) : [], baris = [pertama].concat(lain);
    baris.forEach((s2, i) => { ruang(5.4 * V); const x = i === 0 ? X_IND : X_NO, w = i === 0 ? w1 : w2; if (i < baris.length - 1) jus(s2, x, y, w); else t(s2, x, y); y += 5.4 * V; }); f('normal'); };
  para(tutupBrace(set.pembuka || '', ctxd)); y += 1.3 * V;

  // ── Butir data ──
  const RH = 5.06 * V, lebarV = BATAS - X_VL;
  const butir = (no, label, nilai, opt) => {
    opt = opt || {}; const ls = nilai === '' ? [''] : bungkus(nilai, lebarV); ruang(RH * ls.length);
    const sub = opt.sub !== undefined; if (no) t(no, X_NO, y); if (opt.sub) t(opt.sub, X_SL, y); t(label, sub ? X_SB : X_LB, y); if (!opt.tanpaTitik) t(':', X_KL, y);
    ls.forEach((s, i) => t(s, X_VL, y + i * RH)); y += RH * ls.length;
  };
  const butirPP = (no, label, jumlah, pp, xPP) => {   // jumlah + peraturan: "Rp. … ( PP. … )"
    ruang(RH); t(no, X_NO, y); t(label, X_LB, y); t(':', X_KL, y); t(jumlah, X_VL, y);
    if (pp) t('( ' + pp + ' )', Math.max(xPP, X_VL + doc.getTextWidth(jumlah) + 5), y); y += RH; };
  butir('1.', 'N a m a', d.nama); butir('2.', 'Tanggal Lahir', d.tglLahir); butir('3.', 'NIP', d.nip); butir('4.', 'Pangkat / Golongan', d.pangkat); butir('5.', 'Instansi', d.instansi);
  butirPP('6.', 'Gaji Pokok Lama', d.gajiLama, d.ppLama, 135.3);
  ruang(RH); f('normal', 10.7); t('( atas dasar Skp terakhir tentang gaji / pangkat ditetapkan )', X_SL, y); f('normal'); y += RH;
  butir('', 'Oleh Pejabat', d.oleh, { sub: 'a.' }); butir('', 'Tanggal', d.tglSkLama, { sub: 'b.' }); butir('', 'Nomor', d.nomorSkLama, { sub: 'c.' });
  ruang(RH); t('d.', X_SL, y); t('Tanggal mulai berlakunya', X_SB, y); y += RH; butir('', 'Gaji tersebut', d.tmtLama, { sub: '' }); butir('', 'Masa kerja', d.mkLama, { sub: 'e.' });
  ruang(RH); f('normal', 10.7); t('Diberikan kenaikan gaji berkala hingga memperoleh :', X_IND, y); f('normal'); y += RH;
  butirPP('7.', 'Gaji Pokok Baru', d.gajiBaru, d.ppBaru, 146.5); butir('8.', 'Berdasarkan Masa Kerja', d.mkBaru); butir('9.', 'Dalam Golongan', d.golongan); butir('10.', 'Mulai Tanggal', d.mulaiTanggal);

  // ── Penutup ──
  y += 1.6 * V; para(tutupBrace(set.penutup || '', Object.assign({}, ctxd, { ppBaru: d.ppBaruPendek || d.ppBaru })));

  // ── Tanda tangan ──
  const ttd = set.ttd || {}, jab = ttd.jabatan || [], PT = 5.15 * V;
  // barcode / QR pejabat (opsional): dicetak di ruang tanda tangan, di tengah atas nama; ruang melebar hanya bila ukurannya lebih besar dari yang muat
  let bc = null;
  if (ttd.barcode && opsi.barcode !== false) { try { const p = doc.getImageProperties(ttd.barcode), uk = Math.max(10, Math.min(35, Number(ttd.barcodeUkuran) || 17)), k = Math.min(uk / p.width, uk / p.height); bc = { w: p.width * k, h: p.height * k, tipe: /^data:image\/png/i.test(ttd.barcode) ? 'PNG' : 'JPEG' }; } catch (e) { bc = null; } }
  const GAP = Math.max(25.1 * V, bc ? bc.h + 6.5 : 0);
  y += 3.6 * V; ruang(PT * (jab.length + 1) + GAP + PT * 3 + 4);
  if (ttd.atasNama) { t(ttd.atasNama, XTA, y); y += PT; }
  jab.forEach(s => { t(s, XT, y); y += PT; });
  const yJab = y - PT;
  y += GAP - PT;
  if (bc) { try { const wN = doc.getTextWidth(ttd.nama || ''), ruangBc = GAP - 6.5; doc.addImage(ttd.barcode, bc.tipe, XT - 0.4 + wN / 2 - bc.w / 2, yJab + 2.0 + (ruangBc - bc.h) / 2, bc.w, bc.h); } catch (e) { /* gambar rusak: lewati, surat tetap tercetak */ } }
  t(ttd.nama || '', XT - 0.4, y); gb(ttd.nama || '', XT - 0.4, y); y += PT; t(ttd.pangkat || '', XT, y); y += PT; t('NIP. ' + (ttd.nip || ''), XT, y); y += 5.0 * V;

  // ── Tindasan ──
  const tb = (set.tembusan || []).map(s => tutupBrace(s, ctxd)).filter(Boolean), TP = 4.85 * V;
  if (tb.length) {
    ruang(5.8 * V + (tb.length - 1) * TP + 1.8); const jd = (set.tembusanJudul || 'TEMBUSAN');
    t(jd, KIRI, y); gb(jd, KIRI, y); t(' : ' + (set.tembusanIntro || ''), KIRI + doc.getTextWidth(jd), y); y += 5.8 * V;
    tb.forEach((s, i) => { const bs = bungkus(s, BATAS - 25.1); ruang((bs.length - 1) * TP + 1.8); t((i + 1) + '.', KIRI, y); bs.forEach((b, k) => t(b, 25.1, y + k * TP)); if (i === tb.length - 1) { doc.setLineWidth(0.2); doc.line(17.5, y + (bs.length - 1) * TP + 1.25, 115.6, y + (bs.length - 1) * TP + 1.25); } y += TP * bs.length; });
  }
}

/** daftar = [{ us, u, o }] ; ctx dihitung pemanggil (regulasiBaru). Mengembalikan objek jsPDF (satu SK per halaman, dst). */
function buat(jsPDF, daftar, set, opsi) {
  opsi = opsi || {}; const kertas = (opsi.kertas || set.kertas || 'F4') === 'A4' ? [210, 297] : [215, 330];
  const doc = new jsPDF({ unit: 'mm', format: kertas, orientation: 'portrait', compress: true });
  doc.setProperties({ title: opsi.judul || 'SK Berkala', subject: 'Kenaikan Gaji Berkala', creator: 'SIM KGB' });
  daftar.forEach((it, i) => { if (i > 0) doc.addPage(); render(doc, susunData(it.us, it.u, set, it.o, it.ctx), set, opsi); });
  return doc;
}

/** Isian bawaan (mengikuti format surat Dinas Pendidikan dan Kebudayaan). Seluruhnya dapat diubah admin di menu Cetak SK Berkala → Format SK. */
const DEFAULT = {
  kertas: 'F4',
  kop: { baris1: 'PEMERINTAH KABUPATEN NGAWI', baris2: 'DINAS PENDIDIKAN DAN KEBUDAYAAN', alamat: ['Jalan Ahmad Yani No. 05 Ngawi Kode Pos : 63202, Tromol Pos 09', 'Tlp. (0351) 749198 Fax. (0351) 749078 Email : pendidikan@ngawikab.go.id', 'Website : http://www.pendidikan.ngawikab.go.id'], logo: '' },
  kota: 'Ngawi', nomorAwalan: '800.1.11.13', nomorAkhiran: '/404.301/{tahun}', lampiran: '-', perihal: 'Kenaikan Gaji Berkala',
  kepada: ['Yth. Sdr. Kepala Badan Keuangan', 'Kabupaten Ngawi', 'di', 'N G A W I'],
  pembuka: 'Dengan ini diberitahukan bahwa berhubung dengan telah dipenuhinya masa kerja dan syarat – syarat lainnya kepada :',
  penutup: 'Diharap agar sesuai dengan {ppBaru} kepada yang bersangkutan dapat dibayarkan penghasilannya berdasarkan gaji pokok yang baru.',
  ttd: { atasNama: 'A.n. BUPATI NGAWI', jabatan: ['KEPALA DINAS PENDIDIKAN DAN KEBUDAYAAN', 'KABUPATEN NGAWI'], nama: 'SUMARSONO, SH, M.Si.', pangkat: 'Pembina Tingkat I', nip: '19690705 199003 1 012', barcode: '', barcodeUkuran: 17 },
  tembusanJudul: 'TINDASAN', tembusanIntro: 'Surat ini disampaikan kepada :',
  tembusan: ['Yth. Sdr. Menteri Dalam Negeri di Jakarta;', 'Yth. Sdr. Kepala BKN (Biro TUK) Regional II di Surabaya;', 'Yth. Sdr. Gubenur Jawa Timur di Surabaya;', 'Yth. Sdr. Kepala KPN Madiun;', 'Yth. Sdr. Kepala PT. TASPEN (Persero) Cabang Madiun;',
    'Yth. Sdr. Inspektur Kabupaten Ngawi;', 'Yth. Sdr. Kepala Dinas Pendidikan dan Kebudayaan Kab. Ngawi;', 'Yth. Sdr. Koordinator Bidang Pendidikan dan Kebudayaan Kec. {kecamatan};', 'Yth. Sdr. Kepala {instansi};', 'Yth. Sdr. Yang bersangkutan.']
};
const API = { DEFAULT, BULAN, PANGKAT, tglPanjang, fmtNip, rupiah, masaSingkat, labelPP, labelPPPK: labelPPPendek, labelPPPendek, ppSebelumnya, namaSk, pangkatDefault, susunData, render, buat };
root.KGB_SKPDF = API; if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
