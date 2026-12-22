import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { C, LINE_Y, PLINTH_Y, piecewise } from './shared/layout';
import { UNIT_BOX_GEO, UNIT_PLANE_GEO, getUnitCylinderGeometry } from './shared/primitives';
import { createHotBilletMaterial, createSelectiveGlowMaterial } from './shared/hotBilletShader';
import { getCastIronTextures } from './shared/proceduralTextures';
import { STAND_SPEED_RATIOS, simState } from '../../simulation/simulationStore';

/**
 * Aliran baja kontinu di jalur produksi utama (Z = 0):
 * 1. Billet Yard -> Charging Furnace (X = -33.2..-23.5): billet dingin diskrit bertekstur baja oksida gelap.
 * 2. Furnace Exit -> Descaler -> R1–R3 -> CS -> F1–F4 -> Quench -> Cooling Bed (X = -14.5..+10.8):
 *    - Custom GLSL ShaderMaterial menampilkan kerak oksida gelap tipis (mill scale) di tepi & sudut
 *      dan pendar inti oranye-kuning pijar yang meluruh realistis sepanjang kurva 1.200 °C -> 45 °C.
 *    - Halo core selektif (AdditiveBlending) ringan di atas zona terpanas tanpa memengaruhi latar #F4F5F7.
 *    - Nol alokasi objek (Object3D / Matrix4 / Color) di dalam loop useFrame.
 */

const COLD_START = -32.7;
const COLD_END = -23.5;
const HOT_START = -14.5;
const HOT_END = 10.8;
const BASE_SEC = 0.30;

const COLD_COLOR = new THREE.Color(C.billet);

// Kurva reduksi visual penampang mengikuti R1 (-5), R2 (-3), R3 (-1), F1 (+2), F2 (+3.6), F3 (+5.2), F4 (+6.8)
const SECTION_PTS = [
  [-14.5, 1.0],
  [-5.4, 1.0],
  [-4.6, 0.84], // keluar R1
  [-3.4, 0.84],
  [-2.6, 0.70], // keluar R2
  [-1.4, 0.70],
  [-0.6, 0.56], // keluar R3
  [1.7, 0.56],
  [2.3, 0.44], // keluar F1
  [3.3, 0.44],
  [3.9, 0.36], // keluar F2
  [4.9, 0.36],
  [5.5, 0.30], // keluar F3
  [6.5, 0.30],
  [7.1, 0.25], // keluar F4 (batang Ø16 mm)
  [10.8, 0.25],
];

// Kurva akselerasi visual diturunkan dari rasio kecepatan ROLLING_PASS_SCHEDULE (kontinuitas A·v)
const SPEED_PTS = [
  [-14.5, 0.55],
  [-10.0, 0.62],
  [-5.0, 0.55 + Math.pow(STAND_SPEED_RATIOS.R1 ?? 0.016, 0.42) * 2.2],
  [-3.0, 0.55 + Math.pow(STAND_SPEED_RATIOS.R2 ?? 0.03, 0.42) * 2.2],
  [-1.0, 0.55 + Math.pow(STAND_SPEED_RATIOS.R3 ?? 0.06, 0.42) * 2.2],
  [2.0, 0.55 + Math.pow(STAND_SPEED_RATIOS.F1 ?? 0.145, 0.42) * 2.2],
  [3.6, 0.55 + Math.pow(STAND_SPEED_RATIOS.F2 ?? 0.284, 0.42) * 2.2],
  [5.2, 0.55 + Math.pow(STAND_SPEED_RATIOS.F3 ?? 0.529, 0.42) * 2.2],
  [6.8, 0.55 + Math.pow(STAND_SPEED_RATIOS.F4 ?? 1.0, 0.42) * 2.2],
  [10.8, 2.85],
];

// Fraksi kerak oksida (primary mill scale tinggi sebelum Descaler, bersih pasca-Descaler, terbentuk tipis di finishing)
const SCALE_PTS = [
  [-14.5, 0.42],
  [-10.4, 0.40],
  [-9.2, 0.10],
  [-1.0, 0.14],
  [6.8, 0.20],
  [10.8, 0.28],
];

// Titik-titik pemecahan segmen kontinu agar perubahan ukuran tepat di setiap stand rolling mill
const STRAND_BREAKS = [
  -14.5, -11.5, -8.5, -5.5, -4.5, -3.5, -2.5, -1.5, -0.5, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6, 6.4, 7.2, 8.8, 10.8,
];

function initColdPositions(count) {
  return Array.from({ length: count }, (_, i) => COLD_START + (i * (COLD_END - COLD_START)) / count);
}

