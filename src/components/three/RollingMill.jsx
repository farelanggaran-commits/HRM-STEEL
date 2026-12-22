import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BeveledSlab, Box, Cyl, Instanced, NO_CLIP, UNIT_BOX_GEO, getUnitCylinderGeometry } from './shared/primitives';
import OptionalGLTF from './OptionalGLTF';
import RollingMillGreebles from './RollingMillGreebles';
import { C, LINE_Y, PLINTH_Y, STANDS, STAND_WIDTH } from './shared/layout';
import {
  getBrushedSteelTextures,
  getCastIronTextures,
  getIndustrialPaintTextures,
} from './shared/proceduralTextures';
import { StandLabel } from './shared/Labels';
import { STAND_SPEED_RATIOS, simState } from '../../simulation/simulationStore';

/**
 * Zona 3 / Z4 — Multi-Stand Rolling Mill (X −6.0 s.d. +8.0, Z −6.0 s.d. +4.1, Y 0..4.25)
 * Upgrade Tahap 2A — Micro-Detail Prosedural:
 * - 3 Roughing Stands (R1–R3) + Crop Shear (CS-204) + 4 Finishing Stands (F1–F4).
 * - Mill Housing berprofil (ExtrudeGeometry ber-bevel halus + bukaan jendela chock sejati).
 * - Screw-down mechanism lengkap (silinder hidrolik AGC, reducer atas, tutup pelindung & indikator posisi).
 * - Susunan 4-High Roll Stack (Top Backup, Top Work, Bottom Work, Bottom Backup = 28 rol dalam 3 InstancedMesh)
 *   + Bearing Chocks kiri-kanan ber-baut (InstancedMesh) + Rotating Universal Spindles & Pinion Stand.
 * - Pipa melengkung TubeGeometry (pendingin & hidrolik), Catwalk + tangga miring, side guides, & inter-stand nozzles
 *   dimuat lewat RollingMillGreebles.jsx.
 * - Mode Cutaway: THREE.Plane memotong housing depan (+Z > 0.36) dan menyembunyikan catwalk depan agar
 *   seluruh susunan 4-High roll, chock, & strip pijar terlihat bersih.
 */

const SPEC = {
  besar: {
    w: STAND_WIDTH.besar, // 1.1
    d: 0.44,
    zOff: 1.0,
    H: 2.86, // STAND_BASE_Y (0.36) -> postTop = 3.22
    gap: 0.11,
    rw: 0.13, // botWork = 0.71, topWork = 1.19
    rb: 0.155, // botBackup = 0.425 (bawah 0.27 > 0.24 flume!), topBackup = 1.475 (atas 1.63)
    rollLen: 1.56,
    rm: 0.78,
    motorLen: 1.68,
  },
  kecil: {
    w: STAND_WIDTH.kecil, // 0.8
    d: 0.36,
    zOff: 0.86,
    H: 2.34, // STAND_BASE_Y (0.36) -> postTop = 2.70
    gap: 0.075,
    rw: 0.115, // botWork = 0.76, topWork = 1.14
    rb: 0.16, // botBackup = 0.485 (bawah 0.325 > 0.24!), topBackup = 1.415 (atas 1.575)
    rollLen: 1.32,
    rm: 0.58,
    motorLen: 1.38,
  },
};

const SHOE_H = 0.14;
const STAND_BASE_Y = PLINTH_Y + SHOE_H; // 0.36
const PINION_Z = -2.42;
const GB_Z = -3.75;
const MOTOR_Z = -5.0;
const MILL_CUT_PLANES = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.36)];

/** Dummy Object3D di luar useFrame untuk memperbarui 28 rol & 14 spindle tanpa alokasi per frame. */
const ROLL_DUMMY = new THREE.Object3D();
const SPINDLE_DUMMY = new THREE.Object3D();
const ROLL_COLOR_WORK = new THREE.Color('#DCE5F0');
const ROLL_COLOR_BACKUP = new THREE.Color('#8FA0B5');

/**
 * Geometri ExtrudeGeometry berprofil untuk portal housing stand (bukan balok polos):
 * - Profil luar: flared base foot -> tiang housing kokoh -> bahu atas -> chamfer arch crown.
 * - Bukaan tengah sejati (`shape.holes`): jendela chock dengan sudut ber-chamfer agar 4-High roll stack & chock terlihat.
 */
