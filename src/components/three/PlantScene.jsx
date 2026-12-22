import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setR3FDriverMounted, stepSimulation } from '../../simulation/simulationStore';
import BilletYard from './BilletYard';
import ReheatingFurnace from './ReheatingFurnace';
import Descaler from './Descaler';
import RollingMill from './RollingMill';
import CoolingBed from './CoolingBed';
import BundlingWarehouse from './BundlingWarehouse';
import MovingBillets from './MovingBillets';
import PlantArchitecture from './PlantArchitecture';
import OverheadCranes from './OverheadCranes';
import FactoryEnvironment from './FactoryEnvironment';
import ZoneLabels3D from './ZoneLabels3D';
import DimensionLines3D from './DimensionLines3D';
import ThermalModeController from './ThermalModeController';
import SelectiveBloomEffect from './SelectiveBloomEffect';
import { MainLine, UtilityNetwork } from './MainLine';
import { BeveledSlab, Instanced, disposeSharedStandardMaterials } from './shared/primitives';
import StaticMeshBatcher from './shared/StaticMeshBatcher';
import { BASE_SLAB_Y, C, PLINTH_Y, STANDS } from './shared/layout';
import {
  disposeProceduralTextures,
  getContactAoRadialTexture,
  getContactAoRectTexture,
  getMainDeckOverlayTextures,
  setProceduralTextureAnisotropy,
} from './shared/proceduralTextures';
import CameraRig, { OVERVIEW_POSITION, OVERVIEW_TARGET } from './CameraRig';
import { PLANT_ZONES } from '../../data/engineeringSpecs';

const PORTAL_FRAME_XS = [-35, -25.5, -13.5, -7, 1, 9, 18.5, 28.5];

/** Ref-count konteks WebGL aktif agar cache tekstur & material dibersihkan otomatis saat keluar tab 3D. */
let activeCanvasMounts = 0;
let cacheCleanupTimer = null;

/**
 * ContactAOLayer — Decal Contact Ambient Occlusion halus di bawah plinth, kolom portal,
 * housing mesin Rolling Mill, Furnace, Descaler, Cooling Bed, Warehouse, dan area utilitas.
 * Memberikan bobot penapakan solid di lantai dengan overhead GPU sangat ringan (2 InstancedMesh).
 */
