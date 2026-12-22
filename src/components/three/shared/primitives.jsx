import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { C, PLINTH_Y, ROLLER_Y } from './layout';
import { getBrushedSteelTextures, getConcreteTextures } from './proceduralTextures';
import { simState } from '../../../simulation/simulationStore';

export const NO_CLIP = [];
/** Bidang clipping non-aktif di z = +10.000 m agar panjang array tetap 1 saat toggle Cutaway (nol shader recompile). */
export const INACTIVE_CLIP = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4)];

/** Dummy Object3D di luar loop useFrame untuk update InstancedMesh tanpa alokasi per frame. */
const ROLLER_DUMMY = new THREE.Object3D();

/** Geometri unit bersama (dipakai ulang di ratusan mesh untuk menekan alokasi buffer GPU & memungkinkan auto-batching). */
export const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
export const UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);
export const UNIT_SPHERE_GEO = new THREE.SphereGeometry(1, 10, 8);
const UNIT_CYL_CACHE = new Map();

export function getUnitCylinderGeometry(segments = 24) {
  let g = UNIT_CYL_CACHE.get(segments);
  if (!g) {
    g = new THREE.CylinderGeometry(1, 1, 1, segments, 1, false);
    UNIT_CYL_CACHE.set(segments, g);
  }
  return g;
}

/**
 * Tekstur netral 1x1 (singleton) untuk menyeragamkan permutasi shader PBR:
 * semua material bertekstur selalu memiliki triplet (map + roughnessMap + bumpMap)
 * sehingga Three.js hanya mengompilasi 1 program shader PBR bertekstur (bukan 5 variasi).
 */
function makeSolidDataTexture(r, g, b, isColor = false) {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
const NEUTRAL_WHITE_MAP = makeSolidDataTexture(255, 255, 255, true);
const NEUTRAL_WHITE_LINEAR = makeSolidDataTexture(255, 255, 255, false);

/**
 * Pool material PBR bersama (singleton) untuk Box, Cyl, & Pipe agar ratusan mesh statis berbagi
 * ~35-45 MeshStandardMaterial saja — mengurangi shader state switch & memungkinkan InstancedMesh batching.
 */
const SHARED_MAT_CACHE = new Map();
const CLIP_ARRAY_IDS = new WeakMap();
let nextClipId = 1;

/** Bersihkan seluruh MeshStandardMaterial di pool saat semua konteks WebGL tidak lagi terpasang. */
export function disposeSharedStandardMaterials() {
  SHARED_MAT_CACHE.forEach((mat) => mat.dispose());
  SHARED_MAT_CACHE.clear();
}

function getClipKey(clippingPlanes) {
  if (!clippingPlanes || clippingPlanes.length === 0) return '0';
  let id = CLIP_ARRAY_IDS.get(clippingPlanes);
  if (!id) {
    id = String(nextClipId++);
    CLIP_ARRAY_IDS.set(clippingPlanes, id);
  }
  return id;
}

export function getSharedStandardMaterial({
  color,
  metalness,
  roughness,
  envMapIntensity,
  map = null,
  roughnessMap = null,
  bumpMap = null,
  bumpScale = 0.006,
  emissive = '#000000',
  emissiveMap = null,
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1,
  depthWrite = true,
  toneMapped = true,
  clippingPlanes = NO_CLIP,
  clipShadows = false,
  side,
}) {
  const effectiveSide = side ?? THREE.FrontSide;
  const hasTex = Boolean(map || roughnessMap);
  const effMap = hasTex ? (map ?? NEUTRAL_WHITE_MAP) : null;
  const effRoughMap = hasTex ? (roughnessMap ?? NEUTRAL_WHITE_LINEAR) : null;
  const effBumpScale = bumpMap ? bumpScale : 0;
  // Kalibrasi PMREM per kategori material: baja mengilap (>=0.72) tajam, struktural sedang, beton matte rendah
  const effEnvInt =
    envMapIntensity !== undefined
      ? envMapIntensity
      : metalness >= 0.72
        ? 1.55
        : metalness >= 0.38
          ? 1.18
          : metalness >= 0.12
            ? 0.88
            : 0.34;
  const key = [
    color,
    metalness,
    roughness,
    effEnvInt,
    effMap ? effMap.uuid : '',
    effRoughMap ? effRoughMap.uuid : '',
    bumpMap ? bumpMap.uuid : '',
    effBumpScale,
    emissive,
    emissiveMap ? emissiveMap.uuid : '',
    emissiveIntensity,
    transparent ? 1 : 0,
    opacity,
    depthWrite ? 1 : 0,
    toneMapped ? 1 : 0,
    getClipKey(clippingPlanes),
    clipShadows ? 1 : 0,
    effectiveSide,
  ].join('|');

  let mat = SHARED_MAT_CACHE.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      envMapIntensity: effEnvInt,
      map: effMap,
      roughnessMap: effRoughMap,
      bumpMap: bumpMap ?? null,
      bumpScale: effBumpScale,
      emissive,
      emissiveMap: emissiveMap ?? null,
      emissiveIntensity,
      transparent,
      opacity,
      depthWrite,
      toneMapped,
      clippingPlanes: clippingPlanes && clippingPlanes.length > 0 ? clippingPlanes : NO_CLIP,
      clipShadows,
      side: effectiveSide,
    });
    SHARED_MAT_CACHE.set(key, mat);
  }
  return mat;
}

