import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BeveledSlab,
  Box,
  CurvedDuct,
  Cyl,
  Instanced,
  NO_CLIP,
  Pipe,
  furnaceGlow,
  heatColor,
} from './shared/primitives';
import OptionalGLTF from './OptionalGLTF';
import { BASE_SLAB_Y, C, LINE_Y, PLINTH_Y } from './shared/layout';
import {
  getCastIronTextures,
  getFurnaceCladdingTextures,
  getHotMillScaleTextures,
  getIndustrialPaintTextures,
  getRefractoryBrickTextures,
} from './shared/proceduralTextures';
import { createSelectiveGlowMaterial } from './shared/hotBilletShader';
import { simState } from '../../simulation/simulationStore';

/**
 * Zona 2 — Walking-Beam Reheating Furnace RF-102 & Recuperator/Stack RC-103
 * Koordinat tetap: X ∈ [-24.0, -14.0] (badan -23.5..-14.5), Z ∈ [-8.65, +3.75], top stack 13.72 m.
 * - Fondasi plinth beton ber-bevel di atas PLINTH_Y = 0.22 + pelat dasar baja & baut angkur.
 * - Dinding cladding ber-rib penguat vertikal (InstancedMesh), buckstay I-column, jendela pijar.
 * - Exhaust duct melengkung (CurvedDuct) dengan collar flange ber-baut ke recuperator & cerobong bertingkat.
 * - Catwalk inspeksi, safety handrail (tiang instanced), dan tangga miring di sisi timur.
 * - Mode Cutaway: lokal THREE.Plane memotong dinding depan (Z = +1.85) memperlihatkan
 *   lapisan refraktori, burner menyala, walking-beam skids, dan deretan billet memanas 30 → 1200 °C.
 */

const X0 = -23.5;
const X1 = -14.5;
const CX = (X0 + X1) / 2; // -19.0
const LEN = X1 - X0; // 9.0
const D = 6.0;
const HALF_D = D / 2; // 3.0

const PEDESTAL_H = 0.22;
const BASE_Y = PLINTH_Y + PEDESTAL_H; // 0.44
const SHELL_Y0 = BASE_Y + 0.04; // 0.48 (di atas pelat baja baseplate)
const LOWER_H = 2.2;
const UPPER_H = 1.4;
const ROOF_Y = SHELL_Y0 + LOWER_H + UPPER_H; // 4.08, cornice top = 4.26 <= 4.28

const CATWALK_Y = SHELL_Y0 + LOWER_H; // 2.68
const CATWALK_Z = HALF_D + 0.38; // 3.38 (tepi luar 3.71 <= 3.75)
const FURNACE_CUT_PLANES = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 1.85)];

