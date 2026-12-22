import { useEffect, useState } from 'react';
import {
  DEFAULT_PARAMS,
  EQUIPMENT_SPECS,
  ROLLING_PASS_SCHEDULE,
  calculateEngineeringMetrics,
} from '../data/engineeringSpecs';

/**
 * simulationStore.js
 * ---------------------------------------------------------------------------
 * Controller simulasi terpusat (anti-lag) untuk Digital Twin HRM-STEEL.
 *
 * Prinsip arsitektur:
 * - State real-time 60fps (`simState`) disimpan dalam objek mutabel tunggal yang
 *   dibaca langsung oleh loop `useFrame` Three.js tanpa memicu re-render React.
 * - `delta` selalu di-clamp (`Math.min(delta, 0.05)`) agar posisi tidak melompat
 *   saat tab browser berpindah.
 * - Pembaruan telemetri UI (HUD, marker grafik suhu, highlight PFD) di-throttle
 *   sekitar 160 ms (~6,25 Hz) agar angka `tabular-nums` terbaca tenang.
 * ---------------------------------------------------------------------------
 */

export const SPEED_OPTIONS = [0.5, 1, 2];

/** Durasi 1 siklus penuh billet aktif (0.0 -> 1.0 sepanjang 6 zona) pada 1x & v_F4 = 12 m/s [BASELINE visual]. */
export const BASE_CYCLE_SECONDS = 24;

/** Interval throttle pembaruan UI telemetri (~4 kali/detik agar angka tenang & hemat main thread). */
const TELEMETRY_THROTTLE_MS = 250;

/** Rasio kecepatan relatif per stand dari ROLLING_PASS_SCHEDULE (engineeringSpecs.ts). */
export const STAND_SPEED_RATIOS = Object.fromEntries(
  ROLLING_PASS_SCHEDULE.filter((s) => s.id !== 'IN').map((s) => [s.id, s.kecepatanAt12Ms / 12]),
);

const EQ_POWER_MW = Object.fromEntries(
  EQUIPMENT_SPECS.map((eq) => [eq.kode, eq.dayaListrikKw / 1000]),
);

/** State mutabel frekuensi tinggi (dibaca langsung di useFrame tanpa re-render React). */
export const simState = {
  isPlaying: true,
  speedMultiplier: 1,
  simTime: 0,
  billetProgress: 0, // 0.0 -> 1.0 sepanjang 6 zona
  descalerActive: 0, // 0..1 amplop aktivitas semprotan saat billet melintas Descaler
  cropShearActive: 0, // 0..1 pulsa aktivitas saat billet melintas Crop Shear
  resetVersion: 0,
  r3fDriverMounted: false,
};

let lastTelemetryEmitMs = 0;
const controlListeners = new Set();
const telemetryListeners = new Set();
const driverListeners = new Set();

function notifyControlListeners() {
  for (const fn of controlListeners) fn();
}

function notifyDriverListeners() {
  for (const fn of driverListeners) fn();
}

export function setR3FDriverMounted(mounted) {
  const val = Boolean(mounted);
  if (simState.r3fDriverMounted === val) return;
  simState.r3fDriverMounted = val;
  notifyDriverListeners();
}

function notifyTelemetryListeners(force = false) {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!force && now - lastTelemetryEmitMs < TELEMETRY_THROTTLE_MS) return;
  lastTelemetryEmitMs = now;
  for (const fn of telemetryListeners) fn();
}

/**
 * Memajukan jam simulasi terpusat dan progres billet aktif.
 * Dipanggil dari `<SimulationDriver />` di dalam R3F `useFrame`, atau fallback RAF
 * saat pengguna sedang membuka tab non-3D (PFD / Neraca).
 */
export function stepSimulation(deltaRaw, kecepatanRolling = 12) {
  const dt = Math.min(Math.max(deltaRaw || 0, 0), 0.05);
  if (!simState.isPlaying || dt <= 0) return 0;

  const scaledDt = dt * simState.speedMultiplier;
  simState.simTime += scaledDt;

  // Laju progres billet disinkronkan secara halus terhadap setpoint kecepatanRolling (baseline 12 m/s)
  const rollingFactor = Math.max(0.5, Math.min(1.5, kecepatanRolling / 12));
  const progressStep = (scaledDt / BASE_CYCLE_SECONDS) * (0.65 + 0.35 * rollingFactor);
  simState.billetProgress = (simState.billetProgress + progressStep) % 1;

  notifyTelemetryListeners(false);
  return scaledDt;
}