/** Kotak standar PBR (shared Unit BoxGeometry + shared Material pool) dengan dukungan bumpMap, emissiveMap & clippingPlanes. */
export function Box({
  size = [1, 1, 1],
  scale,
  color = C.slate300,
  metalness = 0.15,
  roughness = 0.62,
  envMapIntensity,
  map = null,
  roughnessMap = null,
  bumpMap = null,
  bumpScale = 0.006,
  emissive = '#000000',
  emissiveMap = null,
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1,
  depthWrite = true,
  toneMapped = true,
  clippingPlanes = NO_CLIP,
  clipShadows = false,
  side,
  castShadow = true,
  receiveShadow = false,
  ...props
}) {
  const finalScale = scale
    ? Array.isArray(scale)
      ? [size[0] * scale[0], size[1] * scale[1], size[2] * scale[2]]
      : [size[0] * scale, size[1] * scale, size[2] * scale]
    : size;

  const material = useMemo(
    () =>
      getSharedStandardMaterial({
        color,
        metalness,
        roughness,
        envMapIntensity,
        map,
        roughnessMap,
        bumpMap,
        bumpScale,
        emissive,
        emissiveMap,
        emissiveIntensity,
        transparent,
        opacity,
        depthWrite,
        toneMapped,
        clippingPlanes,
        clipShadows,
        side,
      }),
    [
      color,
      metalness,
      roughness,
      envMapIntensity,
      map,
      roughnessMap,
      bumpMap,
      bumpScale,
      emissive,
      emissiveMap,
      emissiveIntensity,
      transparent,
      opacity,
      depthWrite,
      toneMapped,
      clippingPlanes,
      clipShadows,
      side,
    ],
  );

  return (
    <mesh
      geometry={UNIT_BOX_GEO}
      material={material}
      scale={finalScale}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      {...props}
    />
  );
}

const AXIS_ROT = {
  y: [0, 0, 0],
  x: [0, 0, Math.PI / 2],
  z: [Math.PI / 2, 0, 0],
};