function initPulsePositions(count) {
  return Array.from({ length: count }, (_, i) => HOT_START + (i * (HOT_END - HOT_START)) / count);
}

function MovingBillets({ kecepatan = 12, suhu = 1200, kapasitas = 40, paused = false }) {
  const coldCount = Math.max(2, Math.min(4, Math.round(2 + (kapasitas - 20) / 20)));
  const pulseCount = 6;

  const coldRefs = useRef([]);
  const coldXs = useRef([]);
  const pulseRefs = useRef([]);
  const pulseXs = useRef([]);
  const flowPhaseRef = useRef(0);
  const lastResetRef = useRef(simState.resetVersion);
  const lastSimTimeRef = useRef(-1);
  const lastSuhuRef = useRef(-1);

  const stateRef = useRef({ kecepatan, suhu, paused });
  stateRef.current = { kecepatan, suhu, paused };

  const coldTex = useMemo(() => getCastIronTextures(3, 1), []);
  const unitCyl12 = useMemo(() => getUnitCylinderGeometry(12), []);

  const profileRef = useRef([
    [-14.5, suhu],
    [-10.0, suhu - 60],
    [-5.0, suhu - 90],
    [-3.0, suhu - 120],
    [-1.0, suhu - 150],
    [2.0, suhu - 195],
    [3.6, suhu - 225],
    [5.2, suhu - 255],
    [6.8, suhu - 280],
    [8.4, suhu - 310],
    [9.6, 620],
    [10.8, 540],
  ]);

  // Precompute geometri & custom GLSL ShaderMaterial untuk 18 segmen batang pijar menerus
  const strandSegments = useMemo(() => {
    const segs = [];
    for (let i = 0; i < STRAND_BREAKS.length - 1; i++) {
      const x0 = STRAND_BREAKS[i];
      const x1 = STRAND_BREAKS[i + 1];
      const xm = (x0 + x1) / 2;
      const len = x1 - x0 + 0.02; // overlap mikro 2 cm agar bebas celah sambungan
      const s = piecewise(xm, SECTION_PTS);
      const sec = BASE_SEC * s;
      const isRound = xm >= 2.2;
      const scaleAmount = piecewise(xm, SCALE_PTS);
      const material = createHotBilletMaterial({
        temp: 1100,
        scaleAmount,
        glowBoost: 1.0,
        isRound,
      });
      segs.push({ x0, x1, xm, len, sec, y: LINE_Y, isRound, scaleAmount, material });
    }
    return segs;
  }, []);

  // Precompute 6 material GLSL untuk pulsa aliran panas (nol alokasi di useFrame)
  const pulseMaterials = useMemo(
    () =>
      Array.from({ length: pulseCount }, () =>
        createHotBilletMaterial({
          temp: 1200,
          scaleAmount: 0.14,
          glowBoost: 1.08,
          isRound: false,
        }),
      ),
    [pulseCount],
  );

  // Halo pijar selektif ringan + pantulan cahaya hangat pada lantai beton gelap (tanpa post-processing berat)
  const haloMaterials = useMemo(
    () => ({
      furnaceExit: createSelectiveGlowMaterial({ color: '#FF6A1A', intensity: 0.30 }),
      roughing: createSelectiveGlowMaterial({ color: '#FF6016', intensity: 0.26 }),
      finishing: createSelectiveGlowMaterial({ color: '#FF5A1F', intensity: 0.20 }),
      floorBounce: createSelectiveGlowMaterial({ color: '#FF5A1F', intensity: 0.32 }),
    }),
    [],
  );

  // Bersihkan semua ShaderMaterial saat unmount
  useEffect(
    () => () => {
      strandSegments.forEach((seg) => seg.material.dispose());
      pulseMaterials.forEach((m) => m.dispose());
      Object.values(haloMaterials).forEach((m) => m.dispose());
    },
    [strandSegments, pulseMaterials, haloMaterials],
  );

  if (coldXs.current.length !== coldCount) {
    coldXs.current = initColdPositions(coldCount);
    coldRefs.current.length = coldCount;
  }
  if (pulseXs.current.length !== pulseCount) {
    pulseXs.current = initPulsePositions(pulseCount);
  }

  useFrame((_, dtRaw) => {
    const isReset = lastResetRef.current !== simState.resetVersion;
    if (isReset) {
      lastResetRef.current = simState.resetVersion;
      flowPhaseRef.current = 0;
      coldXs.current = initColdPositions(coldCount);
      pulseXs.current = initPulsePositions(pulseCount);
    }

    const isPaused = stateRef.current.paused || !simState.isPlaying;
    const { kecepatan: v, suhu: Tf } = stateRef.current;

    // Early-exit saat simulasi dijeda dan tidak ada perubahan suhu / reset (nol beban GPU saat pause)
    if (isPaused && !isReset && lastSimTimeRef.current === simState.simTime && lastSuhuRef.current === Tf) {
      return;
    }
    lastSimTimeRef.current = simState.simTime;
    lastSuhuRef.current = Tf;

    const dt = isPaused || isReset ? 0 : Math.min(dtRaw, 0.05) * simState.speedMultiplier;

    flowPhaseRef.current += dt * (1.2 + v * 0.14);

    const prof = profileRef.current;
    prof[0][1] = Tf;
    prof[1][1] = Tf - 60;
    prof[2][1] = Tf - 90;
    prof[3][1] = Tf - 120;
    prof[4][1] = Tf - 150;
    prof[5][1] = Tf - 195;
    prof[6][1] = Tf - 225;
    prof[7][1] = Tf - 255;
    prof[8][1] = Tf - 280;
    prof[9][1] = Tf - 310;
    prof[10][1] = 620 + (Tf - 1200) * 0.25;
    prof[11][1] = 540 + (Tf - 1200) * 0.2;

    const glowBoost = 0.94 + ((Tf - 1100) / 150) * 0.26;
    const tSim = simState.simTime;

    // 1. Update uniform GLSL 18 segmen batang pijar menerus (nol alokasi objek)
    for (let i = 0; i < strandSegments.length; i++) {
      const seg = strandSegments[i];
      const u = seg.material.uniforms;
      const T = piecewise(seg.xm, prof);
      const shimmer = 0.97 + 0.03 * Math.sin(tSim * (1.1 + v * 0.1) - seg.xm * 0.5);
      u.uTemp.value = T;
      u.uFlowOffset.value = flowPhaseRef.current * (0.7 + piecewise(seg.xm, SPEED_PTS) * 0.45);
      u.uGlowBoost.value = glowBoost * shimmer;
    }

    // Update intensitas halo selektif & pantulan hangat lantai (diselaraskan dengan Selective Bloom agar tidak klip putih)
    const haloBreath = 0.94 + 0.06 * Math.sin(tSim * 1.4);
    haloMaterials.furnaceExit.uniforms.uIntensity.value = 0.22 * glowBoost * haloBreath;
    haloMaterials.roughing.uniforms.uIntensity.value = 0.21 * glowBoost * haloBreath;
    haloMaterials.finishing.uniforms.uIntensity.value = 0.17 * glowBoost * haloBreath;
    haloMaterials.floorBounce.uniforms.uIntensity.value = 0.28 * glowBoost * haloBreath;

    // 2. Update billet dingin bergerak masuk furnace (Billet Yard -> Furnace)
    for (let i = 0; i < coldCount; i++) {
      let x = coldXs.current[i] + v * 0.095 * dt;
      if (x > COLD_END) x = COLD_START;
      coldXs.current[i] = x;
      const m = coldRefs.current[i];
      if (m) m.position.set(x, LINE_Y, 0);
    }

    // 3. Update pulsa aliran panas (mengikuti kontinuitas A·v) & amplop aktivitas Descaler/Crop Shear
    let maxDescalerProximity = 0;
    let maxShearProximity = 0;

    for (let i = 0; i < pulseCount; i++) {
      const curX = pulseXs.current[i];
      let nextX = curX + v * 0.24 * piecewise(curX, SPEED_PTS) * dt;
      if (nextX > HOT_END) nextX = HOT_START;
      pulseXs.current[i] = nextX;

      const dDesc = Math.abs(nextX - -10.0);
      if (dDesc < 2.2) {
        const prox = 1 - dDesc / 2.2;
        if (prox > maxDescalerProximity) maxDescalerProximity = prox;
      }
      const dShear = Math.abs(nextX - 0.5);
      if (dShear < 1.2) {
        const prox = 1 - dShear / 1.2;
        if (prox > maxShearProximity) maxShearProximity = prox;
      }

      const pm = pulseRefs.current[i];
      if (!pm) continue;
      const s = piecewise(nextX, SECTION_PTS);
      const lenScale = Math.min(1 / (s * s), 3.6);
      pm.position.set(nextX, LINE_Y, 0);
      pm.scale.set(0.9 * lenScale, BASE_SEC * s * 1.05, BASE_SEC * s * 1.05);

      const T = piecewise(nextX, prof);
      const u = pulseMaterials[i].uniforms;
      u.uTemp.value = T + 14;
      u.uFlowOffset.value = flowPhaseRef.current;
      u.uScaleAmount.value = piecewise(nextX, SCALE_PTS) * 0.85;
      u.uGlowBoost.value = glowBoost * 1.04;
    }

    simState.descalerActive = maxDescalerProximity;
    simState.cropShearActive = maxShearProximity;
  });

  return (
    <group userData={{ noBatch: true }}>
      {/* Billet dingin masuk furnace (bertekstur oksida baja mill-finish, shared UNIT_BOX_GEO) */}
      {Array.from({ length: coldCount }, (_, i) => (
        <mesh
          key={`cold-${i}`}
          ref={(el) => (coldRefs.current[i] = el)}
          geometry={UNIT_BOX_GEO}
          position={[coldXs.current[i], LINE_Y, 0]}
          scale={[2.3, BASE_SEC, BASE_SEC]}
          userData={{ thermalDynamic: true }}
          castShadow={false}
        >
          <meshStandardMaterial
            color={COLD_COLOR}
            metalness={0.58}
            roughness={0.54}
            envMapIntensity={1.22}
            map={coldTex.map}
            roughnessMap={coldTex.roughnessMap}
            bumpMap={coldTex.bumpMap}
            bumpScale={0.01}
          />
        </mesh>
      ))}

      {/* Billet / strip pijar MENERUS dengan Custom GLSL Shader (shared geometry, zero per-segment buffer) */}
      {strandSegments.map((seg, i) => (
        <mesh
          key={`strand-${i}`}
          geometry={seg.isRound ? unitCyl12 : UNIT_BOX_GEO}
          position={[seg.xm, seg.y, 0]}
          rotation={seg.isRound ? [0, 0, Math.PI / 2] : [0, 0, 0]}
          scale={seg.isRound ? [seg.sec * 0.56, seg.len, seg.sec * 0.56] : [seg.len, seg.sec, seg.sec]}
          material={seg.material}
          castShadow={false}
        />
      ))}

      {/* Pulsa pijar hidup yang bergerak & berakselerasi mengikuti kecepatan rolling (shared UNIT_BOX_GEO) */}
      {Array.from({ length: pulseCount }, (_, i) => (
        <mesh
          key={`pulse-${i}`}
          ref={(el) => (pulseRefs.current[i] = el)}
          geometry={UNIT_BOX_GEO}
          position={[pulseXs.current[i], LINE_Y, 0]}
          scale={[0.9, BASE_SEC, BASE_SEC]}
          material={pulseMaterials[i]}
          userData={{ thermalDynamic: true }}
          castShadow={false}
        />
      ))}

      {/* Selective Additive Glow Halo (shared UNIT_PLANE_GEO, tanpa bloom ke latar putih) */}
      <group userData={{ hideInThermal: true }}>
        {/* Halo keluar Furnace -> masuk Descaler (1.200 °C) */}
        <mesh geometry={UNIT_PLANE_GEO} position={[-13.0, LINE_Y + 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[3.6, 1.45, 1]} material={haloMaterials.furnaceExit} renderOrder={8} />
        <mesh geometry={UNIT_PLANE_GEO} position={[-13.0, LINE_Y + 0.06, 0.24]} scale={[3.4, 0.95, 1]} material={haloMaterials.furnaceExit} renderOrder={8} />
        {/* Halo area Roughing Mill R1–R3 (1.140 -> 1.050 °C) */}
        <mesh geometry={UNIT_PLANE_GEO} position={[-3.2, LINE_Y + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[9.2, 1.15, 1]} material={haloMaterials.roughing} renderOrder={8} />
        {/* Halo area Finishing Mill F1–F4 (1.005 -> 920 °C) */}
        <mesh geometry={UNIT_PLANE_GEO} position={[4.8, LINE_Y + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[7.4, 0.85, 1]} material={haloMaterials.finishing} renderOrder={8} />
        {/* Pantulan cahaya hangat halus di lantai/dek gelap bawah mulut 02 Furnace & lorong 04 Rolling Mill */}
        <mesh geometry={UNIT_PLANE_GEO} position={[-13.4, PLINTH_Y + 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[5.0, 3.4, 1]} material={haloMaterials.floorBounce} renderOrder={7} />
        <mesh geometry={UNIT_PLANE_GEO} position={[-2.4, PLINTH_Y + 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[9.6, 2.8, 1]} material={haloMaterials.floorBounce} renderOrder={7} />
        <mesh geometry={UNIT_PLANE_GEO} position={[4.4, PLINTH_Y + 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[7.2, 2.3, 1]} material={haloMaterials.floorBounce} renderOrder={7} />
      </group>
    </group>
  );
}

export default memo(MovingBillets);
