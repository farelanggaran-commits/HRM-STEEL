/**
 * engineeringSpecs.ts
 * ---------------------------------------------------------------------------
 * Sumber data teknik tunggal (Single Source of Truth) untuk Digital Twin
 * Pabrik Hot Rolling Mill Baja HRM-STEEL.
 *
 * Seluruh parameter disinkronkan persis dengan `knowledge/02-engineering-specs.md`.
 * Parameter yang belum diverifikasi secara final ditandai eksplisit dengan
 * `isBaseline: true` dan `verificationStatus: 'BASELINE - PERLU VERIFIKASI USER'`
 * agar mudah diperbarui dari satu tempat.
 * ---------------------------------------------------------------------------
 */

export type VerificationStatus = 'TERVERIFIKASI_SRC' | 'BASELINE - PERLU VERIFIKASI USER';

export interface PlantParams {
  kapasitasTonJam: number;
  suhuFurnace: number;
  kecepatanRolling: number;
}

export interface ParameterRange {
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  default: number;
  desimal: number;
}

export interface CameraPreset {
  id: string;
  label: string;
  kode: string;
  stationIndex: number; // -1 untuk overview, 0..5 untuk stasiun Z1..Z6
  position: [number, number, number];
  target: [number, number, number];
}

export interface ZoneSpec {
  id: string;
  stationIndex: number; // 0..5 sinkron dengan PlantScene & CameraRig
  kode: string;
  nama: string;
  namaSingkat: string;
  rentangX: string;
  rentangY: string;
  rentangZ: string;
  unitTags: string[];
  suhuOperasiLabel: string;
  kapasitasRingkas: string;
  bebanEnergiRingkas: string;
  ringkasan: string;
  mekanisme: string;
  metalurgi: string;
  perpindahanPanas: string;
}

export interface RollingPassSpec {
  id: string;
  tipe: string;
  shape: 'square' | 'round';
  dimensiLabel: string;
  sizeMm: number;
  areaMm2: number;
  reduksiPersen: number;
  kecepatanAt12Ms: number;
  suhuKeluarAt1200C: number;
  dayaMwAt40Tph: number;
  intermiten?: boolean;
  isBaseline: boolean;
  verificationStatus: VerificationStatus;
}

export interface SubThermalProfile {
  subZona: string;
  suhuTarget: string;
  waktuTinggal: string;
  isBaseline: boolean;
  verificationStatus: VerificationStatus;
}

export interface EquipmentSpec {
  kode: string;
  nama: string;
  area: 'Area Furnace & Charging' | 'Area Rolling Mill' | 'Area Cooling & Finishing' | 'Area Utilitas';
  zona: string;
  stationIndex: number;
  fungsi: string;
  kapasitas: string;
  dayaListrikKw: number;
  dayaTermalMw?: number;
  dayaLabel: string;
  dimensi: string;
  material: string;
  spesifikasi: string;
  statusOperasi: 'OPERASI' | 'INTERMITEN' | 'UTILITAS';
}

export interface HeatTransferEquation {
  mekanisme: string;
  persamaan: string;
  parameterBaseline: string;
  isBaseline: boolean;
  verificationStatus: VerificationStatus;
}

/* ========================= 1. BASIS DESAIN PABRIK ========================= */

export const PLANT_DESIGN_BASIS = {
  namaPabrik: 'HRM-STEEL',
  kapasitasDesainTonTahun: 300000, // ton/tahun
  jamOperasiPerTahun: 7500, // jam/tahun
  materialBaja: 'AISI 1045',
  dimensiBilletAwalMm: { lebar: 150, tinggi: 150, panjang: 6000 },
  dimensiProdukAkhirMm: { diameter: 16.0, panjang: 12000 },
  densitasBajaKgM3: 7850,
  massaPerBilletKg: 1060,
  reduksiLuasTotalPersen: 99.1,
  cpBajaKjKgK: 0.62,
  suhuAmbienC: 30,
  efisiensiFurnace: 0.6,
  lhvGasAlamMjNm3: 37.2,
  rhoGasAlamKgNm3: 0.72,
  rasioFlueTerhadapGas: 18.2,
  airSirkulasiKgPerTon: 1500,
  kwhKeGj: 0.0036,
  fraksiMassa: {
    millScale: 0.018,
    cropEnd: 0.022,
    produk: 0.96,
  },
  bebanListrik: {
    rollingKwhPerTon: 90,
    pompaKw: 650,
    craneConveyorKw: 450,
  },
  fraksiPanasDilepas: {
    flueGas: 0.3, // x Q_fuel
    dindingFurnace: 0.1, // x Q_fuel
    descalerRolling: 0.3, // x Q_steel
    coolingBedQuench: 0.7, // x Q_steel
  },
} as const;

export const PARAMETER_RANGES: Record<keyof PlantParams, ParameterRange> = {
  kapasitasTonJam: {
    label: 'Kapasitas Umpan',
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
    label: 'Kecepatan Rolling (F4)',
    min: 6,
    max: 18,
    step: 0.5,
    unit: 'm/s',
    default: 12,
    desimal: 1,
  },
};

export const DEFAULT_PARAMS: PlantParams = {
  kapasitasTonJam: PARAMETER_RANGES.kapasitasTonJam.default,
  suhuFurnace: PARAMETER_RANGES.suhuFurnace.default,
  kecepatanRolling: PARAMETER_RANGES.kecepatanRolling.default,
};

export function clampParam(key: keyof PlantParams, value: number): number {
  const r = PARAMETER_RANGES[key];
  return Math.min(r.max, Math.max(r.min, Number(value)));
}

/* ==================== 2. CATATAN BASELINE & KONSISTENSI ==================== */

export const BASELINE_CONSISTENCY_NOTES = [
  {
    id: 'BL-01',
    parameter: 'Produksi Tahunan vs Kapasitas Desain',
    nilaiSaatIni: '288.000 ton/tahun pada umpan default 40 ton/jam (96,0% dari 300.000 ton/tahun)',
    catatan: 'Untuk mencapai tepat 300.000 ton/tahun produk jadi (yield 96%, 7.500 jam/th), umpan billet perlu 41,67 ton/jam.',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER' as VerificationStatus,
  },
  {
    id: 'BL-02',
    parameter: 'Jumlah Sel Cooling Tower (CT-402) & Acuan Q_cool',
    nilaiSaatIni: '2 Sel Induced-Draft (450 m³/jam) · Q_cool = 5,54 MW (total area cooling 5,64 MW)',
    catatan: 'Seluruh model 3D (CoolingBed.jsx, FactoryEnvironment.jsx), katalog alat, telemetri, dan spesifikasi telah diseragamkan menjadi 2 sel. Q_cool = 0,70·Q_steel − Q_prod (5,54 MW pada 40 t/j, 1.200 °C).',
    isBaseline: false,
    verificationStatus: 'TERVERIFIKASI_SRC' as VerificationStatus,
  },
];

/* ==================== 2B. ZONASI 3D PABRIK (X-AXIS) ======================= */

export interface PlantZoneCoord {
  id: number;
  kode: string;
  nama: string;
  xMin: number;
  xMax: number;
  xPusat: number;
}