const ContactAOLayer = memo(function ContactAOLayer({ isMacro, cutaway }) {
  const rectTex = useMemo(() => getContactAoRectTexture(), []);
  const radialTex = useMemo(() => getContactAoRadialTexture(), []);

  const { rectItems, radialItems } = useMemo(() => {
    const rects = [
      // Bayangan penapakan plinth utama tingkat 1 & tingkat 2 di atas lantai dasar
      { position: [0.6, 0.018, -2.0], rotation: [-Math.PI / 2, 0, 0], scale: [74.4, 20.4, 1] },
      { position: [0.5, BASE_SLAB_Y + 0.003, 0.2], rotation: [-Math.PI / 2, 0, 0], scale: [73.4, 15.2, 1] },

      // Z1 Billet Yard stacks, charging roller table, gantry crane rails, & pusher
      { position: [-30.2, PLINTH_Y + 0.004, -3.7], rotation: [-Math.PI / 2, 0, 0], scale: [6.4, 3.6, 1] },
      { position: [-30.2, PLINTH_Y + 0.004, 3.7], rotation: [-Math.PI / 2, 0, 0], scale: [6.4, 3.6, 1] },
      { position: [-28.8, PLINTH_Y + 0.004, 0], rotation: [-Math.PI / 2, 0, 0], scale: [10.8, 2.0, 1] },
      { position: [-30.05, PLINTH_Y + 0.0042, -5.66], rotation: [-Math.PI / 2, 0, 0], scale: [9.0, 0.92, 1] },
      { position: [-30.05, PLINTH_Y + 0.0042, 5.66], rotation: [-Math.PI / 2, 0, 0], scale: [9.0, 0.92, 1] },
      { position: [-24.6, PLINTH_Y + 0.004, 1.6], rotation: [-Math.PI / 2, 0, 0], scale: [1.9, 2.5, 1] },

      // Z2 Reheating Furnace & Recuperator & Stack
      { position: [-19.0, PLINTH_Y + 0.004, 0], rotation: [-Math.PI / 2, 0, 0], scale: [10.4, 7.8, 1] },
      { position: [-16.5, PLINTH_Y + 0.004, -5.3], rotation: [-Math.PI / 2, 0, 0], scale: [4.2, 3.0, 1] },
      { position: [-16.5, BASE_SLAB_Y + 0.004, -7.7], rotation: [-Math.PI / 2, 0, 0], scale: [2.7, 2.7, 1] },

      // Z3 HP Descaler & HP Pump
      { position: [-10.0, PLINTH_Y + 0.004, 0], rotation: [-Math.PI / 2, 0, 0], scale: [3.9, 4.3, 1] },
      { position: [-8.6, PLINTH_Y + 0.004, -6.1], rotation: [-Math.PI / 2, 0, 0], scale: [1.8, 1.9, 1] },

      // Z4 Rolling Mill: plinth gearbox/motor, pinion stand line, 7 stand portal feet, & Crop Shear
      { position: [0.9, PLINTH_Y + 0.004, -4.55], rotation: [-Math.PI / 2, 0, 0], scale: [14.6, 3.9, 1] },
      { position: [0.9, PLINTH_Y + 0.0042, -2.42], rotation: [-Math.PI / 2, 0, 0], scale: [13.8, 1.45, 1] },
      { position: [0.5, PLINTH_Y + 0.004, 0], rotation: [-Math.PI / 2, 0, 0], scale: [1.3, 2.9, 1] },
      { position: [0.5, PLINTH_Y + 0.004, 2.3], rotation: [-Math.PI / 2, 0, 0], scale: [1.8, 1.6, 1] },

      // Z5 Quench Box, Cooling Bed footprint, kabinet kontrol, service catwalk, Cold Shear, & Cooling Tower CT-402
      { position: [9.0, PLINTH_Y + 0.004, 0], rotation: [-Math.PI / 2, 0, 0], scale: [1.9, 2.4, 1] },
      { position: [16.2, PLINTH_Y + 0.004, 2.72], rotation: [-Math.PI / 2, 0, 0], scale: [12.0, 4.6, 1] },
      { position: [10.22, PLINTH_Y + 0.0045, 3.15], rotation: [-Math.PI / 2, 0, 0], scale: [1.25, 1.5, 1] },
      { position: [22.05, PLINTH_Y + 0.0045, 2.6], rotation: [-Math.PI / 2, 0, 0], scale: [1.25, 3.6, 1] },
      { position: [22.4, PLINTH_Y + 0.004, 5.35], rotation: [-Math.PI / 2, 0, 0], scale: [2.0, 2.5, 1] },
      { position: [16.0, BASE_SLAB_Y + 0.004, -9.1], rotation: [-Math.PI / 2, 0, 0], scale: [7.6, 4.5, 1] },

      // Z6 Bundling Machine, Cradle Racks, & Warehouse
      { position: [26.9, PLINTH_Y + 0.004, 5.35], rotation: [-Math.PI / 2, 0, 0], scale: [2.6, 3.1, 1] },
      { position: [25.9, PLINTH_Y + 0.004, 1.0], rotation: [-Math.PI / 2, 0, 0], scale: [3.6, 3.3, 1] },
      { position: [25.9, PLINTH_Y + 0.004, -2.6], rotation: [-Math.PI / 2, 0, 0], scale: [3.6, 3.3, 1] },
      { position: [32.25, PLINTH_Y + 0.004, 0], rotation: [-Math.PI / 2, 0, 0], scale: [8.8, 13.4, 1] },
    ];

    // Contact AO untuk setiap housing kaki stand R1–F4 (kiri & kanan sumbu Z)
    for (const s of STANDS) {
      const w = s.besar ? 1.85 : 1.45;
      const d = s.besar ? 1.25 : 1.05;
      const zOff = s.besar ? 1.0 : 0.86;
      rects.push({ position: [s.x, PLINTH_Y + 0.0045, zOff], rotation: [-Math.PI / 2, 0, 0], scale: [w, d, 1] });
      rects.push({ position: [s.x, PLINTH_Y + 0.0045, -zOff], rotation: [-Math.PI / 2, 0, 0], scale: [w, d, 1] });
    }
    if (!cutaway) {
      rects.push({ position: [0.9, PLINTH_Y + 0.0042, 3.55], rotation: [-Math.PI / 2, 0, 0], scale: [13.5, 1.55, 1] });
    }

    // Contact AO untuk kawasan utilitas belakang (FactoryEnvironment) saat macro
    if (isMacro) {
      rects.push(
        { position: [19.5, 0.052, -15.5], rotation: [-Math.PI / 2, 0, 0], scale: [10.4, 5.9, 1] },
        { position: [-21.4, 0.052, -16.2], rotation: [-Math.PI / 2, 0, 0], scale: [18.4, 6.2, 1] },
        { position: [0.9, 0.052, -15.4], rotation: [-Math.PI / 2, 0, 0], scale: [14.8, 6.5, 1] },
        { position: [5.8, 0.054, -15.4], rotation: [-Math.PI / 2, 0, 0], scale: [3.9, 5.1, 1] },
      );
    }

    // Contact AO radial di pangkal 16 kolom portal bangunan & tangki silinder
    const radials = [
      { position: [-10.0, BASE_SLAB_Y + 0.004, -8.4], rotation: [-Math.PI / 2, 0, 0], scale: [3.5, 3.5, 1] },
    ];
    if (isMacro && !cutaway) {
      for (const x of PORTAL_FRAME_XS) {
        radials.push({ position: [x, PLINTH_Y + 0.0045, -6.3], rotation: [-Math.PI / 2, 0, 0], scale: [1.35, 1.35, 1] });
        radials.push({ position: [x, PLINTH_Y + 0.0045, 6.7], rotation: [-Math.PI / 2, 0, 0], scale: [1.35, 1.35, 1] });
      }
    }

    return { rectItems: rects, radialItems: radials };
  }, [isMacro, cutaway]);

  return (
    <group userData={{ hideInThermal: true, noBatch: true }}>
      <Instanced items={rectItems} castShadow={false} receiveShadow={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={rectTex}
          transparent
          opacity={0.68}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </Instanced>
      <Instanced items={radialItems} castShadow={false} receiveShadow={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={radialTex}
          transparent
          opacity={0.74}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </Instanced>
    </group>
  );
});

/**
 * Lantai pabrik & plinth beton bertingkat ber-bevel tepat di bawah seluruh lini produksi:
 * - Lantai dasar: Y = 0.00 · Grid: Y = 0.015
 * - Plinth Tingkat 1 (Apron kompleks produksi + utilitas belakang): Y = 0.00 -> 0.12 (BASE_SLAB_Y)
 * - Plinth Tingkat 2 (Dek utama lini produksi): Y = 0.12 -> 0.22 (PLINTH_Y)
 * - Lapisan dek PBR prosedural multi-channel (agregat, expansion joint, marka keselamatan, patina aus 04 Rolling Mill) di Y = 0.2225.
 */
const FloorAndPlinth = memo(function FloorAndPlinth({ variant }) {
  const isStudio = variant === 'studio';
  const deckTex = useMemo(() => getMainDeckOverlayTextures(), []);

  const expansionJoints = useMemo(
    () => [-25.0, -13.0, -7.0, 9.0, 23.0].map((x) => ({ position: [x, PLINTH_Y + 0.0038, 0.2] })),
    [],
  );

  return (
    <group userData={{ thermalAmbient: true, noBatch: true }}>
      {/* Lantai utama ruang pabrik dark industrial matte (MeshLambertMaterial hemat GPU) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0, 0]} receiveShadow>
        <planeGeometry args={[240, 160]} />
        <meshLambertMaterial color={isStudio ? '#0E1525' : C.floor} />
      </mesh>

      <Grid
        position={[0.5, 0.015, -1.5]}
        args={[140, 80]}
        cellSize={1}
        cellThickness={0.42}
        cellColor={isStudio ? '#162033' : '#1B2538'}
        sectionSize={5}
        sectionThickness={0.85}
        sectionColor={isStudio ? '#243249' : '#2D3B54'}
        fadeDistance={105}
        fadeStrength={1.6}
      />

      {/* Plinth Beton Tingkat 1 (Apron penuh: X = -35.8..+37.0, Z = -11.4..+7.4, top = 0.12) */}
      <BeveledSlab
        width={72.8}
        depth={18.8}
        height={BASE_SLAB_Y}
        bevel={0.035}
        x={0.6}
        yBottom={0}
        z={-2.0}
        color={C.concrete}
        metalness={0.04}
        roughness={0.9}
        castShadow={false}
        receiveShadow
      />

      {/* Plinth Beton Tingkat 2 (Dek utama lini: X = -35.5..+36.5, Z = -6.80..+7.20, top = PLINTH_Y 0.22; receiveShadow=false krn tertutup MainDeck) */}
      <BeveledSlab
        width={72.0}
        depth={14.0}
        height={PLINTH_Y - BASE_SLAB_Y}
        bevel={0.03}
        x={0.5}
        yBottom={BASE_SLAB_Y}
        z={0.2}
        color={isStudio ? '#192234' : C.concreteTop}
        metalness={0.04}
        roughness={0.9}
        textured={false}
        castShadow={false}
        receiveShadow={false}
      />

      {/* Permukaan Dek Utama Beton Gelap Matte PBR Multi-Channel (grain beton mikro + roughnessMap aus mill + marka keselamatan) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.5, PLINTH_Y + 0.0025, 0.2]} receiveShadow>
        <planeGeometry args={[71.88, 13.88]} />
        <meshStandardMaterial
          map={deckTex.map}
          roughnessMap={deckTex.roughnessMap}
          bumpMap={deckTex.bumpMap}
          bumpScale={0.01}
          metalness={0.04}
          roughness={1.0}
          envMapIntensity={0.20}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Garis siar dilatasi lantai beton antar-zona (InstancedMesh) */}
      <Instanced items={expansionJoints} castShadow={false} receiveShadow>
        <boxGeometry args={[0.04, 0.0035, 13.7]} />
        <meshLambertMaterial color={C.concreteDark} />
      </Instanced>
    </group>
  );
});

/** Key Directional Light dengan target terpusat di tengah kompleks 6 zona & shadow frustum rapat. */
function KeyDirectionalLight({ isMobile = false }) {
  const lightRef = useRef();
  const targetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0.5, 0.5, -2.5);
    return obj;
  }, []);

  useEffect(() => {
    if (lightRef.current) {
      lightRef.current.target = targetObj;
      lightRef.current.target.updateMatrixWorld();
    }
  }, [targetObj]);

  return (
    <>
      <primitive object={targetObj} />
      <directionalLight
        ref={lightRef}
        position={[28, 38, 26]}
        intensity={1.65}
        color="#FFEBD6"
        castShadow
        shadow-mapSize={isMobile ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-41}
        shadow-camera-right={41}
        shadow-camera-top={21}
        shadow-camera-bottom={-21}
        shadow-camera-near={14}
        shadow-camera-far={108}
        shadow-bias={-0.00025}
        shadow-normalBias={0.022}
        shadow-radius={2.0}
      />
    </>
  );
}

