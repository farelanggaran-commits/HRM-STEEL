import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BeveledSlab, Box, Cyl, Instanced, UNIT_BOX_GEO, getUnitCylinderGeometry } from './shared/primitives';
import { C, LINE_Y, PLINTH_Y, ROLLER_Y } from './shared/layout';
import {
  getBrushedSteelTextures,
  getCastIronTextures,
  getIndustrialPaintTextures,
} from './shared/proceduralTextures';
import { simState } from '../../simulation/simulationStore';

/**
 * Zona 1 — Billet Yard (X −34.2 s.d. −25.8, Z −6.30 s.d. +6.35)
 * Upgrade Tahap 2C — Micro-Detail Prosedural:
 * 1. Gantry Crane CR-101 (20 ton) berprofil I-Beam sejati (ExtrudeGeometry ber-bevel halus):
 *    double bridge girder, 4 kaki penyangga I-beam, pengaku diagonal (bracing), rel lantai
 *    ber-baseplate & wheel block bogie, marka kuning-gelap pada kaki crane, unit trolley
 *    lengkap (motor, grooved winch drum, kabel baja, pulley block, forged C-hooks, muatan billet)
 *    + 1 lampu suar (beacon) amber redup berkedip halus.
 * 2. Tumpukan billet AISI 1045 (150×150×6.000 mm skala proporsional) dengan sudut ber-bevel
 *    (ExtrudeGeometry) + variasi penumpukan tipis alami, ditopang balok penyangga baja I-beam
 *    ber-baseplate & baut angkur (InstancedMesh), serta pembatas bollard/pagar rendah di tepi yard.
 * 3. Meja rol awal (Charging Roller Table menuju Z2): ujung poros (shaft), pillow-block bearing
 *    housings ber-baut (InstancedMesh), side guides pemandu billet, & tutup pelindung motor/gearbox.
 * 4. Hydraulic Charging Pusher mekanikal di X = −24.6, Z = +1.6.
 */

const RAIL_Z = 5.66; // Z = ±5.66 (bebas tumpukan billet ±5.20 & bebas kolom portal ±6.30)
const RAIL_X0 = -34.2;
const RAIL_X1 = -25.9;
const RAIL_LEN = RAIL_X1 - RAIL_X0;
const RAIL_CX = (RAIL_X0 + RAIL_X1) / 2;
const SPAN_Z = RAIL_Z * 2; // 11.32 m
const GIRDER_Y = 5.38;
const LEG_BOT_Y = PLINTH_Y + 0.42; // 0.64 (top wheel bogie)
const LEG_H = GIRDER_Y - 0.22 - LEG_BOT_Y; // 4.52 m