export function setSimulationPlaying(nextPlaying) {
  const val = Boolean(nextPlaying);
  if (simState.isPlaying === val) return;
  simState.isPlaying = val;
  notifyControlListeners();
  notifyTelemetryListeners(true);
}

export function toggleSimulationPlaying() {
  setSimulationPlaying(!simState.isPlaying);
}

export function setSimulationSpeed(mult) {
  const valid = SPEED_OPTIONS.includes(mult) ? mult : 1;
  if (simState.speedMultiplier === valid) return;
  simState.speedMultiplier = valid;
  notifyControlListeners();
  notifyTelemetryListeners(true);
}

export function resetSimulationState({ keepPlaying = true } = {}) {
  simState.simTime = 0;
  simState.billetProgress = 0;
  simState.descalerActive = 0;
  simState.cropShearActive = 0;
  simState.speedMultiplier = 1;
  simState.isPlaying = keepPlaying;
  simState.resetVersion += 1;
  notifyControlListeners();
  notifyTelemetryListeners(true);
}

function lerp(a, b, t) {
  const u = Math.max(0, Math.min(1, t));
  return a + (b - a) * u;
}

/**
 * Memetakan `billetProgress` (0.0 -> 1.0) menjadi telemetri proses real-time
 * berdasarkan rumus & katalog asli di `engineeringSpecs.ts`.
 */