/** Koordinat zona linear sepanjang sumbu X (Single Source of Truth untuk PlantScene & UI). */
export const PLANT_ZONES: PlantZoneCoord[] = [
  { id: 1, kode: 'Z1', nama: 'Billet Yard', xMin: -34, xMax: -26, xPusat: -30 },
  { id: 2, kode: 'Z2', nama: 'Reheating Furnace', xMin: -24, xMax: -14, xPusat: -19 },
  { id: 3, kode: 'Z3', nama: 'Descaler', xMin: -12, xMax: -8, xPusat: -10 },
  { id: 4, kode: 'Z4', nama: 'Rolling Mill', xMin: -6, xMax: 8, xPusat: 1 },
  { id: 5, kode: 'Z5', nama: 'Cooling Bed', xMin: 10, xMax: 22, xPusat: 16 },
  { id: 6, kode: 'Z6', nama: 'Bundling & Gudang', xMin: 24, xMax: 36, xPusat: 30 },
];

/* ======================== 3. PRESET KAMERA 3D ============================= */

export const DESCALER_CAMERA_POSE: CameraPreset = {
  id: 'descaler',
  label: 'Descaler',
  kode: 'Z3',
  stationIndex: 2,
  position: [-3.0, 6.8, 11.2],
  target: [-10.0, 1.4, -0.5],
};

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    kode: 'ALL',
    stationIndex: -1,
    position: [26.0, 26.0, 48.0],
    target: [1.0, 1.2, -1.0],
  },
  {
    id: 'billet-yard',
    label: 'Billet Yard',
    kode: 'Z1',
    stationIndex: 0,
    position: [-21.5, 8.2, 13.0],
    target: [-30.0, 1.6, 0.0],
  },
  {
    id: 'furnace',
    label: 'Furnace',
    kode: 'Z2',
    stationIndex: 1,
    position: [-10.5, 8.0, 13.5],
    target: [-19.0, 2.0, -0.4],
  },
  DESCALER_CAMERA_POSE,
  {
    id: 'rolling-mill',
    label: 'Rolling Mill',
    kode: 'Z4',
    stationIndex: 3,
    position: [10.0, 7.8, 13.5],
    target: [1.0, 1.5, -0.4],
  },
  {
    id: 'cooling-bed',
    label: 'Cooling Bed',
    kode: 'Z5',
    stationIndex: 4,
    position: [23.8, 8.4, 14.5],
    target: [16.5, 1.3, 2.2],
  },
  {
    id: 'warehouse',
    label: 'Warehouse',
    kode: 'Z6',
    stationIndex: 5,
    position: [37.0, 9.0, 16.5],
    target: [29.8, 2.1, 3.0],
  },
];

/* ========================= 4. SPESIFIKASI ZONA ============================ */

