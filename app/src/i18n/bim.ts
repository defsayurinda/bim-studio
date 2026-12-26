// Teks alat BIM di tab Model dan Koordinasi. Tipe membuat build gagal bila EN kehilangan kunci.
import { getLang } from '../i18n';

const id = {
  lajur: 'Panel model', atur: 'Atur', pohon: 'Pohon', cari: 'Cari', ruang: 'Ruang', simpan: 'Simpan',
  alat: 'Alat model', ukur: 'Ukur', kotak: 'Kotak potong', jalan: 'Jalan', urai: 'Urai lantai', tembus: 'Tembus pandang', foto: 'Foto', penuh: 'Layar penuh',
  mepJudul: 'Sistem MEP', mepMuat: 'Tampilkan MEP lengkap', mepBerat: '13.890 unsur, 13 sistem, 4,5 MB', mepProses: 'Memuat model MEP…', mepGagal: 'Model MEP gagal dimuat. Coba lagi.',
  mepSemua: 'Semua sistem', mepCatatan: 'Usulan desain 7.9, belum diperiksa konsultan MEP.',
  warnaJudul: 'Warna menurut', wAsli: 'Bahan asli', wDisiplin: 'Disiplin', wLantai: 'Lantai', wRab: 'Divisi RAB', wJadwal: 'Minggu mulai', legenda: 'Keterangan warna',
  tanpaRab: 'Tanpa item RAB', tanpaJadwal: 'Tanpa kegiatan', minggu: 'Minggu {n}',
  pohonNote: 'Hilangkan centang untuk menyembunyikan. Tombol lingkaran menampilkan bagian itu saja.', hanya: 'Tampilkan {x} saja', pulih: 'Tampilkan semua', terlihat: '{n} dari {total} unsur tampil',
  cariTeks: 'Nama, tipe, kelas IFC, atau GlobalId', cariNote: 'Ketik minimal 2 huruf. Contoh: KL-750, sprinkler, AHU, pintu.', hasil: '{n} unsur cocok', hasilBatas: '{n} unsur cocok, {m} pertama ditampilkan', sorotSemua: 'Sorot semua', taAda: 'Unsur ini sedang disembunyikan. Tampilkan dulu lantai atau kategorinya.',
  ruangTeks: 'Nama atau nomor ruang', ruangNote: 'Pilih ruang untuk melihat lantainya dari atas, atau jalan ke dalamnya.', masuk: 'Masuk', masukKe: 'Jalan di dalam {x}', luasJumlah: '{n} ruang, {a} m²',
  ukurNote: 'Klik dua titik pada model. Titik menempel ke sudut terdekat.', ukurDua: 'Klik titik kedua.', ukurHasil: 'Jarak {j} m · datar {d} m · tegak {t} m',
  kotakNote: 'Geser batas untuk memotong model dari enam sisi.', kotakX: 'Barat–timur', kotakY: 'Tinggi', kotakZ: 'Utara–selatan', dari: '{x}, batas awal', sampai: '{x}, batas akhir',
  uraiNote: 'Jarak antar-lantai', jalanNote: 'Seret untuk menoleh. W A S D atau panah untuk melangkah, Shift untuk lari.', jalanLantai: 'Lantai', keluar: 'Selesai', diRuang: 'Di {x}', diLuar: 'Di luar ruang',
  maju: 'Maju', mundur: 'Mundur', kiri: 'Geser kiri', kanan: 'Geser kanan',
  sudutJudul: 'Sudut pandang', sudutNama: 'Nama sudut pandang', sudutTambah: 'Simpan', sudutNote: 'Tersimpan di peramban ini saja: kamera, lantai, sistem, potongan, dan warna.', sudutTautan: 'Salin tautan', tersalin: 'Tautan tersalin', sudutHapus: 'Hapus {x}', sudutKe: 'Sudut {n}',
  unduhJudul: 'Unduh', csv: 'Daftar unsur yang tampil (CSV)', ifcFed: 'Model federasi (IFC, 15,7 MB)', ifcMep: 'Model MEP 7.9 (IFC, 19,8 MB)', ifcNote: 'IFC4 terbuka di Revit, Archicad, Solibri, BlenderBIM, atau BIMcollab Zoom.', bcf: 'Unduh isu (BCF 2.1)', bcfNote: 'Berisi kamera dan komponen tiap isu, bisa dibuka di Revit, Solibri, atau BIMcollab.',
  sistem: 'Sistem', namaUnsur: 'Nama unsur', d_Debit_m3_s: 'Debit udara (m³/s)', d_Debit_L_s: 'Debit air (L/s)', d_Debit_L_menit: 'Debit gas (L/menit)', d_Kecepatan_m_s: 'Kecepatan (m/s)', d_Beban_kW: 'Beban (kW)', d_Beban_kVA: 'Beban (kVA)', d_Daya_W: 'Daya (W)', d_DN_mm: 'Diameter nominal (mm)', d_Jumlah_kepala_dilayani: 'Kepala sprinkler dilayani', d_Unit_alat_saniter: 'Alat saniter', d_Nomor_ruang: 'Nomor ruang', d_Nama_ruang: 'Ruang', d_Kode_alat: 'Kode alat', d_Catatan: 'Catatan', d_Panjang_m: 'Panjang (m)',
  cJudul: 'Clash model MEP (7.9)', cNote: 'Rancangan awal punya 1.095 pasangan tumpang antar-sistem. Setelah jalur diatur ulang tersisa {n} dari {total} unsur, semuanya masih terbuka.', cPilih: 'Pilih pasangan untuk melihat letaknya; model MEP dimuat saat itu.', cPasangan: 'Pasangan', cUraian: 'Uraian', cTumpang: 'Tumpang (mm)', cStr: 'MEP terhadap struktur', cTembus: '{d} tembusan dinding dan {p} tembusan pelat di luar shaft tidak dihitung sebagai clash; perlu lubang, selongsong, dan penahan api.', cSemua: 'Semua kelompok',
};
export type KunciBim = keyof typeof id;
const en: Record<KunciBim, string> = {
  lajur: 'Model panels', atur: 'Controls', pohon: 'Tree', cari: 'Search', ruang: 'Rooms', simpan: 'Save',
  alat: 'Model tools', ukur: 'Measure', kotak: 'Section box', jalan: 'Walk', urai: 'Explode floors', tembus: 'See-through', foto: 'Snapshot', penuh: 'Full screen',
  mepJudul: 'MEP systems', mepMuat: 'Show full MEP', mepBerat: '13,890 elements, 13 systems, 4.5 MB', mepProses: 'Loading the MEP model…', mepGagal: 'The MEP model failed to load. Try again.',
  mepSemua: 'All systems', mepCatatan: 'Design proposal 7.9, not yet checked by an MEP consultant.',
  warnaJudul: 'Colour by', wAsli: 'Original materials', wDisiplin: 'Discipline', wLantai: 'Floor', wRab: 'Cost division', wJadwal: 'Start week', legenda: 'Colour key',
  tanpaRab: 'No cost item', tanpaJadwal: 'No activity', minggu: 'Week {n}',
  pohonNote: 'Untick to hide. The circle button shows that part only.', hanya: 'Show only {x}', pulih: 'Show everything', terlihat: '{n} of {total} elements visible',
  cariTeks: 'Name, type, IFC class, or GlobalId', cariNote: 'Type at least 2 characters. Try KL-750, sprinkler, AHU, door.', hasil: '{n} elements match', hasilBatas: '{n} elements match, first {m} shown', sorotSemua: 'Highlight all', taAda: 'This element is hidden. Show its floor or category first.',
  ruangTeks: 'Room name or number', ruangNote: 'Pick a room to see its floor from above, or walk inside it.', masuk: 'Enter', masukKe: 'Walk inside {x}', luasJumlah: '{n} rooms, {a} m²',
  ukurNote: 'Click two points on the model. Points snap to the nearest corner.', ukurDua: 'Click the second point.', ukurHasil: 'Distance {j} m · horizontal {d} m · vertical {t} m',
  kotakNote: 'Move the limits to cut the model from six sides.', kotakX: 'West–east', kotakY: 'Height', kotakZ: 'North–south', dari: '{x}, lower limit', sampai: '{x}, upper limit',
  uraiNote: 'Gap between floors', jalanNote: 'Drag to look around. W A S D or arrow keys to walk, Shift to run.', jalanLantai: 'Floor', keluar: 'Done', diRuang: 'In {x}', diLuar: 'Outside any room',
  maju: 'Forward', mundur: 'Back', kiri: 'Step left', kanan: 'Step right',
  sudutJudul: 'Viewpoints', sudutNama: 'Viewpoint name', sudutTambah: 'Save', sudutNote: 'Kept in this browser only: camera, floor, systems, section, and colours.', sudutTautan: 'Copy link', tersalin: 'Link copied', sudutHapus: 'Delete {x}', sudutKe: 'View {n}',
  unduhJudul: 'Downloads', csv: 'Visible elements (CSV)', ifcFed: 'Federated model (IFC, 15.7 MB)', ifcMep: 'MEP model 7.9 (IFC, 19.8 MB)', ifcNote: 'IFC4 opens in Revit, Archicad, Solibri, BlenderBIM, or BIMcollab Zoom.', bcf: 'Download issues (BCF 2.1)', bcfNote: 'Holds the camera and components of each issue; opens in Revit, Solibri, or BIMcollab.',
  sistem: 'System', namaUnsur: 'Element name', d_Debit_m3_s: 'Air flow (m³/s)', d_Debit_L_s: 'Water flow (L/s)', d_Debit_L_menit: 'Gas flow (L/min)', d_Kecepatan_m_s: 'Velocity (m/s)', d_Beban_kW: 'Load (kW)', d_Beban_kVA: 'Load (kVA)', d_Daya_W: 'Power (W)', d_DN_mm: 'Nominal diameter (mm)', d_Jumlah_kepala_dilayani: 'Sprinkler heads served', d_Unit_alat_saniter: 'Fixtures', d_Nomor_ruang: 'Room number', d_Nama_ruang: 'Room', d_Kode_alat: 'Equipment tag', d_Catatan: 'Note', d_Panjang_m: 'Length (m)',
  cJudul: 'MEP model clashes (7.9)', cNote: 'The first layout had 1,095 overlapping pairs between systems. After rerouting, {n} remain among {total} elements, all still open.', cPilih: 'Pick a pair to see where it is; the MEP model loads then.', cPasangan: 'Pair', cUraian: 'Description', cTumpang: 'Overlap (mm)', cStr: 'MEP against structure', cTembus: '{d} wall penetrations and {p} slab penetrations outside shafts are not counted as clashes; they need openings, sleeves, and fire stopping.', cSemua: 'All groups',
};
export const tb = (k: KunciBim, isi: Record<string, string | number> = {}) =>
  (getLang() === 'id' ? id : en)[k].replace(/\{(\w+)\}/g, (_, n: string) => String(isi[n] ?? ''));
export const adaTb = (k: string): k is KunciBim => k in id;
