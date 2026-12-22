/**
 * plantCalculations.js
 * ------------------------------------------------------------------
 * Pusat seluruh rumus teknik mesin & state parameter Digital Twin
 * Pabrik Hot Rolling Mill HRM-STEEL (kapasitas desain 300.000 ton/tahun).
 *
 * Semua fungsi bersifat murni (pure function) sehingga mudah dipakai
 * ulang pada tahap berikutnya (Neraca, PFD, Equipment, dll).
 * ------------------------------------------------------------------
 */

/* ============================ KONSTANTA ============================ */

export const NAMA_PABRIK = 'HRM-STEEL';
export const KAPASITAS_DESAIN_TON_TAHUN = 300000; // ton/tahun
export const JAM_OPERASI_PER_TAHUN = 7500; // jam/tahun

export const CP_BAJA = 0.62; // kJ/kg·K (cp rata-rata baja 30–1250 °C)
export const SUHU_AMBIEN = 30; // °C
export const EFISIENSI_FURNACE = 0.6; // efisiensi termal tungku (60%)
export const LHV_GAS_ALAM = 37.2; // MJ/Nm³
export const KWH_PER_KW_JAM_KE_GJ = 0.0036; // 1 kW·jam = 0,0036 GJ

export const FRAKSI_MASSA = {
  millScale: 0.018, // 1,8% hilang sebagai kerak oksida
  cropEnd: 0.022, // 2,2% potongan ujung (crop end scrap)
  produk: 0.96, // 96% menjadi produk jadi
};

export const BEBAN_LISTRIK = {
  rollingKwhPerTon: 90, // kWh/ton (motor rolling mill)
  pompaKw: 650, // pompa descaler & cooling water
  craneConveyorKw: 450, // crane & conveyor
};

export const FRAKSI_PANAS_DILEPAS = {
  flueGas: 0.3, // × Q_fuel
  dindingFurnace: 0.1, // × Q_fuel
  descalerRolling: 0.3, // × Q_steel
  coolingBedQuench: 0.7, // × Q_steel
};

/* ======================= PARAMETER (STATE) ======================== */

export const PARAMETER_RANGES = {
  kapasitasTonJam: {
    label: 'Kapasitas',
    min: 20,
    max: 60,
    step: 1,
    unit: 'ton/jam',
    default: 40,
    desimal: 0,
  },
  suhuFurnace: {
    label: 'Suhu Furnace',
    min: 1100,
    max: 1250,
    step: 5,
    unit: '°C',
    default: 1200,
    desimal: 0,
  },
  kecepatanRolling: {
    label: 'Kecepatan Rolling',
    min: 6,
    max: 18,
    step: 0.5,
    unit: 'm/s',
    default: 12,
    desimal: 1,
  },
};

export const DEFAULT_PARAMS = {
  kapasitasTonJam: PARAMETER_RANGES.kapasitasTonJam.default,
  suhuFurnace: PARAMETER_RANGES.suhuFurnace.default,
  kecepatanRolling: PARAMETER_RANGES.kecepatanRolling.default,
};

export const clampParam = (key, value) => {
  const r = PARAMETER_RANGES[key];
  return Math.min(r.max, Math.max(r.min, Number(value)));
};

/* ========================= ZONASI PABRIK ========================== */
/** Zona disusun linear di sepanjang sumbu X (jalur produksi utama Z = 0). */
export const PLANT_ZONES = [
  { id: 1, kode: 'Z1', nama: 'Billet Yard', xMin: -34, xMax: -26 },
  { id: 2, kode: 'Z2', nama: 'Reheating Furnace', xMin: -24, xMax: -14 },
  { id: 3, kode: 'Z3', nama: 'Descaler', xMin: -12, xMax: -8 },
  { id: 4, kode: 'Z4', nama: 'Rolling Mill', xMin: -6, xMax: 8 },
  { id: 5, kode: 'Z5', nama: 'Cooling Bed', xMin: 10, xMax: 22 },
  { id: 6, kode: 'Z6', nama: 'Bundling & Gudang', xMin: 24, xMax: 36 },
].map((z) => ({ ...z, xPusat: (z.xMin + z.xMax) / 2 }));

/* ========================== KALKULASI ============================= */

/**
 * Menghitung seluruh besaran proses berdasarkan 3 parameter input.
 * @param {{kapasitasTonJam:number, suhuFurnace:number, kecepatanRolling:number}} params
 */
