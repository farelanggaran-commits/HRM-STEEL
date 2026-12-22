import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ironbowColor, profileTemperature } from './shared/thermalPalette';
import { simState } from '../../simulation/simulationStore';

const THERMAL_BG = '#070B1E';
const THERMAL_BG_COLOR = new THREE.Color(THERMAL_BG);
const DYNAMIC_REFRESH_INTERVAL = 0.2; // detik — hanya perbarui mesh bergerak (billet/pulsa/cooling bars), bukan seluruh scene
const T_STEP = 20; // kuantisasi suhu agar jumlah material cache kecil

/**
 * Mode Kamera Termal Inframerah (FLIR Ironbow).
 * - Menimpa material seluruh THREE.Mesh dengan material termal ter-cache (tanpa membuat material tiap frame).
 * - Traversal penuh hanya dijalankan saat mode aktif / suhu / struktur (cutaway/exploded) berubah,
 *   lalu loop useFrame hanya menyegarkan subset kecil mesh bergerak (`thermalDynamic`) agar FPS stabil.
 * - Material asli disimpan di Map dan dikembalikan 100% persis saat dimatikan / unmount; mesh terlepas dibersihkan.
 */
export default function ThermalModeController({ enabled = false, suhuFurnace = 1200, sceneRevision = '' }) {
  const scene = useThree((s) => s.scene);

  const originals = useRef(new Map()); // Mesh -> material asli
  const hidden = useRef(new Map()); // Object3D -> visible asli (mis. Grid shader / AO / Halo)
  const lightOriginals = useRef(new Map()); // Light -> intensity asli
  const dynamicMeshes = useRef(new Set()); // Subset kecil mesh bergerak untuk refresh ringan
  const cache = useRef(new Map()); // key -> material termal
  const thermalSet = useRef(new Set()); // semua material termal buatan kita
  const instCenters = useRef(new WeakMap()); // InstancedMesh -> {count, x, y, z}
  const suhuRef = useRef(suhuFurnace);
  const enabledRef = useRef(enabled);
  const acc = useRef(0);
  suhuRef.current = suhuFurnace;
  enabledRef.current = enabled;

  const helpersRef = useRef(null);

  if (!helpersRef.current) {
    const tmpPos = new THREE.Vector3();
    const tmpColor = new THREE.Color();

    const isAmbientStructure = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur.userData?.thermalAmbient) return true;
        cur = cur.parent;
      }
      return false;
    };

    const isDynamicMesh = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur.userData?.thermalDynamic) return true;
        cur = cur.parent;
      }
      return false;
    };

    const isPreservedInThermal = (obj) => {
      let p = obj;
      while (p) {
        if (p.userData?.thermalPreserve) return true;
        p = p.parent;
      }
      return false;
    };

    const isHiddenInThermal = (obj, firstMat) => {
      if (firstMat.userData?.hideInThermal) return true;
      let p = obj;
      while (p) {
        if (p.userData?.hideInThermal) return true;
        p = p.parent;
      }
      return false;
    };

    const getThermalMaterial = (key, tempC, orig, floorShade) => {
      let m = cache.current.get(key);
      if (m) return m;
      const hasActiveClip =
        Array.isArray(orig.clippingPlanes) &&
        orig.clippingPlanes.length > 0 &&
        orig.clippingPlanes[0].constant < 1000;
      if (floorShade) {
        m = new THREE.MeshLambertMaterial({ color: floorShade, toneMapped: false });
      } else {
        ironbowColor(tempC, tmpColor);
        const opacity = orig.transparent ? orig.opacity : 1;
        const hotBoost = tempC >= 1100 ? 0.68 : tempC >= 600 ? 0.56 : 0.44;
        m = new THREE.MeshLambertMaterial({
          color: tmpColor.clone().multiplyScalar(0.36),
          emissive: tmpColor.clone().multiplyScalar(hotBoost),
          transparent: opacity < 1,
          opacity,
          depthWrite: orig.depthWrite,
          side: orig.side,
          clippingPlanes: hasActiveClip ? orig.clippingPlanes : [],
          polygonOffset: Boolean(orig.polygonOffset),
          polygonOffsetFactor: orig.polygonOffsetFactor ?? 0,
          toneMapped: false,
        });
      }
      cache.current.set(key, m);
      thermalSet.current.add(m);
      return m;
    };

    const meshCenter = (obj, out) => {
      if (obj.isInstancedMesh && obj.count > 0) {
        let c = instCenters.current.get(obj);
        if (!c || c.count !== obj.count) {
          const arr = obj.instanceMatrix.array;
          let sx = 0;
          let sy = 0;
          let sz = 0;
          for (let i = 0; i < obj.count; i++) {
            sx += arr[i * 16 + 12];
            sy += arr[i * 16 + 13];
            sz += arr[i * 16 + 14];
          }
          c = { count: obj.count, x: sx / obj.count, y: sy / obj.count, z: sz / obj.count };
          instCenters.current.set(obj, c);
        }
        out.set(c.x, c.y, c.z).applyMatrix4(obj.matrixWorld);
        return out;
      }
      return obj.getWorldPosition(out);
    };

    const applySingleMesh = (obj, suhu) => {
      if (isPreservedInThermal(obj)) return;
      const cur = obj.material;
      const first = Array.isArray(cur) ? cur[0] : cur;
      if (!first) return;

      const isOurs = thermalSet.current.has(first);
      if (!isOurs) {
        if (isHiddenInThermal(obj, first) || (first.isShaderMaterial && !first.userData?.isThermalSubject)) {
          if (!hidden.current.has(obj)) {
            hidden.current.set(obj, obj.visible);
            obj.visible = false;
          }
          return;
        }
        // Area klik tak terlihat: jangan disentuh
        if (first.transparent && first.opacity < 0.05) return;
        originals.current.set(obj, cur);
      }

      const orig = originals.current.get(obj);
      if (!orig) return;
      const o0 = Array.isArray(orig) ? orig[0] : orig;

      meshCenter(obj, tmpPos);
      let key;
      let tempC = 0;
      let floorShade = null;

      if (obj.geometry?.type === 'PlaneGeometry' && tmpPos.y < 0.1) {
        floorShade = tmpPos.y < 0.03 ? '#090F2E' : '#0F1842';
        key = `floor|${floorShade}`;
      } else if (isAmbientStructure(obj)) {
        tempC = 35;
        const opacity = o0.transparent ? o0.opacity : 1;
        const clipKey =
          Array.isArray(o0.clippingPlanes) && o0.clippingPlanes.length > 0 && o0.clippingPlanes[0].constant < 1000
            ? o0.clippingPlanes[0].constant.toFixed(2)
            : 'n';
        key = `${tempC}|${opacity.toFixed(2)}|${o0.side}|${o0.depthWrite ? 1 : 0}|${o0.polygonOffset ? 1 : 0}|${clipKey}`;
      } else {
        tempC = Math.round(profileTemperature(tmpPos.x, tmpPos.y, tmpPos.z, suhu) / T_STEP) * T_STEP;
        const opacity = o0.transparent ? o0.opacity : 1;
        const clipKey =
          Array.isArray(o0.clippingPlanes) && o0.clippingPlanes.length > 0 && o0.clippingPlanes[0].constant < 1000
            ? o0.clippingPlanes[0].constant.toFixed(2)
            : 'n';
        key = `${tempC}|${opacity.toFixed(2)}|${o0.side}|${o0.depthWrite ? 1 : 0}|${o0.polygonOffset ? 1 : 0}|${clipKey}`;
      }

      const m = getThermalMaterial(key, tempC, o0, floorShade);
      if (Array.isArray(cur)) {
        if (cur[0] !== m) obj.material = cur.map(() => m);
      } else if (cur !== m) {
        obj.material = m;
      }
    };

    const pruneDetached = () => {
      originals.current.forEach((_, obj) => {
        if (!obj.parent) originals.current.delete(obj);
      });
      hidden.current.forEach((_, obj) => {
        if (!obj.parent) hidden.current.delete(obj);
      });
      lightOriginals.current.forEach((_, light) => {
        if (!light.parent) lightOriginals.current.delete(light);
      });
    };

    const applyFull = () => {
      const suhu = suhuRef.current;
      pruneDetached();
      dynamicMeshes.current.clear();

      scene.traverse((obj) => {
        if (obj.isLight) {
          if (!lightOriginals.current.has(obj)) {
            lightOriginals.current.set(obj, obj.intensity);
            obj.intensity = obj.intensity * 0.24;
          }
          return;
        }
        if (!obj.isMesh) return;
        applySingleMesh(obj, suhu);
        if (originals.current.has(obj) && isDynamicMesh(obj)) {
          dynamicMeshes.current.add(obj);
        }
      });
    };

    const refreshDynamic = () => {
      const suhu = suhuRef.current;
      dynamicMeshes.current.forEach((obj) => {
        if (!obj.parent) {
          dynamicMeshes.current.delete(obj);
          return;
        }
        applySingleMesh(obj, suhu);
      });
    };

    helpersRef.current = { applyFull, refreshDynamic };
  }

  const restore = () => {
    originals.current.forEach((mat, obj) => {
      obj.material = mat;
    });
    originals.current.clear();
    hidden.current.forEach((vis, obj) => {
      obj.visible = vis;
    });
    hidden.current.clear();
    lightOriginals.current.forEach((intensity, light) => {
      light.intensity = intensity;
    });
    lightOriginals.current.clear();
    dynamicMeshes.current.clear();
  };

  // Aktif / nonaktif (useLayoutEffect agar selalu berjalan sebelum StaticMeshBatcher)
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const prevBg = scene.background;
    const prevFog = scene.fog;
    scene.background = THERMAL_BG_COLOR;
    scene.fog = null;
    helpersRef.current.applyFull();
    return () => {
      restore();
      scene.background = prevBg;
      scene.fog = prevFog;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, scene]);

  // Suhu furnace atau struktur scene (Cutaway / Exploded / Kapasitas) berubah -> sinkronisasi seketika
  useLayoutEffect(() => {
    if (enabledRef.current) {
      helpersRef.current.applyFull();
    }
  }, [suhuFurnace, sceneRevision]);

  // Refresh ultra-ringan hanya pada ~20 mesh bergerak (nol full-scene traverse di useFrame!)
  useFrame((_, dt) => {
    if (!enabledRef.current || !simState.isPlaying) return;
    acc.current += dt;
    if (acc.current >= DYNAMIC_REFRESH_INTERVAL) {
      acc.current = 0;
      helpersRef.current.refreshDynamic();
    }
  });

  // Bersihkan cache material saat unmount
  useEffect(() => {
    const cacheMap = cache.current;
    const setRef = thermalSet.current;
    return () => {
      cacheMap.forEach((m) => m.dispose());
      cacheMap.clear();
      setRef.clear();
    };
  }, []);

  return null;
}