function FurnaceCutawayInterior({ glow, suhu }) {
  const burnerFlameRefs = useRef([]);
  const burnerMatRefs = useRef([]);
  const hearthBeamRef = useRef();
  const glowRef = useRef(glow);
  glowRef.current = glow;
  const lastSampleRef = useRef({ t: -1, g: -1 });
  const refractoryTex = useMemo(() => getRefractoryBrickTextures(5, 2), []);
  const baffleBrickTex = useMemo(() => getRefractoryBrickTextures(2, 2), []);
  const cutBrickTex = useMemo(() => getRefractoryBrickTextures(1, 3), []);
  const millScaleTex = useMemo(() => getHotMillScaleTextures(2, 1), []);

  const { skids, hearthBillets, burners } = useMemo(() => {
    const skidItems = [];
    for (const z of [-1.75, -0.65, 0.65, 1.75]) {
      skidItems.push({ position: [CX, SHELL_Y0 + 0.28, z] });
    }

    // 13 billet berjejer di atas walking beam (Preheating -> Heating -> Soaking)
    const billetList = [];
    const nBillets = 13;
    const tmp = new THREE.Color();
    const cold = new THREE.Color(C.billet);
    for (let i = 0; i < nBillets; i++) {
      const f = i / (nBillets - 1); // 0 = dingin (kiri), 1 = pijar penuh (kanan)
      const x = X0 + 0.65 + f * (LEN - 1.3);
      const T = 30 + Math.pow(f, 0.85) * (suhu - 30);
      const h = heatColor(T, tmp);
      const col = h.intensity > 0 ? h.color.clone() : cold.clone();
      billetList.push({
        x,
        color: `#${col.getHexString()}`,
        emissive: h.intensity > 0 ? '#FF6A1A' : '#000000',
        emissiveIntensity: h.intensity > 0 ? Math.max(0.55, h.intensity * 1.05) : 0,
        hot: h.intensity > 0,
      });
    }

    const burnerXs = Array.from({ length: 7 }, (_, i) => X0 + 1.0 + i * 1.16);
    return { skids: skidItems, hearthBillets: billetList, burners: burnerXs };
  }, [suhu]);

  // Fluktuasi termal burner & pendar dalam sangat halus (early-exit bila simTime & glow tidak berubah)
  useFrame(() => {
    const t = simState.simTime;
    const baseGlow = glowRef.current;
    if (lastSampleRef.current.t === t && lastSampleRef.current.g === baseGlow) return;
    lastSampleRef.current.t = t;
    lastSampleRef.current.g = baseGlow;
    const breath = 1 + 0.055 * Math.sin(t * 1.35) + 0.025 * Math.sin(t * 2.45 + 0.7);

    if (hearthBeamRef.current) {
      hearthBeamRef.current.position.y = Math.max(0, Math.sin(t * 0.9)) * 0.018;
    }

    for (let i = 0; i < 7; i++) {
      const zoneMult = i < 2 ? 0.55 : i < 5 ? 0.85 : 1.1;
      const localPulse = breath * (0.98 + 0.04 * Math.sin(t * 1.85 + i * 0.9));
      const mat = burnerMatRefs.current[i];
      if (mat) {
        mat.emissiveIntensity = baseGlow * zoneMult * localPulse * 1.15;
      }
      const mesh = burnerFlameRefs.current[i];
      if (mesh) {
        mesh.scale.set(1, 1 + 0.045 * Math.sin(t * 2.1 + i * 0.85), 1);
      }
    }
  });

  return (
    <group>
      {/* Lapisan bata tahan api refraktori lantai (hearth) & dinding belakang */}
      <Box
        size={[LEN - 0.36, 0.2, D - 1.35]}
        position={[CX, SHELL_Y0 + 0.1, -0.58]}
        color="#B88E72"
        metalness={0.04}
        roughness={0.92}
        envMapIntensity={0.28}
        map={refractoryTex.map}
        roughnessMap={refractoryTex.roughnessMap}
        bumpMap={refractoryTex.bumpMap}
        bumpScale={0.022}
        castShadow={false}
      />
      <Box
        size={[LEN - 0.36, LOWER_H + 0.85, 0.24]}
        position={[CX, SHELL_Y0 + 1.52, -HALF_D + 0.24]}
        color="#C98762"
        emissive="#7C2D12"
        emissiveIntensity={0.38}
        metalness={0.04}
        roughness={0.9}
        envMapIntensity={0.28}
        map={refractoryTex.map}
        roughnessMap={refractoryTex.roughnessMap}
        bumpMap={refractoryTex.bumpMap}
        bumpScale={0.024}
        castShadow={false}
      />
      {/* Plafon refraktori dalam */}
      <Box
        size={[LEN - 0.36, 0.22, D - 1.35]}
        position={[CX, SHELL_Y0 + LOWER_H + 0.95, -0.58]}
        color="#B88E72"
        emissive="#7C2D12"
        emissiveIntensity={0.24}
        metalness={0.04}
        roughness={0.9}
        envMapIntensity={0.28}
        map={refractoryTex.map}
        roughnessMap={refractoryTex.roughnessMap}
        bumpMap={refractoryTex.bumpMap}
        bumpScale={0.02}
        castShadow={false}
      />

      {/* Sekat gantung pemisah 3 zona (Preheating | Heating | Soaking) */}
      {[-20.6, -17.4].map((bx) => (
        <Box
          key={bx}
          size={[0.24, 1.35, D - 1.5]}
          position={[bx, SHELL_Y0 + LOWER_H + 0.25, -0.58]}
          color="#B88E72"
          metalness={0.04}
          roughness={0.92}
          envMapIntensity={0.28}
          map={baffleBrickTex.map}
          roughnessMap={baffleBrickTex.roughnessMap}
          bumpMap={baffleBrickTex.bumpMap}
          bumpScale={0.02}
          castShadow={false}
        />
      ))}

      {/* Rel skid walking-beam berpendingin air & deretan billet memanas bertahap */}
      <group ref={hearthBeamRef} userData={{ noBatch: true }}>
        <Instanced items={skids} castShadow={false}>
          <boxGeometry args={[LEN - 0.55, 0.16, 0.18]} />
          <meshStandardMaterial color={C.slate600} metalness={0.62} roughness={0.45} />
        </Instanced>

        {hearthBillets.map((b, idx) => (
          <Box
            key={idx}
            size={[0.36, 0.28, 3.6]}
            position={[b.x, LINE_Y - 0.04, -0.35]}
            color={b.color}
            emissive={b.emissive}
            emissiveMap={b.hot ? millScaleTex.emissiveMap : null}
            emissiveIntensity={b.emissiveIntensity}
            bumpMap={b.hot ? millScaleTex.bumpMap : null}
            bumpScale={0.015}
            metalness={b.hot ? 0.22 : 0.58}
            roughness={b.hot ? 0.48 : 0.56}
            toneMapped={!b.hot}
            castShadow={false}
          />
        ))}
      </group>

      {/* 7 Burner gas low-NOx & kerucut nyala pijar oranye di dinding belakang */}
      {burners.map((bx, i) => {
        const zoneIntensity = i < 2 ? glow * 0.55 : i < 5 ? glow * 0.85 : glow * 1.1;
        return (
          <group key={bx} position={[bx, SHELL_Y0 + 1.85, -HALF_D + 0.42]}>
            <Cyl
              radius={0.14}
              height={0.26}
              axis="z"
              color={C.slate700}
              metalness={0.65}
              roughness={0.42}
              castShadow={false}
            />
            {/* Kerucut lidah api burner dengan fluktuasi termal sangat halus */}
            <mesh
              ref={(el) => {
                burnerFlameRefs.current[i] = el;
              }}
              userData={{ noBatch: true }}
              position={[0, 0, 0.48]}
              rotation={[Math.PI / 2, 0, 0]}
              castShadow={false}
            >
              <cylinderGeometry args={[0.02, 0.13, 0.78, 16]} />
              <meshStandardMaterial
                ref={(el) => {
                  burnerMatRefs.current[i] = el;
                }}
                color="#FDBA74"
                emissive="#FF6E24"
                emissiveIntensity={zoneIntensity * 1.15}
                transparent
                opacity={0.82}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Penampang irisan dinding bata refraktori + casing baja solid di bidang Z = +1.85 */}
      <Box
        size={[0.22, LOWER_H + UPPER_H - 0.12, 0.06]}
        position={[X0 + 0.13, SHELL_Y0 + (LOWER_H + UPPER_H) / 2, 1.84]}
        color="#B88E72"
        metalness={0.04}
        roughness={0.92}
        envMapIntensity={0.28}
        map={cutBrickTex.map}
        roughnessMap={cutBrickTex.roughnessMap}
        bumpMap={cutBrickTex.bumpMap}
        bumpScale={0.018}
        castShadow={false}
      />
      <Box
        size={[0.22, LOWER_H + UPPER_H - 0.12, 0.06]}
        position={[X1 - 0.13, SHELL_Y0 + (LOWER_H + UPPER_H) / 2, 1.84]}
        color="#B88E72"
        metalness={0.04}
        roughness={0.92}
        envMapIntensity={0.28}
        map={cutBrickTex.map}
        roughnessMap={cutBrickTex.roughnessMap}
        bumpMap={cutBrickTex.bumpMap}
        bumpScale={0.018}
        castShadow={false}
      />

      {/* Bingkai garis potong CAD (#D94E1F) keliling penuh pada bidang irisan Z = +1.85 */}
      <Box
        size={[LEN + 0.08, 0.07, 0.07]}
        position={[CX, ROOF_Y + 0.02, 1.85]}
        color={C.orange}
        metalness={0.15}
        roughness={0.6}
        castShadow={false}
      />
      <Box
        size={[LEN + 0.08, 0.07, 0.07]}
        position={[CX, SHELL_Y0, 1.85]}
        color={C.orange}
        metalness={0.15}
        roughness={0.6}
        castShadow={false}
      />
      <Box
        size={[0.07, LOWER_H + UPPER_H + 0.06, 0.07]}
        position={[X0 - 0.02, SHELL_Y0 + (LOWER_H + UPPER_H) / 2, 1.85]}
        color={C.orange}
        metalness={0.15}
        roughness={0.6}
        castShadow={false}
      />
      <Box
        size={[0.07, LOWER_H + UPPER_H + 0.06, 0.07]}
        position={[X1 + 0.02, SHELL_Y0 + (LOWER_H + UPPER_H) / 2, 1.85]}
        color={C.orange}
        metalness={0.15}
        roughness={0.6}
        castShadow={false}
      />
    </group>
  );
}

function ReheatingFurnace({ suhu = 1200, cutaway = false }) {
  const glow = furnaceGlow(suhu);
  const glowRef = useRef(glow);
  glowRef.current = glow;
  const lastSampleRef = useRef({ t: -1, g: -1 });
  const refractoryTex = useMemo(() => getRefractoryBrickTextures(5, 2), []);
  const baffleBrickTex = useMemo(() => getRefractoryBrickTextures(2, 2), []);
  const cutBrickTex = useMemo(() => getRefractoryBrickTextures(1, 3), []);
  const millScaleTex = useMemo(() => getHotMillScaleTextures(2, 1), []);

  const windowMatRef = useRef();
  const entryDoorMatRef = useRef();
  const exitDoorMatRef = useRef();
  const furnaceLightRef = useRef();
  const cutawayRef = useRef(cutaway);
  cutawayRef.current = cutaway;

  const claddingTex = useMemo(() => getFurnaceCladdingTextures(3, 1), []);
  const upperCladTex = useMemo(() => getFurnaceCladdingTextures(4, 1), []);
  const castTex = useMemo(() => getCastIronTextures(2, 2), []);
  const stackPaintTex = useMemo(() => getIndustrialPaintTextures(2, 3), []);
  const exitHaloMat = useMemo(
    () => createSelectiveGlowMaterial({ color: '#F96316', intensity: 0.16 }),
    [],
  );

  useEffect(() => () => exitHaloMat.dispose(), [exitHaloMat]);

  // Pendar termal pintu, jendela pengintip, & cahaya hangat berfluktuasi sangat halus (early-exit saat pause)
  useFrame(() => {
    const t = simState.simTime;
    const baseGlow = glowRef.current;
    if (lastSampleRef.current.t === t && lastSampleRef.current.g === baseGlow) return;
    lastSampleRef.current.t = t;
    lastSampleRef.current.g = baseGlow;
    const thermalWave = 1 + 0.055 * Math.sin(t * 1.25) + 0.025 * Math.sin(t * 2.35 + 1.1);
    const doorWave = 1 + 0.065 * Math.sin(t * 1.45 + 0.5) + 0.025 * Math.cos(t * 2.6);

    if (windowMatRef.current) {
      windowMatRef.current.emissiveIntensity = baseGlow * 0.68 * thermalWave;
    }
    if (entryDoorMatRef.current) {
      entryDoorMatRef.current.emissiveIntensity = baseGlow * 0.34 * thermalWave;
    }
    if (exitDoorMatRef.current) {
      exitDoorMatRef.current.emissiveIntensity = baseGlow * 0.70 * doorWave;
    }
    if (furnaceLightRef.current) {
      furnaceLightRef.current.intensity = baseGlow * (cutawayRef.current ? 1.65 : 1.35) * doorWave;
    }
    exitHaloMat.uniforms.uIntensity.value = Math.min(0.18, 0.08 * baseGlow * doorWave);
  });

  // Hanya aktifkan clippingPlanes saat cutaway ON agar nol kompilasi shader CLIP1 saat render awalan
  const cutPlanes = cutaway ? FURNACE_CUT_PLANES : NO_CLIP;

  const {
    lowerRibs,
    upperRibs,
    buckstayColumns,
    windowFrames,
    windowPanes,
    burnerSpurs,
    burnerCollars,
    anchorBolts,
    catwalkPosts,
    roofPosts,
    stairTreads,
    stackLadderRungs,
  } = useMemo(() => {
    const lRibs = [];
    const uRibs = [];
    // Rib penguat vertikal rapat sepanjang cladding depan & belakang
    const ribCount = 18;
    for (let i = 0; i <= ribCount; i++) {
      const x = X0 + 0.2 + ((LEN - 0.4) * i) / ribCount;
      // Belakang (selalu utuh)
      lRibs.push({ position: [x, SHELL_Y0 + LOWER_H / 2, -HALF_D - 0.03] });
      uRibs.push({ position: [x, SHELL_Y0 + LOWER_H + UPPER_H / 2, -HALF_D - 0.13] });
      // Depan (terpotong otomatis oleh cutPlanes saat cutaway)
      lRibs.push({ position: [x, SHELL_Y0 + LOWER_H / 2, HALF_D + 0.03] });
      uRibs.push({ position: [x, SHELL_Y0 + LOWER_H + UPPER_H / 2, HALF_D + 0.13] });
    }
    // Rib sisi kiri & kanan ujung tungku
    for (const z of [-2.4, -1.6, 1.6, 2.4]) {
      uRibs.push({ position: [X0 - 0.12, SHELL_Y0 + LOWER_H + UPPER_H / 2, z], rotation: [0, Math.PI / 2, 0] });
      uRibs.push({ position: [X1 + 0.12, SHELL_Y0 + LOWER_H + UPPER_H / 2, z], rotation: [0, Math.PI / 2, 0] });
    }

    // Kolom buckstay baja pengikat struktur furnace (InstancedMesh)
    const bCols = [];
    for (let i = 0; i < 5; i++) {
      const x = X0 + 0.15 + (i * (LEN - 0.3)) / 4;
      bCols.push({ position: [x, SHELL_Y0 + (LOWER_H + UPPER_H) / 2, HALF_D + 0.13] });
      bCols.push({ position: [x, SHELL_Y0 + (LOWER_H + UPPER_H) / 2, -HALF_D - 0.13] });
    }

    // 14 jendela pengintip pijar oranye (7 depan + 7 belakang) + 7 nozzle burner luar (InstancedMesh)
    const wFrames = [];
    const wPanes = [];
    const bSpurs = [];
    const bCollars = [];
    for (let i = 0; i < 7; i++) {
      const x = X0 + 0.9 + i * 1.2;
      for (const s of [1, -1]) {
        wFrames.push({ position: [x, 1.56, s * (HALF_D + 0.03)] });
        wPanes.push({ position: [x, 1.56, s * (HALF_D + 0.065)] });
      }
      bSpurs.push({ position: [x - 0.35, 2.05, 3.3], rotation: [Math.PI / 2, 0, 0] });
      bCollars.push({ position: [x - 0.35, 2.05, 3.09], rotation: [Math.PI / 2, 0, 0] });
    }

    // Baut angkur pada pelat dasar baja tungku (duduk rapi dalam footprint 8.88 x 6.38)
    const bolts = [];
    for (let i = 0; i < 9; i++) {
      const x = X0 + 0.12 + ((LEN - 0.24) * i) / 8;
      bolts.push({ position: [x, BASE_Y + 0.06, HALF_D + 0.11] });
      bolts.push({ position: [x, BASE_Y + 0.06, -HALF_D - 0.11] });
    }

    // Tiang handrail keselamatan catwalk depan (tinggi 1.05 m)
    const cwPosts = [];
    for (let x = -22.8; x <= -15.5 + 0.01; x += 1.216) {
      cwPosts.push({ position: [x, CATWALK_Y + 0.54, CATWALK_Z + 0.31] });
    }
    cwPosts.push({ position: [-22.8, CATWALK_Y + 0.54, CATWALK_Z - 0.22] });

    // Tiang handrail akses atap tungku (sisi belakang & ujung, tidak menghalangi cutaway depan)
    const rPosts = [];
    for (let x = X0 + 0.3; x <= X1 - 0.3; x += 1.4) {
      rPosts.push({ position: [x, ROOF_Y + 0.18 + 0.52, -HALF_D + 0.2] });
    }

    // 11 anak tangga miring dari catwalk (X = -15.5, Y = 2.68) ke lantai plinth (X = -14.08, Y = 0.22)
    // Ujung bawah X = -14.08 berada dalam bounding Z2 [-24, -14] & bebas benturan pedestal X <= -14.52
    const treads = [];
    const nSteps = 11;
    for (let i = 1; i <= nSteps; i++) {
      const f = i / (nSteps + 1);
      const sx = THREE.MathUtils.lerp(-15.5, -14.08, f);
      const sy = THREE.MathUtils.lerp(CATWALK_Y, PLINTH_Y, f);
      treads.push({ position: [sx, sy, CATWALK_Z] });
    }

    // Anak tangga vertikal perawatan cerobong asap (Y = 0.9 s.d. 12.6)
    const rungs = [];
    for (let y = 0.9; y <= 12.6; y += 0.42) {
      const t = (y - 0.62) / 13.1;
      const rStack = THREE.MathUtils.lerp(0.7, 0.42, t);
      rungs.push({ position: [-16.5 - rStack - 0.12, y, -7.7] });
    }

    return {
      lowerRibs: lRibs,
      upperRibs: uRibs,
      buckstayColumns: bCols,
      windowFrames: wFrames,
      windowPanes: wPanes,
      burnerSpurs: bSpurs,
      burnerCollars: bCollars,
      anchorBolts: bolts,
      catwalkPosts: cwPosts,
      roofPosts: rPosts,
      stairTreads: treads,
      stackLadderRungs: rungs,
    };
  }, []);

  // Geometri stringer tangga miring (bebas pedestal & dalam batas X <= -14.0)
  const stairDx = -14.08 - -15.5; // +1.42
  const stairDy = PLINTH_Y - CATWALK_Y; // -2.46
  const stairLen = Math.hypot(stairDx, stairDy);
  const stairAngle = Math.atan2(stairDy, stairDx);
  const stairMidX = (-15.5 + -14.08) / 2;
  const stairMidY = (CATWALK_Y + PLINTH_Y) / 2;

  // Geometri rel samping (stiles) tangga perawatan cerobong mengikuti kemiringan tirus stack
  const ladderY0 = 0.72;
  const ladderY1 = 12.8;
  const ladderX0 = -16.5 - THREE.MathUtils.lerp(0.7, 0.42, (ladderY0 - 0.62) / 13.1) - 0.12;
  const ladderX1 = -16.5 - THREE.MathUtils.lerp(0.7, 0.42, (ladderY1 - 0.62) / 13.1) - 0.12;
  const ladderLen = Math.hypot(ladderX1 - ladderX0, ladderY1 - ladderY0);
  const ladderTiltZ = -Math.atan2(ladderX1 - ladderX0, ladderY1 - ladderY0);
  const ladderMidX = (ladderX0 + ladderX1) / 2;
  const ladderMidY = (ladderY0 + ladderY1) / 2;

  return (
    <group>
      {/* Plinth beton bertingkat di atas PLINTH_Y (X = -23.48..-14.52, bebas roller table & tangga) */}
      <BeveledSlab
        width={8.96}
        depth={6.56}
        height={PEDESTAL_H}
        bevel={0.03}
        x={CX}
        yBottom={PLINTH_Y}
        z={0}
        color={C.concrete}
      />
      {/* Pelat dasar baja (baseplate) + baut angkur */}
      <Box
        size={[8.88, 0.04, 6.38]}
        position={[CX, BASE_Y + 0.02, 0]}
        color={C.slate700}
        metalness={0.65}
        roughness={0.44}
        castShadow={false}
      />
      <Instanced items={anchorBolts} castShadow={false}>
        <cylinderGeometry args={[0.038, 0.038, 0.06, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.85} roughness={0.28} />
      </Instanced>

      {/* Slot Opsional CAD .glb untuk unit Furnace utama (datum Y = SHELL_Y0, fallback prosedural) */}
      <OptionalGLTF
        modelPath="models/reheating-furnace.glb"
        enabled={!cutaway}
        position={[CX, SHELL_Y0, 0]}
        clippingPlanes={cutPlanes}
      >
        <group>
          {/* Badan bawah & cladding atas 02 Furnace (dark industrial slate matte) */}
          <Box
            size={[LEN, LOWER_H, D]}
            position={[CX, SHELL_Y0 + LOWER_H / 2, 0]}
            color="#242D3B"
            metalness={0.14}
            roughness={0.96}
            envMapIntensity={0.18}
            map={claddingTex.map}
            roughnessMap={claddingTex.roughnessMap}
            bumpMap={claddingTex.bumpMap}
            bumpScale={0.018}
            clippingPlanes={cutPlanes}
            clipShadows={cutaway}
            side={cutaway ? THREE.DoubleSide : THREE.FrontSide}
          />
          <Box
            size={[LEN + 0.2, UPPER_H, D + 0.2]}
            position={[CX, SHELL_Y0 + LOWER_H + UPPER_H / 2, 0]}
            color="#2C3646"
            metalness={0.14}
            roughness={0.96}
            envMapIntensity={0.18}
            map={upperCladTex.map}
            roughnessMap={upperCladTex.roughnessMap}
            bumpMap={upperCladTex.bumpMap}
            bumpScale={0.014}
            clippingPlanes={cutPlanes}
            clipShadows={cutaway}
            side={cutaway ? THREE.DoubleSide : THREE.FrontSide}
          />
          {/* Atap / top cornice 02 Furnace dark industrial slate matte & garis sabuk aksen oranye */}
          <Box
            size={[LEN + 0.42, 0.18, D + 0.42]}
            position={[CX, ROOF_Y + 0.09, 0]}
            color="#202937"
            metalness={0.14}
            roughness={0.92}
            envMapIntensity={0.16}
            clippingPlanes={cutPlanes}
          />
          <Box
            size={[LEN + 0.24, 0.09, D + 0.24]}
            position={[CX, SHELL_Y0 + LOWER_H, 0]}
            color={C.orange}
            metalness={0.15}
            roughness={0.6}
            clippingPlanes={cutPlanes}
            castShadow={false}
          />

          {/* Rib penguat vertikal dinding bawah & atas (InstancedMesh) */}
          <Instanced items={lowerRibs} castShadow={false}>
            <boxGeometry args={[0.055, LOWER_H - 0.08, 0.06]} />
            <meshStandardMaterial
              color="#1E2734"
              metalness={0.2}
              roughness={0.85}
              envMapIntensity={0.2}
              clippingPlanes={cutPlanes}
            />
          </Instanced>
          <Instanced items={upperRibs} castShadow={false}>
            <boxGeometry args={[0.05, UPPER_H - 0.08, 0.05]} />
            <meshStandardMaterial
              color="#2A3444"
              metalness={0.18}
              roughness={0.86}
              envMapIntensity={0.2}
              clippingPlanes={cutPlanes}
            />
          </Instanced>

          {/* Kolom buckstay baja pengikat struktur furnace (InstancedMesh) */}
          <Instanced items={buckstayColumns} castShadow>
            <boxGeometry args={[0.22, LOWER_H + UPPER_H + 0.15, 0.22]} />
            <meshStandardMaterial
              color={C.slate700}
              metalness={0.65}
              roughness={0.42}
              clippingPlanes={cutPlanes}
              clipShadows={cutaway}
            />
          </Instanced>

          {/* Jendela pengintip pijar oranye (InstancedMesh, sisi depan terpotong saat cutaway) */}
          <Instanced items={windowFrames} castShadow={false}>
            <boxGeometry args={[0.7, 0.54, 0.06]} />
            <meshStandardMaterial
              color={C.slate800}
              metalness={0.65}
              roughness={0.42}
              clippingPlanes={cutPlanes}
            />
          </Instanced>
          <group userData={{ noBatch: true }}>
            <Instanced items={windowPanes} castShadow={false}>
              <boxGeometry args={[0.48, 0.32, 0.04]} />
              <meshStandardMaterial
                ref={windowMatRef}
                color="#FB923C"
                emissive="#FF5E14"
                emissiveIntensity={glow * 0.68}
                toneMapped={false}
                clippingPlanes={cutPlanes}
              />
            </Instanced>
          </group>
        </group>
      </OptionalGLTF>

      {/* Interior Cutaway (lapisan refraktori, burner, walking beam & billet memanas) */}
      {cutaway && <FurnaceCutawayInterior glow={glow} suhu={suhu} />}

      {/* Pintu charging (X = -23.5) & discharging pijar (X = -14.5) */}
      {[X0 - 0.04, X1 + 0.04].map((x, i) => {
        const isExit = i === 1;
        return (
          <group key={x} position={[x, 0, 0]}>
            {/* Rangka portal pintu baja */}
            <Box
              size={[0.14, 1.55, 2.05]}
              position={[0, SHELL_Y0 + 0.78, 0]}
              color={C.slate800}
              metalness={0.65}
              roughness={0.44}
              castShadow={false}
            />
            {/* Daun pintu guillotine refraktori terangkat di atas celah */}
            <Box
              size={[0.18, 0.56, 1.55]}
              position={[isExit ? 0.06 : -0.06, LINE_Y + 0.62, 0]}
              color={C.slate600}
              metalness={0.45}
              roughness={0.55}
              castShadow={false}
            />
            {/* Bukaan pijar oranye yang memancarkan cahaya ke billet keluar */}
            <mesh position={[isExit ? 0.05 : -0.05, LINE_Y, 0]} userData={{ noBatch: true }} castShadow={false}>
              <boxGeometry args={[0.08, 0.62, 1.38]} />
              <meshStandardMaterial
                ref={isExit ? exitDoorMatRef : entryDoorMatRef}
                color="#FB923C"
                emissive={isExit ? '#FF5A14' : '#EA580C'}
                emissiveIntensity={glow * (isExit ? 0.70 : 0.34)}
                toneMapped={!isExit}
              />
            </mesh>
            {/* Halo pijar selektif di pintu keluar Furnace (pengganti selective Bloom tanpa pengaruh ke latar putih) */}
            {isExit && (
              <mesh position={[0.14, LINE_Y + 0.02, 0]} rotation={[0, Math.PI / 2, 0]} material={exitHaloMat} userData={{ noBatch: true }} renderOrder={9}>
                <planeGeometry args={[2.1, 1.25]} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Header gas alam ber-flange & burner samping (berakhir di X = -15.75, bebas benturan tangga miring) */}
      {!cutaway && (
        <group>
          <Pipe
            points={[
              [X0 + 0.35, 2.05, 3.55],
              [-15.75, 2.05, 3.55],
            ]}
            radius={0.1}
            color={C.gas}
            flanges
          />
          <Pipe
            points={[
              [X0 + 0.35, 2.05, 3.55],
              [-23.78, 2.05, 3.55],
              [-23.78, PLINTH_Y + 0.06, 3.55],
            ]}
            radius={0.1}
            color={C.gas}
            flanges
          />
          {/* Pelat dudukan pipa gas di PLINTH_Y (bebas pedestal) */}
          <Box
            size={[0.36, 0.06, 0.36]}
            position={[-23.78, PLINTH_Y + 0.03, 3.55]}
            color={C.slate700}
            metalness={0.65}
            roughness={0.44}
            castShadow={false}
          />
          {/* Stasiun katup kontrol gas */}
          <Box
            size={[0.32, 0.32, 0.32]}
            position={[-23.78, 1.05, 3.55]}
            color={C.orange}
            metalness={0.18}
            roughness={0.58}
            castShadow={false}
          />
          {/* Cabang pipa burner & collar mounting (InstancedMesh) */}
          <Instanced items={burnerSpurs} castShadow={false}>
            <cylinderGeometry args={[0.055, 0.055, 0.48, 10]} />
            <meshStandardMaterial color={C.slate500} metalness={0.62} roughness={0.42} />
          </Instanced>
          <Instanced items={burnerCollars} castShadow={false}>
            <cylinderGeometry args={[0.13, 0.13, 0.14, 12]} />
            <meshStandardMaterial color={C.slate700} metalness={0.65} roughness={0.42} />
          </Instanced>

          {/* Catwalk inspeksi depan, handrail keselamatan, & tangga miring (rangka gunmetal, oranye-amber redup hanya di top handrail) */}
          <Box
            size={[7.3, 0.08, 0.66]}
            position={[-19.15, CATWALK_Y, CATWALK_Z]}
            color="#2A3442"
            metalness={0.46}
            roughness={0.6}
            envMapIntensity={0.32}
            castShadow={false}
          />
          {/* Braket penyangga catwalk ke dinding tungku */}
          {[-22.4, -20.2, -18.0, -15.8].map((bx) => (
            <Box
              key={bx}
              size={[0.08, 0.38, 0.58]}
              position={[bx, CATWALK_Y - 0.22, CATWALK_Z - 0.06]}
              color="#26303E"
              metalness={0.46}
              roughness={0.6}
              envMapIntensity={0.32}
              castShadow={false}
            />
          ))}
          {/* Rel horizontal handrail catwalk (top rail oranye-amber redup, mid rail & toe board gunmetal gelap) */}
          <Box
            size={[7.32, 0.045, 0.045]}
            position={[-19.15, CATWALK_Y + 1.05, CATWALK_Z + 0.31]}
            color="#A85A14"
            metalness={0.18}
            roughness={0.82}
            envMapIntensity={0.22}
            castShadow={false}
          />
          <Box
            size={[7.32, 0.035, 0.035]}
            position={[-19.15, CATWALK_Y + 0.55, CATWALK_Z + 0.31]}
            color="#334052"
            metalness={0.46}
            roughness={0.58}
            envMapIntensity={0.32}
            castShadow={false}
          />
          <Box
            size={[7.32, 0.11, 0.03]}
            position={[-19.15, CATWALK_Y + 0.09, CATWALK_Z + 0.31]}
            color="#202936"
            metalness={0.46}
            roughness={0.6}
            envMapIntensity={0.32}
            castShadow={false}
          />
          {/* End handrail barat catwalk (top handrail oranye-amber redup) */}
          <Box
            size={[0.045, 0.045, 0.62]}
            position={[-22.8, CATWALK_Y + 1.05, CATWALK_Z]}
            color="#A85A14"
            metalness={0.18}
            roughness={0.82}
            envMapIntensity={0.22}
            castShadow={false}
          />
          <Instanced items={catwalkPosts} castShadow={false}>
            <boxGeometry args={[0.045, 1.05, 0.045]} />
            <meshStandardMaterial color="#2D3848" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
          </Instanced>

          {/* Tangga miring baja dari catwalk turun tepat ke PLINTH_Y (X = -14.08) */}
          {[-0.28, 0.28].map((dz) => (
            <group key={dz}>
              {/* Stringer utama (gunmetal gelap) */}
              <Box
                size={[stairLen, 0.16, 0.05]}
                position={[stairMidX, stairMidY, CATWALK_Z + dz]}
                rotation={[0, 0, stairAngle]}
                color="#2A3442"
                metalness={0.46}
                roughness={0.6}
                envMapIntensity={0.32}
                castShadow={false}
              />
              {/* Top handrail miring oranye-amber redup mengikuti kemiringan tangga */}
              <Box
                size={[stairLen, 0.04, 0.04]}
                position={[stairMidX, stairMidY + 0.92, CATWALK_Z + dz]}
                rotation={[0, 0, stairAngle]}
                color="#A85A14"
                metalness={0.18}
                roughness={0.82}
                envMapIntensity={0.22}
                castShadow={false}
              />
              {/* Tiang handrail bawah tangga (gunmetal gelap) */}
              <Box
                size={[0.045, 0.94, 0.045]}
                position={[-14.08, PLINTH_Y + 0.47, CATWALK_Z + dz]}
                color="#2D3848"
                metalness={0.46}
                roughness={0.58}
                envMapIntensity={0.32}
                castShadow={false}
              />
            </group>
          ))}
          {/* Anak tangga anti-slip gunmetal gelap (InstancedMesh) */}
          <Instanced items={stairTreads} castShadow={false}>
            <boxGeometry args={[0.24, 0.04, 0.54]} />
            <meshStandardMaterial color="#344052" metalness={0.46} roughness={0.6} envMapIntensity={0.32} />
          </Instanced>
        </group>
      )}

      {/* Handrail pengaman sisi belakang atap tungku (tiang & mid-rail gunmetal gelap, top handrail oranye-amber redup) */}
      <Box
        size={[LEN - 0.5, 0.04, 0.04]}
        position={[CX, ROOF_Y + 0.18 + 1.02, -HALF_D + 0.2]}
        color="#A85A14"
        metalness={0.18}
        roughness={0.82}
        envMapIntensity={0.22}
        castShadow={false}
      />
      <Box
        size={[LEN - 0.5, 0.032, 0.032]}
        position={[CX, ROOF_Y + 0.18 + 0.52, -HALF_D + 0.2]}
        color="#334052"
        metalness={0.46}
        roughness={0.58}
        envMapIntensity={0.32}
        castShadow={false}
      />
      <Instanced items={roofPosts} castShadow={false}>
        <boxGeometry args={[0.042, 1.02, 0.042]} />
        <meshStandardMaterial color="#2D3848" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>

      {/* Exhaust Duct melengkung ber-flange & baut dari atap furnace -> Recuperator RC-103 */}
      <Box
        size={[1.28, 0.36, 1.28]}
        position={[-16.5, ROOF_Y + 0.28, -1.55]}
        color={C.slate600}
        metalness={0.6}
        roughness={0.45}
      />
      <CurvedDuct
        points={[
          [-16.5, ROOF_Y + 0.4, -1.55],
          [-16.5, ROOF_Y + 1.25, -2.05],
          [-16.5, ROOF_Y + 1.38, -3.75],
          [-16.5, ROOF_Y + 0.72, -5.05],
          [-16.5, 4.35, -5.3],
        ]}
        radius={0.43}
        flangeFractions={[0.06, 0.33, 0.67, 0.94]}
        boltsPerFlange={8}
        color={C.furnaceSlate}
        flangeColor={C.slate800}
        metalness={0.44}
        roughness={0.62}
        map={castTex.map}
        roughnessMap={castTex.roughnessMap}
        bumpMap={castTex.bumpMap}
        bumpScale={0.014}
      />

      {/* Unit Metallic Recuperator RC-103 (berpijak di plinth beton pada PLINTH_Y) */}
      <group position={[-16.5, 0, -5.3]}>
        <BeveledSlab
          width={3.35}
          depth={2.15}
          height={0.2}
          bevel={0.025}
          yBottom={PLINTH_Y}
          color={C.concrete}
        />
        <Box
          size={[3.0, 4.02, 1.8]}
          position={[0, PLINTH_Y + 0.2 + 2.01, 0]}
          color="#2D3746"
          metalness={0.14}
          roughness={0.96}
          envMapIntensity={0.18}
          map={claddingTex.map}
          roughnessMap={claddingTex.roughnessMap}
          bumpMap={claddingTex.bumpMap}
          bumpScale={0.014}
        />
        {[1.15, 2.25, 3.35].map((y) => (
          <Box
            key={y}
            size={[3.08, 0.09, 1.88]}
            position={[0, y, 0]}
            color="#242D3B"
            metalness={0.2}
            roughness={0.86}
            envMapIntensity={0.2}
            castShadow={false}
          />
        ))}
        {/* Penutup atas recuperator */}
        <Box
          size={[3.14, 0.16, 1.94]}
          position={[0, 4.5, 0]}
          color="#242D3B"
          metalness={0.18}
          roughness={0.88}
          envMapIntensity={0.2}
          castShadow={false}
        />
      </group>

      {/* Pipa udara bakar panas (preheated combustion air) melengkung dengan flange */}
      <CurvedDuct
        points={[
          [-18.0, 3.15, -5.3],
          [-19.35, 3.2, -5.2],
          [-19.65, 3.18, -4.15],
          [-19.65, 3.1, -3.08],
        ]}
        radius={0.21}
        flangeFractions={[0.1, 0.5, 0.9]}
        boltsPerFlange={6}
        color="#3B4656"
        flangeColor={C.slate700}
        metalness={0.28}
        roughness={0.72}
        castShadow={false}
      />

      {/* Saluran flue gas melengkung dari recuperator ke dasar cerobong */}
      <CurvedDuct
        points={[
          [-16.5, 1.5, -6.15],
          [-16.5, 1.46, -6.95],
          [-16.5, 1.5, -7.65],
        ]}
        radius={0.35}
        flangeFractions={[0.14, 0.5, 0.86]}
        boltsPerFlange={8}
        color={C.steelCast}
        flangeColor={C.slate700}
        castShadow={false}
      />

      {/* Cerobong Asap Bertingkat (Stack RC-103, X = -16.5, Z = -7.7, top = 13.72 m) */}
      <group position={[-16.5, 0, -7.7]}>
        {/* Fondasi beton bertingkat di atas BASE_SLAB_Y = 0.12 (Z ∈ [-8.58, -6.82], bebas Plinth Tier 2 & dalam batas Z >= -8.65) */}
        <BeveledSlab
          width={1.76}
          depth={1.76}
          height={0.26}
          bevel={0.025}
          yBottom={BASE_SLAB_Y}
          color={C.concrete}
        />
        <BeveledSlab
          width={1.56}
          depth={1.56}
          height={0.24}
          bevel={0.02}
          yBottom={BASE_SLAB_Y + 0.26}
          color={C.concreteTop}
        />
        {/* Base flange cerobong */}
        <Cyl
          radius={0.76}
          height={0.1}
          position={[0, 0.67, 0]}
          color={C.slate700}
          metalness={0.65}
          roughness={0.42}
          castShadow={false}
        />
        {/* Segmen 1 (bawah, meruncing — dark slate matte #333F50) */}
        <Cyl
          radiusTop={0.58}
          radiusBottom={0.74}
          height={4.0}
          position={[0, 2.68, 0]}
          color="#333F50"
          metalness={0.16}
          roughness={0.88}
          envMapIntensity={0.2}
          bumpMap={stackPaintTex.bumpMap}
          bumpScale={0.01}
        />
        {/* Cincin sambungan flange tingkat 1 */}
        <Cyl
          radius={0.66}
          height={0.12}
          position={[0, 4.68, 0]}
          color="#242D3B"
          metalness={0.18}
          roughness={0.88}
          envMapIntensity={0.18}
          castShadow={false}
        />
        {/* Segmen 2 (tengah — dark slate matte #333F50) */}
        <Cyl
          radiusTop={0.49}
          radiusBottom={0.57}
          height={4.5}
          position={[0, 6.95, 0]}
          color="#333F50"
          metalness={0.16}
          roughness={0.88}
          envMapIntensity={0.2}
        />
        {/* Cincin sambungan flange tingkat 2 */}
        <Cyl
          radius={0.56}
          height={0.12}
          position={[0, 9.2, 0]}
          color="#242D3B"
          metalness={0.18}
          roughness={0.88}
          envMapIntensity={0.18}
          castShadow={false}
        />
        {/* Segmen 3 (atas — dark slate matte #333F50 + pertahankan pita keselamatan oranye #F97316) */}
        <Cyl
          radiusTop={0.42}
          radiusBottom={0.48}
          height={4.42}
          position={[0, 11.42, 0]}
          color="#333F50"
          metalness={0.16}
          roughness={0.88}
          envMapIntensity={0.2}
        />
        {[11.6, 12.6].map((y) => (
          <Cyl
            key={y}
            radius={0.47}
            height={0.44}
            position={[0, y, 0]}
            color={C.orange}
            metalness={0.15}
            roughness={0.6}
            castShadow={false}
          />
        ))}
        <Cyl
          radius={0.48}
          height={0.14}
          position={[0, 13.65, 0]}
          color={C.slate700}
          metalness={0.65}
          roughness={0.42}
          castShadow={false}
        />
      </group>

      {/* Anak tangga + 2 rel samping vertikal perawatan cerobong */}
      <Instanced items={stackLadderRungs} castShadow={false}>
        <boxGeometry args={[0.16, 0.04, 0.36]} />
        <meshStandardMaterial color={C.slate600} metalness={0.62} roughness={0.45} />
      </Instanced>
      {[-0.17, 0.17].map((dz) => (
        <Box
          key={dz}
          size={[0.045, ladderLen, 0.045]}
          position={[ladderMidX, ladderMidY, -7.7 + dz]}
          rotation={[0, 0, ladderTiltZ]}
          color={C.slate700}
          metalness={0.65}
          roughness={0.44}
          castShadow={false}
        />
      ))}

      {/* 1 PointLight konstan (selalu terpasang agar NUM_POINT_LIGHTS tidak pernah berubah saat toggle Cutaway -> nol shader freeze) */}
      <pointLight
        ref={furnaceLightRef}
        position={cutaway ? [CX + 1.4, 2.0, 0.4] : [X1 + 0.45, LINE_Y + 0.25, 0.35]}
        color="#FF6214"
        intensity={glow * (cutaway ? 1.65 : 1.35)}
        distance={cutaway ? 10 : 7.2}
        decay={2}
      />
    </group>
  );
}

export default memo(ReheatingFurnace);