/** Area klik tak terlihat per zona untuk membuka panel inspeksi kanan (mengabaikan drag orbit). */
const ZoneClickTargets = memo(function ZoneClickTargets({ onSelectStation }) {
  useEffect(
    () => () => {
      document.body.style.cursor = 'auto';
    },
    [],
  );

  if (!onSelectStation) return null;
  return (
    <group userData={{ noBatch: true }}>
      {PLANT_ZONES.map((z, idx) => {
        const h = idx === 5 ? 7.0 : 5.2;
        return (
          <mesh
            key={z.id}
            position={[z.xPusat, h / 2, 0]}
            onClick={(e) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              onSelectStation(idx);
            }}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            <boxGeometry args={[z.xMax - z.xMin, h, 12.2]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
});

/**
 * StudioPMREMEnvironment — Procedural IBL berbasis RoomEnvironment + PMREMGenerator (100% offline).
 * Di-bake sinkron di useLayoutEffect SEBELUM Frame 1 agar shader PBR tidak dikompilasi ganda
 * (tanpa envmap lalu dengan envmap), dan dibersihkan penuh saat unmount.
 */
function StudioPMREMEnvironment({ intensity = 0.48 }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    // Tuning RoomEnvironment ke dark industrial studio agar baja memantulkan highlight tajam tanpa silau/wash-out
    roomEnv.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const m = obj.material;
        if (m.isMeshStandardMaterial && m.color) {
          m.color.set('#0D1320');
        } else if (m.isMeshBasicMaterial && m.color) {
          m.color.multiplyScalar(0.52);
        }
      }
      if (obj.isLight) {
        obj.intensity *= 0.48;
      }
    });
    const rt = pmrem.fromScene(roomEnv, 0.04);
    const prevEnv = scene.environment;
    const prevInt = scene.environmentIntensity;

    scene.environment = rt.texture;
    scene.environmentIntensity = intensity;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevInt;
      rt.dispose();
    };
  }, [gl, scene, intensity]);

  return null;
}

