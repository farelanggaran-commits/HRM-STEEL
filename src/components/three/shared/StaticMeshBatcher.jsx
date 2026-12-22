import { useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { UNIT_BOX_GEO, UNIT_SPHERE_GEO, getUnitCylinderGeometry } from './primitives';

const BATCH_WHITE_COLOR = new THREE.Color('#FFFFFF');

/**
 * 5 tier finish PBR industrial kanonis untuk menyatukan ratusan Box/Cyl/Sphere/Instanced lintas-warna
 * ke sangat sedikit InstancedMesh ber-warna per-instance tanpa menghilangkan perbedaan visual logam vs cat vs beton.
 */
const PBR_TIERS = [
  { id: 'T0', metalness: 0.76, roughness: 0.38, envMapIntensity: 0.65 }, // Brushed / Machined Steel (anti-silau seimbang)
  { id: 'T1', metalness: 0.52, roughness: 0.50, envMapIntensity: 0.52 }, // Cast / Structural Steel
  { id: 'T1M', metalness: 0.46, roughness: 0.60, envMapIntensity: 0.32 }, // Low-Glare Gunmetal / Transfer Rail & Catwalk Steel
  { id: 'T2', metalness: 0.28, roughness: 0.48, envMapIntensity: 0.50 }, // Glossy / Enamel Accent Paint
  { id: 'T3', metalness: 0.18, roughness: 0.62, envMapIntensity: 0.42 }, // Semi-Matte Industrial Paint
  { id: 'T4', metalness: 0.14, roughness: 0.88, envMapIntensity: 0.20 }, // Dark Matte Industrial Slate / Cladding
  { id: 'T5', metalness: 0.03, roughness: 0.92, envMapIntensity: 0.22 }, // Matte Non-Metal / Concrete / Refractory
];

function pickPbrTier(mat) {
  const m = mat.metalness ?? 0;
  const r = mat.roughness ?? 0.5;
  const e = mat.envMapIntensity ?? 1.0;
  if (m >= 0.80) return PBR_TIERS[0];
  if (m >= 0.42) return r >= 0.54 || e <= 0.45 ? PBR_TIERS[2] : PBR_TIERS[1];
  if (r >= 0.82) return m >= 0.08 ? PBR_TIERS[5] : PBR_TIERS[6];
  if (m >= 0.12 && r < 0.45) return PBR_TIERS[3];
  return PBR_TIERS[4];
}

/**
 * StaticMeshBatcher — Menggabungkan static Mesh & InstancedMesh (termasuk lintas-warna lewat
 * `setColorAt`) di dalam `targetRef` menjadi sedikit mega-InstancedMesh di ruang lokal `targetRef`.
 * Mendukung normalisasi BoxGeometry -> UNIT_BOX_GEO, CylinderGeometry -> UNIT_CYL_16, & SphereGeometry -> UNIT_SPHERE_GEO.
 * Aman dipakai pada root pabrik maupun sub-grup bergerak seperti bridge/trolley crane.
 */
export default function StaticMeshBatcher({
  targetRef,
  revision = '',
  disabled = false,
  updateShadows = false,
  skipSelfNoBatch = false,
}) {
  const containerRef = useRef(null);
  const gl = useThree((s) => s.gl);

  useLayoutEffect(() => {
    const root = targetRef.current;
    const container = containerRef.current;
    if (!root || !container || disabled) return undefined;

    root.updateMatrixWorld(true);

    const invRootMat = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const cyl16 = getUnitCylinderGeometry(16);
    const hiddenOriginals = [];
    const groups = new Map();
    const tmpInstMat = new THREE.Matrix4();
    const tmpLocalWorld = new THREE.Matrix4();
    const tmpScaleMat = new THREE.Matrix4();
    const tmpInstColor = new THREE.Color();

    const normalizeGeometry = (geo) => {
      if (geo === UNIT_BOX_GEO) return { geo: UNIT_BOX_GEO, sx: 1, sy: 1, sz: 1 };
      if (geo === UNIT_SPHERE_GEO) return { geo: UNIT_SPHERE_GEO, sx: 1, sy: 1, sz: 1 };
      if (geo.type === 'BoxGeometry') {
        const p = geo.parameters;
        if (p && (p.widthSegments ?? 1) === 1 && (p.heightSegments ?? 1) === 1 && (p.depthSegments ?? 1) === 1) {
          return { geo: UNIT_BOX_GEO, sx: p.width ?? 1, sy: p.height ?? 1, sz: p.depth ?? 1 };
        }
      }
      if (geo.type === 'CylinderGeometry') {
        const p = geo.parameters;
        if (p && !p.openEnded && Math.abs((p.radiusTop ?? 1) - (p.radiusBottom ?? 1)) < 1e-5) {
          const r = p.radiusTop ?? 1;
          return { geo: cyl16, sx: r, sy: p.height ?? 1, sz: r };
        }
      }
      if (geo.type === 'SphereGeometry') {
        const p = geo.parameters;
        if (p && (p.phiLength === undefined || Math.abs(p.phiLength - Math.PI * 2) < 1e-4) && (p.thetaLength === undefined || Math.abs(p.thetaLength - Math.PI) < 1e-4)) {
          const r = p.radius ?? 1;
          return { geo: UNIT_SPHERE_GEO, sx: r, sy: r, sz: r };
        }
      }
      return { geo, sx: 1, sy: 1, sz: 1 };
    };

    const hasActiveClip = (planes) =>
      Array.isArray(planes) && planes.length > 0 && planes[0].constant < 1000;

    const getClipSig = (planes) => {
      if (!hasActiveClip(planes)) return '0';
      return `${planes.length}:${planes[0].constant.toFixed(2)}`;
    };

    const walk = (obj, isRoot = false) => {
      if (!obj.visible) return;
      if (obj === container) return;
      if (!isRoot && obj.userData?.noBatch) return;
      if (isRoot && !skipSelfNoBatch && obj.userData?.noBatch) return;

      if (obj.isMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
        const mat = obj.material;
        if (!mat.isShaderMaterial && !(mat.transparent && mat.opacity < 0.05)) {
          const { geo, sx, sy, sz } = normalizeGeometry(obj.geometry);
          // Perhatikan: default Three.js emissiveIntensity = 1 dengan emissive = #000000!
          // Cek apakah warna emissive benar-benar non-hitam agar semua <Instanced> standar ikut ter-batch.
          const isEmissive =
            Boolean(mat.emissiveMap) ||
            (Boolean(mat.emissive && (mat.emissive.r > 0.004 || mat.emissive.g > 0.004 || mat.emissive.b > 0.004)) &&
              (mat.emissiveIntensity ?? 1) > 0.001);
          const isStdOrLamb = mat.isMeshStandardMaterial || mat.isMeshLambertMaterial;
          const canColorBatch = isStdOrLamb && !isEmissive && !mat.transparent;

          let key;
          let tier = null;
          const activeClip = hasActiveClip(mat.clippingPlanes);
          if (canColorBatch) {
            const hasTex = Boolean(mat.map || mat.roughnessMap || mat.bumpMap);
            tier = mat.isMeshStandardMaterial && !hasTex ? pickPbrTier(mat) : null;
            const matSig = mat.isMeshLambertMaterial
              ? 'LAMB'
              : tier
                ? tier.id
                : `TEX|${Math.round((mat.metalness ?? 0) * 4)}|${Math.round((mat.roughness ?? 0.5) * 4)}|${Math.round((mat.envMapIntensity ?? 1) * 4)}`;
            key = [
              'C',
              geo.uuid,
              matSig,
              mat.map ? mat.map.uuid : '',
              mat.roughnessMap ? mat.roughnessMap.uuid : '',
              mat.bumpMap ? mat.bumpMap.uuid : '',
              getClipSig(mat.clippingPlanes),
              activeClip && mat.clipShadows ? 1 : 0,
              mat.side,
              obj.castShadow ? 1 : 0,
              obj.receiveShadow ? 1 : 0,
            ].join('|');
          } else {
            key = `E|${geo.uuid}|${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
          }

          let g = groups.get(key);
          if (!g) {
            g = {
              geometry: geo,
              templateMat: mat,
              tier,
              activeClip,
              canColorBatch,
              castShadow: obj.castShadow,
              receiveShadow: obj.receiveShadow,
              sources: [],
              totalCount: 0,
            };
            groups.set(key, g);
          }
          const cnt = obj.isInstancedMesh ? obj.count : 1;
          if (cnt > 0) {
            g.sources.push({ obj, sx, sy, sz, color: mat.color });
            g.totalCount += cnt;
          }
        }
        return;
      }

      const children = obj.children;
      for (let i = 0; i < children.length; i++) {
        walk(children[i], false);
      }
    };

    walk(root, true);

    const createdBatches = [];
    const clonedMaterials = [];

    groups.forEach((g) => {
      if (g.sources.length < 2) return;

      let batchMat = g.templateMat;
      if (g.canColorBatch) {
        batchMat = g.templateMat.clone();
        batchMat.color.copy(BATCH_WHITE_COLOR);
        if (!g.activeClip) {
          batchMat.clippingPlanes = [];
          batchMat.clipShadows = false;
        }
        if (g.tier && batchMat.isMeshStandardMaterial) {
          batchMat.metalness = g.tier.metalness;
          batchMat.roughness = g.tier.roughness;
          batchMat.envMapIntensity = g.tier.envMapIntensity;
        }
        clonedMaterials.push(batchMat);
      }

      const batch = new THREE.InstancedMesh(g.geometry, batchMat, g.totalCount);
      batch.castShadow = g.castShadow;
      batch.receiveShadow = g.receiveShadow;
      batch.frustumCulled = true;

      let cursor = 0;
      for (let s = 0; s < g.sources.length; s++) {
        const { obj: src, sx, sy, sz, color } = g.sources[s];
        const needsGeoScale = sx !== 1 || sy !== 1 || sz !== 1;
        if (needsGeoScale) tmpScaleMat.makeScale(sx, sy, sz);

        // Konversi matrixWorld sumber ke ruang lokal targetRef (aman untuk grup statis maupun bergerak)
        tmpLocalWorld.multiplyMatrices(invRootMat, src.matrixWorld);

        if (src.isInstancedMesh) {
          const hasInstColor = Boolean(src.instanceColor);
          for (let i = 0; i < src.count; i++) {
            src.getMatrixAt(i, tmpInstMat);
            if (needsGeoScale) tmpInstMat.multiply(tmpScaleMat);
            tmpInstMat.premultiply(tmpLocalWorld);
            batch.setMatrixAt(cursor, tmpInstMat);
            if (g.canColorBatch) {
              if (hasInstColor) {
                src.getColorAt(i, tmpInstColor);
                tmpInstColor.multiply(color);
                batch.setColorAt(cursor, tmpInstColor);
              } else {
                batch.setColorAt(cursor, color);
              }
            }
            cursor++;
          }
        } else {
          tmpInstMat.copy(tmpLocalWorld);
          if (needsGeoScale) tmpInstMat.multiply(tmpScaleMat);
          batch.setMatrixAt(cursor, tmpInstMat);
          if (g.canColorBatch) batch.setColorAt(cursor, color);
          cursor++;
        }
        hiddenOriginals.push(src);
        src.visible = false;
      }
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      batch.computeBoundingSphere();
      batch.computeBoundingBox();
      container.add(batch);
      createdBatches.push(batch);
    });

    if (updateShadows) gl.shadowMap.needsUpdate = true;

    return () => {
      for (let i = 0; i < hiddenOriginals.length; i++) {
        hiddenOriginals[i].visible = true;
      }
      for (let i = 0; i < createdBatches.length; i++) {
        container.remove(createdBatches[i]);
        createdBatches[i].dispose();
      }
      for (let i = 0; i < clonedMaterials.length; i++) {
        clonedMaterials[i].dispose();
      }
    };
  }, [targetRef, revision, disabled, updateShadows, skipSelfNoBatch, gl]);

  return <group ref={containerRef} userData={{ noBatch: true }} />;
}