function createProfiledHousingGeometry(s) {
  const hw = s.w / 2;
  const footHw = hw + 0.09;
  const shoulderHw = hw + 0.05;
  const crownHw = hw * 0.74;
  const H = s.H;

  const outer = new THREE.Shape();
  outer.moveTo(-footHw, 0);
  outer.lineTo(footHw, 0);
  outer.lineTo(footHw, 0.2);
  outer.lineTo(hw, 0.34);
  outer.lineTo(hw, H - 0.52);
  outer.lineTo(shoulderHw, H - 0.38);
  outer.lineTo(shoulderHw, H - 0.18);
  outer.lineTo(crownHw, H);
  outer.lineTo(-crownHw, H);
  outer.lineTo(-shoulderHw, H - 0.18);
  outer.lineTo(-shoulderHw, H - 0.38);
  outer.lineTo(-hw, H - 0.52);
  outer.lineTo(-hw, 0.34);
  outer.lineTo(-footHw, 0.2);
  outer.closePath();

  // Jendela bukaan tengah (housing window) dengan sudut chamfer mekanis
  const winHw = s.w * 0.265;
  const winBot = 0.06;
  const winTop = H - 0.42;
  const ch = 0.055;
  const win = new THREE.Path();
  win.moveTo(-winHw + ch, winBot);
  win.lineTo(winHw - ch, winBot);
  win.lineTo(winHw, winBot + ch);
  win.lineTo(winHw, winTop - ch);
  win.lineTo(winHw - ch, winTop);
  win.lineTo(-winHw + ch, winTop);
  win.lineTo(-winHw, winTop - ch);
  win.lineTo(-winHw, winBot + ch);
  win.closePath();
  outer.holes.push(win);

  const bevelSize = 0.026;
  const bevelThick = 0.03;
  const depth = Math.max(0.1, s.d - bevelThick * 2);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelThick,
    bevelSize,
    bevelOffset: 0,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // Pusatkan pada sumbu Z lokal, alas tepat di Y = 0
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Satu kolom portal housing berprofil (ExtrudeGeometry) + shoeplate + wear-liners + rib penguat luar. */
function ProfiledHousingPost({ s, besar, zSide, postTop, housingGeo, cutPlanes, cutaway }) {
  const castTex = useMemo(() => getCastIronTextures(2, 2), []);
  const z = zSide * s.zOff;
  const shoeW = s.w + (besar ? 0.28 : 0.2);
  const shoeD = s.d + (besar ? 0.28 : 0.22);
  const winHw = s.w * 0.265;
  const winH = s.H - 0.52;
  const winMidY = STAND_BASE_Y + 0.06 + winH / 2;
  const ribX = s.w * 0.39;

  return (
    <group position={[0, 0, z]}>
      {/* Foot shoeplate melebar menempel tepat di PLINTH_Y */}
      <Box
        size={[shoeW, SHOE_H, shoeD]}
        position={[0, PLINTH_Y + SHOE_H / 2, 0]}
        color={C.slate800}
        metalness={0.62}
        roughness={0.44}
        envMapIntensity={1.2}
        roughnessMap={castTex.roughnessMap}
        bumpMap={castTex.bumpMap}
        bumpScale={0.01}
        clippingPlanes={cutPlanes}
      />

      {/* Portal Housing Berprofil (ExtrudeGeometry + Bevel + Window Cut-out) */}
      <mesh
        geometry={housingGeo}
        position={[0, STAND_BASE_Y, 0]}
        castShadow
        receiveShadow={false}
      >
        <meshStandardMaterial
          color={C.housing}
          metalness={0.64}
          roughness={0.36}
          envMapIntensity={1.28}
          map={castTex.map}
          roughnessMap={castTex.roughnessMap}
          bumpMap={castTex.bumpMap}
          bumpScale={0.012}
          clippingPlanes={cutPlanes}
          side={cutaway ? THREE.DoubleSide : THREE.FrontSide}
        />
      </mesh>

      {/* Wear-liner baja poles di sisi dalam jendela chock */}
      {[-winHw + 0.015, winHw - 0.015].map((lx) => (
        <Box
          key={lx}
          size={[0.028, winH, s.d * 0.84]}
          position={[lx, winMidY, 0]}
          color={C.steelBrushed}
          metalness={0.86}
          roughness={0.26}
          clippingPlanes={cutPlanes}
          castShadow={false}
        />
      ))}

      {/* Rib penguat vertikal luar pada kedua pipi portal */}
      {[-ribX, ribX].map((rx) => (
        <Box
          key={rx}
          size={[0.09, winH - 0.14, 0.075]}
          position={[rx, winMidY, zSide * (s.d / 2 + 0.036)]}
          color={C.slate600}
          metalness={0.64}
          roughness={0.38}
          clippingPlanes={cutPlanes}
          castShadow={false}
        />
      ))}

      {/* Tutup puncak bahu & dudukan screw-down */}
      <Box
        size={[s.w * 0.68, 0.08, s.d + 0.06]}
        position={[0, postTop + 0.04, 0]}
        color={C.slate700}
        metalness={0.65}
        roughness={0.38}
        clippingPlanes={cutPlanes}
        castShadow={false}
      />
    </group>
  );
}

function Stand({ stand, housingGeo, cutaway, cutPlanes }) {
  const castTex = useMemo(() => getCastIronTextures(2, 1), []);
  const paintTex = useMemo(() => getIndustrialPaintTextures(2, 2), []);
  const s = stand.besar ? SPEC.besar : SPEC.kecil;
  const postTop = STAND_BASE_Y + s.H;

  const motorPlinthTop = PLINTH_Y + 0.14; // 0.36
  const motorCenterY = motorPlinthTop + s.rm + 0.08;
  // Indikator posisi screw-down (semakin kecil gap pada finishing stand, jarum semakin turun)
  const gaugeNorm = stand.besar ? 0.68 : 0.32;

  return (
    <group position={[stand.x, 0, 0]}>
      {/* Slot Opsional CAD .glb per Stand (fallback otomatis ke geometri prosedural) */}
      <OptionalGLTF
        modelPath="models/rolling-mill-stand.glb"
        enabled={!cutaway}
        position={[0, PLINTH_Y, 0]}
        scale={stand.besar ? 1 : 0.78}
      >
        <group>
          {/* Portal Housing Berprofil ExtrudeGeometry sisi Operator (+Z) & Drive (-Z) */}
          <ProfiledHousingPost
            s={s}
            besar={stand.besar}
            zSide={1}
            postTop={postTop}
            housingGeo={housingGeo}
            cutPlanes={cutPlanes}
            cutaway={cutaway}
          />
          <ProfiledHousingPost
            s={s}
            besar={stand.besar}
            zSide={-1}
            postTop={postTop}
            housingGeo={housingGeo}
            cutPlanes={NO_CLIP}
            cutaway={false}
          />

          {/* Ghost siluet sangat tipis sisi depan saat Cutaway agar kontur stand tetap terbaca */}
          {cutaway && (
            <mesh geometry={housingGeo} position={[0, STAND_BASE_Y, s.zOff]} castShadow={false}>
              <meshStandardMaterial
                color={C.slate400}
                transparent
                opacity={0.11}
                depthWrite={false}
              />
            </mesh>
          )}

          {/* Mahkota / Crosshead bertingkat menghubungkan portal depan & belakang */}
          <Box
            size={[s.w * 0.88, 0.24, 2 * s.zOff + s.d + 0.04]}
            position={[0, postTop + 0.16, 0]}
            color={C.steelCast}
            metalness={0.6}
            roughness={0.38}
            envMapIntensity={1.22}
            map={castTex.map}
            roughnessMap={castTex.roughnessMap}
            bumpMap={castTex.bumpMap}
            bumpScale={0.01}
            clippingPlanes={cutPlanes}
          />
          {/* Jembatan rumah worm-gear screw-down */}
          <Box
            size={[s.w * 0.56, 0.22, 2 * s.zOff - 0.12]}
            position={[0, postTop + 0.39, 0]}
            color={C.slate700}
            metalness={0.62}
            roughness={0.4}
            clippingPlanes={cutPlanes}
            castShadow={false}
          />
          {/* Motor penggerak screw-down horizontal di atas crosshead */}
          <Cyl
            radius={stand.besar ? 0.13 : 0.1}
            height={s.w * 0.52}
            axis="x"
            position={[0, postTop + 0.58, -s.zOff * 0.08]}
            color={C.motor}
            metalness={0.38}
            roughness={0.46}
            clippingPlanes={cutPlanes}
            castShadow={false}
          />

          {/* Twin Hydraulic AGC / Screw-Down Mechanism + Tutup Pelindung + Indikator Posisi */}
          {[-s.zOff * 0.56, s.zOff * 0.56].map((cz) => {
            const pClip = cz > 0 ? cutPlanes : NO_CLIP;
            return (
              <group key={cz} position={[0, 0, cz]}>
                {/* Silinder utama AGC hidrolik */}
                <Cyl
                  radius={s.w * 0.17}
                  height={0.34}
                  position={[0, postTop + 0.48, 0]}
                  color={C.steelCast}
                  metalness={0.68}
                  roughness={0.34}
                  envMapIntensity={1.25}
                  clippingPlanes={pClip}
                  castShadow={false}
                />
                {/* Cincin aksen oranye / kerah gland hidrolik */}
                <Cyl
                  radius={s.w * 0.19}
                  height={0.075}
                  position={[0, postTop + 0.65, 0]}
                  color={C.orange}
                  metalness={0.34}
                  roughness={0.38}
                  roughnessMap={paintTex.roughnessMap}
                  clippingPlanes={pClip}
                  castShadow={false}
                />
                {/* Batang sekrup / piston krom mengilap */}
                <Cyl
                  radius={s.w * 0.105}
                  height={0.28}
                  position={[0, postTop + 0.78, 0]}
                  color={C.steelBrushed}
                  metalness={0.94}
                  roughness={0.14}
                  envMapIntensity={1.6}
                  clippingPlanes={pClip}
                  castShadow={false}
                />
                {/* Tutup pelindung debu (protective cap dome) di puncak screw-down */}
                <Cyl
                  radiusTop={s.w * 0.12}
                  radiusBottom={s.w * 0.155}
                  height={0.14}
                  position={[0, postTop + 0.96, 0]}
                  color={C.slate800}
                  metalness={0.62}
                  roughness={0.38}
                  clippingPlanes={pClip}
                  castShadow={false}
                />
                {/* Indikator Posisi Roll-Gap pada sisi depan (+Z) screw-down */}
                {cz > 0 && (
                  <group position={[0, postTop + 0.66, s.w * 0.2]}>
                    <Box
                      size={[0.14, 0.24, 0.03]}
                      color="#0F172A"
                      metalness={0.4}
                      roughness={0.45}
                      clippingPlanes={cutPlanes}
                      castShadow={false}
                    />
                    {/* Garis skala cyan */}
                    <Box
                      size={[0.025, 0.18, 0.036]}
                      position={[-0.03, 0, 0.004]}
                      color="#38BDF8"
                      emissive="#38BDF8"
                      emissiveIntensity={2.3}
                      toneMapped={false}
                      clippingPlanes={cutPlanes}
                      castShadow={false}
                    />
                    {/* Jarum penunjuk celah rol oranye */}
                    <Box
                      size={[0.075, 0.028, 0.04]}
                      position={[0.015, -0.06 + gaugeNorm * 0.12, 0.008]}
                      color={C.orange}
                      emissive="#FF7A24"
                      emissiveIntensity={2.6}
                      toneMapped={false}
                      clippingPlanes={cutPlanes}
                      castShadow={false}
                    />
                  </group>
                )}
              </group>
            );
          })}

          {/* Bar semprot pendingin rol (roll-cooling spray manifold) sisi masuk stand */}
          <Box
            size={[0.09, 0.09, s.rollLen + 0.06]}
            position={[-s.w * 0.46, LINE_Y + s.gap + 0.04, 0]}
            color={C.water}
            metalness={0.28}
            roughness={0.48}
            castShadow={false}
          />
        </group>
      </OptionalGLTF>

      {/* Unit Pinion Stand (pembagi torsi ke work roll atas & bawah, Z = -2.42) */}
      <group position={[0, 0, PINION_Z]}>
        <Box
          size={[s.w * 0.72, 0.14, 0.78]}
          position={[0, PLINTH_Y + 0.07, 0]}
          color={C.slate800}
          metalness={0.65}
          roughness={0.42}
          castShadow={false}
        />
        <Box
          size={[s.w * 0.64, 1.32, 0.66]}
          position={[0, PLINTH_Y + 0.14 + 0.66, 0]}
          color={C.housing}
          metalness={0.6}
          roughness={0.4}
          envMapIntensity={1.22}
          map={castTex.map}
          roughnessMap={castTex.roughnessMap}
          bumpMap={castTex.bumpMap}
          bumpScale={0.01}
          castShadow={false}
        />
        {/* Flens tengah split-case pinion stand */}
        <Box
          size={[s.w * 0.7, 0.065, 0.72]}
          position={[0, LINE_Y, 0]}
          color={C.slate700}
          metalness={0.68}
          roughness={0.38}
          castShadow={false}
        />
        {/* Poros penghubung Pinion Stand -> Main Gearbox (koordinat lokal terhadap PINION_Z) */}
        <Cyl
          radius={stand.besar ? 0.13 : 0.1}
          height={Math.abs(GB_Z - PINION_Z) - 0.65}
          axis="z"
          position={[0, LINE_Y, (GB_Z - PINION_Z) / 2]}
          color={C.steelBrushed}
          metalness={0.88}
          roughness={0.22}
          castShadow={false}
        />
      </group>

      {/* Unit Gearbox Utama bertingkat (Z = -3.75) */}
      <group position={[0, 0, GB_Z]}>
        <Box
          size={[s.w * 0.96, 0.96, 0.82]}
          position={[0, motorPlinthTop + 0.48, 0]}
          color={C.steelCast}
          metalness={0.58}
          roughness={0.42}
          envMapIntensity={1.2}
          map={castTex.map}
          roughnessMap={castTex.roughnessMap}
          bumpMap={castTex.bumpMap}
          bumpScale={0.01}
          castShadow={false}
        />
        <Box
          size={[s.w * 0.84, 0.56, 0.72]}
          position={[0, motorPlinthTop + 1.24, 0]}
          color={C.slate700}
          metalness={0.56}
          roughness={0.42}
          envMapIntensity={1.12}
          roughnessMap={castTex.roughnessMap}
          castShadow={false}
        />
        <Box
          size={[s.w * 1.02, 0.07, 0.88]}
          position={[0, motorPlinthTop + 0.96, 0]}
          color={C.slate800}
          metalness={0.68}
          roughness={0.38}
          castShadow={false}
        />
        <Box
          size={[s.w * 0.55, 0.08, 0.45]}
          position={[0, motorPlinthTop + 1.56, 0]}
          color={C.slate400}
          metalness={0.75}
          roughness={0.35}
          castShadow={false}
        />
      </group>

      {/* Kopling pendek antara Gearbox & Motor + safety guard oranye */}
      <Cyl
        radius={stand.besar ? 0.16 : 0.12}
        height={0.46}
        axis="z"
        position={[0, motorCenterY * 0.82, -4.25]}
        color={C.orange}
        metalness={0.25}
        roughness={0.5}
        castShadow={false}
      />

      {/* Motor penggerak silinder utama (Z = -5.0) */}
      <group position={[0, 0, MOTOR_Z]}>
        <Box
          size={[s.rm * 1.45, 0.14, s.motorLen * 0.88]}
          position={[0, motorPlinthTop + 0.07, 0]}
          color={C.slate700}
          metalness={0.65}
          roughness={0.42}
          castShadow={false}
        />
        <Cyl
          radius={s.rm}
          height={s.motorLen}
          axis="z"
          position={[0, motorCenterY, 0]}
          color={C.motor}
          metalness={0.34}
          roughness={0.46}
          envMapIntensity={1.12}
          roughnessMap={paintTex.roughnessMap}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.008}
        />
        <Cyl
          radius={s.rm * 0.82}
          height={0.16}
          axis="z"
          position={[0, motorCenterY, s.motorLen / 2 + 0.07]}
          color={C.slate600}
          metalness={0.48}
          roughness={0.44}
          castShadow={false}
        />
        <Cyl
          radius={s.rm * 0.62}
          height={0.16}
          axis="z"
          position={[0, motorCenterY, -s.motorLen / 2 - 0.07]}
          color={C.slate300}
          metalness={0.58}
          roughness={0.38}
          castShadow={false}
        />
        <Box
          size={[0.38, 0.3, 0.52]}
          position={[0, motorCenterY + s.rm + 0.12, 0]}
          color={C.slate700}
          metalness={0.52}
          roughness={0.44}
          castShadow={false}
        />
      </group>

      <StandLabel position={[0, postTop + 1.42, 0]}>{stand.id}</StandLabel>
    </group>
  );
}