export function calculatePlant(params = DEFAULT_PARAMS) {
  const kapasitasTonJam = clampParam('kapasitasTonJam', params.kapasitasTonJam);
  const suhuFurnace = clampParam('suhuFurnace', params.suhuFurnace);
  const kecepatanRolling = clampParam('kecepatanRolling', params.kecepatanRolling);

  /* ---------- Neraca massa (kg/jam) ---------- */
  const mIn = kapasitasTonJam * 1000;
  const millScale = FRAKSI_MASSA.millScale * mIn;
  const cropEnd = FRAKSI_MASSA.cropEnd * mIn;
  const mOut = FRAKSI_MASSA.produk * mIn;
  const produkTonJam = mOut / 1000;
  const produksiTahunan = produkTonJam * JAM_OPERASI_PER_TAHUN; // ton/tahun
  const persenKapasitasDesain = (produksiTahunan / KAPASITAS_DESAIN_TON_TAHUN) * 100;

  /* ---------- Neraca energi termal ---------- */
  const qSteel = (mIn / 3600) * CP_BAJA * (suhuFurnace - SUHU_AMBIEN); // kW
  const qFuel = qSteel / EFISIENSI_FURNACE; // kW
  const qFuelGJJam = qFuel * KWH_PER_KW_JAM_KE_GJ; // GJ/jam
  const gasNm3Jam = (qFuel * 3.6) / LHV_GAS_ALAM; // Nm³/jam

  /* ---------- Beban listrik ---------- */
  const pRollingKw = kapasitasTonJam * BEBAN_LISTRIK.rollingKwhPerTon;
  const pPompaKw = BEBAN_LISTRIK.pompaKw;
  const pCraneKw = BEBAN_LISTRIK.craneConveyorKw;
  const pElecMW = (pRollingKw + pPompaKw + pCraneKw) / 1000;

  /* ---------- Profil suhu 7 titik (°C) ---------- */
  const profilSuhu = [
    { titik: 'Billet Yard', singkat: 'Billet Yard', suhu: 30 },
    { titik: 'Reheating Furnace', singkat: 'Furnace', suhu: suhuFurnace },
    { titik: 'Descaler', singkat: 'Descaler', suhu: suhuFurnace - 60 },
    { titik: 'Roughing Mill', singkat: 'Roughing', suhu: suhuFurnace - 150 },
    { titik: 'Finishing Mill', singkat: 'Finishing', suhu: suhuFurnace - 280 },
    { titik: 'Cooling Bed', singkat: 'Cooling Bed', suhu: 180 },
    { titik: 'Bundling / Warehouse', singkat: 'Bundling', suhu: 45 },
  ];

  /* ---------- Panas dilepas per area (MW) ---------- */
  const panasDilepas = [
    {
      area: 'Flue Gas Furnace',
      singkat: 'Flue Gas',
      mw: (FRAKSI_PANAS_DILEPAS.flueGas * qFuel) / 1000,
    },
    {
      area: 'Dinding Furnace',
      singkat: 'Dinding Furnace',
      mw: (FRAKSI_PANAS_DILEPAS.dindingFurnace * qFuel) / 1000,
    },
    {
      area: 'Descaler & Rolling',
      singkat: 'Descaler & Rolling',
      mw: (FRAKSI_PANAS_DILEPAS.descalerRolling * qSteel) / 1000,
    },
    {
      area: 'Cooling Bed & Quench',
      singkat: 'Cooling & Quench',
      mw: (FRAKSI_PANAS_DILEPAS.coolingBedQuench * qSteel) / 1000,
    },
  ];
  const totalPanasDilepasMW = panasDilepas.reduce((s, d) => s + d.mw, 0);

  return {
    input: { kapasitasTonJam, suhuFurnace, kecepatanRolling },
    massa: {
      mIn,
      millScale,
      cropEnd,
      mOut,
      produkTonJam,
      produksiTahunan,
      persenKapasitasDesain,
    },
    energi: { qSteel, qFuel, qFuelGJJam, gasNm3Jam },
    listrik: { pRollingKw, pPompaKw, pCraneKw, pElecMW },
    profilSuhu,
    panasDilepas,
    totalPanasDilepasMW,
  };
}

/* ==================== DATA STASIUN ALUR PROSES ==================== */

const formatId = (v, digits = 0) =>
  new Intl.NumberFormat('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    Number.isFinite(v) ? v : 0,
  );

/**
 * Menghasilkan 6 stasiun Alur Proses lengkap (pose kamera close-up,
 * uraian teknik mesin, dan 4 parameter live) dari hasil kalkulasi aktif.
 */