export function sampleActiveBilletTelemetry(
  progress = simState.billetProgress,
  params = DEFAULT_PARAMS,
  metrics = calculateEngineeringMetrics(params),
) {
  const p = Math.max(0, Math.min(1, progress));
  const stageFloat = p * 6; // 0=Yard, 1=Furnace, 2=Descaler, 3=Roughing, 4=Finishing, 5=Cooling, 6=Warehouse

  // Suhu billet & koordinat kurva (chartX 0..6) sinkron secara fisik terhadap 7 titik profilSuhu:
  // 0=Yard (30 °C) -> 1=Furnace keluar (Tf) -> 2=Descaler (Tf-60) -> 3=Roughing (Tf-150) ->
  // 4=Finishing (Tf-280) -> 5=Cooling Bed (180 °C) -> 6=Bundling/Gudang (45 °C).
  const Tf = params.suhuFurnace;
  let tempC = 30;
  let chartX = 0;
  let stageSubLabel = '';
  if (stageFloat < 0.55) {
    tempC = 30;
    chartX = 0;
  } else if (stageFloat < 1.55) {
    const u = (stageFloat - 0.55) / 1.0;
    chartX = lerp(0, 1, u);
    tempC = Math.round(lerp(30, Tf, u));
    stageSubLabel = tempC < 750 ? 'Preheating' : tempC < 1150 ? 'Heating' : 'Soaking';
  } else if (stageFloat < 2.45) {
    const u = (stageFloat - 1.55) / 0.9;
    chartX = lerp(1, 2, u);
    tempC = Math.round(lerp(Tf, Tf - 60, u));
  } else if (stageFloat < 3.55) {
    const u = (stageFloat - 2.45) / 1.1;
    chartX = lerp(2, 3, u);
    tempC = Math.round(lerp(Tf - 60, Tf - 150, u));
  } else if (stageFloat < 4.55) {
    const u = (stageFloat - 3.55) / 1.0;
    chartX = lerp(3, 4, u);
    tempC = Math.round(lerp(Tf - 150, Tf - 280, u));
  } else if (stageFloat < 5.5) {
    const u = (stageFloat - 4.55) / 0.95;
    chartX = lerp(4, 5, u);
    tempC = Math.round(lerp(Tf - 280, 180, u));
  } else {
    const u = (stageFloat - 5.5) / 0.5;
    chartX = lerp(5, 6, u);
    tempC = Math.round(lerp(180, 45, u));
  }

  const speedScale = params.kecepatanRolling / 12;
  const rollingTotalMw = metrics.listrik.pRollingKw / 1000;
  const roughingMw = rollingTotalMw * (1.56 / 3.6);
  const finishingMw = rollingTotalMw * (2.04 / 3.6);

  let zoneKode = 'Z1';
  let zoneName = 'Billet Yard';
  let stationIndex = 0;
  let pfdUnitId = 'CR-101';
  let activePassId = 'IN';
  let lineSpeedMs = ROLLING_PASS_SCHEDULE[0].kecepatanAt12Ms * speedScale;
  let activePowerMw = EQ_POWER_MW['CR-101'] ?? 0.18;
  let worldX = -32.7;

  if (stageFloat < 0.55) {
    // 01 Billet Yard & Charging Table
    const u = stageFloat / 0.55;
    zoneKode = 'Z1';
    zoneName = 'Billet Yard';
    stationIndex = 0;
    pfdUnitId = 'CR-101';
    activePassId = 'IN';
    lineSpeedMs = 0.11 * speedScale;
    activePowerMw = EQ_POWER_MW['CR-101'] ?? 0.18;
    worldX = lerp(-32.7, -23.5, u);
  } else if (stageFloat < 1.55) {
    // 02 Reheating Furnace
    const u = (stageFloat - 0.55) / 1.0;
    zoneKode = 'Z2';
    zoneName = 'Furnace';
    stationIndex = 1;
    pfdUnitId = 'RF-102';
    activePassId = 'IN';
    lineSpeedMs = 0.11 * speedScale;
    activePowerMw = (EQ_POWER_MW['RF-102'] ?? 0.12) + (EQ_POWER_MW['RC-103'] ?? 0.055);
    worldX = lerp(-23.5, -14.5, u);
  } else if (stageFloat < 2.45) {
    // 03 HP Descaler
    const u = (stageFloat - 1.55) / 0.9;
    zoneKode = 'Z3';
    zoneName = 'Descaler';
    stationIndex = 2;
    pfdUnitId = 'DS-201';
    activePassId = 'IN';
    lineSpeedMs = lerp(0.11, 0.19, u) * speedScale;
    activePowerMw = EQ_POWER_MW['WP-401'] ?? 0.49;
    worldX = lerp(-14.5, -8.0, u);
  } else if (stageFloat < 3.55) {
    // 04 Rolling Mill — Roughing (R1-R3) & Crop Shear
    const u = (stageFloat - 2.45) / 1.1;
    zoneKode = 'Z4';
    zoneName = 'Roughing Mill';
    stationIndex = 3;
    pfdUnitId = 'RM-202';
    if (u < 0.34) {
      activePassId = 'R1';
      lineSpeedMs = 0.19 * speedScale;
    } else if (u < 0.68) {
      activePassId = 'R2';
      lineSpeedMs = 0.36 * speedScale;
    } else {
      activePassId = 'R3';
      lineSpeedMs = 0.72 * speedScale;
    }
    activePowerMw = roughingMw;
    worldX = lerp(-6.0, 1.0, u);
  } else if (stageFloat < 4.55) {
    // 04 Rolling Mill — Finishing (F1-F4)
    const u = (stageFloat - 3.55) / 1.0;
    zoneKode = 'Z4';
    zoneName = 'Finishing Mill';
    stationIndex = 3;
    pfdUnitId = 'FM-203';
    if (u < 0.25) {
      activePassId = 'F1';
      lineSpeedMs = 1.74 * speedScale;
    } else if (u < 0.5) {
      activePassId = 'F2';
      lineSpeedMs = 3.41 * speedScale;
    } else if (u < 0.75) {
      activePassId = 'F3';
      lineSpeedMs = 6.35 * speedScale;
    } else {
      activePassId = 'F4';
      lineSpeedMs = 12.0 * speedScale;
    }
    activePowerMw = finishingMw;
    worldX = lerp(1.0, 8.4, u);
  } else if (stageFloat < 5.5) {
    // 05 Cooling Bed & Cold Shear
    const u = (stageFloat - 4.55) / 0.95;
    zoneKode = 'Z5';
    zoneName = 'Cooling Bed';
    stationIndex = 4;
    pfdUnitId = 'CB-301';
    activePassId = null;
    lineSpeedMs = lerp(1.2, 0.35, u) * speedScale; // perlambatan pasca-quench ke meja walking-beam [BASELINE visual]
    activePowerMw =
      (EQ_POWER_MW['CB-301'] ?? 0.11) +
      (EQ_POWER_MW['SH-302'] ?? 0.075) +
      (EQ_POWER_MW['CT-402'] ?? 0.16);
    worldX = lerp(8.4, 22.8, u);
  } else {
    // 06 Bundling & Gudang HRM
    const u = (stageFloat - 5.5) / 0.5;
    zoneKode = 'Z6';
    zoneName = 'Gudang HRM';
    stationIndex = 5;
    pfdUnitId = 'BD-303';
    activePassId = null;
    lineSpeedMs = 0.22 * speedScale; // konveyor bundling & transfer crane [BASELINE visual]
    activePowerMw = (EQ_POWER_MW['BD-303'] ?? 0.045) + (EQ_POWER_MW['CR-304'] ?? 0.135);
    worldX = lerp(22.8, 32.5, u);
  }

  return {
    simTime: simState.simTime,
    billetProgress: p,
    stageFloat,
    chartX,
    stageSubLabel,
    tempC,
    lineSpeedMs,
    activePowerMw,
    totalPowerMw: metrics.listrik.pElecMw,
    zoneKode,
    zoneName,
    stationIndex,
    pfdUnitId,
    activePassId,
    worldX,
  };
}

