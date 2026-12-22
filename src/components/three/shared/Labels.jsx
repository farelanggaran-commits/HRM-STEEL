import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Label 3D berbasis sprite + CanvasTexture (100% prosedural, tanpa DOM overlay
 * dan tanpa font eksternal). Ukuran tetap dalam piksel layar.
 */
const DPR = 2;
const FONT_STACK = '"Segoe UI", Inter, Arial, Helvetica, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createZoneTexture(nomor, text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const h = 24;
  const badge = String(nomor).padStart(2, '0');
  ctx.font = `600 ${11.5 * DPR}px ${FONT_STACK}`;
  const textW = ctx.measureText(text).width / DPR;
  ctx.font = `700 ${10 * DPR}px ${FONT_STACK}`;
  const badgeW = ctx.measureText(badge).width / DPR + 12;
  const w = Math.ceil(4 + badgeW + 7 + textW + 11) + 2;
  c.width = w * DPR;
  c.height = (h + 2) * DPR;
  ctx.scale(DPR, DPR);
  // tag Dark HUD (radius 4px)
  roundRect(ctx, 1, 1, w - 2, h, 4);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();
  // badge
  roundRect(ctx, 5, 5, badgeW, h - 8, 3);
  ctx.fillStyle = '#F97316';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${10}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(badge, 5 + badgeW / 2, 1 + h / 2 + 0.5);
  // text
  ctx.fillStyle = '#F1F5F9';
  ctx.font = `600 ${11.5}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText(text, 5 + badgeW + 7, 1 + h / 2 + 0.5);
  return { canvas: c, w, h: h + 2 };
}

function createStandTexture(text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const h = 16;
  ctx.font = `700 ${9 * DPR}px ${FONT_STACK}`;
  const w = Math.ceil(ctx.measureText(text).width / DPR + 11);
  c.width = w * DPR;
  c.height = h * DPR;
  ctx.scale(DPR, DPR);
  roundRect(ctx, 0.5, 0.5, w - 1, h - 1, 3.5);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 9px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h / 2 + 0.5);
  return { canvas: c, w, h };
}

function SpriteLabel({ position, factory, deps }) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);

  const { texture, w, h } = useMemo(() => {
    const { canvas, w: cw, h: ch } = factory();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { texture: tex, w: cw, h: ch };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => () => texture.dispose(), [texture]);

  // konversi piksel → skala sprite (sizeAttenuation = false); perkecil proporsional pada layar sempit (< 768px)
  const p11 = 1 / Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 28) / 2));
  const k = (2 / (p11 * Math.max(1, size.height))) * (size.width < 768 ? 0.78 : 1);

  return (
    <sprite position={position} scale={[w * k, h * k, 1]} renderOrder={20}>
      <spriteMaterial
        map={texture}
        sizeAttenuation={false}
        depthTest={false}
        depthWrite={false}
        transparent
        toneMapped={false}
      />
    </sprite>
  );
}

export function ZoneLabel({ position, nomor, children }) {
  const text = String(children);
  return <SpriteLabel position={position} factory={() => createZoneTexture(nomor, text)} deps={[nomor, text]} />;
}

export function StandLabel({ position, children }) {
  const width = useThree((s) => s.size.width);
  const text = String(children);
  // Sembunyikan label sekunder R1–R3 / F1–F4 pada layar sempit (< 768px) agar tidak saling menumpuk
  if (width < 768) return null;
  return <SpriteLabel position={position} factory={() => createStandTexture(text)} deps={[text]} />;
}