export function getProcessStations(results) {
  const { input, massa, energi, listrik, panasDilepas } = results;
  const { kapasitasTonJam, suhuFurnace, kecepatanRolling } = input;

  // Massa 1 billet standar 150×150×6.000 mm (ρ baja ≈ 7.850 kg/m³) ≈ 1.060 kg
  const billetPerJam = massa.mIn / 1060;
  const siklusChargingDetik = 3600 / Math.max(1, billetPerJam);
  const rugiTungkuMW = panasDilepas[0].mw + panasDilepas[1].mw;
  const panasDescalerRollingMW = panasDilepas[2].mw;
  const panasCoolingMW = panasDilepas[3].mw;
  const suhuDescaler = suhuFurnace - 60;
  const suhuRoughing = suhuFurnace - 150;
  const suhuFinishing = suhuFurnace - 280;
  const bundelPerJam = massa.produkTonJam / 2; // asumsi 2 ton/bundel
  const trukPerHari = Math.round((massa.produkTonJam * 24) / 24); // asumsi 24 ton/truk

  return [
    {
      id: 1,
      nomor: '01',
      kode: 'Z1',
      unitTag: 'CR-101 · Overhead Billet Crane & Charging Table',
      judul: 'Billet Yard & Charging',
      judulSingkat: 'Billet Yard',
      rentangX: 'X = -34 s.d. -26 m',
      suhuRingkas: '30 °C',
      cameraPos: [-21.5, 8.2, 13.0],
      cameraTarget: [-30.0, 1.6, 0.0],
      ringkasan:
        'Penerimaan, penyortiran, dan pengumpanan billet baja karbon persegi 150×150 mm menuju jalur charging Reheating Furnace.',
      mekanisme:
        'Billet baja hasil continuous casting (panjang 6 m, massa ±1,06 ton/batang) ditumpuk rapi di atas balok penyangga (dunnage). Overhead bridge crane bermagnet/penjepit memindahkan billet secara periodik ke charging roller table, lalu pusher mekanik mendorong billet secara teratur ke dalam tungku sesuai laju produksi.',
      metalurgi:
        'Pada suhu ruang (30 °C), struktur mikro baja karbon rendah–menengah berada dalam fase ferit–perlit yang kaku dan memiliki tegangan luluh tinggi. Inspeksi awal memastikan tidak ada retak permukaan (surface crack) atau inklusi berat yang dapat memicu cacat laminasi saat pengerolan panas.',
      perpindahanPanas:
        'Billet berada dalam kesetimbangan termal dengan udara lingkungan (±30 °C). Belum terjadi perpindahan panas signifikan, namun kondisi permukaan kering sangat penting agar tidak terjadi kejutan uap air saat billet memasuki zona pemanasan awal (preheating zone) tungku.',
      parameter: [
        {
          label: 'Suhu Masuk / Keluar',
          nilai: '30 → 30',
          satuan: '°C',
          catatan: 'Suhu lingkungan (billet dingin)',
        },
        {
          label: 'Dimensi & Laju Massa',
          nilai: formatId(kapasitasTonJam, 0),
          satuan: 'ton/jam',
          catatan: `150×150 mm · ${formatId(massa.mIn)} kg/jam`,
        },
        {
          label: 'Waktu Siklus Charging',
          nilai: formatId(siklusChargingDetik, 0),
          satuan: 'detik/billet',
          catatan: `±${formatId(billetPerJam, 1)} billet/jam`,
        },
        {
          label: 'Beban Crane & Conveyor',
          nilai: formatId(listrik.pCraneKw / 1000, 2),
          satuan: 'MW',
          catatan: `${formatId(listrik.pCraneKw)} kW beban kontinu`,
        },
      ],
    },
    {
      id: 2,
      nomor: '02',
      kode: 'Z2',
      unitTag: 'RF-102 · Walking-Beam Reheating Furnace',
      judul: `Reheating Furnace (${formatId(suhuFurnace)} °C)`,
      judulSingkat: 'Reheating Furnace',
      rentangX: 'X = -24 s.d. -14 m',
      suhuRingkas: `${formatId(suhuFurnace)} °C`,
      cameraPos: [-10.5, 8.0, 13.5],
      cameraTarget: [-19.0, 2.0, -0.4],
      ringkasan:
        'Pemanasan billet secara bertahap melalui zona preheating, heating, dan soaking hingga mencapai temperatur pengerolan panas yang seragam.',
      mekanisme:
        'Tungku tipe walking-beam mengangkat dan memajukan billet secara bertahap di atas balok refraktori berpendingin air agar sisi bawah billet ikut terpanasi merata tanpa bekas skid mark dalam. Pembakar gas alam (burner) di dinding samping menyuplai panas, sementara recuperator memanfaatkan gas buang untuk memanaskan udara pembakaran.',
      metalurgi:
        'Ketika suhu melewati temperatur kritis atas (Ac3 ≈ 850–900 °C) hingga zona austenit tunggal (1.100–1.250 °C), struktur baja berubah menjadi austenit (FCC) yang jauh lebih ulet dengan tegangan alir rendah. Oksidasi permukaan oleh atmosfer tungku membentuk lapisan oksida besi (primary mill scale) sekitar 1,8% massa.',
      perpindahanPanas:
        'Pada suhu di atas 900 °C, perpindahan panas radiasi (hukum Stefan–Boltzmann, q ∝ T⁴) dari nyala api dan dinding refraktori mendominasi (>85%), disertai konveksi gas pembakaran. Efisiensi termal 60% berarti 30% energi bahan bakar keluar lewat flue gas dan 10% terlepas melalui dinding tungku.',
      parameter: [
        {
          label: 'Suhu Masuk / Keluar',
          nilai: `30 → ${formatId(suhuFurnace)}`,
          satuan: '°C',
          catatan: `ΔT pemanasan +${formatId(suhuFurnace - 30)} °C`,
        },
        {
          label: 'Panas Diserap Baja (Q_steel)',
          nilai: formatId(energi.qSteel / 1000, 2),
          satuan: 'MW',
          catatan: `${formatId(energi.qSteel)} kW (cp 0,62 kJ/kg·K)`,
        },
        {
          label: 'Input Gas Alam (Q_fuel)',
          nilai: formatId(energi.qFuelGJJam, 2),
          satuan: 'GJ/jam',
          catatan: `${formatId(energi.gasNm3Jam)} Nm³/jam (η 60%)`,
        },
        {
          label: 'Rugi Panas Tungku (40%)',
          nilai: formatId(rugiTungkuMW, 2),
          satuan: 'MW',
          catatan: `Flue ${formatId(panasDilepas[0].mw, 2)} + Dinding ${formatId(panasDilepas[1].mw, 2)} MW`,
        },
      ],
    },
    {
      id: 3,
      nomor: '03',
      kode: 'Z3',
      unitTag: 'DS-201 · High-Pressure Hydraulic Descaler',
      judul: 'High-Pressure Water Descaler',
      judulSingkat: 'Descaler',
      rentangX: 'X = -12 s.d. -8 m',
      suhuRingkas: `${formatId(suhuDescaler)} °C`,
      cameraPos: [-3.0, 6.8, 11.2],
      cameraTarget: [-10.0, 1.4, -0.5],
      ringkasan:
        'Penghilangan lapisan kerak oksida primer (mill scale) dari permukaan billet panas menggunakan semprotan air bertekanan tinggi sebelum masuk stand R1.',
      mekanisme:
        'Billet pijar melintasi kotak pelindung descaler dan disemprot dari sisi atas, bawah, serta samping melalui nozzle kipas datar (flat-jet) bertekanan ±180 bar. Air bertekanan disuplai pompa sentrifugal multi-tingkat dari tangki utilitas di sisi belakang pabrik, lalu air bekas berikut kerak dialirkan ke bak pengendap (scale pit).',
      metalurgi:
        'Primary mill scale (FeO, Fe3O4, Fe2O3) bersifat keras dan getas. Jika tidak dibersihkan sebelum pengerolan, kerak akan tertekan masuk ke permukaan baja (rolled-in scale defect) dan mempercepat keausan roll kerja. Penyemprotan singkat hanya menghilangkan 1,8% massa permukaan tanpa mendinginkan inti billet.',
      perpindahanPanas:
        'Kontak jet air berkecepatan tinggi memicu kejutan termal (thermal shock) di permukaan oksida: lapisan kerak menyusut mendadak dan retak dari substrat baja, lalu terkupas oleh gaya tumbuk hidrodinamik. Terjadi penurunan suhu permukaan sekitar 60 °C akibat pendidihan film & konveksi paksa.',
      parameter: [
        {
          label: 'Suhu Masuk / Keluar',
          nilai: `${formatId(suhuFurnace)} → ${formatId(suhuDescaler)}`,
          satuan: '°C',
          catatan: 'Penurunan permukaan ΔT −60 °C',
        },
        {
          label: 'Mill Scale Dihilangkan',
          nilai: formatId(massa.millScale, 0),
          satuan: 'kg/jam',
          catatan: 'Fraksi 1,8% dari massa billet masuk',
        },
        {
          label: 'Tekanan & Laju Lintasan',
          nilai: '180',
          satuan: 'bar',
          catatan: `Kecepatan masuk ±${formatId(kecepatanRolling * 0.22, 1)} m/s`,
        },
        {
          label: 'Beban Pompa Air Sistem',
          nilai: formatId(listrik.pPompaKw / 1000, 2),
          satuan: 'MW',
          catatan: `${formatId(listrik.pPompaKw)} kW (descaler & cooling)`,
        },
      ],
    },
    {
      id: 4,
      nomor: '04',
      kode: 'Z4',
      unitTag: 'RM-202, CS-204 & FM-203 · 7-Stand Continuous Mill',
      judul: 'Multi-Stand Rolling Mill (R1–R3 & F1–F4)',
      judulSingkat: 'Rolling Mill',
      rentangX: 'X = -6 s.d. +8 m',
      suhuRingkas: `${formatId(suhuFinishing)} °C`,
      cameraPos: [10.0, 7.8, 13.5],
      cameraTarget: [1.0, 1.5, -0.4],
      ringkasan:
        'Reduksi penampang billet secara kontinu melalui 3 Roughing Stands (R1–R3), Crop Shear, dan 4 Finishing Stands (F1–F4) menuju dimensi akhir.',
      mekanisme:
        'Setiap stand terdiri dari housing baja tuang masif, work roll & backup roll, gearbox pinion, serta motor penggerak independen. Di antara R3 dan F1 terdapat Rotary Crop Shear untuk memotong ujung depan/belakang yang tidak rata (crop end scrap 2,2%). Berdasarkan kontinuitas volume (A₁·v₁ = A₂·v₂), kecepatan putar roll meningkat progresif dari R1 hingga F4.',
      metalurgi:
        'Deformasi plastis berat di atas temperatur rekristalisasi memicu rekristalisasi dinamis (DRX) dan statis antar-stand: butir austenit kasar terpecah menjadi butir baru yang jauh lebih halus dan seragam, meningkatkan kekuatan luluh sekaligus ketangguhan impak produk akhir tanpa pengerasan regangan berlebihan.',
      perpindahanPanas:
        'Baja kehilangan panas melalui radiasi bebas, konduksi kontak ke roll kerja berpendingin air, dan semprotan pendingin roll, namun sebagian terkompensasi oleh panas deformasi plastis (work of deformation). Total panas yang dilepas pada zona descaler & rolling mencapai 30% dari Q_steel.',
      parameter: [
        {
          label: 'Suhu Roughing → Finishing',
          nilai: `${formatId(suhuRoughing)} → ${formatId(suhuFinishing)}`,
          satuan: '°C',
          catatan: `R1–R3 (−150 °C) · F1–F4 (−280 °C)`,
        },
        {
          label: 'Reduksi Penampang & Scrap',
          nilai: '150 → Ø16',
          satuan: 'mm',
          catatan: `Crop end 2,2% (${formatId(massa.cropEnd)} kg/jam)`,
        },
        {
          label: 'Kecepatan Rolling (F4)',
          nilai: formatId(kecepatanRolling, 1),
          satuan: 'm/s',
          catatan: 'Sinkron 7 stand (A·v konstan)',
        },
        {
          label: 'Daya Motor & Panas Dilepas',
          nilai: formatId(listrik.pRollingKw / 1000, 2),
          satuan: 'MW',
          catatan: `Listrik 90 kWh/t · Panas ${formatId(panasDescalerRollingMW, 2)} MW`,
        },
      ],
    },
    {
      id: 5,
      nomor: '05',
      kode: 'Z5',
      unitTag: 'CB-301 & SH-302 · Cooling Bed & Cold Dividing Shear',
      judul: 'Walking-Beam Cooling Bed & Cold Shear',
      judulSingkat: 'Cooling Bed',
      rentangX: 'X = +10 s.d. +22 m',
      suhuRingkas: '180 °C',
      cameraPos: [23.8, 8.4, 14.5],
      cameraTarget: [16.5, 1.3, 2.2],
      ringkasan:
        'Pendinginan terkendali batang baja panas di quench box dan meja kisi walking-beam, dilanjutkan pemotongan panjang komersial di Cold Shear.',
      mekanisme:
        'Batang baja keluar F4 melewati Water Quench Box (X = +9 m) untuk pendinginan cepat permukaan, lalu dipindahkan ke atas meja kisi-kisi walking-beam. Mekanisme rak bergerak mengangkat dan menggeser batang secara paralel ke arah Z+ hingga mendingin seragam dan tetap lurus, kemudian masuk exit roller table menuju Cold Shear untuk dipotong sepanjang 12 m.',
      metalurgi:
        'Pendinginan cepat di quench box diikuti penemperan mandiri (self-tempering) dari panas inti menciptakan lapisan permukaan martensit temper keras dengan inti ferit–perlit ulet (prinsip baja tulangan Thermo-Mechanically Treated / TMT). Laju pendinginan merata di cooling bed mencegah lengkungan termal (warping).',
      perpindahanPanas:
        'Zona ini membuang porsi panas terbesar: 70% dari Q_steel dilepas melalui konveksi paksa air di quench box (disirkulasikan ke 2-sel induced-draft cooling tower di Z = −9 m) serta radiasi + konveksi alami udara di sepanjang meja cooling bed hingga suhu turun ke ±180 °C.',
      parameter: [
        {
          label: 'Suhu Masuk / Keluar',
          nilai: `${formatId(suhuFinishing)} → 180`,
          satuan: '°C',
          catatan: `Pendinginan ΔT −${formatId(suhuFinishing - 180)} °C`,
        },
        {
          label: 'Panas Dilepas (70% Q_steel)',
          nilai: formatId(panasCoolingMW, 2),
          satuan: 'MW',
          catatan: 'Quench water + konveksi cooling bed',
        },
        {
          label: 'Laju Produk & Potong',
          nilai: formatId(massa.produkTonJam, 2),
          satuan: 'ton/jam',
          catatan: `Panjang standar 12 m · sinkron ${formatId(kecepatanRolling, 1)} m/s`,
        },
        {
          label: 'Utilitas Cooling Tower',
          nilai: '2 Sel',
          satuan: 'Induced Draft',
          catatan: 'Sirkulasi air tertutup (Z = −9 m)',
        },
      ],
    },
    {
      id: 6,
      nomor: '06',
      kode: 'Z6',
      unitTag: 'BD-303 & CR-304 · Automatic Bundling & Warehouse HRM',
      judul: 'Bundling, Warehouse & Pengiriman',
      judulSingkat: 'Bundling & Gudang',
      rentangX: 'X = +24 s.d. +36 m',
      suhuRingkas: '45 °C',
      cameraPos: [37.0, 9.0, 16.5],
      cameraTarget: [29.8, 2.1, 3.0],
      ringkasan:
        'Pengikatan otomatis batang menjadi bundel komersial, penimbangan & pelabelan, penyimpanan di gudang HRM, dan pemuatan ke truk trailer.',
      mekanisme:
        'Batang baja hasil Cold Shear dikumpulkan di mesin Automatic Bundling untuk diikat kawat baja menjadi bundel ±2 ton. Overhead crane gudang memindahkan bundel ke rak penyimpanan dan memuatnya secara samping (side-loading) ke atas truk trailer di area loading dock menuju jalan akses pengiriman.',
      metalurgi:
        'Pada suhu akhir ~45 °C, seluruh transformasi fase baja telah stabil sempurna. Sampel acak dari setiap batch diambil untuk uji tarik (tensile test), uji tekuk (bending test), dan verifikasi toleransi dimensi sesuai standar SNI / ASTM sebelum diberi label nomor heat.',
      perpindahanPanas:
        'Sisa panas sensibel batang baja (180 °C → 45 °C) dilepas perlahan melalui konveksi alami udara di area bundling dan gudang berventilasi (skylight & louvered clerestory), sehingga bundel aman ditangani secara mekanis dan siap diangkut.',
      parameter: [
        {
          label: 'Suhu Masuk / Produk Jadi',
          nilai: '180 → 45',
          satuan: '°C',
          catatan: 'Stabil & aman untuk pengiriman',
        },
        {
          label: 'Produksi Tahunan (96%)',
          nilai: formatId(massa.produksiTahunan, 0),
          satuan: 'ton/tahun',
          catatan: `${formatId(massa.produkTonJam, 2)} t/jam · ${formatId(massa.persenKapasitasDesain, 1)}% desain`,
        },
        {
          label: 'Laju Bundling (±2 t/bundel)',
          nilai: formatId(bundelPerJam, 1),
          satuan: 'bundel/jam',
          catatan: `${formatId(massa.mOut)} kg/jam produk jadi`,
        },
        {
          label: 'Estimasi Armada Truk',
          nilai: formatId(trukPerHari, 0),
          satuan: 'truk/hari',
          catatan: 'Muatan 24 ton/trailer · 24 jam/hari',
        },
      ],
    },
  ];
}