/** Memberi tahu UI tepat setelah Frame 1 WebGL selesai dirender agar overlay loading langsung hilang. */
function FirstFrameNotifier({ onReady }) {
  const firedRef = useRef(false);
  const cbRef = useRef(onReady);
  cbRef.current = onReady;

  useFrame(() => {
    if (!firedRef.current) {
      firedRef.current = true;
      cbRef.current?.();
    }
  });

  return null;
}

/** Menyetel anisotropy terukur pada CanvasTexture (desktop <= 8, mobile <= 4) sesuai kapabilitas GPU. */
function AnisotropyController({ isMobile = false }) {
  const gl = useThree((s) => s.gl);

  useLayoutEffect(() => {
    const maxGpu = gl.capabilities.getMaxAnisotropy?.() ?? 4;
    const target = isMobile ? Math.min(4, maxGpu) : Math.min(8, maxGpu);
    setProceduralTextureAnisotropy(target);
  }, [gl, isMobile]);

  return null;
}

/**
 * AdaptiveDprController — Menjaga ketajaman HD & FPS stabil di desktop maupun mobile:
 * - Desktop (>= 768px): maks DPR 2.0 (turun bertahap 2.0 -> 1.5 -> 1.0 -> 0.85 hanya saat stutter > 30/46 ms).
 * - Mobile (< 768px): maks DPR 1.5 (turun bertahap 1.5 -> 1.0 -> 0.85 bila frame time tinggi).
 */