function RollingMill({ kecepatan = 12, cutaway = false }) {
  const rollBarrelsRef = useRef();
  const rollNecksRef = useRef();
  const rollIndicatorsRef = useRef();
  const spindleShaftsRef = useRef();
  const spindleCouplingsRef = useRef();
  const rollAnglesRef = useRef(null);
  const shearTopDrumRef = useRef();
  const shearBotDrumRef = useRef();
  const lastResetRef = useRef(simState.resetVersion);
  const speedRef = useRef(kecepatan);
  speedRef.current = kecepatan;

  const shearCastTex = useMemo(() => getCastIronTextures(1, 3), []);
  const shearPaintTex = useMemo(() => getIndustrialPaintTextures(2, 1), []);
  const rollBrushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);
  const cyl18 = useMemo(() => getUnitCylinderGeometry(18), []);
  const cyl12 = useMemo(() => getUnitCylinderGeometry(12), []);
  const cyl8 = useMemo(() => getUnitCylinderGeometry(8), []);

  // 2 geometri ExtrudeGeometry bersama untuk housing Roughing (R1–R3) & Finishing (F1–F4)
  const housingGeos = useMemo(
    () => ({
      besar: createProfiledHousingGeometry(SPEC.besar),
      kecil: createProfiledHousingGeometry(SPEC.kecil),
    }),
    [],
  );

  useEffect(
    () => () => {
      housingGeos.besar.dispose();
      housingGeos.kecil.dispose();
    },
    [housingGeos],
  );

  const cutPlanes = cutaway ? MILL_CUT_PLANES : NO_CLIP;

  // Daftar 28 rol (7 stand × 4-High: topWork, botWork, topBackup, botBackup) + 14 spindle putar
  const { rollSpecs, spindleSpecs, couplingSpecs } = useMemo(() => {
    const rList = [];
    const sList = [];
    const cList = [];

    for (const stand of STANDS) {
      const s = stand.besar ? SPEC.besar : SPEC.kecil;
      const topWork = LINE_Y + s.gap + s.rw;
      const botWork = LINE_Y - s.gap - s.rw;
      const topBackup = topWork + s.rw + s.rb;
      const botBackup = botWork - s.rw - s.rb;

      const vRatio = STAND_SPEED_RATIOS[stand.id] ?? 0.2;
      const radiusFactor = 0.22 / s.rw;
      const baseFactor = (0.35 + Math.pow(vRatio, 0.58) * 2.65) * radiusFactor;
      const backupRatio = s.rw / s.rb;

      const idxTopWork = rList.length;
      rList.push({ x: stand.x, y: topWork, r: s.rw, len: s.rollLen, dir: 1, factor: baseFactor, isBackup: false });
      const idxBotWork = rList.length;
      rList.push({ x: stand.x, y: botWork, r: s.rw, len: s.rollLen, dir: -1, factor: baseFactor, isBackup: false });
      rList.push({
        x: stand.x,
        y: topBackup,
        r: s.rb,
        len: s.rollLen - 0.16,
        dir: -1,
        factor: baseFactor * backupRatio,
        isBackup: true,
      });
      rList.push({
        x: stand.x,
        y: botBackup,
        r: s.rb,
        len: s.rollLen - 0.16,
        dir: 1,
        factor: baseFactor * backupRatio,
        isBackup: true,
      });

      // Universal drive spindles antara work rolls & pinion stand (Z = -zOff -> PINION_Z)
      const spStart = -(s.zOff + s.d / 2);
      const spEnd = PINION_Z + 0.34;
      const spLen = spStart - spEnd;
      const spMidZ = (spStart + spEnd) / 2;
      const spR = stand.besar ? 0.088 : 0.068;
      const cplR = stand.besar ? 0.145 : 0.112;

      for (const [y, rollIdx] of [
        [topWork, idxTopWork],
        [botWork, idxBotWork],
      ]) {
        sList.push({ x: stand.x, y, z: spMidZ, r: spR, len: spLen, rollIdx });
        cList.push({ x: stand.x, y, z: spStart - 0.08, r: cplR, len: 0.15, rollIdx });
        cList.push({ x: stand.x, y, z: spEnd + 0.08, r: cplR, len: 0.15, rollIdx });
      }
    }

    return { rollSpecs: rList, spindleSpecs: sList, couplingSpecs: cList };
  }, []);

  if (!rollAnglesRef.current || rollAnglesRef.current.length !== rollSpecs.length) {
    rollAnglesRef.current = new Float32Array(rollSpecs.length);
  }

  // Inisialisasi matriks & warna 28 rol + 14 spindle + 28 universal coupling pods saat mount
  useLayoutEffect(() => {
    const barrels = rollBarrelsRef.current;
    const necks = rollNecksRef.current;
    const inds = rollIndicatorsRef.current;
    const spShafts = spindleShaftsRef.current;
    const spCouplings = spindleCouplingsRef.current;
    if (!barrels || !necks || !inds) return;

    for (let i = 0; i < rollSpecs.length; i++) {
      const rp = rollSpecs[i];
      ROLL_DUMMY.rotation.order = 'XYZ';
      ROLL_DUMMY.position.set(rp.x, rp.y, 0);
      ROLL_DUMMY.rotation.set(Math.PI / 2, 0, 0);
      ROLL_DUMMY.scale.set(rp.r, rp.len, rp.r);
      ROLL_DUMMY.updateMatrix();
      barrels.setMatrixAt(i, ROLL_DUMMY.matrix);
      barrels.setColorAt(i, rp.isBackup ? ROLL_COLOR_BACKUP : ROLL_COLOR_WORK);

      ROLL_DUMMY.scale.set(rp.r * 0.62, rp.len + 0.54, rp.r * 0.62);
      ROLL_DUMMY.updateMatrix();
      necks.setMatrixAt(i, ROLL_DUMMY.matrix);

      const a = rollAnglesRef.current[i];
      const offR = rp.r * 0.78;
      ROLL_DUMMY.position.set(rp.x - Math.sin(a) * offR, rp.y + Math.cos(a) * offR, 0);
      ROLL_DUMMY.rotation.set(0, 0, a);
      ROLL_DUMMY.scale.set(0.032, rp.r * 0.44, rp.len + 0.02);
      ROLL_DUMMY.updateMatrix();
      inds.setMatrixAt(i, ROLL_DUMMY.matrix);
    }
    barrels.instanceMatrix.needsUpdate = true;
    if (barrels.instanceColor) barrels.instanceColor.needsUpdate = true;
    necks.instanceMatrix.needsUpdate = true;
    inds.instanceMatrix.needsUpdate = true;
    barrels.computeBoundingSphere();
    necks.computeBoundingSphere();
    inds.computeBoundingSphere();

    if (spShafts) {
      for (let i = 0; i < spindleSpecs.length; i++) {
        const sp = spindleSpecs[i];
        SPINDLE_DUMMY.rotation.order = 'ZXY';
        SPINDLE_DUMMY.position.set(sp.x, sp.y, sp.z);
        SPINDLE_DUMMY.rotation.set(Math.PI / 2, 0, 0);
        SPINDLE_DUMMY.scale.set(sp.r, sp.len, sp.r);
        SPINDLE_DUMMY.updateMatrix();
        spShafts.setMatrixAt(i, SPINDLE_DUMMY.matrix);
      }
      spShafts.instanceMatrix.needsUpdate = true;
      spShafts.computeBoundingSphere();
    }

    if (spCouplings) {
      for (let i = 0; i < couplingSpecs.length; i++) {
        const cp = couplingSpecs[i];
        SPINDLE_DUMMY.rotation.order = 'ZXY';
        SPINDLE_DUMMY.position.set(cp.x, cp.y, cp.z);
        SPINDLE_DUMMY.rotation.set(Math.PI / 2, 0, 0);
        SPINDLE_DUMMY.scale.set(cp.r, cp.len, cp.r);
        SPINDLE_DUMMY.updateMatrix();
        spCouplings.setMatrixAt(i, SPINDLE_DUMMY.matrix);
      }
      spCouplings.instanceMatrix.needsUpdate = true;
      spCouplings.computeBoundingSphere();
    }
  }, [rollSpecs, spindleSpecs, couplingSpecs]);

  // Pool seluruh komponen mekanis berulang lintas 7 stand ke InstancedMesh (baut, chocks, end-caps, sirip motor)
  const {
    standAnchorBolts,
    rearChockBlocks,
    frontChockBlocks,
    rearChockCaps,
    frontChockCaps,
    rearChockBolts,
    frontChockBolts,
    motorCoolingFins,
  } = useMemo(() => {
    const anchors = [];
    const rChocks = [];
    const fChocks = [];
    const rCaps = [];
    const fCaps = [];
    const rBolts = [];
    const fBolts = [];
    const mFins = [];

    const motorPlinthTop = PLINTH_Y + 0.14;

    for (const stand of STANDS) {
      const s = stand.besar ? SPEC.besar : SPEC.kecil;
      const topWork = LINE_Y + s.gap + s.rw;
      const botWork = LINE_Y - s.gap - s.rw;
      const topBackup = topWork + s.rw + s.rb;
      const botBackup = botWork - s.rw - s.rb;
      const motorCenterY = motorPlinthTop + s.rm + 0.08;

      // 8 baut angkur per stand (4 belakang + 4 depan)
      const boltDx = s.w / 2 + (stand.besar ? 0.085 : 0.055);
      const boltDz = s.d / 2 + (stand.besar ? 0.085 : 0.065);
      for (const zSide of [-1, 1]) {
        const zBase = zSide * s.zOff;
        for (const dx of [-boltDx, boltDx]) {
          for (const dz of [-boltDz, boltDz]) {
            anchors.push({ position: [stand.x + dx, PLINTH_Y + SHOE_H + 0.025, zBase + dz] });
          }
        }
      }

      // 4-High Bearing Chocks (Top Backup, Top Work, Bottom Work, Bottom Backup) kiri (-Z) & kanan (+Z)
      const chockRows = [
        { y: topBackup, h: s.rb * 1.72, isBackup: true },
        { y: topWork, h: s.rw * 1.75, isBackup: false },
        { y: botWork, h: s.rw * 1.75, isBackup: false },
        { y: botBackup, h: s.rb * 1.72, isBackup: true },
      ];
      const chockW = s.w * 0.49;
      const chockD = s.d + 0.08;

      for (const row of chockRows) {
        const capR = row.isBackup ? 0.105 : 0.082;
        const cz = s.zOff - 0.01;
        rChocks.push({ position: [stand.x, row.y, -cz], scale: [chockW, row.h, chockD] });
        fChocks.push({ position: [stand.x, row.y, cz], scale: [chockW, row.h, chockD] });

        rCaps.push({
          position: [stand.x, row.y, -(cz + chockD / 2 + 0.022)],
          rotation: [Math.PI / 2, 0, 0],
          scale: [capR, 0.05, capR],
        });
        fCaps.push({
          position: [stand.x, row.y, cz + chockD / 2 + 0.022],
          rotation: [Math.PI / 2, 0, 0],
          scale: [capR, 0.05, capR],
        });

        // 4 baut heksagonal pada tiap tutup chock bearing
        const bRad = capR * 0.72;
        const bz = cz + chockD / 2 + 0.052;
        for (let b = 0; b < 4; b++) {
          const ang = (b * Math.PI) / 2 + Math.PI / 4;
          const bx = stand.x + Math.cos(ang) * bRad;
          const by = row.y + Math.sin(ang) * bRad;
          rBolts.push({ position: [bx, by, -bz], rotation: [Math.PI / 2, 0, 0] });
          fBolts.push({ position: [bx, by, bz], rotation: [Math.PI / 2, 0, 0] });
        }
      }

      // 5 cincin sirip pendingin radial per motor penggerak
      for (let f = -2; f <= 2; f++) {
        const sc = s.rm / 0.78;
        mFins.push({
          position: [stand.x, motorCenterY, MOTOR_Z + f * (s.motorLen * 0.19)],
          rotation: [Math.PI / 2, 0, 0],
          scale: [sc, 1, sc],
        });
      }
    }

    return {
      standAnchorBolts: anchors,
      rearChockBlocks: rChocks,
      frontChockBlocks: fChocks,
      rearChockCaps: rCaps,
      frontChockCaps: fCaps,
      rearChockBolts: rBolts,
      frontChockBolts: fBolts,
      motorCoolingFins: mFins,
    };
  }, []);

  useFrame((_, dtRaw) => {
    const angles = rollAnglesRef.current;
    const barrels = rollBarrelsRef.current;
    const inds = rollIndicatorsRef.current;
    const spShafts = spindleShaftsRef.current;
    const spCouplings = spindleCouplingsRef.current;

    const isReset = lastResetRef.current !== simState.resetVersion;
    if (isReset) {
      lastResetRef.current = simState.resetVersion;
      angles.fill(0);
      if (shearTopDrumRef.current) shearTopDrumRef.current.rotation.z = 0;
      if (shearBotDrumRef.current) shearBotDrumRef.current.rotation.z = 0;
    } else if (!simState.isPlaying || speedRef.current <= 0) {
      return;
    }

    const dt = isReset ? 0 : Math.min(dtRaw, 0.05) * simState.speedMultiplier;
    const speedScale = speedRef.current / 12;
    const baseOmega = 3.2 * speedScale;

    if (barrels && inds) {
      for (let i = 0; i < rollSpecs.length; i++) {
        const rp = rollSpecs[i];
        if (!isReset) {
          const dTheta = Math.min(baseOmega * rp.factor * dt, 1.85);
          angles[i] += rp.dir * dTheta;
        }
        const a = angles[i];

        ROLL_DUMMY.rotation.order = 'ZXY';
        ROLL_DUMMY.position.set(rp.x, rp.y, 0);
        ROLL_DUMMY.rotation.set(Math.PI / 2, 0, a);
        ROLL_DUMMY.scale.set(rp.r, rp.len, rp.r);
        ROLL_DUMMY.updateMatrix();
        barrels.setMatrixAt(i, ROLL_DUMMY.matrix);

        const offR = rp.r * 0.78;
        ROLL_DUMMY.rotation.order = 'XYZ';
        ROLL_DUMMY.position.set(rp.x - Math.sin(a) * offR, rp.y + Math.cos(a) * offR, 0);
        ROLL_DUMMY.rotation.set(0, 0, a);
        ROLL_DUMMY.scale.set(0.032, rp.r * 0.44, rp.len + 0.02);
        ROLL_DUMMY.updateMatrix();
        inds.setMatrixAt(i, ROLL_DUMMY.matrix);
      }
      barrels.instanceMatrix.needsUpdate = true;
      inds.instanceMatrix.needsUpdate = true;
    }

    // Putar 14 universal drive spindles & 28 coupling pods sinkron sudut work roll
    if (spShafts) {
      for (let i = 0; i < spindleSpecs.length; i++) {
        const sp = spindleSpecs[i];
        const a = angles[sp.rollIdx];
        SPINDLE_DUMMY.rotation.order = 'ZXY';
        SPINDLE_DUMMY.position.set(sp.x, sp.y, sp.z);
        SPINDLE_DUMMY.rotation.set(Math.PI / 2, 0, a);
        SPINDLE_DUMMY.scale.set(sp.r, sp.len, sp.r);
        SPINDLE_DUMMY.updateMatrix();
        spShafts.setMatrixAt(i, SPINDLE_DUMMY.matrix);
      }
      spShafts.instanceMatrix.needsUpdate = true;
    }

    if (spCouplings) {
      for (let i = 0; i < couplingSpecs.length; i++) {
        const cp = couplingSpecs[i];
        const a = angles[cp.rollIdx];
        SPINDLE_DUMMY.rotation.order = 'ZXY';
        SPINDLE_DUMMY.position.set(cp.x, cp.y, cp.z);
        SPINDLE_DUMMY.rotation.set(Math.PI / 2, 0, a);
        SPINDLE_DUMMY.scale.set(cp.r, cp.len, cp.r);
        SPINDLE_DUMMY.updateMatrix();
        spCouplings.setMatrixAt(i, SPINDLE_DUMMY.matrix);
      }
      spCouplings.instanceMatrix.needsUpdate = true;
    }

    if (!isReset) {
      const shearOmega = (1.6 + 2.2 * simState.cropShearActive) * speedScale * dt;
      if (shearTopDrumRef.current) shearTopDrumRef.current.rotation.z += shearOmega;
      if (shearBotDrumRef.current) shearBotDrumRef.current.rotation.z -= shearOmega;
    }
  });

  return (
    <group>
      {/* Plinth beton dudukan jajaran pinion, gearbox & motor penggerak */}
      <BeveledSlab
        width={13.6}
        depth={2.95}
        height={0.14}
        bevel={0.025}
        x={0.9}
        yBottom={PLINTH_Y}
        z={-4.55}
        color={C.concrete}
      />

      {/* Jalur saluran scale flume tipis di bawah sumbu rol (Z = 0, rata pada PLINTH_Y) */}
      <Box
        size={[13.6, 0.02, 0.72]}
        position={[0.9, PLINTH_Y + 0.01, 0]}
        color={C.slate700}
        metalness={0.55}
        roughness={0.6}
        castShadow={false}
      />

      {/* 7 Stand Rolling Mill (R1–R3 & F1–F4) dengan ExtrudeGeometry Housing & Screw-Down AGC */}
      {STANDS.map((s) => (
        <Stand
          key={s.id}
          stand={s}
          housingGeo={s.besar ? housingGeos.besar : housingGeos.kecil}
          cutaway={cutaway}
          cutPlanes={cutPlanes}
        />
      ))}

      {/* 28 Rol 4-High + 14 Rotating Spindles + 28 Coupling Pods (InstancedMesh dinamis, noBatch) */}
      <group userData={{ noBatch: true }}>
        <instancedMesh
          ref={rollBarrelsRef}
          args={[cyl18, undefined, rollSpecs.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial
            color="#FFFFFF"
            metalness={0.92}
            roughness={0.2}
            envMapIntensity={1.65}
            map={rollBrushedTex.map}
            roughnessMap={rollBrushedTex.roughnessMap}
            bumpMap={rollBrushedTex.bumpMap}
            bumpScale={0.009}
          />
        </instancedMesh>
        <instancedMesh
          ref={rollNecksRef}
          args={[cyl12, undefined, rollSpecs.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial
            color={C.slate400}
            metalness={0.88}
            roughness={0.22}
            envMapIntensity={1.55}
            map={rollBrushedTex.map}
            roughnessMap={rollBrushedTex.roughnessMap}
            bumpMap={rollBrushedTex.bumpMap}
            bumpScale={0.008}
          />
        </instancedMesh>
        <instancedMesh
          ref={rollIndicatorsRef}
          args={[UNIT_BOX_GEO, undefined, rollSpecs.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial color={C.slate800} metalness={0.62} roughness={0.44} />
        </instancedMesh>
        <instancedMesh
          ref={spindleShaftsRef}
          args={[cyl12, undefined, spindleSpecs.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial
            color={C.steelBrushed}
            metalness={0.92}
            roughness={0.2}
            envMapIntensity={1.58}
            map={rollBrushedTex.map}
            roughnessMap={rollBrushedTex.roughnessMap}
            bumpMap={rollBrushedTex.bumpMap}
            bumpScale={0.009}
          />
        </instancedMesh>
        <instancedMesh
          ref={spindleCouplingsRef}
          args={[cyl8, undefined, couplingSpecs.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial color={C.slate700} metalness={0.72} roughness={0.36} />
        </instancedMesh>
      </group>

      {/* Garis penanda irisan Cutaway CAD di depan jajaran stand */}
      {cutaway && (
        <Box
          size={[13.4, 0.05, 0.05]}
          position={[0.9, PLINTH_Y + 0.04, 0.36]}
          color={C.orange}
          metalness={0.15}
          roughness={0.6}
          castShadow={false}
        />
      )}

      {/* Micro-detail Pipa TubeGeometry (Pendingin & Hidrolik), Catwalk + Tangga, Side Guides & Inter-Stand Nozzles */}
      <RollingMillGreebles kecepatan={kecepatan} cutaway={cutaway} />

      {/* Pooled InstancedMesh: Baut angkur, 4-High Bearing Chocks (belakang/depan), End-Caps, Baut Chock, & Sirip Motor */}
      <Instanced items={standAnchorBolts} castShadow={false}>
        <cylinderGeometry args={[0.032, 0.032, 0.055, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.86} roughness={0.26} clippingPlanes={cutPlanes} />
      </Instanced>
      <Instanced items={rearChockBlocks} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color={C.slate700} metalness={0.66} roughness={0.4} />
      </Instanced>
      <Instanced items={frontChockBlocks} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color={C.slate700} metalness={0.66} roughness={0.4} clippingPlanes={cutPlanes} />
      </Instanced>
      <Instanced items={rearChockCaps} castShadow={false}>
        <primitive object={cyl12} attach="geometry" />
        <meshStandardMaterial color={C.slate500} metalness={0.74} roughness={0.34} />
      </Instanced>
      <Instanced items={frontChockCaps} castShadow={false}>
        <primitive object={cyl12} attach="geometry" />
        <meshStandardMaterial color={C.slate500} metalness={0.74} roughness={0.34} clippingPlanes={cutPlanes} />
      </Instanced>
      <Instanced items={rearChockBolts} castShadow={false}>
        <cylinderGeometry args={[0.02, 0.02, 0.048, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.86} roughness={0.26} />
      </Instanced>
      <Instanced items={frontChockBolts} castShadow={false}>
        <cylinderGeometry args={[0.02, 0.02, 0.048, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.86} roughness={0.26} clippingPlanes={cutPlanes} />
      </Instanced>
      <Instanced items={motorCoolingFins} castShadow={false}>
        <cylinderGeometry args={[0.83, 0.83, 0.055, 20]} />
        <meshStandardMaterial color="#2D3F59" metalness={0.28} roughness={0.54} />
      </Instanced>

      {/* Crop Shear CS-204 di antara R3 & F1 (X = +0.5, berpijak tepat di PLINTH_Y, dalam [0.15, 0.85]) */}
      <group position={[0.5, 0, 0]}>
        <Box size={[0.68, 0.16, 2.08]} position={[0, PLINTH_Y + 0.08, 0]} color={C.slate700} metalness={0.62} roughness={0.4} />
        {[0.82, -0.82].map((z) => (
          <group key={z} position={[0, 0, z]}>
            <Box
              size={[0.62, 1.78, 0.38]}
              position={[0, PLINTH_Y + 0.16 + 0.89, 0]}
              color={C.steelCast}
              metalness={0.58}
              roughness={0.38}
              envMapIntensity={1.15}
              map={shearCastTex.map}
              roughnessMap={shearCastTex.roughnessMap}
              clippingPlanes={z > 0 ? cutPlanes : NO_CLIP}
            />
            <Box
              size={[0.68, 0.24, 0.44]}
              position={[0, PLINTH_Y + 0.28, 0]}
              color={C.slate600}
              metalness={0.6}
              roughness={0.4}
              clippingPlanes={z > 0 ? cutPlanes : NO_CLIP}
              castShadow={false}
            />
          </group>
        ))}
        <group ref={shearTopDrumRef} position={[0, LINE_Y + 0.28, 0]} userData={{ noBatch: true }}>
          <Cyl radius={0.18} height={1.25} axis="z" color={C.steelBrushed} metalness={0.92} roughness={0.2} envMapIntensity={1.5} castShadow={false} />
          <Box size={[0.04, 0.07, 1.26]} position={[0, -0.17, 0]} color={C.orange} metalness={0.42} roughness={0.36} roughnessMap={shearPaintTex.roughnessMap} castShadow={false} />
        </group>
        <group ref={shearBotDrumRef} position={[0, LINE_Y - 0.28, 0]} userData={{ noBatch: true }}>
          <Cyl radius={0.18} height={1.25} axis="z" color={C.steelBrushed} metalness={0.92} roughness={0.2} envMapIntensity={1.5} castShadow={false} />
          <Box size={[0.04, 0.07, 1.26]} position={[0, 0.17, 0]} color={C.orange} metalness={0.42} roughness={0.36} roughnessMap={shearPaintTex.roughnessMap} castShadow={false} />
        </group>
        <Box
          size={[0.66, 0.28, 2.08]}
          position={[0, PLINTH_Y + 2.08, 0]}
          color={C.orange}
          metalness={0.34}
          roughness={0.38}
          envMapIntensity={1.15}
          roughnessMap={shearPaintTex.roughnessMap}
          clippingPlanes={cutPlanes}
        />
        <Box
          size={[0.56, 0.07, 1.94]}
          position={[0, PLINTH_Y + 2.255, 0]}
          color="#C2410C"
          metalness={0.38}
          roughness={0.34}
          envMapIntensity={1.2}
          roughnessMap={shearPaintTex.roughnessMap}
          clippingPlanes={cutPlanes}
          castShadow={false}
        />
        <Box
          size={[0.68, 0.035, 2.1]}
          position={[0, PLINTH_Y + 1.955, 0]}
          color={C.slate800}
          metalness={0.62}
          roughness={0.4}
          clippingPlanes={cutPlanes}
          castShadow={false}
        />
        {[-0.68, 0, 0.68].map((bz) => (
          <Box
            key={bz}
            size={[0.675, 0.24, 0.028]}
            position={[0, PLINTH_Y + 2.08, bz]}
            color="#9A3412"
            metalness={0.45}
            roughness={0.44}
            clippingPlanes={bz > 0 ? cutPlanes : NO_CLIP}
            castShadow={false}
          />
        ))}
        {[-0.82, 0.82].map((bz) => (
          <Cyl
            key={bz}
            radius={0.055}
            height={0.06}
            position={[0, PLINTH_Y + 2.31, bz]}
            color={C.steelBrushed}
            metalness={0.9}
            roughness={0.22}
            envMapIntensity={1.45}
            clippingPlanes={bz > 0 ? cutPlanes : NO_CLIP}
            castShadow={false}
          />
        ))}
      </group>

      {/* Bak scrap crop end berpijak tepat di PLINTH_Y (X = +0.5, Z = +2.3) */}
      <group position={[0.5, PLINTH_Y, 2.3]}>
        <Box size={[1.24, 0.08, 1.04]} position={[0, 0.04, 0]} color={C.slate700} metalness={0.62} roughness={0.46} castShadow={false} />
        <Box size={[1.24, 0.58, 0.06]} position={[0, 0.37, 0.49]} color={C.slate700} metalness={0.6} roughness={0.48} castShadow={false} />
        <Box size={[1.24, 0.58, 0.06]} position={[0, 0.37, -0.49]} color={C.slate700} metalness={0.6} roughness={0.48} castShadow={false} />
        <Box size={[0.06, 0.58, 1.04]} position={[0.59, 0.37, 0]} color={C.slate700} metalness={0.6} roughness={0.48} castShadow={false} />
        <Box size={[0.06, 0.58, 1.04]} position={[-0.59, 0.37, 0]} color={C.slate700} metalness={0.6} roughness={0.48} castShadow={false} />
        <Box size={[0.4, 0.14, 0.14]} position={[-0.2, 0.16, 0.1]} rotation={[0, 0.6, 0]} color="#7C2D12" metalness={0.45} roughness={0.55} castShadow={false} />
        <Box size={[0.35, 0.14, 0.14]} position={[0.2, 0.18, -0.15]} rotation={[0, -0.4, 0]} color={C.billet} metalness={0.55} roughness={0.58} castShadow={false} />
      </group>
    </group>
  );
}

export default memo(RollingMill);