/* ==================== ALIRAN PFD & NERACA (S-01 s.d. S-10) ==================== */

const RHO_GAS_ALAM = 0.72; // kg/Nm³ (CH4 kondisi normal)
const RASIO_FLUE_TERHADAP_GAS = 18.2; // kg flue gas / kg gas alam (excess air ±10%)
const AIR_SIRKULASI_PER_TON = 1500; // kg air sirkulasi / ton billet (1,5 m³/ton)

/**
 * Sumber data tunggal untuk 10 aliran proses & utilitas (S-01 s.d. S-10).
 * Dipakai bersama oleh tab PFD (tooltip & panel info) dan tab Neraca Massa.
 */
export function getPlantStreams(results) {
  const { input, massa, energi } = results;
  const { kapasitasTonJam, suhuFurnace } = input;

  const mGasKgJam = energi.gasNm3Jam * RHO_GAS_ALAM;
  const mFlueKgJam = mGasKgJam * RASIO_FLUE_TERHADAP_GAS;
  const mAirKgJam = kapasitasTonJam * AIR_SIRKULASI_PER_TON;
  const mPascaDescaler = massa.mIn - massa.millScale; // 98,2%

  return [
    {
      kode: 'S-01',
      nama: 'Billet Masuk',
      dari: 'Billet Yard (CR-101)',
      ke: 'Reheating Furnace (RF-102)',
      fase: 'Padat · Baja AISI 1045',
      kategori: 'baja',
      lajuMassaKgJam: massa.mIn,
      suhuC: SUHU_AMBIEN,
      proporsiPersen: 100,
      catatan: `Billet 150×150 mm (${formatId(kapasitasTonJam, 0)} ton/jam)`,
    },
    {
      kode: 'S-02',
      nama: 'Gas Alam Bahan Bakar',
      dari: 'Stasiun Gas Alam',
      ke: 'Reheating Furnace (RF-102)',
      fase: 'Gas · Natural Gas (CH₄)',
      kategori: 'gas',
      lajuMassaKgJam: mGasKgJam,
      suhuC: 30,
      proporsiPersen: null,
      catatan: `${formatId(energi.gasNm3Jam, 0)} Nm³/jam · ${formatId(energi.qFuelGJJam, 2)} GJ/jam`,
    },
    {
      kode: 'S-03',
      nama: 'Flue Gas Buang',
      dari: 'Reheating Furnace (RF-102)',
      ke: 'Recuperator & Cerobong (RC-103)',
      fase: 'Gas Buang · CO₂, H₂O, N₂',
      kategori: 'flue',
      lajuMassaKgJam: mFlueKgJam,
      suhuC: 420,
      proporsiPersen: null,
      catatan: `Pasca-recuperator · rugi panas ${formatId(results.panasDilepas[0].mw, 2)} MW`,
    },
    {
      kode: 'S-04',
      nama: 'Billet Panas Austenit',
      dari: 'Reheating Furnace (RF-102)',
      ke: 'HP Descaler (DS-201)',
      fase: 'Padat Pijar · Fase Austenit',
      kategori: 'baja',
      lajuMassaKgJam: massa.mIn,
      suhuC: suhuFurnace,
      proporsiPersen: 100,
      catatan: `Menyerap Q_steel ${formatId(energi.qSteel, 0)} kW`,
    },
    {
      kode: 'S-05',
      nama: 'Air Descaler & Pendingin',
      dari: 'Pompa WP-401 & Cooling Tower CT-402',
      ke: 'Descaler, Rolling Mill & Quench',
      fase: 'Cair · Air Utilitas (180 bar / Sirkulasi)',
      kategori: 'air',
      lajuMassaKgJam: mAirKgJam,
      suhuC: 32,
      proporsiPersen: null,
      catatan: `${formatId(mAirKgJam / 1000, 1)} m³/jam sistem sirkulasi tertutup`,
    },
    {
      kode: 'S-06',
      nama: 'Mill Scale Loss (1,8%)',
      dari: 'HP Descaler (DS-201)',
      ke: 'Scale Pit (WP-401)',
      fase: 'Padat Oksida · FeO / Fe₃O₄',
      kategori: 'loss',
      lajuMassaKgJam: massa.millScale,
      suhuC: suhuFurnace - 60,
      proporsiPersen: FRAKSI_MASSA.millScale * 100,
      catatan: 'Kerak oksida primer terkelupas jet air 180 bar',
    },
    {
      kode: 'S-07',
      nama: 'Billet Bebas Kerak ke Rolling',
      dari: 'HP Descaler (DS-201)',
      ke: 'Roughing Mill R1–R3 (RM-202)',
      fase: 'Padat Pijar · Baja Bersih',
      kategori: 'baja',
      lajuMassaKgJam: mPascaDescaler,
      suhuC: suhuFurnace - 60,
      proporsiPersen: (1 - FRAKSI_MASSA.millScale) * 100,
      catatan: 'Masuk 3 Roughing Stands lalu Crop Shear',
    },
    {
      kode: 'S-08',
      nama: 'Crop End Scrap (2,2%)',
      dari: 'Rotary Crop Shear (CS-204)',
      ke: 'Bak Scrap Daur Ulang',
      fase: 'Padat · Potongan Ujung Baja',
      kategori: 'loss',
      lajuMassaKgJam: massa.cropEnd,
      suhuC: suhuFurnace - 150,
      proporsiPersen: FRAKSI_MASSA.cropEnd * 100,
      catatan: 'Pemotongan ujung depan/belakang sebelum F1–F4',
    },
    {
      kode: 'S-09',
      nama: 'Baja Canai Panas',
      dari: 'Finishing Mill F1–F4 (FM-203)',
      ke: 'Cooling Bed & Cold Shear (CB-301)',
      fase: 'Padat Pijar · Profil Akhir',
      kategori: 'baja',
      lajuMassaKgJam: massa.mOut,
      suhuC: suhuFurnace - 280,
      proporsiPersen: FRAKSI_MASSA.produk * 100,
      catatan: `Kecepatan keluar F4 ${formatId(input.kecepatanRolling, 1)} m/s`,
    },
    {
      kode: 'S-10',
      nama: 'Produk Baja Jadi (Yield 96%)',
      dari: 'Cooling Bed (CB-301)',
      ke: 'Bundling & Gudang HRM (BD-303)',
      fase: 'Padat · Bundel Baja Siap Kirim',
      kategori: 'baja',
      lajuMassaKgJam: massa.mOut,
      suhuC: 45,
      proporsiPersen: FRAKSI_MASSA.produk * 100,
      catatan: `${formatId(massa.produksiTahunan, 0)} ton/tahun (7.500 jam/th)`,
    },
  ];
}