function AdaptiveDprController({ isMobile = false }) {
  const setDpr = useThree((s) => s.setDpr);
  const maxDprCap = isMobile ? 1.5 : 2;
  const maxDprCapRef = useRef(maxDprCap);
  maxDprCapRef.current = maxDprCap;

  const stateRef = useRef({
    current: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, maxDprCap),
    samples: 0,
    sumMs: 0,
    cooldown: 24,
  });

  useEffect(() => {
    const target = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, maxDprCap);
    stateRef.current.current = target;
    stateRef.current.cooldown = 20;
    setDpr(target);
  }, [maxDprCap, setDpr]);

  useFrame((_, delta) => {
    const st = stateRef.current;
    if (st.cooldown > 0) {
      st.cooldown -= 1;
      return;
    }
    st.sumMs += Math.min(delta, 0.25) * 1000;
    st.samples += 1;
    if (st.samples < 24) return;

    const avgMs = st.sumMs / st.samples;
    st.sumMs = 0;
    st.samples = 0;

    const maxDpr = Math.min(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      maxDprCapRef.current,
    );
    let next = st.current;
    if (avgMs > 46 && st.current > 0.85) {
      next = st.current > 1.5 ? 1.5 : st.current > 1.0 ? 1.0 : 0.85;
    } else if (avgMs > 30 && st.current > 1.0) {
      next = st.current > 1.5 ? 1.5 : 1.0;
    } else if (avgMs < 17 && st.current < maxDpr) {
      next = st.current < 1.0 ? Math.min(maxDpr, 1.0) : st.current < 1.5 ? Math.min(maxDpr, 1.5) : maxDpr;
    }

    if (Math.abs(next - st.current) > 0.01) {
      st.current = next;
      setDpr(next);
      st.cooldown = 30;
    }
  });

  return null;
}

