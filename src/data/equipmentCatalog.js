/**
 * equipmentCatalog.js
 * Katalog spesifikasi teknis 13 peralatan utama pabrik Hot Rolling Mill HRM-STEEL
 * yang dikelompokkan dalam 4 area operasi.
 */

export const EQUIPMENT_AREAS = [
  'Area Furnace & Charging',
  'Area Rolling Mill',
  'Area Cooling & Finishing',
  'Area Utilitas',
];

export const EQUIPMENT_LIST = [
  /* ==================== Area Furnace & Charging ==================== */
  {
    kode: 'CR-101',
    nama: 'Overhead Billet Crane',
    area: 'Area Furnace & Charging',
    zona: 'Z1 · Billet Yard',
    fungsi:
      'Mengangkat, menyortir, dan memindahkan tumpukan billet baja karbon 150×150 mm menuju charging roller table menggunakan spreader elektromagnetik.',
    kapasitas: '20 ton (double-girder)',
    dayaKw: 180,
    dayaLabel: '180 kW',
    dimensi: 'Bentang 12,5 m × tinggi angkat 6,2 m',
    material: 'Baja struktural ASTM A36 / S355JR, roda baja tempa 42CrMo4',
    spesifikasi: 'Hoist elektrik 2-kecepatan, kecepatan bridge 40 m/menit, sistem anti-sway',
  },
  {
    kode: 'RF-102',
    nama: 'Walking-Beam Reheating Furnace',
    area: 'Area Furnace & Charging',
    zona: 'Z2 · Reheating Furnace',
    fungsi:
      'Memanaskan billet secara kontinu melalui zona preheating, heating, dan soaking hingga 1.100–1.250 °C dengan keseragaman suhu tinggi tanpa skid mark dalam.',
    kapasitas: '45 ton/jam (nominal desain)',
    dayaKw: 13433,
    dayaLabel: '13,43 MW termal (120 kW bantu)',
    dimensi: 'Panjang 18,0 m × lebar 7,2 m × tinggi 4,3 m',
    material: 'Casing plat baja karbon, refraktori high-alumina castable & serat keramik',
    spesifikasi: 'Efisiensi termal 60%, 14 low-NOx gas burner samping, kontrol rasio udara-gas otomatis',
  },
  {
    kode: 'RC-103',
    nama: 'Metallic Recuperator & Stack',
    area: 'Area Furnace & Charging',
    zona: 'Z2 · Reheating Furnace',
    fungsi:
      'Menangkap panas sensibel gas buang (flue gas) untuk memanaskan awal udara pembakaran hingga ±400 °C sekaligus membuang emisi secara aman lewat cerobong.',
    kapasitas: 'Aliran flue gas s.d. 26.000 Nm³/jam',
    dayaKw: 55,
    dayaLabel: '55 kW (blower udara bakar)',
    dimensi: 'Recuperator 3,0×1,8×4,4 m · Cerobong Ø1,1 m × T 14 m',
    material: 'Tabung penukar panas AISI 310S tahan oksidasi tinggi, cerobong baja lapis refraktori',
    spesifikasi: 'Tipe radiation-convection shell & tube, suhu keluar cerobong ±420 °C',
  },

  /* ==================== Area Rolling Mill ==================== */
  {
    kode: 'DS-201',
    nama: 'High-Pressure Descaler',
    area: 'Area Rolling Mill',
    zona: 'Z3 · Descaler',
    fungsi:
      'Menghilangkan lapisan kerak oksida primer (mill scale 1,8% massa) dari permukaan billet pijar dengan semprotan air jet kipas datar bertekanan tinggi.',
    kapasitas: 'Tekanan kerja 180 bar · debit 95 m³/jam',
    dayaKw: 380,
    dayaLabel: '380 kW (dari stasiun pompa HP)',
    dimensi: 'Box pelindung 3,0 m × 3,0 m × 2,6 m',
    material: 'Housing stainless steel AISI 304, nozzle tungsten carbide tahan erosi',
    spesifikasi: '2 header atas-bawah + samping, penurun suhu permukaan ΔT ≈ −60 °C',
  },
  {
    kode: 'RM-202',
    nama: '3-Stand Roughing Mill (R1–R3)',
    area: 'Area Rolling Mill',
    zona: 'Z4 · Rolling Mill',
    fungsi:
      'Melakukan reduksi penampang awal (breakdown pass) secara agresif dari billet 150×150 mm menuju ukuran intermediate sebelum pemotongan crop end.',
    kapasitas: '3 stand 2-High (R1, R2, R3) · s.d. 60 t/jam',
    dayaKw: 1500,
    dayaLabel: '1.500 kW (3 × 500 kW)',
    dimensi: 'Housing per stand 1,1 × 2,5 × 3,4 m · Ø roll kerja 560 mm',
    material: 'Housing baja tuang SC450, roll kerja nodular cast iron / baja paduan Ni-Cr-Mo',
    spesifikasi: 'Reduksi luas ~55–60%, screw-down mekanik bermotor, pendinginan roll semprot air',
  },
  {
    kode: 'FM-203',
    nama: '4-Stand Finishing Mill (F1–F4)',
    area: 'Area Rolling Mill',
    zona: 'Z4 · Rolling Mill',
    fungsi:
      'Mengerol batang baja secara kontinu dan presisi pada kecepatan tinggi (6–18 m/s) untuk mencapai toleransi dimensi akhir serta struktur butir halus.',
    kapasitas: '4 stand kontinu (F1–F4) · kecepatan 6–18 m/s',
    dayaKw: 2100,
    dayaLabel: '2.100 kW (4 × 525 kW)',
    dimensi: 'Housing per stand 0,8 × 2,1 × 2,8 m · Ø roll kerja 400 mm',
    material: 'Housing baja tuang presisi, roll tungsten carbide / HSS untuk ketahanan aus tinggi',
    spesifikasi: 'Kontrol kecepatan VFD sinkron (loop control), sistem pelumasan bearing oil-air',
  },
  {
    kode: 'CS-204',
    nama: 'Crop & Cobble Rotary Shear',
    area: 'Area Rolling Mill',
    zona: 'Z4 · Rolling Mill',
    fungsi:
      'Memotong ujung depan (head) dan belakang (tail) baja yang tidak seragam di antara R3 dan F1 (crop end scrap 2,2%) serta memotong darurat saat terjadi cobble.',
    kapasitas: 'Gaya potong maks. 350 kN · suhu kerja s.d. 1.100 °C',
    dayaKw: 90,
    dayaLabel: '90 kW (motor DC start-stop)',
    dimensi: 'Panjang 1,2 m × lebar 2,0 m × tinggi 2,4 m',
    material: 'Pisau potong baja perkakas kerja panas AISI H13 (X40CrMoV5-1)',
    spesifikasi: 'Tipe drum putar ganda sinkron sensor HMD (Hot Metal Detector), bak scrap 1,2 m³',
  },

  /* ==================== Area Cooling & Finishing ==================== */
  {
    kode: 'CB-301',
    nama: 'Walking-Beam Cooling Bed',
    area: 'Area Cooling & Finishing',
    zona: 'Z5 · Cooling Bed',
    fungsi:
      'Mendinginkan batang baja panas pasca-quench box secara merata dari ~920 °C menuju 180 °C sambil menjaga kelurusan batang lewat gerakan langkah rak bergigi.',
    kapasitas: 'Luas meja 48 × 12 m · kapasitas pendinginan 60 t/jam',
    dayaKw: 110,
    dayaLabel: '110 kW (penggerak eksentrik + run-in)',
    dimensi: '48,0 m × 12,0 m (skala model proporsional di zona Z5)',
    material: 'Rak bergigi besi tuang tahan panas (heat-resistant cast iron), rangka baja WF',
    spesifikasi: 'Dilengkapi Quench Box (TMT water cooling) di sisi masuk & exit aligning roller table',
  },
  {
    kode: 'SH-302',
    nama: 'Cold Dividing Shear',
    area: 'Area Cooling & Finishing',
    zona: 'Z5 · Cooling Bed',
    fungsi:
      'Memotong secara serentak lapisan batang baja yang sudah dingin dari cooling bed menjadi panjang komersial standar (6 m atau 12 m).',
    kapasitas: 'Gaya potong 1.200 kN · panjang potong 12 m',
    dayaKw: 75,
    dayaLabel: '75 kW (elektro-hidraulik)',
    dimensi: 'Panjang 1,8 m × lebar 2,2 m × tinggi 2,5 m',
    material: 'Rangka baja las penahan beban berat, pisau baja perkakas D2 / Cr12MoV',
    spesifikasi: 'Dilengkapi stopper pengukur panjang otomatis & konveyor transfer ke bundling',
  },
  {
    kode: 'BD-303',
    nama: 'Automatic Bundling & Strapping Machine',
    area: 'Area Cooling & Finishing',
    zona: 'Z6 · Bundling & Gudang',
    fungsi:
      'Menghitung, menyusun, mengikat bundel batang baja otomatis dengan kawat baja (±2 ton/bundel), serta menimbang & memberi label heat number.',
    kapasitas: '25–30 bundel/jam (±2 ton/bundel)',
    dayaKw: 45,
    dayaLabel: '45 kW (hidraulik & penarik kawat)',
    dimensi: 'Panjang 3,6 m × lebar 2,4 m × tinggi 2,6 m',
    material: 'Rangka baja karbon S275JR, kepala pengikat baja paduan tahan aus',
    spesifikasi: '4 titik ikatan per bundel 12 m, load cell digital akurasi ±0,2%, printer tag barcode',
  },
  {
    kode: 'CR-304',
    nama: 'Warehouse Overhead Crane',
    area: 'Area Cooling & Finishing',
    zona: 'Z6 · Bundling & Gudang',
    fungsi:
      'Memindahkan bundel produk jadi dari meja bundling ke area penyimpanan gudang HRM serta melakukan pemuatan samping (side-loading) ke truk trailer.',
    kapasitas: '15 ton (double-girder)',
    dayaKw: 135,
    dayaLabel: '135 kW',
    dimensi: 'Bentang 12,5 m × tinggi angkat 6,2 m',
    material: 'Girder baja kotak ASTM A36, kait tempa DIN 15401 + balok spreader',
    spesifikasi: 'Kontrol kabin & remote radio nirkabel, limit switch beban berlebih & anti-tabrakan',
  },

  /* ==================== Area Utilitas ==================== */
  {
    kode: 'WP-401',
    nama: 'Scale Pit & Descaler Pump Station',
    area: 'Area Utilitas',
    zona: 'Z3 · Sisi Utilitas',
    fungsi:
      'Mengendapkan kerak oksida (mill scale) dari air bekas descaler/mill, menyaring minyak & padatan tersuspensi, lalu memompa kembali air bersih bertekanan 180 bar.',
    kapasitas: 'Tangki 80 m³ · pompa HP 180 bar + pompa sirkulasi',
    dayaKw: 490,
    dayaLabel: '490 kW (total pompa HP & transfer)',
    dimensi: 'Tangki Ø2,4 × T 4,0 m · bak pengendap 8 × 4 × 3 m',
    material: 'Bak beton bertulang lapis epoksi, pompa multi-stage stainless steel duplex',
    spesifikasi: 'Filtrasi pasir otomatis + oil skimmer, tingkat daur ulang air >95%',
  },
  {
    kode: 'CT-402',
    nama: 'Induced-Draft Cooling Tower',
    area: 'Area Utilitas',
    zona: 'Z5 · Sisi Utilitas',
    fungsi:
      'Membuang panas air pendingin balik dari Quench Box, Rolling Mill, dan Cooling Bed ke atmosfer melalui evaporasi terkendali (ΔT air ≈ 10–12 °C).',
    kapasitas: '2 sel · sirkulasi 450 m³/jam · beban kalor 6,5 MW',
    dayaKw: 160,
    dayaLabel: '160 kW (2 fan 45 kW + pompa 70 kW)',
    dimensi: '6,0 m × 3,0 m × 4,6 m (2 sel bersebelahan)',
    material: 'Casing FRP tahan korosi, fill media PVC tahan panas, bilah fan aluminium-FRP',
    spesifikasi: 'Drift eliminator hemat air make-up (<1,8%), kontrol fan VFD berbasis suhu basin',
  },
];