/**
 * Rincian Neraca Energi total (Input vs Output & Rugi-Rugi) lengkap dengan
 * rumus fisika singkatnya, 100% sinkron dengan hasil calculatePlant().
 */
export function getEnergyBalance(results) {
  const { massa, energi, listrik, panasDilepas } = results;

  const qFuelMW = energi.qFuel / 1000;
  const pElecMW = listrik.pElecMW;
  const totalInputMW = qFuelMW + pElecMW;

  // Panas sensibel tersisa pada produk jadi saat meninggalkan pabrik (45 °C vs 30 °C ambien)
  const qProdukMW = ((massa.mOut / 3600) * CP_BAJA * (45 - SUHU_AMBIEN)) / 1000;
  const qFlueMW = panasDilepas[0].mw; // 30% Q_fuel
  const qDindingMW = panasDilepas[1].mw; // 10% Q_fuel
  const qDescalerRollingMW = panasDilepas[2].mw; // 30% Q_steel
  const qCoolingTotalMW = panasDilepas[3].mw; // 70% Q_steel
  const qCoolingDilepasMW = Math.max(0, qCoolingTotalMW - qProdukMW);

  const inputs = [
    {
      komponen: 'Energi Kimia Gas Alam (Q_fuel)',
      kategori: 'Termal',
      rumus: 'Q_fuel = Q_steel / η_furnace  (η = 60%, LHV = 37,2 MJ/Nm³)',
      mw: qFuelMW,
      gjJam: qFuelMW * 3.6,
      persen: (qFuelMW / totalInputMW) * 100,
    },
    {
      komponen: 'Energi Listrik Motor Rolling, Pompa & Crane (P_elec)',
      kategori: 'Listrik',
      rumus: 'P_elec = (90 · ṁ_ton + 650 + 450) / 1000',
      mw: pElecMW,
      gjJam: pElecMW * 3.6,
      persen: (pElecMW / totalInputMW) * 100,
    },
  ];

  const outputs = [
    {
      komponen: 'Panas Sensibel Produk Akhir (45 °C)',
      kategori: 'Produk',
      rumus: 'Q_prod = (ṁ_out / 3600) · c_p · (T_out − T_amb)',
      mw: qProdukMW,
      gjJam: qProdukMW * 3.6,
      persen: (qProdukMW / totalInputMW) * 100,
    },
    {
      komponen: 'Rugi Gas Buang / Flue Gas Cerobong',
      kategori: 'Rugi Tungku',
      rumus: 'Q_flue = 0,30 · Q_fuel',
      mw: qFlueMW,
      gjJam: qFlueMW * 3.6,
      persen: (qFlueMW / totalInputMW) * 100,
    },
    {
      komponen: 'Rugi Konveksi & Radiasi Dinding Tungku',
      kategori: 'Rugi Tungku',
      rumus: 'Q_wall = 0,10 · Q_fuel',
      mw: qDindingMW,
      gjJam: qDindingMW * 3.6,
      persen: (qDindingMW / totalInputMW) * 100,
    },
    {
      komponen: 'Panas Dilepas di Descaler & Rolling Mill',
      kategori: 'Proses',
      rumus: 'Q_roll = 0,30 · Q_steel',
      mw: qDescalerRollingMW,
      gjJam: qDescalerRollingMW * 3.6,
      persen: (qDescalerRollingMW / totalInputMW) * 100,
    },
    {
      komponen: 'Panas Dilepas ke Cooling Water & Udara (Cooling Bed)',
      kategori: 'Pendinginan',
      rumus: 'Q_cool = 0,70 · Q_steel − Q_prod',
      mw: qCoolingDilepasMW,
      gjJam: qCoolingDilepasMW * 3.6,
      persen: (qCoolingDilepasMW / totalInputMW) * 100,
    },
    {
      komponen: 'Kerja Deformasi Plastis, Pemompaan & Disipasi Listrik',
      kategori: 'Mekanik',
      rumus: 'W_elec = P_rolling + P_pompa + P_crane',
      mw: pElecMW,
      gjJam: pElecMW * 3.6,
      persen: (pElecMW / totalInputMW) * 100,
    },
  ];

  const totalOutputMW = outputs.reduce((s, d) => s + d.mw, 0);
  const intensitasTermalGJPerTon = energi.qFuelGJJam / massa.produkTonJam;
  const intensitasListrikKwhPerTon = (pElecMW * 1000) / massa.produkTonJam;

  return {
    inputs,
    outputs,
    totalInputMW,
    totalOutputMW,
    totalInputGJJam: totalInputMW * 3.6,
    totalOutputGJJam: totalOutputMW * 3.6,
    intensitasTermalGJPerTon,
    intensitasListrikKwhPerTon,
  };
}