export const ZONE_SPECS: ZoneSpec[] = [
  {
    id: 'billet-yard',
    stationIndex: 0,
    kode: 'Z1',
    nama: 'Billet Yard & Charging',
    namaSingkat: 'Billet Yard',
    rentangX: '-34,0 s.d. -26,0 m',
    rentangY: '0,00 s.d. 7,60 m',
    rentangZ: '-6,30 s.d. +6,35 m',
    unitTags: ['CR-101'],
    suhuOperasiLabel: '30 °C',
    kapasitasRingkas: '40 t/jam · 150×150×6.000 mm',
    bebanEnergiRingkas: '180 kW (Crane) · 450 kW total handling',
    ringkasan:
      'Penerimaan, penyortiran, dan pengumpanan billet baja karbon AISI 1045 (150×150 mm, ±1.060 kg/btg) menuju charging roller table.',
    mekanisme:
      'Overhead bridge crane bermagnet (20 ton) memindahkan billet dari tumpukan dunnage ke charging table, lalu pusher mekanik mendorong billet ke tungku sesuai siklus charging.',
    metalurgi:
      'Pada suhu ruang (30 °C), baja berada pada fase ferit-perlit yang kaku. Inspeksi awal mencegah retak permukaan dan inklusi berat masuk ke lini pengerolan.',
    perpindahanPanas:
      'Billet dalam kesetimbangan termal dengan udara ambien (30 °C). Permukaan kering dijaga untuk menghindari kejutan uap air saat masuk zona preheating.',
  },
  {
    id: 'furnace',
    stationIndex: 1,
    kode: 'Z2',
    nama: 'Walking-Beam Reheating Furnace',
    namaSingkat: 'Reheating Furnace',
    rentangX: '-24,0 s.d. -14,0 m',
    rentangY: '0,00 s.d. 4,28 m (Stack 13,72 m)',
    rentangZ: '-8,65 s.d. +3,75 m',
    unitTags: ['RF-102', 'RC-103'],
    suhuOperasiLabel: '30 → 1.200 °C',
    kapasitasRingkas: '45 t/jam nominal · η = 60%',
    bebanEnergiRingkas: '13,43 MW termal (48,36 GJ/jam) · 175 kW bantu',
    ringkasan:
      'Pemanasan billet kontinu melalui zona preheating, heating, dan soaking hingga temperatur pengerolan austenit seragam (1.100–1.250 °C).',
    mekanisme:
      'Mekanisme walking-beam mengangkat dan memajukan billet secara bertahap tanpa skid mark dalam. 14 low-NOx gas burner memanaskan ruang tungku dengan recuperator udara bakar ±400 °C.',
    metalurgi:
      'Melewati Ac3 (~850 °C) menuju austenit tunggal (FCC) yang ulet dengan tegangan alir rendah. Oksidasi atmosfer tungku membentuk primary mill scale 1,8% massa.',
    perpindahanPanas:
      'Radiasi (q ∝ T⁴) mendominasi (>85%) di atas 900 °C. Efisiensi 60% berarti 30% energi bahan bakar keluar lewat flue gas (420 °C) dan 10% lewat dinding.',
  },
  {
    id: 'descaler',
    stationIndex: 2,
    kode: 'Z3',
    nama: 'High-Pressure Water Descaler',
    namaSingkat: 'HP Descaler',
    rentangX: '-12,0 s.d. -8,0 m',
    rentangY: '0,00 s.d. 2,95 m (Tangki 3,95 m)',
    rentangZ: '-9,75 s.d. +1,80 m',
    unitTags: ['DS-201', 'WP-401'],
    suhuOperasiLabel: '1.200 → 1.140 °C',
    kapasitasRingkas: '180 bar · 95 m³/jam · Scale 1,8%',
    bebanEnergiRingkas: '490 kW (Stasiun Pompa HP & Scale Pit)',
    ringkasan:
      'Pengupasan lapisan kerak oksida primer (mill scale 1,8%) menggunakan semprotan jet air kipas datar bertekanan 180 bar sebelum masuk R1.',
    mekanisme:
      'Header nozzle atas, bawah, dan samping menyemprot billet pijar di dalam box pelindung. Air bekas dan kerak mengalir ke scale pit untuk pengendapan dan daur ulang >95%.',
    metalurgi:
      'Mencegah cacat rolled-in scale dan keausan prematur work roll akibat oksida keras (FeO, Fe3O4, Fe2O3) tanpa mendinginkan inti billet.',
    perpindahanPanas:
      'Thermal shock dari jet air 180 bar meretakkan kerak oksida; penurunan suhu permukaan ΔT ≈ −60 °C akibat konveksi paksa.',
  },
  {
    id: 'rolling-mill',
    stationIndex: 3,
    kode: 'Z4',
    nama: 'Multi-Stand Rolling Mill (R1–R3 & F1–F4)',
    namaSingkat: 'Rolling Mill',
    rentangX: '-6,0 s.d. +8,0 m',
    rentangY: '0,00 s.d. 4,15 m',
    rentangZ: '-6,00 s.d. +2,80 m',
    unitTags: ['RM-202', 'CS-204', 'FM-203'],
    suhuOperasiLabel: '1.140 → 920 °C',
    kapasitasRingkas: '150×150 mm → Ø16 mm (Reduksi 99,1%)',
    bebanEnergiRingkas: '3,60 MW @ 40 t/j (90 kWh/ton)',
    ringkasan:
      'Reduksi penampang kontinu melalui 3 Roughing Stands (R1–R3), Rotary Crop Shear (crop end 2,2%), dan 4 Finishing Stands (F1–F4).',
    mekanisme:
      'Setiap stand digerakkan motor listrik independen melalui gearbox & spindle. Kontinuitas volume (A·v konstan) menaikkan kecepatan progresif hingga 12,0 m/s di F4.',
    metalurgi:
      'Deformasi plastis panas memicu rekristalisasi dinamis (DRX) sehingga ukuran butir austenit menjadi halus dan seragam.',
    perpindahanPanas:
      'Pelepasan panas lewat radiasi, kontak roll berpendingin air, dan semprotan roll (total 30% Q_steel untuk area Descaler + Rolling), terkompensasi sebagian oleh panas deformasi plastis.',
  },
  {
    id: 'cooling-bed',
    stationIndex: 4,
    kode: 'Z5',
    nama: 'Walking-Beam Cooling Bed & Cold Shear',
    namaSingkat: 'Cooling Bed',
    rentangX: '+10,0 s.d. +22,0 m (Quench +9,0)',
    rentangY: '0,00 s.d. 2,55 m (Tower 4,60 m)',
    rentangZ: '-10,80 s.d. +6,20 m',
    unitTags: ['CB-301', 'SH-302', 'CT-402'],
    suhuOperasiLabel: '920 → 180 °C',
    kapasitasRingkas: 'Meja 48×12 m · Potong 12 m · 70% Q_steel',
    bebanEnergiRingkas: '110 kW Bed · 75 kW Shear · 160 kW Tower',
    ringkasan:
      'Pendinginan cepat permukaan di Quench Box TMT diikuti pendinginan merata di meja kisi walking-beam, lalu pemotongan panjang komersial 12 m.',
    mekanisme:
      'Rak bergigi walking-beam menggeser batang sejajar ke arah Z+ agar tetap lurus, kemudian exit roller table mengarahkan batang ke Cold Dividing Shear (1.200 kN).',
    metalurgi:
      'Quench TMT + self-tempering menghasilkan lapisan luar martensit temper keras dan inti ferit-perlit ulet tanpa warping termal.',
    perpindahanPanas:
      'Membuang porsi kalor terbesar (70% Q_steel) ke air sirkulasi cooling tower 2 sel (450 m³/jam) dan konveksi/radiasi udara.',
  },
  {
    id: 'warehouse',
    stationIndex: 5,
    kode: 'Z6',
    nama: 'Bundling, Warehouse & Pengiriman',
    namaSingkat: 'Warehouse',
    rentangX: '+24,0 s.d. +36,0 m',
    rentangY: '0,00 s.d. 6,98 m (Crane 7,60 m)',
    rentangZ: '-6,15 s.d. +6,45 m',
    unitTags: ['BD-303', 'CR-304'],
    suhuOperasiLabel: '180 → 45 °C',
    kapasitasRingkas: 'Yield 96% · Bundel ±2 ton · 12 m',
    bebanEnergiRingkas: '45 kW Bundling · 135 kW Crane Gudang',
    ringkasan:
      'Pengikatan otomatis batang baja menjadi bundel komersial ±2 ton, penimbangan digital, penyimpanan gudang HRM, dan pemuatan ke truk trailer.',
    mekanisme:
      'Mesin BD-303 mengikat 4 titik kawat per bundel 12 m dan mencetak label heat number; crane 15 ton melakukan side-loading ke trailer 24 ton.',
    metalurgi:
      'Pada suhu akhir ~45 °C seluruh transformasi fase telah stabil; uji tarik, uji tekuk, dan verifikasi toleransi dimensi dilakukan per batch.',
    perpindahanPanas:
      'Sisa panas sensibel (180 → 45 °C) dilepas perlahan melalui konveksi alami di gudang berventilasi sehingga aman ditangani.',
  },
];

/* ================== 5. SUB-PROFIL SUHU (BASELINE) ========================= */