/**
 * Hook kontrol simulasi (hanya re-render saat Play/Pause, speedMultiplier, atau Reset berubah).
 */
export function useSimulationControls() {
  const [ctrl, setCtrl] = useState(() => ({
    isPlaying: simState.isPlaying,
    speedMultiplier: simState.speedMultiplier,
    resetVersion: simState.resetVersion,
  }));

  useEffect(() => {
    const sync = () => {
      setCtrl((prev) => {
        if (
          prev.isPlaying === simState.isPlaying &&
          prev.speedMultiplier === simState.speedMultiplier &&
          prev.resetVersion === simState.resetVersion
        ) {
          return prev;
        }
        return {
          isPlaying: simState.isPlaying,
          speedMultiplier: simState.speedMultiplier,
          resetVersion: simState.resetVersion,
        };
      });
    };
    controlListeners.add(sync);
    return () => {
      controlListeners.delete(sync);
    };
  }, []);

  return {
    ...ctrl,
    setPlaying: setSimulationPlaying,
    togglePlaying: toggleSimulationPlaying,
    setSpeedMultiplier: setSimulationSpeed,
    resetSimulation: resetSimulationState,
  };
}

/**
 * Hook telemetri billet aktif ter-throttle (~160 ms) untuk HUD, grafik suhu, dan PFD.
 */
export function useSimulationTelemetry(params, metrics) {
  const [snapshot, setSnapshot] = useState(() =>
    sampleActiveBilletTelemetry(simState.billetProgress, params, metrics),
  );

  useEffect(() => {
    const update = () => {
      setSnapshot(sampleActiveBilletTelemetry(simState.billetProgress, params, metrics));
    };
    update();
    telemetryListeners.add(update);
    return () => {
      telemetryListeners.delete(update);
    };
  }, [params, metrics]);

  return snapshot;
}

/**
 * Hook fallback RAF di root `App` agar simulasi tetap berjalan mulus saat pengguna
 * berpindah ke tab non-3D (PFD / Neraca) sementara `<PlantScene>` sedang unmount.
 * Menghentikan requestAnimationFrame sepenuhnya ketika R3F aktif atau simulasi dijeda
 * agar tidak ada 2 loop RAF berjalan bersamaan di 60fps.
 */
export function useFallbackSimulationTicker(kecepatanRolling) {
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const stop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = (now) => {
      rafId = 0;
      if (simState.r3fDriverMounted || !simState.isPlaying) return;
      const dt = lastTs > 0 ? (now - lastTs) / 1000 : 0;
      lastTs = now;
      if (dt > 0) stepSimulation(dt, kecepatanRolling);
      rafId = requestAnimationFrame(loop);
    };

    const sync = () => {
      if (!simState.r3fDriverMounted && simState.isPlaying) {
        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      } else {
        stop();
      }
    };

    controlListeners.add(sync);
    driverListeners.add(sync);
    sync();

    return () => {
      controlListeners.delete(sync);
      driverListeners.delete(sync);
      stop();
    };
  }, [kecepatanRolling]);
}