/* ==================== TELEMETRI LENGKAP PER STASIUN (TAB ALUR PROSES) ==================== */

/**
 * Daftar baris telemetri teknis (key-value) untuk panel kiri Studio Inspeksi Stasiun (Tab 2).
 * Seluruh angka dihitung dinamis dari hasil calculatePlant().
 */
export function getStationTelemetry(stationIndex, results) {
  const { input, massa, energi, listrik, panasDilepas } = results;
  const { kapasitasTonJam, suhuFurnace, kecepatanRolling } = input;
  const billetPerJam = massa.mIn / 1060;
  const siklusDetik = 3600 / Math.max(1, billetPerJam);
  const suhuDesc = suhuFurnace - 60;
  const suhuRough = suhuFurnace - 150;
  const suhuFin = suhuFurnace - 280;

  const tables = [
    // 01 Billet Yard
    [
      { k: 'Laju billet masuk', v: `${formatId(massa.mIn)} kg/jam` },
      { k: 'Kapasitas umpan', v: `${formatId(kapasitasTonJam, 0)} ton/jam` },
      { k: 'Penampang billet', v: '150 × 150 mm' },
      { k: 'Panjang billet', v: '6.000 mm' },
      { k: 'Massa per batang', v: '±1.060 kg' },
      { k: 'Laju charging', v: `${formatId(billetPerJam, 1)} batang/jam` },
      { k: 'Waktu siklus', v: `${formatId(siklusDetik, 0)} detik/btg` },
      { k: 'Suhu awal billet', v: '30 °C' },
      { k: 'Daya crane & conv.', v: `${formatId(listrik.pCraneKw)} kW` },
      { k: 'Kapasitas crane', v: '20 ton (CR-101)' },
    ],
    // 02 Reheating Furnace
    [
      { k: 'Laju umpan baja', v: `${formatId(massa.mIn)} kg/jam` },
      { k: 'Suhu masuk → keluar', v: `30 → ${formatId(suhuFurnace)} °C` },
      { k: 'ΔT pemanasan', v: `+${formatId(suhuFurnace - 30)} °C` },
      { k: 'Panas diserap (Q_steel)', v: `${formatId(energi.qSteel)} kW` },
      { k: 'Input bahan bakar (Q_fuel)', v: `${formatId(energi.qFuel)} kW` },
      { k: 'Energi gas alam', v: `${formatId(energi.qFuelGJJam, 2)} GJ/jam` },
      { k: 'Laju gas alam', v: `${formatId(energi.gasNm3Jam)} Nm³/jam` },
      { k: 'Efisiensi termal (η)', v: '60,0 %' },
      { k: 'Rugi flue gas (30%)', v: `${formatId(panasDilepas[0].mw, 2)} MW` },
      { k: 'Rugi dinding (10%)', v: `${formatId(panasDilepas[1].mw, 2)} MW` },
    ],
    // 03 High-Pressure Descaler
    [
      { k: 'Laju masuk descaler', v: `${formatId(massa.mIn)} kg/jam` },
      { k: 'Mill scale terkelupas', v: `${formatId(massa.millScale)} kg/jam` },
      { k: 'Fraksi mill scale', v: '1,8 % massa' },
      { k: 'Laju keluar bersih', v: `${formatId(massa.mIn - massa.millScale)} kg/jam` },
      { k: 'Suhu masuk → keluar', v: `${formatId(suhuFurnace)} → ${formatId(suhuDesc)} °C` },
      { k: 'Penurunan permukaan', v: '−60 °C' },
      { k: 'Tekanan jet nozzle', v: '180 bar' },
      { k: 'Debit air sirkulasi', v: `${formatId(kapasitasTonJam * 1.5, 1)} m³/jam` },
      { k: 'Kecepatan lintasan', v: `${formatId(kecepatanRolling * 0.22, 1)} m/s` },
      { k: 'Daya stasiun pompa', v: `${formatId(listrik.pPompaKw)} kW` },
    ],
    // 04 Multi-Stand Rolling Mill
    [
      { k: 'Jumlah stand aktif', v: '7 Stand (3R + 4F)' },
      { k: 'Suhu Roughing (R1–R3)', v: `${formatId(suhuRough)} °C` },
      { k: 'Suhu Finishing (F1–F4)', v: `${formatId(suhuFin)} °C` },
      { k: 'Penampang masuk', v: '150 × 150 mm' },
      { k: 'Penampang akhir', v: 'Ø 16,0 mm' },
      { k: 'Reduksi luas total', v: '99,1 %' },
      { k: 'Crop end scrap (2,2%)', v: `${formatId(massa.cropEnd)} kg/jam` },
      { k: 'Kecepatan keluar F4', v: `${formatId(kecepatanRolling, 1)} m/s` },
      { k: 'Daya motor rolling', v: `${formatId(listrik.pRollingKw / 1000, 2)} MW` },
      { k: 'Panas dilepas (30% Q)', v: `${formatId(panasDilepas[2].mw, 2)} MW` },
    ],
    // 05 Walking-Beam Cooling Bed & Cold Shear
    [
      { k: 'Laju baja masuk', v: `${formatId(massa.mOut)} kg/jam` },
      { k: 'Suhu masuk → keluar', v: `${formatId(suhuFin)} → 180 °C` },
      { k: 'ΔT pendinginan', v: `−${formatId(suhuFin - 180)} °C` },
      { k: 'Panas dilepas (70% Q)', v: `${formatId(panasDilepas[3].mw, 2)} MW` },
      { k: 'Dimensi cooling bed', v: '48 × 12 m' },
      { k: 'Sistem quench awal', v: 'Water Quench TMT' },
      { k: 'Cooling tower utilitas', v: '2 Sel · 32 °C' },
      { k: 'Panjang potong shear', v: '12,0 m standar' },
      { k: 'Kecepatan sinkron', v: `${formatId(kecepatanRolling, 1)} m/s` },
      { k: 'Laju produk bersih', v: `${formatId(massa.produkTonJam, 2)} ton/jam` },
    ],
    // 06 Bundling & Warehouse HRM
    [
      { k: 'Produk jadi (yield 96%)', v: `${formatId(massa.mOut)} kg/jam` },
      { k: 'Laju produksi', v: `${formatId(massa.produkTonJam, 2)} ton/jam` },
      { k: 'Produksi tahunan', v: `${formatId(massa.produksiTahunan)} t/th` },
      { k: 'Utilisasi desain', v: `${formatId(massa.persenKapasitasDesain, 1)} %` },
      { k: 'Suhu masuk → akhir', v: '180 → 45 °C' },
      { k: 'Bobot per bundel', v: '±2,0 ton' },
      { k: 'Laju pengikatan', v: `${formatId(massa.produkTonJam / 2, 1)} bundel/jam` },
      { k: 'Kapasitas crane gudang', v: '15 ton (CR-304)' },
      { k: 'Total loss pabrik', v: `${formatId(massa.millScale + massa.cropEnd)} kg/jam` },
      { k: 'Estimasi pengiriman', v: `${formatId(Math.round(massa.produkTonJam), 0)} truk/hari` },
    ],
  ];

  return tables[stationIndex] ?? tables[0];
}