export const SUB_THERMAL_PROFILES: SubThermalProfile[] = [
  {
    subZona: 'Furnace — Preheating Zone',
    suhuTarget: '30 → 750 °C',
    waktuTinggal: '~35 menit',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    subZona: 'Furnace — Heating Zone',
    suhuTarget: '750 → 1.150 °C',
    waktuTinggal: '~35 menit',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    subZona: 'Furnace — Soaking Zone',
    suhuTarget: '1.150 → 1.200 °C',
    waktuTinggal: '~20 menit (Total ~90 menit)',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    subZona: 'Keluar Water Quench Box (Self-Tempering TMT)',
    suhuTarget: '~620 °C',
    waktuTinggal: '~1,5 – 2,5 detik',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    subZona: 'Cooling Bed (620 → 180 °C)',
    suhuTarget: '620 → 180 °C',
    waktuTinggal: '~25 – 35 menit',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
];

/* ============= 6. JADWAL REDUKSI PER STAND (BASELINE) ===================== */

export const ROLLING_PASS_SCHEDULE: RollingPassSpec[] = [
  {
    id: 'IN',
    tipe: 'Billet Masuk',
    shape: 'square',
    dimensiLabel: '150 × 150 mm',
    sizeMm: 150,
    areaMm2: 22500,
    reduksiPersen: 0,
    kecepatanAt12Ms: 0.11,
    suhuKeluarAt1200C: 1140,
    dayaMwAt40Tph: 0,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'R1',
    tipe: 'Roughing 1',
    shape: 'square',
    dimensiLabel: '112 × 112 mm',
    sizeMm: 112,
    areaMm2: 12544,
    reduksiPersen: 44.2,
    kecepatanAt12Ms: 0.19,
    suhuKeluarAt1200C: 1110,
    dayaMwAt40Tph: 0.58,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'R2',
    tipe: 'Roughing 2',
    shape: 'square',
    dimensiLabel: '82 × 82 mm',
    sizeMm: 82,
    areaMm2: 6724,
    reduksiPersen: 46.4,
    kecepatanAt12Ms: 0.36,
    suhuKeluarAt1200C: 1080,
    dayaMwAt40Tph: 0.52,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'R3',
    tipe: 'Roughing 3',
    shape: 'square',
    dimensiLabel: '58 × 58 mm',
    sizeMm: 58,
    areaMm2: 3364,
    reduksiPersen: 50.0,
    kecepatanAt12Ms: 0.72,
    suhuKeluarAt1200C: 1050,
    dayaMwAt40Tph: 0.46,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'F1',
    tipe: 'Finishing 1',
    shape: 'round',
    dimensiLabel: 'Ø 42,0 mm',
    sizeMm: 42,
    areaMm2: 1385,
    reduksiPersen: 58.8,
    kecepatanAt12Ms: 1.74,
    suhuKeluarAt1200C: 1005,
    dayaMwAt40Tph: 0.54,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'F2',
    tipe: 'Finishing 2',
    shape: 'round',
    dimensiLabel: 'Ø 30,0 mm',
    sizeMm: 30,
    areaMm2: 707,
    reduksiPersen: 49.0,
    kecepatanAt12Ms: 3.41,
    suhuKeluarAt1200C: 975,
    dayaMwAt40Tph: 0.52,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'F3',
    tipe: 'Finishing 3',
    shape: 'round',
    dimensiLabel: 'Ø 22,0 mm',
    sizeMm: 22,
    areaMm2: 380,
    reduksiPersen: 46.2,
    kecepatanAt12Ms: 6.35,
    suhuKeluarAt1200C: 945,
    dayaMwAt40Tph: 0.5,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    id: 'F4',
    tipe: 'Finishing 4',
    shape: 'round',
    dimensiLabel: 'Ø 16,0 mm',
    sizeMm: 16,
    areaMm2: 201,
    reduksiPersen: 47.1,
    kecepatanAt12Ms: 12.0,
    suhuKeluarAt1200C: 920,
    dayaMwAt40Tph: 0.48,
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
];

/* ================== 7. KATALOG 13 PERALATAN UTAMA ========================= */

export const EQUIPMENT_AREAS = [
  'Area Furnace & Charging',
  'Area Rolling Mill',
  'Area Cooling & Finishing',
  'Area Utilitas',
] as const;

export const EQUIPMENT_SPECS: EquipmentSpec[] = [
  {
    kode: 'CR-101',
    nama: 'Overhead Billet Crane',
    area: 'Area Furnace & Charging',
    zona: 'Z1 · Billet Yard',
    stationIndex: 0,
    fungsi: 'Mengangkat, menyortir, dan memindahkan billet 150×150 mm menuju charging roller table dengan spreader elektromagnetik.',
    kapasitas: '20 ton (double-girder)',
    dayaListrikKw: 180,
    dayaLabel: '180 kW',
    dimensi: 'Bentang 12,5 m × tinggi angkat 6,2 m',
    material: 'Baja struktural ASTM A36 / S355JR, roda 42CrMo4',
    spesifikasi: 'Hoist elektrik 2-kecepatan, kecepatan bridge 40 m/menit, anti-sway',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'RF-102',
    nama: 'Walking-Beam Reheating Furnace',
    area: 'Area Furnace & Charging',
    zona: 'Z2 · Reheating Furnace',
    stationIndex: 1,
    fungsi: 'Memanaskan billet kontinu melalui zona preheating, heating, dan soaking hingga 1.100–1.250 °C tanpa skid mark dalam.',
    kapasitas: '45 ton/jam (nominal desain)',
    dayaListrikKw: 120,
    dayaTermalMw: 13.43,
    dayaLabel: '13,43 MW termal (120 kW bantu)',
    dimensi: '18,0 × 7,2 × 4,3 m',
    material: 'Casing plat baja karbon, refraktori high-alumina castable',
    spesifikasi: 'Efisiensi termal 60%, 14 low-NOx gas burner samping, kontrol rasio udara-gas',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'RC-103',
    nama: 'Metallic Recuperator & Stack',
    area: 'Area Furnace & Charging',
    zona: 'Z2 · Reheating Furnace',
    stationIndex: 1,
    fungsi: 'Menangkap panas sensibel flue gas untuk memanaskan awal udara pembakaran hingga ±400 °C sekaligus membuang gas lewat cerobong.',
    kapasitas: 'Flue gas s.d. 26.000 Nm³/jam',
    dayaListrikKw: 55,
    dayaLabel: '55 kW (blower udara bakar)',
    dimensi: 'Recuperator 3,0×1,8×4,4 m · Stack Ø1,1×14 m',
    material: 'Tabung AISI 310S tahan oksidasi tinggi, cerobong lapis refraktori',
    spesifikasi: 'Shell & tube radiation-convection, suhu keluar cerobong ±420 °C',
    statusOperasi: 'UTILITAS',
  },
  {
    kode: 'DS-201',
    nama: 'High-Pressure Descaler',
    area: 'Area Rolling Mill',
    zona: 'Z3 · Descaler',
    stationIndex: 2,
    fungsi: 'Menghilangkan kerak oksida primer (mill scale 1,8%) dari permukaan billet pijar dengan jet air kipas datar bertekanan tinggi.',
    kapasitas: '180 bar · debit 95 m³/jam',
    dayaListrikKw: 380,
    dayaLabel: '380 kW (dari pompa HP)',
    dimensi: '3,0 × 3,0 × 2,6 m',
    material: 'Housing AISI 304, nozzle tungsten carbide tahan erosi',
    spesifikasi: '2 header atas-bawah + samping, penurunan suhu permukaan ΔT ≈ −60 °C',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'RM-202',
    nama: '3-Stand Roughing Mill (R1–R3)',
    area: 'Area Rolling Mill',
    zona: 'Z4 · Rolling Mill',
    stationIndex: 3,
    fungsi: 'Reduksi penampang awal (breakdown pass) dari billet 150×150 mm menuju 58×58 mm sebelum pemotongan crop end.',
    kapasitas: '3 stand 2-High · s.d. 60 t/jam',
    dayaListrikKw: 1500,
    dayaLabel: '1.500 kW (3 × 500 kW)',
    dimensi: 'Housing 1,1×2,5×3,4 m · Ø roll 560 mm',
    material: 'Housing baja tuang SC450, roll nodular cast iron / Ni-Cr-Mo',
    spesifikasi: 'Screw-down bermotor, pendinginan roll semprot air',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'CS-204',
    nama: 'Crop & Cobble Rotary Shear',
    area: 'Area Rolling Mill',
    zona: 'Z4 · Rolling Mill',
    stationIndex: 3,
    fungsi: 'Memotong ujung depan/belakang tidak seragam (crop end 2,2%) antara R3 dan F1 serta pemotongan darurat saat cobble.',
    kapasitas: 'Gaya potong 350 kN · s.d. 1.100 °C',
    dayaListrikKw: 90,
    dayaLabel: '90 kW (motor DC start-stop)',
    dimensi: '1,2 × 2,0 × 2,4 m',
    material: 'Pisau baja perkakas kerja panas AISI H13',
    spesifikasi: 'Drum putar ganda sinkron sensor HMD, bak scrap 1,2 m³',
    statusOperasi: 'INTERMITEN',
  },
  {
    kode: 'FM-203',
    nama: '4-Stand Finishing Mill (F1–F4)',
    area: 'Area Rolling Mill',
    zona: 'Z4 · Rolling Mill',
    stationIndex: 3,
    fungsi: 'Pengerolan kontinu presisi kecepatan tinggi (6–18 m/s) menuju diameter akhir Ø 16,0 mm dan struktur butir halus.',
    kapasitas: '4 stand kontinu · 6–18 m/s',
    dayaListrikKw: 2100,
    dayaLabel: '2.100 kW (4 × 525 kW)',
    dimensi: 'Housing 0,8×2,1×2,8 m · Ø roll 400 mm',
    material: 'Housing baja tuang presisi, roll tungsten carbide / HSS',
    spesifikasi: 'Kontrol kecepatan VFD sinkron (loop control), pelumasan oil-air',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'CB-301',
    nama: 'Walking-Beam Cooling Bed',
    area: 'Area Cooling & Finishing',
    zona: 'Z5 · Cooling Bed',
    stationIndex: 4,
    fungsi: 'Mendinginkan batang baja pasca-quench box secara merata dari ~920 °C menuju 180 °C sambil menjaga kelurusan batang.',
    kapasitas: 'Luas meja 48×12 m · 60 t/jam',
    dayaListrikKw: 110,
    dayaLabel: '110 kW (penggerak eksentrik)',
    dimensi: '48,0 × 12,0 m (skala proporsional di Z5)',
    material: 'Rak bergigi besi tuang tahan panas, rangka baja WF',
    spesifikasi: 'Quench Box TMT di sisi masuk & exit aligning roller table',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'SH-302',
    nama: 'Cold Dividing Shear',
    area: 'Area Cooling & Finishing',
    zona: 'Z5 · Cooling Bed',
    stationIndex: 4,
    fungsi: 'Memotong serentak lapisan batang dingin dari cooling bed menjadi panjang komersial standar 12 m.',
    kapasitas: 'Gaya potong 1.200 kN · panjang 12 m',
    dayaListrikKw: 75,
    dayaLabel: '75 kW (elektro-hidraulik)',
    dimensi: '1,8 × 2,2 × 2,5 m',
    material: 'Rangka baja las beban berat, pisau D2 / Cr12MoV',
    spesifikasi: 'Stopper pengukur panjang otomatis & konveyor transfer bundling',
    statusOperasi: 'INTERMITEN',
  },
  {
    kode: 'BD-303',
    nama: 'Automatic Bundling & Strapping Machine',
    area: 'Area Cooling & Finishing',
    zona: 'Z6 · Bundling & Gudang',
    stationIndex: 5,
    fungsi: 'Menghitung, menyusun, mengikat bundel otomatis (±2 ton/bundel), menimbang, dan mencetak tag barcode heat number.',
    kapasitas: '25–30 bundel/jam (±2 ton/bundel)',
    dayaListrikKw: 45,
    dayaLabel: '45 kW (hidraulik & strapping)',
    dimensi: '3,6 × 2,4 × 2,6 m',
    material: 'Rangka baja karbon S275JR, kepala pengikat baja paduan',
    spesifikasi: '4 titik ikatan per bundel 12 m, load cell digital ±0,2%',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'CR-304',
    nama: 'Warehouse Overhead Crane',
    area: 'Area Cooling & Finishing',
    zona: 'Z6 · Bundling & Gudang',
    stationIndex: 5,
    fungsi: 'Memindahkan bundel produk jadi ke rak gudang HRM serta melakukan pemuatan samping ke truk trailer 24 ton.',
    kapasitas: '15 ton (double-girder)',
    dayaListrikKw: 135,
    dayaLabel: '135 kW',
    dimensi: 'Bentang 12,5 m × tinggi angkat 6,2 m',
    material: 'Girder baja kotak ASTM A36, kait tempa DIN 15401',
    spesifikasi: 'Kontrol kabin & remote radio, limit switch anti-tabrakan',
    statusOperasi: 'OPERASI',
  },
  {
    kode: 'WP-401',
    nama: 'Scale Pit & Descaler Pump Station',
    area: 'Area Utilitas',
    zona: 'Z3 · Sisi Utilitas',
    stationIndex: 2,
    fungsi: 'Mengendapkan kerak mill scale, menyaring minyak & padatan tersuspensi, lalu memompa kembali air bersih 180 bar.',
    kapasitas: 'Tangki 80 m³ · pompa HP 180 bar',
    dayaListrikKw: 490,
    dayaLabel: '490 kW (pompa HP & transfer)',
    dimensi: 'Tangki Ø2,4×4,0 m · bak 8×4×3 m',
    material: 'Beton bertulang lapis epoksi, pompa stainless steel duplex',
    spesifikasi: 'Filtrasi pasir otomatis + oil skimmer, daur ulang air >95%',
    statusOperasi: 'UTILITAS',
  },
  {
    kode: 'CT-402',
    nama: 'Induced-Draft Cooling Tower',
    area: 'Area Utilitas',
    zona: 'Z5 · Sisi Utilitas',
    stationIndex: 4,
    fungsi: 'Membuang panas air pendingin balik dari Quench Box, Rolling Mill, dan Cooling Bed ke atmosfer (ΔT air ≈ 10–12 °C).',
    kapasitas: '2 sel · 450 m³/jam · beban kalor 6,5 MW',
    dayaListrikKw: 160,
    dayaLabel: '160 kW (2 fan 45 kW + pompa 70 kW)',
    dimensi: '6,0 × 3,0 × 4,6 m (2 sel)',
    material: 'Casing FRP tahan korosi, fill PVC tahan panas, bilah aluminium-FRP',
    spesifikasi: 'Drift eliminator hemat make-up (<1,8%), kontrol fan VFD',
    statusOperasi: 'UTILITAS',
  },
];

/* ============= 8. PERSAMAAN PERPINDAHAN PANAS LANJUTAN ==================== */

export const HEAT_TRANSFER_EQUATIONS: HeatTransferEquation[] = [
  {
    mekanisme: 'Radiasi Termal (Furnace & Cooling Bed)',
    persamaan: 'q_rad = ε · σ · A · (T_s⁴ − T_∞⁴)',
    parameterBaseline: 'ε = 0,80 (baja teroksidasi); σ = 5,67 × 10⁻⁸ W/m²K⁴',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    mekanisme: 'Konveksi Paksa (Descaler & Quench Box)',
    persamaan: 'q_conv = h · A · (T_s − T_w)',
    parameterBaseline: 'h_descaler ≈ 8.000–15.000 W/m²K; T_w = 32 °C',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    mekanisme: 'Konveksi Alami Udara (Cooling Bed)',
    persamaan: 'q_air = h_air · A · (T_s − T_amb)',
    parameterBaseline: 'h_air ≈ 12–20 W/m²K; T_amb = 30 °C',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
  {
    mekanisme: 'Panas Deformasi Plastis (Rolling Mill)',
    persamaan: 'ΔT_def = (η_def · σ̄ · ε̄) / (ρ · c_p)',
    parameterBaseline: 'η_def = 0,90; σ̄ ≈ 80–140 MPa; ρ = 7.850 kg/m³',
    isBaseline: true,
    verificationStatus: 'BASELINE - PERLU VERIFIKASI USER',
  },
];

/* ==================== 9. IDENTITAS & REFERENSI ============================ */

export const STUDENT_IDENTITY = {
  namaLengkap: 'Farel Anggara',
  nim: '',
  programStudi: 'S1 Teknik Mesin, Universitas Muhammadiyah Yogyakarta',
  kelas: 'AC',
  mataKuliah: 'MKWU Dasar-Dasar AI',
  judulProyek: 'Digital Twin Pabrik Hot Rolling Mill Baja "HRM-STEEL" (300.000 Ton/Tahun)',
};

export const ENGINEERING_REFERENCES = [
  {
    kode: 'REF-01',
    penulis: 'Groover, M. P.',
    judul: 'Fundamentals of Modern Manufacturing: Materials, Processes, and Systems (7th Ed.)',
    penerbit: 'John Wiley & Sons',
    relevansi: 'Deformasi plastis panas, pengerolan baja, gaya roll, dan temperatur rekristalisasi.',
  },
  {
    kode: 'REF-02',
    penulis: 'Kalpakjian, S., & Schmid, S. R.',
    judul: 'Manufacturing Engineering and Technology (8th Ed.)',
    penerbit: 'Pearson Education',
    relevansi: 'Desain multi-stand hot rolling mill, descaling hidrolik, dan kontrol cacat permukaan.',
  },
  {
    kode: 'REF-03',
    penulis: 'Incropera, F. P., DeWitt, D. P., Bergman, T. L., & Lavine, A. S.',
    judul: 'Fundamentals of Heat and Mass Transfer (8th Ed.)',
    penerbit: 'John Wiley & Sons',
    relevansi: 'Perpindahan panas radiasi dalam reheating furnace, konveksi paksa jet air pendingin, serta neraca energi termal.',
  },
  {
    kode: 'REF-04',
    penulis: 'ASM International',
    judul: 'ASM Handbook, Vol. 1: Properties and Selection — Irons, Steels, and High-Performance Alloys',
    penerbit: 'ASM International',
    relevansi: 'Basis data sifat fisik, densitas, kapasitas panas spesifik, dan diagram transformasi baja karbon menengah AISI 1045.',
  },
];

export const MATERIAL_PROPERTIES_AISI1045 = [
  {
    properti: 'Densitas Baja (ρ)',
    simbol: 'ρ',
    nilai: '7.850',
    satuan: 'kg/m³',
    keterangan: 'Baja karbon menengah AISI 1045 (kondisi padat suhu ruang)',
  },
  {
    properti: 'Kapasitas Panas Spesifik Rata-Rata',
    simbol: 'c_p',
    nilai: '0,62',
    satuan: 'kJ/kg·K',
    keterangan: 'Nilai rata-rata efektif rentang pemanasan 30–1.250 °C (termasuk panas transformasi α → γ)',
  },
  {
    properti: 'Suhu Rekristalisasi / Eutektoid (A₁)',
    simbol: 'T_rek',
    nilai: '~727',
    satuan: '°C',
    keterangan: 'Batas bawah transformasi austenisasi; pengerolan panas wajib dilakukan di atas T_rek',
  },
  {
    properti: 'Rentang Suhu Pengerolan Panas',
    simbol: 'T_roll',
    nilai: '900 – 1.200',
    satuan: '°C',
    keterangan: 'Rentang operasi optimal fase austenit (FCC) dengan tegangan alir rendah & keuletan tinggi',
  },
  {
    properti: 'Nilai Kalor Bawah Gas Alam (LHV)',
    simbol: 'LHV',
    nilai: '37,2',
    satuan: 'MJ/Nm³',
    keterangan: 'Bahan bakar utama burner Reheating Furnace (CH₄ industri)',
  },
  {
    properti: 'Komposisi Karbon AISI 1045',
    simbol: '% C',
    nilai: '0,43 – 0,50',
    satuan: 'wt%',
    keterangan: 'Baja karbon menengah (Mn 0,60–0,90%), titik lebur ±1.500 °C, k ≈ 49,8 W/m·K',
  },
];

export const DESIGN_ASSUMPTION_CARDS = [
  {
    judul: 'Kapasitas Desain & Jam Operasi',
    nilai: '300.000 ton/th · 7.500 jam/th',
    detail: 'Operasi kontinu ~312,5 hari/tahun dengan ketersediaan pabrik 85,6% (sisanya pemeliharaan terjadwal & penggantian roll).',
  },
  {
    judul: 'Yield Produk & Kehilangan Massa',
    nilai: 'Yield 96% (Scale 1,8% · Crop 2,2%)',
    detail: '1,8% billet hilang sebagai kerak oksida primer di Descaler dan 2,2% terpotong sebagai crop end scrap sebelum Finishing Mill.',
  },
  {
    judul: 'Efisiensi Termal Reheating Furnace',
    nilai: 'η = 60% (Flue 30% · Dinding 10%)',
    detail: '60% energi kimia gas alam diserap billet (Q_steel), 30% keluar sebagai panas flue gas pasca-recuperator, 10% rugi dinding.',
  },
  {
    judul: 'Konsumsi Listrik Spesifik Rolling',
    nilai: '90 kWh/ton',
    detail: 'Daya total motor 7 stand (R1–R3 & F1–F4) berbanding lurus dengan kapasitas produksi ton/jam.',
  },
  {
    judul: 'Beban Listrik Utilitas & Handling',
    nilai: 'Pompa 650 kW · Crane 450 kW',
    detail: 'Beban tetap stasiun pompa descaler 180 bar, cooling tower 2 sel, overhead bridge crane, dan sistem roller table.',
  },
  {
    judul: 'Kondisi Batas Termal & Distribusi Kalor',
    nilai: 'T_amb = 30 °C · Cooling 70% / Rolling 30%',
    detail: 'Panas yang diserap baja (Q_steel) dilepaskan 30% di area Descaler & Rolling Mill serta 70% di Quench Box & Cooling Bed (Q_cool = 0,70·Q_steel − Q_prod).',
  },
];

/* ================== 10. KALKULATOR PERFORMA LIVE ========================== */

export function calculateEngineeringMetrics(params: PlantParams = DEFAULT_PARAMS) {
  const kapasitasTonJam = clampParam('kapasitasTonJam', params.kapasitasTonJam);
  const suhuFurnace = clampParam('suhuFurnace', params.suhuFurnace);
  const kecepatanRolling = clampParam('kecepatanRolling', params.kecepatanRolling);

  const B = PLANT_DESIGN_BASIS;

  // Neraca Massa (kg/jam)
  const mIn = kapasitasTonJam * 1000;
  const millScale = B.fraksiMassa.millScale * mIn;
  const cropEnd = B.fraksiMassa.cropEnd * mIn;
  const mOut = B.fraksiMassa.produk * mIn;
  const produkTonJam = mOut / 1000;
  const produksiTahunan = produkTonJam * B.jamOperasiPerTahun;
  const persenKapasitasDesain = (produksiTahunan / B.kapasitasDesainTonTahun) * 100;
  const billetPerJam = mIn / B.massaPerBilletKg;
  const siklusChargingDetik = 3600 / Math.max(1, billetPerJam);

  // Neraca Termal
  const qSteelKw = (mIn / 3600) * B.cpBajaKjKgK * (suhuFurnace - B.suhuAmbienC);
  const qFuelKw = qSteelKw / B.efisiensiFurnace;
  const qSteelMw = qSteelKw / 1000;
  const qFuelMw = qFuelKw / 1000;
  const qFuelGjJam = qFuelKw * B.kwhKeGj;
  const gasNm3Jam = (qFuelKw * 3.6) / B.lhvGasAlamMjNm3;

  // Beban Listrik
  const pRollingKw = kapasitasTonJam * B.bebanListrik.rollingKwhPerTon;
  const pPompaKw = B.bebanListrik.pompaKw;
  const pCraneKw = B.bebanListrik.craneConveyorKw;
  const pElecMw = (pRollingKw + pPompaKw + pCraneKw) / 1000;

  // Profil Suhu 7 Titik (label sumbu X konsisten dengan Dashboard & laporan)
  const profilSuhu = [
    { titik: 'Billet Yard', singkat: 'Billet Yard', suhu: B.suhuAmbienC, dimensi: '150×150 mm' },
    { titik: 'Reheating Furnace', singkat: 'Furnace', suhu: suhuFurnace, dimensi: '150×150 mm' },
    { titik: 'HP Descaler', singkat: 'Descaler', suhu: suhuFurnace - 60, dimensi: '150×150 mm' },
    { titik: 'Roughing Mill (R1–R3)', singkat: 'Roughing', suhu: suhuFurnace - 150, dimensi: '58×58 mm' },
    { titik: 'Finishing Mill (F1–F4)', singkat: 'Finishing', suhu: suhuFurnace - 280, dimensi: 'Ø 16 mm' },
    { titik: 'Cooling Bed', singkat: 'Cooling Bed', suhu: 180, dimensi: 'Ø 16 mm' },
    { titik: 'Bundling / Warehouse', singkat: 'Bundling', suhu: 45, dimensi: 'Ø 16 mm' },
  ];

  // Pelepasan Panas (MW) — konsisten dengan rumus asli plantCalculations.js / index.legacy.html
  const panasDilepas = [
    { area: 'Flue Gas Furnace', singkat: 'Flue Gas', mw: B.fraksiPanasDilepas.flueGas * qFuelMw, persenBasis: '30% Q_fuel' },
    { area: 'Dinding Furnace', singkat: 'Dinding Furnace', mw: B.fraksiPanasDilepas.dindingFurnace * qFuelMw, persenBasis: '10% Q_fuel' },
    { area: 'Descaler & Rolling', singkat: 'Descaler & Rolling', mw: B.fraksiPanasDilepas.descalerRolling * qSteelMw, persenBasis: '30% Q_steel' },
    { area: 'Cooling Bed & Quench', singkat: 'Cooling & Quench', mw: B.fraksiPanasDilepas.coolingBedQuench * qSteelMw, persenBasis: '70% Q_steel' },
  ];
  const totalPanasDilepasMw = panasDilepas.reduce((s, d) => s + d.mw, 0);

  // Skala dinamis pass schedule sesuai kecepatan & kapasitas aktif
  const capScale = kapasitasTonJam / 40;
  const speedScale = kecepatanRolling / 12;
  const tempOffset = suhuFurnace - 1200;
  const livePassSchedule = ROLLING_PASS_SCHEDULE.map((p) => ({
    ...p,
    kecepatanLiveMs: Number((p.kecepatanAt12Ms * speedScale).toFixed(2)),
    suhuLiveC: Math.round(p.suhuKeluarAt1200C + tempOffset),
    dayaLiveMw: Number((p.dayaMwAt40Tph * capScale).toFixed(2)),
  }));

  // Distribusi Beban Listrik per Kelompok Alat (MW) untuk Bar Chart
  const bebanListrikPerAlat = [
    { nama: 'Roughing Mill (R1–R3)', kode: 'RM-202', mw: Number(((pRollingKw * (1.56 / 3.6)) / 1000).toFixed(2)), kategori: 'Rolling' },
    { nama: 'Finishing Mill (F1–F4)', kode: 'FM-203', mw: Number(((pRollingKw * (2.04 / 3.6)) / 1000).toFixed(2)), kategori: 'Rolling' },
    { nama: 'Pompa HP & Scale Pit', kode: 'WP-401', mw: 0.49, kategori: 'Utilitas' },
    { nama: 'Crane & Handling', kode: 'CR-101/304', mw: 0.45, kategori: 'Handling' },
    { nama: 'Cooling Tower (2 Sel)', kode: 'CT-402', mw: 0.16, kategori: 'Utilitas' },
  ];

  // Intensitas & Neraca Energi
  const totalInputMw = qFuelMw + pElecMw;
  const qProdukMw = ((mOut / 3600) * B.cpBajaKjKgK * (45 - B.suhuAmbienC)) / 1000;
  const qCoolMw = Math.max(0, B.fraksiPanasDilepas.coolingBedQuench * qSteelMw - qProdukMw);
  const intensitasTermalGjPerTon = qFuelGjJam / produkTonJam;
  const intensitasListrikKwhPerTon = (pElecMw * 1000) / produkTonJam;

  const fmtSimple = (v: number, d = 0) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(
      Number.isFinite(v) ? v : 0,
    );

  // Rincian Neraca Energi Total (Input vs Output & Rugi-Rugi — sinkron penuh rumus asli plantCalculations.js)
  const qFlueMw = panasDilepas[0].mw;
  const qWallMw = panasDilepas[1].mw;
  const qRollMw = panasDilepas[2].mw;

  const energyInputs = [
    {
      komponen: 'Energi Kimia Gas Alam (Q_fuel)',
      kategori: 'Termal',
      rumus: 'Q_fuel = Q_steel / η_furnace  (η = 60%, LHV = 37,2 MJ/Nm³)',
      mw: qFuelMw,
      gjJam: qFuelMw * 3.6,
      persen: (qFuelMw / totalInputMw) * 100,
    },
    {
      komponen: 'Energi Listrik Motor Rolling, Pompa & Crane (P_elec)',
      kategori: 'Listrik',
      rumus: 'P_elec = (90 · ṁ_ton + 650 + 450) / 1000',
      mw: pElecMw,
      gjJam: pElecMw * 3.6,
      persen: (pElecMw / totalInputMw) * 100,
    },
  ];

  const energyOutputs = [
    {
      komponen: 'Panas Sensibel Produk Akhir (45 °C)',
      kategori: 'Produk',
      rumus: 'Q_prod = (ṁ_out / 3600) · c_p · (T_out − T_amb)',
      mw: qProdukMw,
      gjJam: qProdukMw * 3.6,
      persen: (qProdukMw / totalInputMw) * 100,
    },
    {
      komponen: 'Rugi Gas Buang / Flue Gas Cerobong',
      kategori: 'Rugi Tungku',
      rumus: 'Q_flue = 0,30 · Q_fuel',
      mw: qFlueMw,
      gjJam: qFlueMw * 3.6,
      persen: (qFlueMw / totalInputMw) * 100,
    },
    {
      komponen: 'Rugi Konveksi & Radiasi Dinding Tungku',
      kategori: 'Rugi Tungku',
      rumus: 'Q_wall = 0,10 · Q_fuel',
      mw: qWallMw,
      gjJam: qWallMw * 3.6,
      persen: (qWallMw / totalInputMw) * 100,
    },
    {
      komponen: 'Panas Dilepas di Descaler & Rolling Mill',
      kategori: 'Proses',
      rumus: 'Q_roll = 0,30 · Q_steel',
      mw: qRollMw,
      gjJam: qRollMw * 3.6,
      persen: (qRollMw / totalInputMw) * 100,
    },
    {
      komponen: 'Panas Dilepas ke Cooling Water & Udara (Cooling Bed)',
      kategori: 'Pendinginan',
      rumus: 'Q_cool = 0,70 · Q_steel − Q_prod',
      mw: qCoolMw,
      gjJam: qCoolMw * 3.6,
      persen: (qCoolMw / totalInputMw) * 100,
    },
    {
      komponen: 'Kerja Deformasi Plastis, Pemompaan & Disipasi Listrik',
      kategori: 'Mekanik',
      rumus: 'W_elec = P_rolling + P_pompa + P_crane',
      mw: pElecMw,
      gjJam: pElecMw * 3.6,
      persen: (pElecMw / totalInputMw) * 100,
    },
  ];
  const totalOutputMw = energyOutputs.reduce((s, d) => s + d.mw, 0);

  const energyBalance = {
    inputs: energyInputs,
    outputs: energyOutputs,
    totalInputMw,
    totalOutputMw,
    totalInputGjJam: totalInputMw * 3.6,
    totalOutputGjJam: totalOutputMw * 3.6,
  };

  // 10 Aliran PFD & Neraca (S-01 s.d. S-10)
  const mGasKgJam = gasNm3Jam * B.rhoGasAlamKgNm3;
  const mFlueKgJam = mGasKgJam * B.rasioFlueTerhadapGas;
  const mAirKgJam = kapasitasTonJam * B.airSirkulasiKgPerTon;
  const mPascaDescaler = mIn - millScale;

  const streams = [
    { kode: 'S-01', nama: 'Billet Masuk', dari: 'Billet Yard (CR-101)', ke: 'Reheating Furnace (RF-102)', fase: 'Padat · Baja AISI 1045 (150×150 mm)', kategori: 'baja' as const, lajuMassaKgJam: mIn, suhuC: B.suhuAmbienC, proporsiPersen: 100, catatan: `Billet 150×150 mm (${fmtSimple(kapasitasTonJam, 0)} ton/jam)` },
    { kode: 'S-02', nama: 'Gas Alam Bahan Bakar', dari: 'Stasiun Gas Alam', ke: 'Reheating Furnace (RF-102)', fase: 'Gas · Natural Gas (CH₄)', kategori: 'gas' as const, lajuMassaKgJam: mGasKgJam, suhuC: 30, proporsiPersen: null, catatan: `${fmtSimple(gasNm3Jam, 0)} Nm³/jam · ${fmtSimple(qFuelGjJam, 2)} GJ/jam` },
    { kode: 'S-03', nama: 'Flue Gas Buang', dari: 'Reheating Furnace (RF-102)', ke: 'Recuperator & Cerobong (RC-103)', fase: 'Gas Buang · CO₂, H₂O, N₂', kategori: 'flue' as const, lajuMassaKgJam: mFlueKgJam, suhuC: 420, proporsiPersen: null, catatan: `Pasca-recuperator · rugi panas ${fmtSimple(qFlueMw, 2)} MW` },
    { kode: 'S-04', nama: 'Billet Panas Austenit', dari: 'Reheating Furnace (RF-102)', ke: 'HP Descaler (DS-201)', fase: 'Padat Pijar · Fase Austenit (150×150 mm)', kategori: 'baja' as const, lajuMassaKgJam: mIn, suhuC: suhuFurnace, proporsiPersen: 100, catatan: `Menyerap Q_steel ${fmtSimple(qSteelKw, 0)} kW (${fmtSimple(qSteelMw, 2)} MW)` },
    { kode: 'S-05', nama: 'Air Descaler & Pendingin', dari: 'Pompa WP-401 & Cooling Tower CT-402', ke: 'Descaler, Rolling Mill & Quench', fase: 'Cair · Air Utilitas (180 bar / Sirkulasi)', kategori: 'air' as const, lajuMassaKgJam: mAirKgJam, suhuC: 32, proporsiPersen: null, catatan: `${fmtSimple(mAirKgJam / 1000, 1)} m³/jam sistem sirkulasi tertutup (2 sel CT-402)` },
    { kode: 'S-06', nama: 'Mill Scale Loss (1,8%)', dari: 'HP Descaler (DS-201)', ke: 'Scale Pit (WP-401)', fase: 'Padat Oksida · FeO / Fe₃O₄', kategori: 'loss' as const, lajuMassaKgJam: millScale, suhuC: suhuFurnace - 60, proporsiPersen: 1.8, catatan: 'Kerak oksida primer terkelupas jet air 180 bar' },
    { kode: 'S-07', nama: 'Billet Bebas Kerak ke Rolling', dari: 'HP Descaler (DS-201)', ke: 'Roughing Mill R1–R3 (RM-202)', fase: 'Padat Pijar · Baja Bersih (150×150 mm)', kategori: 'baja' as const, lajuMassaKgJam: mPascaDescaler, suhuC: suhuFurnace - 60, proporsiPersen: 98.2, catatan: 'Masuk 3 Roughing Stands lalu Rotary Crop Shear' },
    { kode: 'S-08', nama: 'Crop End Scrap (2,2%)', dari: 'Rotary Crop Shear (CS-204)', ke: 'Bak Scrap Daur Ulang', fase: 'Padat · Potongan Ujung (58×58 mm)', kategori: 'loss' as const, lajuMassaKgJam: cropEnd, suhuC: suhuFurnace - 150, proporsiPersen: 2.2, catatan: 'Pemotongan ujung depan/belakang sebelum F1–F4' },
    { kode: 'S-09', nama: 'Baja Canai Panas', dari: 'Finishing Mill F1–F4 (FM-203)', ke: 'Cooling Bed & Cold Shear (CB-301)', fase: 'Padat Pijar · Profil Akhir Ø 16,0 mm', kategori: 'baja' as const, lajuMassaKgJam: mOut, suhuC: suhuFurnace - 280, proporsiPersen: 96.0, catatan: `Kecepatan keluar F4 ${fmtSimple(kecepatanRolling, 1)} m/s` },
    { kode: 'S-10', nama: 'Produk Baja Jadi (Yield 96%)', dari: 'Cooling Bed (CB-301)', ke: 'Bundling & Gudang HRM (BD-303)', fase: 'Padat · Bundel Ø 16 mm × 12 m', kategori: 'baja' as const, lajuMassaKgJam: mOut, suhuC: 45, proporsiPersen: 96.0, catatan: `${fmtSimple(produksiTahunan, 0)} ton/tahun (7.500 jam/th)` },
  ];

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
      billetPerJam,
      siklusChargingDetik,
    },
    energi: {
      qSteelKw,
      qFuelKw,
      qSteelMw,
      qFuelMw,
      qFuelGjJam,
      gasNm3Jam,
      qProdukMw,
      qCoolMw,
      totalInputMw,
      totalPanasDilepasMw,
      intensitasTermalGjPerTon,
      intensitasListrikKwhPerTon,
    },
    listrik: {
      pRollingKw,
      pPompaKw,
      pCraneKw,
      pElecMw,
    },
    profilSuhu,
    panasDilepas,
    bebanListrikPerAlat,
    livePassSchedule,
    streams,
    energyBalance,
  };
}