/** Hash deterministik ringan untuk variasi penumpukan billet alami yang konsisten tiap reload. */
function detHash(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Geometri profil I-Beam sejati (ExtrudeGeometry + Bevel halus), terpusat di origin sepanjang sumbu Z lokal.
 * width = lebar flens (X), height = tinggi profil (Y), length = panjang ekstrusi (Z).
 */
function createBeveledIBeamGeometry(length, height, flangeW, flangeT, webT, bevel = 0.014) {
  const hw = flangeW / 2;
  const hh = height / 2;
  const hweb = webT / 2;
  const innerY = hh - flangeT;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, -innerY);
  shape.lineTo(hweb, -innerY);
  shape.lineTo(hweb, innerY);
  shape.lineTo(hw, innerY);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.lineTo(-hw, innerY);
  shape.lineTo(-hweb, innerY);
  shape.lineTo(-hweb, -innerY);
  shape.lineTo(-hw, -innerY);
  shape.closePath();

  const bThick = Math.min(bevel, length * 0.05);
  const depth = Math.max(0.05, length - bThick * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bThick,
    bevelSize: bevel * 0.65,
    bevelOffset: 0,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Geometri billet persegi ber-chamfer/bevel (ExtrudeGeometry) agar sudut baja AISI 1045
 * menangkap pantulan Rim Light realistis di Dark Studio. Terbentang sepanjang sumbu X lokal.
 */
function createBeveledBilletGeometry(length, secSize, chamfer = 0.024) {
  const hs = secSize / 2;
  const c = Math.min(chamfer, hs * 0.35);
  const shape = new THREE.Shape();
  shape.moveTo(-hs + c, -hs);
  shape.lineTo(hs - c, -hs);
  shape.lineTo(hs, -hs + c);
  shape.lineTo(hs, hs - c);
  shape.lineTo(hs - c, hs);
  shape.lineTo(-hs + c, hs);
  shape.lineTo(-hs, hs - c);
  shape.lineTo(-hs, -hs + c);
  shape.closePath();

  const endBevel = 0.018;
  const depth = Math.max(0.1, length - endBevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: endBevel,
    bevelSize: 0.008,
    bevelOffset: 0,
    bevelSegments: 1,
  });
  // Putar agar panjang ekstrusi mengarah sepanjang sumbu X
  geo.rotateY(Math.PI / 2);
  geo.translate(-depth / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Rakitan Pulley Sheave Block + Forged Steel C-Hook untuk Gantry Crane CR-101. */
function ForgedHookAssembly({ position }) {
  return (
    <group position={position}>
      {/* Housing pulley sheave block ber-guard */}
      <Box size={[0.24, 0.28, 0.2]} position={[0, 0.16, 0]} color={C.craneYellow} metalness={0.28} roughness={0.48} castShadow={false} />
      <Box size={[0.26, 0.05, 0.22]} position={[0, 0.28, 0]} color={C.slate800} metalness={0.65} roughness={0.4} castShadow={false} />
      <Cyl radius={0.08} height={0.24} axis="x" position={[0, 0.16, 0]} color={C.slate800} metalness={0.72} roughness={0.34} castShadow={false} />
      {/* Shank & pin pengunci */}
      <Cyl radius={0.036} height={0.14} axis="y" position={[0, -0.02, 0]} color={C.steelBrushed} metalness={0.88} roughness={0.24} castShadow={false} />
      {/* Kait baja tempa (C-hook) */}
      <mesh position={[0, -0.14, 0]} rotation={[0, Math.PI / 2, Math.PI * 0.72]} castShadow={false}>
        <torusGeometry args={[0.095, 0.028, 8, 16, Math.PI * 1.45]} />
        <meshStandardMaterial color={C.slate700} metalness={0.78} roughness={0.32} />
      </mesh>
    </group>
  );
}

/** 1. Gantry Crane CR-101 (20 Ton) Berprofil I-Beam (ExtrudeGeometry) + Rel Lantai + Trolley + Beacon Amber */
const BilletYardGantryCrane = memo(function BilletYardGantryCrane({ billetGeo }) {
  const bridgeRef = useRef();
  const trolleyRef = useRef();
  const beaconMatRef = useRef();
  const lastSimTimeRef = useRef(-1);
  const castTex = useMemo(() => getCastIronTextures(2, 2), []);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);
  const paintTex = useMemo(() => getIndustrialPaintTextures(2, 2), []);

  // Geometri I-Beam ExtrudeGeometry ber-bevel untuk girder jembatan, kaki gantry, & spreader
  const { bridgeGirderGeo, gantryLegGeo, spreaderGeo } = useMemo(
    () => ({
      bridgeGirderGeo: createBeveledIBeamGeometry(SPAN_Z + 0.55, 0.46, 0.3, 0.055, 0.068, 0.014),
      gantryLegGeo: createBeveledIBeamGeometry(LEG_H, 0.28, 0.24, 0.045, 0.055, 0.012),
      spreaderGeo: createBeveledIBeamGeometry(1.9, 0.2, 0.2, 0.036, 0.045, 0.01),
    }),
    [],
  );

  useEffect(
    () => () => {
      bridgeGirderGeo.dispose();
      gantryLegGeo.dispose();
      spreaderGeo.dispose();
    },
    [bridgeGirderGeo, gantryLegGeo, spreaderGeo],
  );

  const diagAngle = Math.atan2(1.12, 2.2);
  const diagLen = Math.hypot(1.12, 2.2);

  // Pool komponen berulang: klip rel lantai, baut rel, rib penguat girder, marka kuning kaki, roda/flens bogie, bracing, & kabel trolley
  const {
    railClips,
    railBolts,
    girderStiffeners,
    legHazardBands,
    bogieWheels,
    bogieFlanges,
    xBraces,
    kneeBraces,
    trolleyWheels,
    drumGrooves,
    slingCables,
  } = useMemo(() => {
    const clips = [];
    const rBolts = [];
    const stiffs = [];
    const hazard = [];
    const bWheels = [];
    const bFlanges = [];
    const braces = [];
    const knees = [];
    const wheels = [];
    const grooves = [];
    const cables = [];

    // Klip pelat rel lantai & baut angkur di kedua sisi rel (Z = ±RAIL_Z)
    const clipCount = 13;
    for (let i = 0; i < clipCount; i++) {
      const rx = RAIL_X0 + 0.2 + (i * (RAIL_LEN - 0.4)) / (clipCount - 1);
      for (const zSide of [-1, 1]) {
        const rz = zSide * RAIL_Z;
        clips.push({ position: [rx, PLINTH_Y + 0.02, rz] });
        rBolts.push({ position: [rx, PLINTH_Y + 0.052, rz - 0.13] });
        rBolts.push({ position: [rx, PLINTH_Y + 0.052, rz + 0.13] });
      }
    }

    // Rib penguat web sepanjang kedua I-beam girder jembatan
    const stiffCount = 10;
    for (let i = 0; i <= stiffCount; i++) {
      const z = -RAIL_Z + 0.4 + (i * (SPAN_Z - 0.8)) / stiffCount;
      stiffs.push({ position: [-0.46, GIRDER_Y, z] });
      stiffs.push({ position: [0.46, GIRDER_Y, z] });
    }

    // Garis marka peringatan kuning redup, 4 roda bogie ber-flens, 8 X-bracing, & 4 knee braces (InstancedMesh)
    for (const zSide of [-1, 1]) {
      const rz = zSide * RAIL_Z;
      for (const lx of [-0.56, 0.56]) {
        for (const hy of [0.82, 1.12, 1.42]) {
          hazard.push({ position: [lx, hy, rz] });
        }
      }
      for (const wx of [-0.72, 0.72]) {
        bWheels.push({ position: [wx, PLINTH_Y + 0.23, rz], rotation: [Math.PI / 2, 0, 0] });
        bFlanges.push({ position: [wx, PLINTH_Y + 0.23, rz + 0.068], rotation: [Math.PI / 2, 0, 0] });
        bFlanges.push({ position: [wx, PLINTH_Y + 0.23, rz - 0.068], rotation: [Math.PI / 2, 0, 0] });
      }
      for (const cy of [LEG_BOT_Y + 1.25, LEG_BOT_Y + 3.35]) {
        braces.push({ position: [0, cy, rz], rotation: [0, 0, diagAngle] });
        braces.push({ position: [0, cy, rz], rotation: [0, 0, -diagAngle] });
      }
      for (const kx of [-0.46, 0.46]) {
        knees.push({ position: [kx, GIRDER_Y - 0.55, rz - zSide * 0.42], rotation: [zSide * 0.65, 0, 0] });
      }
    }

    // 4 roda bogie trolley baja di atas rel girder
    for (const gx of [-0.46, 0.46]) {
      for (const gz of [-0.44, 0.44]) {
        wheels.push({ position: [gx, GIRDER_Y + 0.34, gz], rotation: [0, 0, Math.PI / 2] });
      }
    }

    // Cincin alur kabel pada winch drum
    for (let g = -3; g <= 3; g++) {
      grooves.push({ position: [0, GIRDER_Y + 0.68, g * 0.095], rotation: [Math.PI / 2, 0, 0] });
    }

    // 4 kabel baja tipis dari drum hoist ke kedua sheave block
    for (const dz of [-0.46, 0.46]) {
      for (const dx of [-0.065, 0.065]) {
        cables.push({ position: [dx, GIRDER_Y - 0.52, dz] });
      }
    }

    return {
      railClips: clips,
      railBolts: rBolts,
      girderStiffeners: stiffs,
      legHazardBands: hazard,
      bogieWheels: bWheels,
      bogieFlanges: bFlanges,
      xBraces: braces,
      kneeBraces: knees,
      trolleyWheels: wheels,
      drumGrooves: grooves,
      slingCables: cables,
    };
  }, [diagAngle]);

  // Animasi gantry crane & trolley sinkron simState.simTime + kedip lembut beacon amber
  useFrame(() => {
    const t = simState.simTime;
    if (lastSimTimeRef.current === t) return;
    lastSimTimeRef.current = t;
    if (bridgeRef.current) {
      bridgeRef.current.position.x = -30.1 + Math.sin(t * 0.24) * 1.55;
    }
    if (trolleyRef.current) {
      trolleyRef.current.position.z = Math.sin(t * 0.36) * 2.75;
    }
    if (beaconMatRef.current) {
      beaconMatRef.current.emissiveIntensity = 1.35 + 1.85 * (0.5 + 0.5 * Math.sin(t * 4.2));
    }
  });

  return (
    <group>
      {/* Rel Lantai Gantry Crane (Crane Rail Track pada Z = ±5.66, berpijak di PLINTH_Y) */}
      {[-RAIL_Z, RAIL_Z].map((rz) => (
        <group key={rz}>
          <Box
            size={[RAIL_LEN, 0.055, 0.24]}
            position={[RAIL_CX, PLINTH_Y + 0.0275, rz]}
            color={C.slate800}
            metalness={0.65}
            roughness={0.44}
            castShadow={false}
          />
          <Box
            size={[RAIL_LEN, 0.085, 0.095]}
            position={[RAIL_CX, PLINTH_Y + 0.095, rz]}
            color="#7A8A9E"
            metalness={0.55}
            roughness={0.58}
            envMapIntensity={0.34}
            castShadow={false}
          />
          {/* End-stop bumper di kedua ujung rel */}
          {[RAIL_X0 + 0.08, RAIL_X1 - 0.08].map((bx) => (
            <Box
              key={bx}
              size={[0.16, 0.22, 0.24]}
              position={[bx, PLINTH_Y + 0.14, rz]}
              color="#B45309"
              metalness={0.3}
              roughness={0.5}
              castShadow={false}
            />
          ))}
        </group>
      ))}

      {/* Klip rel & baut angkur rel crane (InstancedMesh) */}
      <Instanced items={railClips} castShadow={false}>
        <boxGeometry args={[0.16, 0.04, 0.36]} />
        <meshStandardMaterial color={C.slate700} metalness={0.68} roughness={0.42} />
      </Instanced>
      <Instanced items={railBolts} castShadow={false}>
        <cylinderGeometry args={[0.02, 0.02, 0.045, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.88} roughness={0.24} />
      </Instanced>

      {/* Portal Gantry Crane CR-101 Bergerak (noBatch agar animasi X mulus) */}
      <group ref={bridgeRef} position={[-30.1, 0, 0]} userData={{ noBatch: true }}>
        {/* 2 Wheel Block Bogies bawah + 4 Kaki I-Beam ExtrudeGeometry + Bracing Diagonal */}
        {[-1, 1].map((zSide) => {
          const rz = zSide * RAIL_Z;
          return (
            <group key={zSide} position={[0, 0, rz]}>
              {/* Wheel block sill beam / end carriage */}
              <Box
                size={[1.98, 0.26, 0.34]}
                position={[0, PLINTH_Y + 0.33, 0]}
                color={C.slate700}
                metalness={0.62}
                roughness={0.42}
                envMapIntensity={1.22}
                map={castTex.map}
                roughnessMap={castTex.roughnessMap}
                bumpMap={castTex.bumpMap}
                bumpScale={0.01}
                castShadow={false}
              />
              {/* Motor penggerak wheel block */}
              <Cyl
                radius={0.1}
                height={0.28}
                axis="x"
                position={[0.78, PLINTH_Y + 0.36, zSide * 0.24]}
                color={C.motor}
                metalness={0.28}
                roughness={0.5}
                castShadow={false}
              />
              {/* 2 Kaki Penyangga Berprofil I-Beam (ExtrudeGeometry ber-bevel, vertikal sumbu Y) */}
              {[-0.56, 0.56].map((lx) => (
                <mesh
                  key={lx}
                  geometry={gantryLegGeo}
                  position={[lx, LEG_BOT_Y + LEG_H / 2, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                  castShadow={false}
                >
                  <meshStandardMaterial
                    color={C.craneYellow}
                    metalness={0.32}
                    roughness={0.48}
                    envMapIntensity={1.08}
                    roughnessMap={paintTex.roughnessMap}
                    bumpMap={paintTex.bumpMap}
                    bumpScale={0.008}
                  />
                </mesh>
              ))}
              {/* Balok pengikat tengah antar kaki & balok mahkota atas kaki (end-cap beam) */}
              <Box size={[1.18, 0.1, 0.14]} position={[0, LEG_BOT_Y + LEG_H * 0.5, 0]} color={C.slate700} metalness={0.62} roughness={0.44} castShadow={false} />
              <Box size={[1.55, 0.2, 0.34]} position={[0, GIRDER_Y - 0.24, 0]} color={C.slate700} metalness={0.64} roughness={0.42} castShadow={false} />
            </group>
          );
        })}

        {/* 4 Roda bogie baja, 8 flens roda, 8 X-bracing diagonal, & 4 knee braces (InstancedMesh hemat 20 draw call) */}
        <Instanced items={bogieWheels} castShadow={false}>
          <cylinderGeometry args={[0.125, 0.125, 0.14, 16]} />
          <meshStandardMaterial
            color={C.steelBrushed}
            metalness={0.88}
            roughness={0.24}
            envMapIntensity={1.58}
            map={brushedTex.map}
            roughnessMap={brushedTex.roughnessMap}
            bumpMap={brushedTex.bumpMap}
            bumpScale={0.008}
          />
        </Instanced>
        <Instanced items={bogieFlanges} castShadow={false}>
          <cylinderGeometry args={[0.148, 0.148, 0.03, 16]} />
          <meshStandardMaterial color={C.slate800} metalness={0.7} roughness={0.38} />
        </Instanced>
        <Instanced items={xBraces} castShadow={false}>
          <boxGeometry args={[0.075, diagLen, 0.075]} />
          <meshStandardMaterial color={C.slate600} metalness={0.64} roughness={0.42} />
        </Instanced>
        <Instanced items={kneeBraces} castShadow={false}>
          <boxGeometry args={[0.14, 0.12, 1.1]} />
          <meshStandardMaterial color={C.slate700} metalness={0.62} roughness={0.44} />
        </Instanced>

        {/* Garis marka peringatan gelap-kuning pada bagian bawah kaki crane (InstancedMesh) */}
        <Instanced items={legHazardBands} castShadow={false}>
          <boxGeometry args={[0.295, 0.11, 0.255]} />
          <meshStandardMaterial color="#0F172A" metalness={0.28} roughness={0.6} />
        </Instanced>

        {/* Double Bridge Girders Berprofil I-Beam (ExtrudeGeometry ber-bevel halus) */}
        {[-0.46, 0.46].map((gx) => (
          <group key={gx}>
            <mesh geometry={bridgeGirderGeo} position={[gx, GIRDER_Y, 0]} castShadow={false}>
              <meshStandardMaterial
                color={C.craneYellow}
                metalness={0.32}
                roughness={0.46}
                envMapIntensity={1.08}
                roughnessMap={paintTex.roughnessMap}
                bumpMap={paintTex.bumpMap}
                bumpScale={0.008}
              />
            </mesh>
            {/* Rel troli baja poles di atas girder */}
            <Box
              size={[0.075, 0.055, SPAN_Z + 0.25]}
              position={[gx, GIRDER_Y + 0.255, 0]}
              color={C.steelBrushed}
              metalness={0.88}
              roughness={0.24}
              envMapIntensity={1.58}
              map={brushedTex.map}
              roughnessMap={brushedTex.roughnessMap}
              bumpMap={brushedTex.bumpMap}
              bumpScale={0.007}
              castShadow={false}
            />
          </group>
        ))}

        {/* Rib penguat web double girder (InstancedMesh) */}
        <Instanced items={girderStiffeners} castShadow={false}>
          <boxGeometry args={[0.28, 0.34, 0.04]} />
          <meshStandardMaterial color={C.slate700} metalness={0.64} roughness={0.42} />
        </Instanced>

        {/* Unit Trolley Hoist + Winch Drum + Kabel + Pulley + Hook + Beacon Amber */}
        <group ref={trolleyRef} position={[0, 0, 0]} userData={{ noBatch: true }}>
          {/* Rangka bogie trolley */}
          <Box size={[1.26, 0.18, 1.2]} position={[0, GIRDER_Y + 0.44, 0]} color={C.slate800} metalness={0.66} roughness={0.4} castShadow={false} />
          <Instanced items={trolleyWheels} castShadow={false}>
            <cylinderGeometry args={[0.085, 0.085, 0.11, 12]} />
            <meshStandardMaterial
              color={C.steelBrushed}
              metalness={0.9}
              roughness={0.22}
              envMapIntensity={1.58}
              map={brushedTex.map}
              roughnessMap={brushedTex.roughnessMap}
              bumpMap={brushedTex.bumpMap}
              bumpScale={0.008}
            />
          </Instanced>

          {/* Winch Drum kabel beralur + rumah motor + gearbox hoist */}
          <Cyl
            radius={0.2}
            height={0.72}
            axis="z"
            position={[0, GIRDER_Y + 0.68, 0]}
            color={C.steelBrushed}
            metalness={0.86}
            roughness={0.26}
            envMapIntensity={1.55}
            map={brushedTex.map}
            roughnessMap={brushedTex.roughnessMap}
            bumpMap={brushedTex.bumpMap}
            bumpScale={0.009}
            castShadow={false}
          />
          <Instanced items={drumGrooves} castShadow={false}>
            <cylinderGeometry args={[0.212, 0.212, 0.022, 16]} />
            <meshStandardMaterial color={C.slate700} metalness={0.72} roughness={0.38} />
          </Instanced>
          <Cyl radius={0.17} height={0.44} axis="x" position={[0.46, GIRDER_Y + 0.68, 0.2]} color={C.motor} metalness={0.3} roughness={0.48} castShadow={false} />
          <Box size={[0.32, 0.32, 0.36]} position={[-0.4, GIRDER_Y + 0.68, 0]} color={C.craneOrange} metalness={0.28} roughness={0.48} castShadow={false} />

          {/* Lampu suar peringatan (Amber Beacon redup kontras di Dark Mode) */}
          <group position={[0.46, GIRDER_Y + 0.96, -0.36]}>
            <Cyl radius={0.028} height={0.2} position={[0, 0, 0]} color={C.slate700} castShadow={false} />
            <mesh position={[0, 0.14, 0]} castShadow={false}>
              <cylinderGeometry args={[0.055, 0.062, 0.11, 12]} />
              <meshStandardMaterial
                ref={beaconMatRef}
                color="#FBBF24"
                emissive="#F59E0B"
                emissiveIntensity={2.3}
                roughness={0.25}
                metalness={0.15}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* 4 kabel baja tipis (InstancedMesh) */}
          <Instanced items={slingCables} castShadow={false}>
            <cylinderGeometry args={[0.016, 0.016, 2.1, 8]} />
            <meshStandardMaterial color={C.slate400} metalness={0.82} roughness={0.32} />
          </Instanced>

          {/* Dual pulley sheave block & forged steel hooks */}
          <ForgedHookAssembly position={[0, GIRDER_Y - 1.56, -0.46]} />
          <ForgedHookAssembly position={[0, GIRDER_Y - 1.56, 0.46]} />

          {/* Spreader beam I-Beam ExtrudeGeometry */}
          <mesh geometry={spreaderGeo} position={[0, GIRDER_Y - 1.85, 0]} castShadow={false}>
            <meshStandardMaterial
              color={C.craneYellow}
              metalness={0.32}
              roughness={0.48}
              envMapIntensity={1.08}
              roughnessMap={paintTex.roughnessMap}
              bumpMap={paintTex.bumpMap}
              bumpScale={0.007}
            />
          </mesh>

          {/* Muatan 2 batang billet ber-bevel di bawah spreader */}
          <group position={[0, GIRDER_Y - 2.14, 0]}>
            {[-0.24, 0.24].map((bz) => (
              <mesh key={bz} geometry={billetGeo} position={[0, 0, bz]} scale={[0.85, 0.92, 0.92]} castShadow={false}>
                <meshStandardMaterial color={C.billet} metalness={0.58} roughness={0.52} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
});

/** 3. Detail Meja Rol Awal (Charging Roller Table X = -33.75..-23.75, Z = 0) */
const ChargingRollerTableDetails = memo(function ChargingRollerTableDetails() {
  const cyl10 = useMemo(() => getUnitCylinderGeometry(10), []);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);
  const castTex = useMemo(() => getCastIronTextures(2, 1), []);

  const {
    shaftEnds,
    pillowBlocks,
    pillowBolts,
    motorHoods,
    guideBrackets,
  } = useMemo(() => {
    const shafts = [];
    const blocks = [];
    const bolts = [];
    const hoods = [];
    const brackets = [];

    // Sinkron tepat dengan 21 rol pada segmen MainLine [-34, -23.5] (pitch 0.5 m -> x = -33.75 + i*0.5)
    for (let i = 0; i < 21; i++) {
      const rx = -33.75 + i * 0.5;
      // Ujung poros menonjol di kedua sisi bearing (Z = ±0.76)
      shafts.push({ position: [rx, ROLLER_Y, -0.76], rotation: [Math.PI / 2, 0, 0], scale: [0.036, 0.22, 0.036] });
      shafts.push({ position: [rx, ROLLER_Y, 0.76], rotation: [Math.PI / 2, 0, 0], scale: [0.036, 0.22, 0.036] });

      // Pillow-block bearing housing kiri (-Z) & kanan (+Z) + baut pengikat
      for (const zSide of [-1, 1]) {
        const bz = zSide * 0.68;
        blocks.push({ position: [rx, ROLLER_Y + 0.015, bz] });
        bolts.push({ position: [rx - 0.075, ROLLER_Y - 0.035, bz] });
        bolts.push({ position: [rx + 0.075, ROLLER_Y - 0.035, bz] });
      }

      // Tutup pelindung motor & bevel gearbox di sisi penggerak utara (-Z = -0.98) tiap 2 rol
      if (i % 2 === 0) {
        hoods.push({ position: [rx, ROLLER_Y - 0.02, -0.98] });
      }
    }

    // Braket pemegang side guides sepanjang meja rol awal
    for (let x = -33.2; x <= -24.2; x += 1.5) {
      brackets.push({ position: [x, LINE_Y - 0.06, -0.52] });
      // Sisakan bukaan di sisi +Z pada X ∈ [-25.1, -24.1] untuk pelat pendorong Hydraulic Pusher
      if (x < -25.2) {
        brackets.push({ position: [x, LINE_Y - 0.06, 0.52] });
      }
    }

    return {
      shaftEnds: shafts,
      pillowBlocks: blocks,
      pillowBolts: bolts,
      motorHoods: hoods,
      guideBrackets: brackets,
    };
  }, []);

  return (
    <group>
      {/* Ujung poros (shaft ends) roller awal (InstancedMesh, anti-silau) */}
      <Instanced items={shaftEnds} castShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <meshStandardMaterial
          color="#7A8A9E"
          metalness={0.55}
          roughness={0.58}
          envMapIntensity={0.34}
          map={brushedTex.map}
          bumpMap={brushedTex.bumpMap}
          bumpScale={0.007}
        />
      </Instanced>

      {/* Rumah bearing block (pillow block) di kedua rel meja rol awal (InstancedMesh) */}
      <Instanced items={pillowBlocks} castShadow={false}>
        <boxGeometry args={[0.2, 0.14, 0.16]} />
        <meshStandardMaterial
          color="#2B3647"
          metalness={0.48}
          roughness={0.6}
          envMapIntensity={0.32}
          bumpMap={castTex.bumpMap}
          bumpScale={0.008}
        />
      </Instanced>
      <Instanced items={pillowBolts} castShadow={false}>
        <cylinderGeometry args={[0.016, 0.016, 0.04, 6]} />
        <meshStandardMaterial color="#8898AC" metalness={0.56} roughness={0.56} envMapIntensity={0.35} />
      </Instanced>

      {/* Tutup pelindung motor/gearbox sisi penggerak (-Z) (InstancedMesh) */}
      <Instanced items={motorHoods} castShadow={false}>
        <boxGeometry args={[0.28, 0.24, 0.34]} />
        <meshStandardMaterial color={C.motor} metalness={0.24} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>

      {/* Side guides pemandu arah billet menuju mulut Z2 Reheating Furnace */}
      <Box size={[9.6, 0.16, 0.05]} position={[-28.8, LINE_Y + 0.01, -0.36]} color="#475569" metalness={0.48} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
      {/* Side guide sisi +Z berhenti sebelum zona dorong Hydraulic Pusher (X = -25.15) */}
      <Box size={[8.4, 0.16, 0.05]} position={[-29.4, LINE_Y + 0.01, 0.36]} color="#475569" metalness={0.48} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
      {/* Corong miring masuk (entry flare guides) di ujung barat (-33.7) */}
      <Box size={[0.42, 0.16, 0.045]} position={[-33.75, LINE_Y + 0.01, -0.44]} rotation={[0, -0.35, 0]} color={C.orange} metalness={0.24} roughness={0.58} envMapIntensity={0.34} castShadow={false} />
      <Box size={[0.42, 0.16, 0.045]} position={[-33.75, LINE_Y + 0.01, 0.44]} rotation={[0, 0.35, 0]} color={C.orange} metalness={0.24} roughness={0.58} envMapIntensity={0.34} castShadow={false} />

      {/* Braket penopang side guides (InstancedMesh) */}
      <Instanced items={guideBrackets} castShadow={false}>
        <boxGeometry args={[0.09, 0.24, 0.28]} />
        <meshStandardMaterial color="#3B4758" metalness={0.48} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>
    </group>
  );
});

function BilletYard({ kapasitas = 40 }) {
  const pusherPistonRef = useRef();
  const lastSimTimeRef = useRef(-1);
  const layers = 3 + Math.round((kapasitas - 20) / 20); // 3..5 lapis mengikuti kapasitas
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);

  // Geometri billet persegi ber-chamfer/bevel bersama (dipakai InstancedMesh yard & muatan crane)
  const BILLET_H = 0.295;
  const billetGeo = useMemo(() => createBeveledBilletGeometry(5.4, BILLET_H, 0.024), []);
  useEffect(() => () => billetGeo.dispose(), [billetGeo]);

  // Siklus dorongan halus batang piston charging pusher (early-exit saat pause)
  useFrame(() => {
    const t = simState.simTime;
    const g = pusherPistonRef.current;
    if (!g || lastSimTimeRef.current === t) return;
    lastSimTimeRef.current = t;
    const stroke = (0.5 - 0.5 * Math.cos(t * 1.15)) * 0.22;
    g.position.z = -stroke;
  });

  const DUNNAGE_H = 0.16;
  const SPACER_H = 0.045;
  const LAYER_PITCH = BILLET_H + SPACER_H;
  const BASE_TOP = PLINTH_Y + DUNNAGE_H; // 0.38

  const {
    billets,
    spacers,
    dunnageFlanges,
    dunnageWebs,
    skidBaseplates,
    skidAnchorBolts,
    stanchions,
    bollards,
    bollardCaps,
    guardRails,
  } = useMemo(() => {
    const bItems = [];
    const spItems = [];
    const dfItems = [];
    const dwItems = [];
    const sbItems = [];
    const boltItems = [];
    const stItems = [];
    const bolItems = [];
    const bolCaps = [];
    const railItems = [];

    const s = 0.36;
    const dunnageXs = [-32.4, -30.2, -28.0];
    const stackH = layers * LAYER_PITCH + 0.16;

    let bIdx = 0;
    for (const zc of [-3.7, 3.7]) {
      // Balok penyangga baja (skid/dunnage I-beam) + baseplate + baut angkur (InstancedMesh)
      for (const x of dunnageXs) {
        dfItems.push({ position: [x, PLINTH_Y + 0.02, zc] });
        dfItems.push({ position: [x, PLINTH_Y + DUNNAGE_H - 0.02, zc] });
        dwItems.push({ position: [x, PLINTH_Y + DUNNAGE_H / 2, zc] });

        for (const dz of [-1.42, 1.42]) {
          sbItems.push({ position: [x, PLINTH_Y + 0.015, zc + dz] });
          for (const bdx of [-0.15, 0.15]) {
            for (const bdz of [-0.11, 0.11]) {
              boltItems.push({ position: [x + bdx, PLINTH_Y + 0.042, zc + dz + bdz] });
            }
          }
        }
      }

      // Tiang penahan (retainer stanchions) di tepi luar & dalam tumpukan billet
      for (const x of [-32.4, -28.0]) {
        stItems.push({ position: [x, PLINTH_Y + stackH / 2, zc - 1.48] });
        stItems.push({ position: [x, PLINTH_Y + stackH / 2, zc + 1.48] });
      }

      // Tumpukan billet ber-bevel dengan variasi penumpukan tipis alami (tetap rapi sesuai grid)
      for (let layer = 0; layer < layers; layer++) {
        const perLayer = 7 - (layer % 2);
        const yBillet = BASE_TOP + BILLET_H / 2 + layer * LAYER_PITCH;
        for (let i = 0; i < perLayer; i++) {
          const jitterX = (detHash(bIdx * 3 + 1) - 0.5) * 0.08;
          const jitterYaw = (detHash(bIdx * 3 + 2) - 0.5) * 0.012;
          bItems.push({
            position: [-30.2 + jitterX, yBillet, zc + (i - (perLayer - 1) / 2) * s],
            rotation: [0, jitterYaw, 0],
          });
          bIdx++;
        }
        if (layer < layers - 1) {
          const ySpacer = BASE_TOP + BILLET_H + SPACER_H / 2 + layer * LAYER_PITCH;
          for (const sx of [-32.2, -30.2, -28.2]) {
            spItems.push({ position: [sx, ySpacer, zc] });
          }
        }
      }

      // Bollard pembatas & pagar rendah di tepi area simpan billet (Z = zc ± 1.62)
      const zOuter = zc < 0 ? zc - 1.62 : zc + 1.62;
      const zInner = zc < 0 ? zc + 1.62 : zc - 1.62;
      const bolXs = [-33.4, -31.8, -30.2, -28.6, -27.0];
      for (const bx of bolXs) {
        bolItems.push({ position: [bx, PLINTH_Y + 0.36, zOuter] });
        bolCaps.push({ position: [bx, PLINTH_Y + 0.64, zOuter] });
      }
      // Bollard sudut di sisi dalam (menghadap roller table)
      for (const bx of [-33.4, -27.0]) {
        bolItems.push({ position: [bx, PLINTH_Y + 0.36, zInner] });
        bolCaps.push({ position: [bx, PLINTH_Y + 0.64, zInner] });
      }
      // Rel pagar rendah menghubungkan bollard sisi luar yard
      railItems.push({ position: [-30.2, PLINTH_Y + 0.52, zOuter], scale: [6.4, 0.045, 0.045] });
      railItems.push({ position: [-30.2, PLINTH_Y + 0.28, zOuter], scale: [6.4, 0.036, 0.036] });
    }

    return {
      billets: bItems,
      spacers: spItems,
      dunnageFlanges: dfItems,
      dunnageWebs: dwItems,
      skidBaseplates: sbItems,
      skidAnchorBolts: boltItems,
      stanchions: stItems,
      bollards: bolItems,
      bollardCaps: bolCaps,
      guardRails: railItems,
    };
  }, [layers, BASE_TOP, LAYER_PITCH]);

  return (
    <group>
      {/* 1. Gantry Crane CR-101 Berprofil I-Beam + Rel Lantai + Trolley + Beacon Amber */}
      <BilletYardGantryCrane billetGeo={billetGeo} />

      {/* 2. Garis marka pembatas area simpan billet (0.008 m di atas PLINTH_Y, bebas z-fighting) */}
      {[-3.7, 3.7].map((zc) => (
        <group key={zc}>
          <Box size={[6.6, 0.012, 0.08]} position={[-30.2, PLINTH_Y + 0.006, zc - 1.62]} color="#B45309" metalness={0.08} roughness={0.72} castShadow={false} />
          <Box size={[6.6, 0.012, 0.08]} position={[-30.2, PLINTH_Y + 0.006, zc + 1.62]} color="#B45309" metalness={0.08} roughness={0.72} castShadow={false} />
        </group>
      ))}

      {/* Balok penyangga baja (skid/dunnage I-beam) + pelat dasar + baut angkur (InstancedMesh) */}
      <Instanced items={dunnageFlanges} castShadow={false}>
        <boxGeometry args={[0.3, 0.04, 2.95]} />
        <meshStandardMaterial color={C.steelCast} metalness={0.68} roughness={0.4} />
      </Instanced>
      <Instanced items={dunnageWebs} castShadow={false}>
        <boxGeometry args={[0.1, DUNNAGE_H - 0.08, 2.95]} />
        <meshStandardMaterial color={C.slate600} metalness={0.68} roughness={0.42} />
      </Instanced>
      <Instanced items={skidBaseplates} castShadow={false}>
        <boxGeometry args={[0.42, 0.03, 0.34]} />
        <meshStandardMaterial color={C.slate800} metalness={0.7} roughness={0.42} />
      </Instanced>
      <Instanced items={skidAnchorBolts} castShadow={false}>
        <cylinderGeometry args={[0.02, 0.02, 0.042, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.88} roughness={0.24} />
      </Instanced>

      {/* Tiang penahan baja di sisi tumpukan (InstancedMesh) */}
      <Instanced items={stanchions} castShadow={false}>
        <boxGeometry args={[0.12, layers * LAYER_PITCH + 0.16, 0.12]} />
        <meshStandardMaterial color={C.craneYellow} metalness={0.28} roughness={0.52} />
      </Instanced>

      {/* Pembatas area simpan: Bollard & pagar rendah (InstancedMesh) */}
      <Instanced items={bollards} castShadow={false}>
        <cylinderGeometry args={[0.058, 0.064, 0.72, 10]} />
        <meshStandardMaterial color={C.slate700} metalness={0.62} roughness={0.44} />
      </Instanced>
      <Instanced items={bollardCaps} castShadow={false}>
        <cylinderGeometry args={[0.061, 0.061, 0.14, 10]} />
        <meshStandardMaterial color="#D97706" metalness={0.26} roughness={0.5} />
      </Instanced>
      <Instanced items={guardRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color={C.slate500} metalness={0.65} roughness={0.4} />
      </Instanced>

      {/* Spacer baja datar antar-lapis billet (InstancedMesh) */}
      <Instanced items={spacers} castShadow={false}>
        <boxGeometry args={[0.12, SPACER_H, 2.65]} />
        <meshStandardMaterial color="#64748B" metalness={0.52} roughness={0.58} envMapIntensity={0.34} />
      </Instanced>

      {/* Tumpukan billet AISI 1045 ber-bevel (ExtrudeGeometry + InstancedMesh) */}
      <Instanced items={billets} castShadow>
        <primitive object={billetGeo} attach="geometry" />
        <meshStandardMaterial
          color={C.billet}
          metalness={0.6}
          roughness={0.5}
          envMapIntensity={1.28}
          roughnessMap={brushedTex.roughnessMap}
          bumpMap={brushedTex.bumpMap}
          bumpScale={0.008}
        />
      </Instanced>

      {/* 3. Detail Meja Rol Awal (Charging Roller Table: shaft, pillow blocks, side guides, motor hoods) */}
      <ChargingRollerTableDetails />

      {/* 4. Unit Hydraulic Charging Pusher (X = -24.6, Z = +1.6) berpijak solid di PLINTH_Y */}
      <group position={[-24.6, 0, 1.6]}>
        <BeveledSlab width={1.36} depth={1.95} height={0.12} bevel={0.025} yBottom={PLINTH_Y} color={C.concrete} />
        <Box size={[1.18, 0.44, 1.72]} position={[0, PLINTH_Y + 0.12 + 0.22, 0]} color={C.slate600} metalness={0.62} roughness={0.44} />
        {[-0.48, 0, 0.48].map((rx) => (
          <Box key={rx} size={[0.07, 0.42, 1.8]} position={[rx, PLINTH_Y + 0.34, 0]} color={C.slate700} metalness={0.65} roughness={0.42} castShadow={false} />
        ))}
        <Cyl radius={0.14} height={1.15} axis="z" position={[0, LINE_Y, 0.22]} color={C.orange} metalness={0.28} roughness={0.48} />
        <Cyl radius={0.18} height={0.08} axis="z" position={[0, LINE_Y, -0.34]} color={C.slate700} metalness={0.65} roughness={0.4} castShadow={false} />
        <group ref={pusherPistonRef} userData={{ noBatch: true }}>
          <Cyl radius={0.065} height={0.68} axis="z" position={[0, LINE_Y, -0.66]} color={C.steelBrushed} metalness={0.88} roughness={0.22} castShadow={false} />
          <Box size={[0.85, 0.26, 0.1]} position={[0, LINE_Y, -0.96]} color={C.slate700} metalness={0.65} roughness={0.42} castShadow={false} />
        </group>
        <Cyl radius={0.16} height={0.44} axis="y" position={[0.36, PLINTH_Y + 0.78, 0.48]} color={C.motor} metalness={0.28} roughness={0.5} castShadow={false} />
      </group>
    </group>
  );
}

export default memo(BilletYard);
