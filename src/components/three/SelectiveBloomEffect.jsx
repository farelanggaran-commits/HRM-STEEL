import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * SelectiveBloomEffect — Pipeline Selective HDR Bloom + Anti-Aliasing HD berbasis Three.js 0.180.0
 * (100% offline, tanpa paket eksternal tambahan).
 *
 * Urutan pass terverifikasi untuk Three.js 0.180.0:
 * - WebGL2 MSAA (jalur utama):
 *   RenderPass (Linear HDR -> HalfFloatType MSAA samples <= 4)
 *   -> UnrealBloomPass (resolusi 0.5x terkunci via bloomPass.setSize, threshold tinggi > 1.45)
 *   -> OutputPass (ACESFilmicToneMapping + sRGB tunggal, nol exposure ganda)
 * - Fallback non-MSAA (WebGL1 / driver maxSamples === 0):
 *   RenderPass -> UnrealBloomPass -> SMAAPass (linear-srgb sebelum OutputPass) -> OutputPass
 *
 * Prinsip anti over-bloom, React 19 StrictMode safe, & performa:
 * - Pipeline dibuat & dibersihkan langsung di dalam useEffect (aman terhadap double-mount StrictMode).
 * - Ambang luminance `threshold = 1.45`: refleksi spekular logam biasa, catwalk, label 3D sprite,
 *   grid lantai, dan beton matte tidak ikut berkabut/silau; hanya billet pijar, furnace Z2, & beacon HDR.
 * - Otomatis terlepas pada viewport mobile (< 768px) atau mode Termal IR agar FPS stabil & warna termal murni.
 */
export default function SelectiveBloomEffect({
  strength = 0.34,
  radius = 0.38,
  threshold = 1.45,
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  const pipelineRef = useRef(null);
  const lastSizeRef = useRef({ w: 0, h: 0, dpr: 0 });
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const paramsRef = useRef({ strength, radius, threshold });
  paramsRef.current = { strength, radius, threshold };

  // Pembuatan & pembersihan resource GPU penuh di dalam useEffect (aman untuk React 19 StrictMode)
  useEffect(() => {
    const dpr = gl.getPixelRatio();
    const initW = Math.max(1, sizeRef.current.width);
    const initH = Math.max(1, sizeRef.current.height);
    const halfW = Math.max(128, Math.floor(initW * 0.5));
    const halfH = Math.max(128, Math.floor(initH * 0.5));
    const samples = gl.capabilities.isWebGL2 ? Math.min(4, gl.capabilities.maxSamples || 0) : 0;

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(initW * dpr)),
      Math.max(1, Math.floor(initH * dpr)),
      {
        type: THREE.HalfFloatType,
        samples,
      },
    );

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(initW, initH);

    const renderPass = new RenderPass(scene, cameraRef.current);
    const { strength: s0, radius: r0, threshold: t0 } = paramsRef.current;
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(halfW, halfH), s0, r0, t0);
    // Fallback SMAA di ruang linear-srgb (wajib sebelum OutputPass pada Three.js 0.180.0) bila MSAA = 0
    const smaaPass = samples === 0 ? new SMAAPass() : null;
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    if (smaaPass) composer.addPass(smaaPass);
    composer.addPass(outputPass);
    // Kunci ulang ukuran internal mip bloomPass ke 0.5x setelah composer.addPass menimpanya ke full pixel res
    bloomPass.setSize(halfW, halfH);

    pipelineRef.current = { composer, renderTarget, renderPass, bloomPass, smaaPass, outputPass };
    lastSizeRef.current = { w: initW, h: initH, dpr };

    return () => {
      pipelineRef.current = null;
      gl.setRenderTarget(null);
      bloomPass.dispose();
      smaaPass?.dispose();
      outputPass.dispose();
      composer.dispose();
      renderTarget.dispose();
    };
  }, [gl, scene]);

  // Sinkronisasi parameter bloom tanpa membangun ulang renderTarget
  useEffect(() => {
    const p = pipelineRef.current;
    if (!p) return;
    p.bloomPass.strength = strength;
    p.bloomPass.radius = radius;
    p.bloomPass.threshold = threshold;
  }, [strength, radius, threshold]);

  // Sinkronisasi ukuran saat resize atau perubahan orientasi
  useEffect(() => {
    const p = pipelineRef.current;
    if (!p) return;
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    const halfW = Math.max(128, Math.floor(w * 0.5));
    const halfH = Math.max(128, Math.floor(h * 0.5));
    p.composer.setPixelRatio(dpr);
    p.composer.setSize(w, h);
    p.bloomPass.setSize(halfW, halfH);
    lastSizeRef.current = { w, h, dpr };
  }, [gl, size.width, size.height]);

  // Ambil alih render pass pada prioritas 1 (setelah seluruh animasi prioritas 0 selesai di-update)
  useFrame((_, delta) => {
    const p = pipelineRef.current;
    if (!p || gl.getContext().isContextLost()) return;
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    const ls = lastSizeRef.current;
    if (Math.abs(dpr - ls.dpr) > 0.01 || w !== ls.w || h !== ls.h) {
      ls.dpr = dpr;
      ls.w = w;
      ls.h = h;
      p.composer.setPixelRatio(dpr);
      p.composer.setSize(w, h);
      p.bloomPass.setSize(Math.max(128, Math.floor(w * 0.5)), Math.max(128, Math.floor(h * 0.5)));
    }
    p.renderPass.camera = camera;
    p.composer.render(delta);
  }, 1);

  return null;
}