/** Silinder PBR (shared Unit CylinderGeometry + shared Material pool) dengan pilihan sumbu & clippingPlanes. */
export function Cyl({
  radius = 0.5,
  radiusTop,
  radiusBottom,
  height = 1,
  segments = 16,
  axis = 'y',
  openEnded = false,
  color = C.slate300,
  metalness = 0.25,
  roughness = 0.5,
  envMapIntensity,
  map = null,
  roughnessMap = null,
  bumpMap = null,
  bumpScale = 0.005,
  emissive = '#000000',
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1,
  depthWrite = true,
  toneMapped = true,
  clippingPlanes = NO_CLIP,
  clipShadows = false,
  side,
  castShadow = true,
  receiveShadow = false,
  position,
  rotation,
}) {
  const rt = radiusTop ?? radius;
  const rb = radiusBottom ?? radius;
  const isUniformClosed = !openEnded && Math.abs(rt - rb) < 1e-6;

  const material = useMemo(
    () =>
      getSharedStandardMaterial({
        color,
        metalness,
        roughness,
        envMapIntensity,
        map,
        roughnessMap,
        bumpMap,
        bumpScale,
        emissive,
        emissiveIntensity,
        transparent,
        opacity,
        depthWrite,
        toneMapped,
        clippingPlanes,
        clipShadows,
        side,
      }),
    [
      color,
      metalness,
      roughness,
      envMapIntensity,
      map,
      roughnessMap,
      bumpMap,
      bumpScale,
      emissive,
      emissiveIntensity,
      transparent,
      opacity,
      depthWrite,
      toneMapped,
      clippingPlanes,
      clipShadows,
      side,
    ],
  );

  return (
    <group position={position} rotation={rotation}>
      <mesh
        geometry={isUniformClosed ? getUnitCylinderGeometry(segments) : undefined}
        material={material}
        scale={isUniformClosed ? [rt, height, rt] : undefined}
        rotation={AXIS_ROT[axis]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        {!isUniformClosed && <cylinderGeometry args={[rt, rb, height, segments, 1, openEnded]} />}
      </mesh>
    </group>
  );
}

/** Instanced mesh generik — items: [{ position, rotation?, scale? }]. */
export function Instanced({
  items,
  children,
  castShadow = true,
  receiveShadow = false,
  frustumCulled = true,
}) {
  const ref = useRef();
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.position);
      o.rotation.set(...(it.rotation ?? [0, 0, 0]));
      o.scale.set(...(it.scale ?? [1, 1, 1]));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [items]);
  if (!items || items.length === 0) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[undefined, undefined, items.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={frustumCulled}
    >
      {children}
    </instancedMesh>
  );
}

/**
 * Slab / plinth beton ber-bevel (ExtrudeGeometry) agar tepi fondasi terlihat rapi seperti CAD.
 * Permukaan bawah tepat di yBottom, permukaan atas tepat di yBottom + height.
 */
export function BeveledSlab({
  width,
  depth,
  height = 0.12,
  bevel = 0.03,
  x = 0,
  yBottom = 0,
  z = 0,
  color = C.concrete,
  metalness = 0.0,
  roughness = 0.92,
  textured = true,
  castShadow = false,
  receiveShadow = true,
}) {
  const concreteTex = useMemo(
    () => (textured ? getConcreteTextures(Math.max(1, Math.round(width / 6)), Math.max(1, Math.round(depth / 6))) : null),
    [textured, width, depth],
  );

  const geometry = useMemo(() => {
    const bw = Math.max(0.05, width - bevel * 2);
    const bd = Math.max(0.05, depth - bevel * 2);
    const hw = bw / 2;
    const hd = bd / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();

    const bThick = Math.min(bevel, height * 0.4);
    const extrudeDepth = Math.max(0.005, height - bThick * 2);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: bThick,
      bevelSize: bevel,
      bevelOffset: 0,
      bevelSegments: 2,
    });
    // Orientasikan agar sumbu ekstrusi (Z lokal) menjadi +Y (vertikal), alas tepat di y = 0
    geom.rotateX(-Math.PI / 2);
    geom.computeBoundingBox();
    const minY = geom.boundingBox?.min.y ?? 0;
    geom.translate(0, -minY, 0);
    geom.computeVertexNormals();
    return geom;
  }, [width, depth, height, bevel]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const isMatteConcrete = metalness <= 0.08 && roughness >= 0.85;

  return (
    <mesh
      geometry={geometry}
      position={[x, yBottom, z]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      <meshStandardMaterial
        color={color}
        metalness={isMatteConcrete ? 0.03 : metalness}
        roughness={isMatteConcrete ? 0.94 : roughness}
        envMapIntensity={isMatteConcrete ? 0.28 : 0.65}
        map={concreteTex?.map ?? null}
        roughnessMap={concreteTex?.roughnessMap ?? null}
        bumpMap={concreteTex?.bumpMap ?? null}
        bumpScale={isMatteConcrete ? 0.01 : 0.006}
      />
    </mesh>
  );
}