/**
 * ShadowMapController — Menonaktifkan re-render shadow map 1024×1024 setiap frame.
 * Shadow map hanya di-bake ulang saat struktur statis berubah (mount, cutaway, exploded, kapasitas, variant),
 * memangkas beban render GPU per frame secara drastis sambil mempertahankan ketajaman bayangan penuh.
 */
function ShadowMapController({ shadowKey }) {
  const gl = useThree((s) => s.gl);
  const framesPendingRef = useRef(1);

  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    framesPendingRef.current = 0;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
    framesPendingRef.current = 0;
  }, [gl, shadowKey]);

  useFrame(() => {
    if (framesPendingRef.current > 0) {
      framesPendingRef.current -= 1;
      gl.shadowMap.needsUpdate = true;
    }
  });

  return null;
}

/** Wrapper animasi halus untuk mode CAD "Bongkar" (Exploded View) dengan early-exit saat diam. */
function ExplodeGroup({ exploded = false, offset = [0, 0, 0], children }) {
  const ref = useRef(null);
  const gl = useThree((s) => s.gl);

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const tx = exploded ? offset[0] : 0;
    const ty = exploded ? offset[1] : 0;
    const tz = exploded ? offset[2] : 0;
    const dx = tx - g.position.x;
    const dy = ty - g.position.y;
    const dz = tz - g.position.z;
    if (dx * dx + dy * dy + dz * dz < 1e-7) {
      if (dx !== 0 || dy !== 0 || dz !== 0) {
        g.position.set(tx, ty, tz);
        gl.shadowMap.needsUpdate = true;
      }
      return;
    }
    const k = 1 - Math.exp(-6 * Math.min(dt, 0.05));
    g.position.x += dx * k;
    g.position.y += dy * k;
    g.position.z += dz * k;
    gl.shadowMap.needsUpdate = true;
  });
  return <group ref={ref}>{children}</group>;
}

/** Driver clock simulasi tunggal di dalam loop R3F useFrame (clamp delta <= 0.05s, zero re-render). */
function SimulationDriver({ kecepatan }) {
  const speedRef = useRef(kecepatan);
  speedRef.current = kecepatan;

  useEffect(() => {
    setR3FDriverMounted(true);
    return () => {
      setR3FDriverMounted(false);
    };
  }, []);

  useFrame((_, delta) => {
    stepSimulation(delta, speedRef.current);
  });

  return null;
}

