import * as THREE from 'three';

/**
 * Palet kamera termografi FLIR "Ironbow" + profil suhu 6 zona HRM-STEEL.
 * Skala non-linear (gamma 0.65) menjaga kontras tajam antara area dingin (30–45 °C),
 * pendinginan (180 °C ungu-magenta), pengerolan (920–1.050 °C merah-oranye),
 * dan tungku puncak (1.200–1.250 °C kuning-putih pijar).
 */
export const T_MIN = 30;
export const T_MAX = 1250;
const GAMMA = 0.65;

export const IRONBOW_STOPS = [
  [0.0, '#141E66'], // 30 °C — biru tua dingin
  [0.26, '#7E22CE'], // ~185 °C — ungu FLIR (Cooling Bed)
  [0.50, '#DC2626'], // ~480 °C — merah dalam
  [0.76, '#EA580C'], // ~860 °C — merah-oranye (Finishing Mill)
  [0.90, '#F59E0B'], // ~1.080 °C — oranye emas (Roughing / Descaler)
  [1.0, '#FDE047'], // 1.250 °C — kuning emas cerah tanpa silau putih (Furnace puncak)
];

export const IRONBOW_CSS_GRADIENT = `linear-gradient(90deg, ${IRONBOW_STOPS.map(
  ([p, h]) => `${h} ${(p * 100).toFixed(0)}%`,
).join(', ')})`;

const STOP_COLORS = IRONBOW_STOPS.map(([p, h]) => [p, new THREE.Color(h)]);

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, f) => a + (b - a) * f;

/** Posisi perseptual (0..1) suatu suhu pada skala FLIR 30–1.250 °C. */
export const tempToUnit = (T) => Math.pow(clamp01((T - T_MIN) / (T_MAX - T_MIN)), GAMMA);

/** Warna Ironbow untuk suhu T (°C). Hasil ditulis ke `out`. */
export function ironbowColor(T, out = new THREE.Color()) {
  const t = tempToUnit(T);
  for (let i = 0; i < STOP_COLORS.length - 1; i++) {
    const [p0, c0] = STOP_COLORS[i];
    const [p1, c1] = STOP_COLORS[i + 1];
    if (t <= p1) {
      return out.copy(c0).lerp(c1, clamp01((t - p0) / (p1 - p0)));
    }
  }
  return out.copy(STOP_COLORS[STOP_COLORS.length - 1][1]);
}

/**
 * Profil suhu permukaan berdasarkan posisi dunia (x, y, z) dan suhu furnace.
 * Membedakan zona panas utama dari cerobong flue gas, motor belakang, dan utilitas dingin.
 */
export function profileTemperature(x, y, z, suhuFurnace) {
  // Cerobong & recuperator furnace (gas buang ~420 °C)
  if (x >= -24 && x <= -13 && (y > 4.6 || z < -3.2)) return 420;
  // Utilitas belakang (cooling tower, tank farm, gardu listrik, pipa air)
  if (z < -6.0) return 35;
  // Motor penggerak rolling mill di sisi belakang Z = -5 (hangat operasional ~145 °C)
  if (x >= -7 && x <= 9 && z < -2.6) return 145;
  // Zona 01: Billet Yard
  if (x < -25) return 30;
  // Zona 02: Reheating Furnace
  if (x <= -13) return suhuFurnace;
  // Zona 03: High-Pressure Descaler (pipa air dingin di belakang, area semprot panas)
  if (x <= -7) return z < -2.4 ? 40 : suhuFurnace - 90;
  // Zona 04: 7-Stand Rolling Mill (R1–R3 merah-oranye ke F1–F4 merah dalam)
  if (x <= 9) return lerp(suhuFurnace - 200, suhuFurnace - 440, clamp01((x + 7) / 16));
  // Quench Box (transisi cepat dari merah ke magenta)
  if (x <= 10.6) return lerp(suhuFurnace - 440, 260, clamp01((x - 9) / 1.6));
  // Zona 05: Walking-Beam Cooling Bed (gradasi ungu-magenta dari masuk ke keluar)
  if (x <= 23) return lerp(240, 155, clamp01((x - 10.6) / 12.4));
  // Zona 06: Bundling & Gudang HRM
  return 45;
}