/**
 * Profil balok I-Beam struktural (flens atas + badan web + flens bawah).
 * length sepanjang sumbu 'x' atau 'z'.
 */
export function IBeam({
  length = 4,
  height = 0.42,
  flangeWidth = 0.28,
  flangeThick = 0.055,
  webThick = 0.06,
  axis = 'z',
  position = [0, 0, 0],
  color = C.craneYellow,
  metalness = 0.35,
  roughness = 0.52,
  castShadow = false,
  receiveShadow = false,
}) {
  const isX = axis === 'x';
  const webH = Math.max(0.04, height - flangeThick * 2);
  const fSize = isX ? [length, flangeThick, flangeWidth] : [flangeWidth, flangeThick, length];
  const wSize = isX ? [length, webH, webThick] : [webThick, webH, length];
  const yOff = (height - flangeThick) / 2;

  return (
    <group position={position}>
      <Box
        size={fSize}
        position={[0, yOff, 0]}
        color={color}
        metalness={metalness}
        roughness={roughness}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />
      <Box
        size={wSize}
        position={[0, 0, 0]}
        color={color}
        metalness={metalness}
        roughness={roughness}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />
      <Box
        size={fSize}
        position={[0, -yOff, 0]}
        color={color}
        metalness={metalness}
        roughness={roughness}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />
    </group>
  );
}

/** Pipa poliline (geometri unit & material pool bersama agar otomatis ter-batch oleh StaticMeshBatcher). */
export function Pipe({
  points,
  radius = 0.12,
  color = C.water,
  metalness = 0.36,
  roughness = 0.32,
  envMapIntensity = 1.25,
  flanges = false,
  flangeColor = C.slate600,
  clippingPlanes = NO_CLIP,
  castShadow = false,
}) {
  const cyl12 = useMemo(() => getUnitCylinderGeometry(12), []);
  const pipeMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color,
        metalness,
        roughness,
        envMapIntensity,
        clippingPlanes,
      }),
    [color, metalness, roughness, envMapIntensity, clippingPlanes],
  );
  const flangeMat = useMemo(
    () =>
      flanges
        ? getSharedStandardMaterial({
            color: flangeColor,
            metalness: 0.55,
            roughness: 0.42,
            clippingPlanes,
          })
        : null,
    [flanges, flangeColor, clippingPlanes],
  );

  const { segments, flangeTransforms } = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    const out = [];
    const fl = [];
    const flR = radius * 1.48;
    const flH = Math.max(0.04, radius * 0.42);
    for (let i = 0; i < points.length - 1; i++) {
      const a = new THREE.Vector3(...points[i]);
      const b = new THREE.Vector3(...points[i + 1]);
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 1e-4) continue;
      const dirN = dir.clone().normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(up, dirN);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      out.push({ mid: mid.toArray(), q: q.toArray(), len });

      if (flanges) {
        const euler = new THREE.Euler().setFromQuaternion(q);
        const rot = [euler.x, euler.y, euler.z];
        const sc = [flR, flH, flR];
        const inset = Math.min(radius * 1.5, len * 0.22);
        if (len > radius * 3.5) {
          fl.push({ position: a.clone().addScaledVector(dirN, inset).toArray(), rotation: rot, scale: sc });
          fl.push({ position: b.clone().addScaledVector(dirN, -inset).toArray(), rotation: rot, scale: sc });
        } else {
          fl.push({ position: mid.toArray(), rotation: rot, scale: sc });
        }
      }
    }
    return { segments: out, flangeTransforms: fl };
  }, [points, radius, flanges]);

  const elbowScale = radius * 1.14;

  return (
    <group>
      {segments.map((s, i) => (
        <mesh
          key={i}
          geometry={cyl12}
          material={pipeMat}
          position={s.mid}
          quaternion={s.q}
          scale={[radius, s.len, radius]}
          castShadow={castShadow}
          receiveShadow={false}
        />
      ))}
      {points.slice(1, -1).map((p, i) => (
        <mesh
          key={`e${i}`}
          geometry={UNIT_SPHERE_GEO}
          material={pipeMat}
          position={p}
          scale={[elbowScale, elbowScale, elbowScale]}
          castShadow={castShadow}
          receiveShadow={false}
        />
      ))}
      {flanges && flangeTransforms.length > 0 && flangeMat &&
        flangeTransforms.map((ft, i) => (
          <mesh
            key={`f${i}`}
            geometry={cyl12}
            material={flangeMat}
            position={ft.position}
            rotation={ft.rotation}
            scale={ft.scale}
            castShadow={false}
            receiveShadow={false}
          />
        ))}
    </group>
  );
}