const PlantModel = memo(function PlantModel({
  kapasitas,
  suhu,
  kecepatan,
  showLabels,
  showDimensions,
  cutaway,
  furnaceCutaway,
  millCutaway,
  showFlow,
  exploded,
  variant,
  cameraMode,
  activeStationIndex,
  onSelectStation,
}) {
  const isMacro = variant === 'macro';
  const effectiveFurnaceCutaway = cutaway || furnaceCutaway;
  const effectiveMillCutaway = cutaway || millCutaway;
  const hideZ24Foreground = cameraMode === 'closeup' && activeStationIndex >= 1 && activeStationIndex <= 3;

  return (
    <group>
      <FloorAndPlinth variant={variant} />
      <ContactAOLayer isMacro={isMacro} cutaway={cutaway} />
      <MainLine kecepatan={kecepatan} />
      <ExplodeGroup exploded={exploded} offset={[0, 0, -2.2]}>
        <UtilityNetwork />
      </ExplodeGroup>
      {isMacro && !cutaway && (
        <>
          <ExplodeGroup exploded={exploded} offset={[0, 3.2, 0]}>
            <PlantArchitecture hideZ24Foreground={hideZ24Foreground} />
          </ExplodeGroup>
          <ExplodeGroup exploded={exploded} offset={[0, 2.0, 0]}>
            <OverheadCranes />
          </ExplodeGroup>
          <FactoryEnvironment />
          <ZoneClickTargets onSelectStation={onSelectStation} />
        </>
      )}
      {isMacro && cutaway && (
        <>
          <FactoryEnvironment />
          <ZoneClickTargets onSelectStation={onSelectStation} />
        </>
      )}
      <ExplodeGroup exploded={exploded} offset={[-2.2, 0.5, 0]}>
        <BilletYard kapasitas={kapasitas} />
      </ExplodeGroup>
      <ExplodeGroup exploded={exploded} offset={[-1.0, effectiveFurnaceCutaway ? 0.2 : 1.1, 0]}>
        <ReheatingFurnace suhu={suhu} cutaway={effectiveFurnaceCutaway} />
      </ExplodeGroup>
      <ExplodeGroup exploded={exploded} offset={[-0.4, 1.4, 0]}>
        <Descaler kecepatan={kecepatan} cutaway={cutaway} />
      </ExplodeGroup>
      <ExplodeGroup exploded={exploded} offset={[0, 0.8, 0]}>
        <RollingMill kecepatan={kecepatan} cutaway={effectiveMillCutaway} />
      </ExplodeGroup>
      <ExplodeGroup exploded={exploded} offset={[1.2, 0.5, 0.8]}>
        <CoolingBed kecepatan={kecepatan} suhu={suhu} />
      </ExplodeGroup>
      <ExplodeGroup exploded={exploded} offset={[2.2, 0.7, 0]}>
        <BundlingWarehouse cutaway={cutaway} />
      </ExplodeGroup>
      <MovingBillets kecepatan={kecepatan} suhu={suhu} kapasitas={kapasitas} paused={!showFlow} />
      <ZoneLabels3D
        visible={showLabels}
        activeStationIndex={activeStationIndex}
        onSelectStation={onSelectStation}
      />
      <DimensionLines3D visible={showDimensions} activeStationIndex={Math.max(0, activeStationIndex)} />
    </group>
  );
});