/**
 * Saluran pipa/exhaust duct melengkung (TubeGeometry + CatmullRomCurve3)
 * lengkap dengan cincin collar flange & baut keliling instanced.
 */
export function CurvedDuct({
  points,
  radius = 0.42,
  tubularSegments = 32,
  radialSegments = 16,
  flangeFractions = [0.06, 0.34, 0.66, 0.94],
  boltsPerFlange = 8,
  color = C.steelCast,
  flangeColor = C.slate700,
  metalness = 0.52,
  roughness = 0.48,
  map = null,
  roughnessMap = null,
  bumpMap = null,
  bumpScale = 0.012,
  castShadow = true,
}) {
  const { tubeGeo, flanges, bolts } = useMemo(() => {
    const vecs = points.map((p) => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.45);
    const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);

    const up = new THREE.Vector3(0, 1, 0);
    const flangeItems = [];
    const boltItems = [];
    const boltRingR = radius * 1.18;

    for (const t of flangeFractions) {
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(up, tan);
      const e = new THREE.Euler().setFromQuaternion(q);
      const rot = [e.x, e.y, e.z];
      flangeItems.push({ position: pt.toArray(), rotation: rot });

      // Buat dua sumbu ortogonal terhadap tangent untuk menempatkan baut keliling flange
      const ref = Math.abs(tan.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(tan, ref).normalize();
      const v = new THREE.Vector3().crossVectors(tan, u).normalize();

      for (let b = 0; b < boltsPerFlange; b++) {
        const ang = (b / boltsPerFlange) * Math.PI * 2;
        const bx = pt.x + (u.x * Math.cos(ang) + v.x * Math.sin(ang)) * boltRingR;
        const by = pt.y + (u.y * Math.cos(ang) + v.y * Math.sin(ang)) * boltRingR;
        const bz = pt.z + (u.z * Math.cos(ang) + v.z * Math.sin(ang)) * boltRingR;
        boltItems.push({ position: [bx, by, bz], rotation: rot });
      }
    }
    return { tubeGeo: geo, flanges: flangeItems, bolts: boltItems };
  }, [points, radius, tubularSegments, radialSegments, flangeFractions, boltsPerFlange]);

  useEffect(() => () => tubeGeo.dispose(), [tubeGeo]);

  return (
    <group>
      <mesh geometry={tubeGeo} castShadow={castShadow} receiveShadow>
        <meshStandardMaterial
          color={color}
          metalness={metalness}
          roughness={roughness}
          envMapIntensity={1.2}
          map={map}
          roughnessMap={roughnessMap}
          bumpMap={bumpMap}
          bumpScale={bumpScale}
        />
      </mesh>
      <Instanced items={flanges} castShadow={false}>
        <cylinderGeometry args={[radius * 1.28, radius * 1.28, Math.max(0.08, radius * 0.2), radialSegments]} />
        <meshStandardMaterial color={flangeColor} metalness={0.65} roughness={0.38} />
      </Instanced>
      <Instanced items={bolts} castShadow={false}>
        <cylinderGeometry args={[Math.max(0.024, radius * 0.06), Math.max(0.024, radius * 0.06), Math.max(0.14, radius * 0.32), 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.85} roughness={0.28} />
      </Instanced>
    </group>
  );
}

/**
 * BatchedRollerTables — Menggabungkan banyak segmen RollerTable menjadi hanya 2 InstancedMesh dinamis
 * (rol + alur indikator) dan 6 InstancedMesh statis (rel, kaki, baseplate, poros, bearing, motor stub).
 * Memangkas ~126 draw call & 28 bufferSubData/frame menjadi hanya ~8 draw call & 2 bufferSubData/frame!
 */
export function BatchedRollerTables({ segments = [], speedScale = 1 }) {
  const rollerMeshRef = useRef();
  const stripeMeshRef = useRef();
  const speedScaleRef = useRef(speedScale);
  speedScaleRef.current = speedScale;
  const lastResetRef = useRef(simState.resetVersion);
  const lastSimTimeRef = useRef(-1);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);
  const cyl12 = useMemo(() => getUnitCylinderGeometry(12), []);
  const cyl10 = useMemo(() => getUnitCylinderGeometry(10), []);

  const { rollers, rails, legs, footplates, shafts, bearings, driveCaps } = useMemo(() => {
    const rList = [];
    const railItems = [];
    const lItems = [];
    const fItems = [];
    const sItems = [];
    const bItems = [];
    const dItems = [];

    for (const seg of segments) {
      const {
        from,
        to,
        z = 0,
        width = 1.3,
        pitch = 0.5,
        height = ROLLER_Y,
        baseY = PLINTH_Y,
        baseAngular = 1.8,
      } = seg;
      const len = to - from;
      if (len <= 0.05) continue;
      const cx = (from + to) / 2;
      const railH = 0.16;
      const railY = height - 0.07;
      const legTop = railY - railH / 2;
      const legH = Math.max(0.12, legTop - baseY - 0.025);
      const legCenterY = baseY + 0.025 + legH / 2;

      railItems.push({ position: [cx, railY, z - width / 2], scale: [len, railH, 0.12] });
      railItems.push({ position: [cx, railY, z + width / 2], scale: [len, railH, 0.12] });

      const n = Math.max(1, Math.round(len / pitch));
      for (let i = 0; i < n; i++) {
        const x = from + ((i + 0.5) * len) / n;
        rList.push({ x, y: height, z, w: width - 0.18, sw: width - 0.22, baseAngular });
        sItems.push({ position: [x, height, z], rotation: [Math.PI / 2, 0, 0], scale: [0.045, width + 0.16, 0.045] });
        bItems.push({ position: [x, height + 0.02, z - width / 2], scale: [0.15, 0.15, 0.14] });
        bItems.push({ position: [x, height + 0.02, z + width / 2], scale: [0.15, 0.15, 0.14] });
        if (i % 2 === 0) {
          dItems.push({ position: [x, height - 0.01, z - width / 2 - 0.12], rotation: [Math.PI / 2, 0, 0], scale: [0.058, 0.14, 0.058] });
        }
      }

      const nLeg = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < nLeg; i++) {
        const x = from + 0.12 + ((len - 0.24) * i) / Math.max(1, nLeg - 1);
        lItems.push({ position: [x, legCenterY, z - width / 2], scale: [0.11, legH, 0.11] });
        lItems.push({ position: [x, legCenterY, z + width / 2], scale: [0.11, legH, 0.11] });
        fItems.push({ position: [x, baseY + 0.0125, z - width / 2], scale: [0.2, 0.025, 0.2] });
        fItems.push({ position: [x, baseY + 0.0125, z + width / 2], scale: [0.2, 0.025, 0.2] });
      }
    }

    return {
      rollers: rList,
      rails: railItems,
      legs: lItems,
      footplates: fItems,
      shafts: sItems,
      bearings: bItems,
      driveCaps: dItems,
    };
  }, [segments]);

  const anglesRef = useRef([]);
  if (anglesRef.current.length !== rollers.length) {
    anglesRef.current = new Array(rollers.length).fill(0);
  }

  const syncMatrices = (angles) => {
    const rMesh = rollerMeshRef.current;
    const sMesh = stripeMeshRef.current;
    if (!rMesh || !sMesh) return;
    const stripeR = 0.116;

    for (let i = 0; i < rollers.length; i++) {
      const r = rollers[i];
      const ang = angles[i];
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);

      ROLLER_DUMMY.position.set(r.x, r.y, r.z);
      ROLLER_DUMMY.rotation.set(Math.PI / 2, -ang, 0);
      ROLLER_DUMMY.scale.set(0.115, r.w, 0.115);
      ROLLER_DUMMY.updateMatrix();
      rMesh.setMatrixAt(i, ROLLER_DUMMY.matrix);

      ROLLER_DUMMY.position.set(r.x + sinA * stripeR, r.y + cosA * stripeR, r.z);
      ROLLER_DUMMY.rotation.set(0, 0, -ang);
      ROLLER_DUMMY.scale.set(0.022, 0.01, r.sw);
      ROLLER_DUMMY.updateMatrix();
      sMesh.setMatrixAt(i, ROLLER_DUMMY.matrix);
    }
    rMesh.instanceMatrix.needsUpdate = true;
    sMesh.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    syncMatrices(anglesRef.current);
    if (rollerMeshRef.current) {
      rollerMeshRef.current.computeBoundingSphere();
      rollerMeshRef.current.computeBoundingBox();
    }
    if (stripeMeshRef.current) {
      stripeMeshRef.current.computeBoundingSphere();
      stripeMeshRef.current.computeBoundingBox();
    }
  }, [rollers]);

  useFrame((_, dtRaw) => {
    if (lastResetRef.current !== simState.resetVersion) {
      lastResetRef.current = simState.resetVersion;
      lastSimTimeRef.current = simState.simTime;
      anglesRef.current.fill(0);
      syncMatrices(anglesRef.current);
      return;
    }
    if (!simState.isPlaying || lastSimTimeRef.current === simState.simTime) return;
    lastSimTimeRef.current = simState.simTime;
    const dt = Math.min(dtRaw, 0.05) * simState.speedMultiplier * speedScaleRef.current;
    const angles = anglesRef.current;
    for (let i = 0; i < rollers.length; i++) {
      angles[i] += rollers[i].baseAngular * dt;
    }
    syncMatrices(angles);
  });

  const railMat = useMemo(() => getSharedStandardMaterial({ color: '#3B4758', metalness: 0.46, roughness: 0.62, envMapIntensity: 0.32 }), []);
  const legMat = useMemo(() => getSharedStandardMaterial({ color: '#2B3647', metalness: 0.46, roughness: 0.62, envMapIntensity: 0.30 }), []);
  const footMat = useMemo(() => getSharedStandardMaterial({ color: C.slate800, metalness: 0.48, roughness: 0.6, envMapIntensity: 0.30 }), []);
  const shaftMat = useMemo(() => getSharedStandardMaterial({ color: '#64748B', metalness: 0.54, roughness: 0.58, envMapIntensity: 0.34 }), []);
  const bearingMat = useMemo(() => getSharedStandardMaterial({ color: '#2B3647', metalness: 0.48, roughness: 0.62, envMapIntensity: 0.32 }), []);
  const driveMat = useMemo(() => getSharedStandardMaterial({ color: C.motor, metalness: 0.22, roughness: 0.62, envMapIntensity: 0.32 }), []);
  const stripeMat = useMemo(() => getSharedStandardMaterial({ color: '#334155', metalness: 0.48, roughness: 0.6, envMapIntensity: 0.30 }), []);
  const rollerMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: '#8898AC',
        metalness: 0.62,
        roughness: 0.58,
        envMapIntensity: 0.32,
        map: brushedTex.map,
        bumpMap: brushedTex.bumpMap,
        bumpScale: 0.007,
      }),
    [brushedTex],
  );

  if (rollers.length === 0) return null;

  return (
    <group>
      <Instanced items={rails} castShadow={false} receiveShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <primitive object={railMat} attach="material" />
      </Instanced>
      <Instanced items={legs} castShadow={false} receiveShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <primitive object={legMat} attach="material" />
      </Instanced>
      <Instanced items={footplates} castShadow={false} receiveShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <primitive object={footMat} attach="material" />
      </Instanced>
      <Instanced items={shafts} castShadow={false} receiveShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <primitive object={shaftMat} attach="material" />
      </Instanced>
      <Instanced items={bearings} castShadow={false} receiveShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <primitive object={bearingMat} attach="material" />
      </Instanced>
      <Instanced items={driveCaps} castShadow={false} receiveShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <primitive object={driveMat} attach="material" />
      </Instanced>
      {/* 2 InstancedMesh dinamis saja untuk seluruh rol meja */}
      <group userData={{ noBatch: true }}>
        <instancedMesh
          key={`batched-rollers-${rollers.length}`}
          ref={rollerMeshRef}
          args={[cyl12, rollerMat, rollers.length]}
          castShadow={false}
          receiveShadow={false}
        />
        <instancedMesh
          key={`batched-stripes-${rollers.length}`}
          ref={stripeMeshRef}
          args={[UNIT_BOX_GEO, stripeMat, rollers.length]}
          castShadow={false}
          receiveShadow={false}
        />
      </group>
    </group>
  );
}

/**
 * Roller table industrial tunggal (wrapper tipis di atas BatchedRollerTables agar nol duplikasi).
 */
export function RollerTable({
  from,
  to,
  z = 0,
  width = 1.3,
  pitch = 0.5,
  height = ROLLER_Y,
  baseY = PLINTH_Y,
  angularFactor = 1.8,
}) {
  const segments = useMemo(
    () => [{ from, to, z, width, pitch, height, baseY, baseAngular: angularFactor }],
    [from, to, z, width, pitch, height, baseY, angularFactor],
  );
  return <BatchedRollerTables segments={segments} speedScale={1} />;
}

/** Warna pijar baja berdasarkan suhu (°C) — berpendar merah-oranye (#D94E1F s.d. #FF7B24). */
const HOT_DARK = new THREE.Color('#7C2D12');
const HOT_MID = new THREE.Color('#D94E1F');
const HOT_BRIGHT = new THREE.Color('#FF9A3C');
const EMISSIVE_HOT = new THREE.Color('#FF5A00');

export function heatColor(T, target = new THREE.Color()) {
  const t = THREE.MathUtils.clamp((T - 480) / (1250 - 480), 0, 1);
  if (t < 0.55) target.copy(HOT_DARK).lerp(HOT_MID, t / 0.55);
  else target.copy(HOT_MID).lerp(HOT_BRIGHT, (t - 0.55) / 0.45);
  return { color: target, emissive: EMISSIVE_HOT, intensity: t <= 0 ? 0 : 0.45 + t * 2.15 };
}

/** Faktor intensitas pijar tungku dari setpoint suhu furnace. */
export const furnaceGlow = (suhu) => 1.2 + ((suhu - 1100) / 150) * 1.5;