function PlantSceneBase({
  params,
  variant = 'macro',
  mode = 'overview',
  playing = false,
  manualProgress = 0,
  customPose = null,
  showLabels = true,
  showDimensions = false,
  cutaway = false,
  furnaceCutaway = false,
  millCutaway = false,
  showFlow = true,
  exploded = false,
  thermalMode = false,
  activeStationIndex = -1,
  onSelectStation,
  onProgressFrame,
  onStationReach,
  onTourComplete,
  resetToken = 0,
  onUserInteract,
  onReady,
}) {
  const controlsRef = useRef(null);
  const cancelCameraTransitionRef = useRef(null);
  const plantGroupRef = useRef(null);
  const [explodeSettling, setExplodeSettling] = useState(false);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768,
  );
  const prevExplodedRef = useRef(exploded);

  // Manajemen disposal memori lintas tab: bersihkan cache tekstur & material saat nol Canvas 3D aktif
  useEffect(() => {
    activeCanvasMounts += 1;
    if (cacheCleanupTimer !== null) {
      clearTimeout(cacheCleanupTimer);
      cacheCleanupTimer = null;
    }
    return () => {
      activeCanvasMounts = Math.max(0, activeCanvasMounts - 1);
      if (activeCanvasMounts === 0) {
        cacheCleanupTimer = setTimeout(() => {
          cacheCleanupTimer = null;
          if (activeCanvasMounts === 0) {
            disposeSharedStandardMaterials();
            disposeProceduralTextures();
          }
        }, 350);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener?.(onChange);
    window.addEventListener('orientationchange', onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener?.(onChange);
      window.removeEventListener('orientationchange', onChange);
    };
  }, []);

  useEffect(() => {
    const wasExploded = prevExplodedRef.current;
    prevExplodedRef.current = exploded;
    if (wasExploded && !exploded) {
      setExplodeSettling(true);
      const id = setTimeout(() => setExplodeSettling(false), 950);
      return () => clearTimeout(id);
    }
    if (exploded) setExplodeSettling(false);
    return undefined;
  }, [exploded]);

  const isStudio = variant === 'studio';
  const bg = isStudio ? '#0E1525' : C.floor;
  const initialPos = useRef(customPose?.position ?? OVERVIEW_POSITION).current;
  const initialTarget = useRef(customPose?.target ?? OVERVIEW_TARGET).current;
  const sceneRevision = `${variant}|${cutaway ? 1 : 0}|${furnaceCutaway ? 1 : 0}|${millCutaway ? 1 : 0}|${exploded ? 1 : 0}|${params.kapasitasTonJam}`;

  const handleOrbitStart = useCallback(() => {
    cancelCameraTransitionRef.current?.();
    onUserInteract?.();
  }, [onUserInteract]);

  return (
    <Canvas
      shadows="percentage"
      dpr={isMobile ? [1, 1.5] : [1, 2]}
      camera={{ fov: 42, position: initialPos, near: 0.4, far: 500 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.86,
        localClippingEnabled: true,
      }}
      style={{ background: bg }}
    >
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 90, 215]} />

      {/* IBL Prosedural Dark RoomEnvironment + PMREMGenerator (refleksi logam seimbang, bebas silau) */}
      <StudioPMREMEnvironment intensity={0.48} />
      <AnisotropyController isMobile={isMobile} />

      {/* 3-Point Dark Industrial Studio Lighting seimbang: Warm Key + Cool Blue Fill + Controlled Rim */}
      <ambientLight intensity={0.14} color="#CBD5E1" />
      <hemisphereLight args={['#94A3B8', '#080C16', 0.30]} />
      <KeyDirectionalLight key={isMobile ? 'm' : 'd'} isMobile={isMobile} />
      <directionalLight position={[-28, 18, 22]} intensity={0.38} color="#38BDF8" />
      <directionalLight position={[-16, 28, -34]} intensity={0.82} color="#93C5FD" />
      <ShadowMapController shadowKey={`${sceneRevision}|${isMobile ? 1 : 0}`} />
      <AdaptiveDprController isMobile={isMobile} />
      <FirstFrameNotifier onReady={onReady} />

      <SimulationDriver kecepatan={params.kecepatanRolling} />

      <group ref={plantGroupRef}>
        <PlantModel
          kapasitas={params.kapasitasTonJam}
          suhu={params.suhuFurnace}
          kecepatan={params.kecepatanRolling}
          showLabels={showLabels}
          showDimensions={showDimensions}
          cutaway={cutaway}
          furnaceCutaway={furnaceCutaway}
          millCutaway={millCutaway}
          showFlow={showFlow}
          exploded={exploded}
          variant={variant}
          cameraMode={mode}
          activeStationIndex={activeStationIndex}
          onSelectStation={onSelectStation}
        />
      </group>

      {/* Urutan efek kritis: ThermalModeController HARUS di depan StaticMeshBatcher agar restore PBR & batching sinkron */}
      <ThermalModeController
        enabled={thermalMode}
        suhuFurnace={params.suhuFurnace}
        sceneRevision={`${sceneRevision}|${isMobile ? 1 : 0}`}
      />
      <StaticMeshBatcher
        targetRef={plantGroupRef}
        revision={sceneRevision}
        disabled={exploded || explodeSettling || thermalMode}
        updateShadows
      />

      {/* Selective HDR Bloom ketat (threshold 1.75, strength 0.18, resolusi 0.5x; otomatis bypass di mobile <768px & Termal IR) */}
      {!thermalMode && !isMobile && (
        <SelectiveBloomEffect strength={0.18} radius={0.32} threshold={1.75} />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={4.5}
        maxDistance={150}
        maxPolarAngle={Math.PI / 2.08}
        onStart={handleOrbitStart}
      />
      <CameraRig
        controlsRef={controlsRef}
        cancelSignalRef={cancelCameraTransitionRef}
        initialTarget={initialTarget}
        mode={mode}
        playing={playing}
        manualProgress={manualProgress}
        customPose={customPose}
        activeStationIndex={activeStationIndex}
        resetToken={resetToken}
        onProgressFrame={onProgressFrame}
        onStationReach={onStationReach}
        onTourComplete={onTourComplete}
      />
    </Canvas>
  );
}

export default memo(PlantSceneBase);
