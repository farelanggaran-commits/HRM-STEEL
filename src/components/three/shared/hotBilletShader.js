import * as THREE from 'three';

/**
 * hotBilletShader.js
 * ---------------------------------------------------------------------------
 * Custom GLSL ShaderMaterial untuk billet/strip baja pijar HRM-STEEL:
 * - Memodelkan kurva warna blackbody realistis 1.250 °C -> 45 °C:
 *   kuning-oranye pijar di inti panas -> merah ceri -> baja dingin gelap.
 * - Menampilkan kerak oksida gelap tipis (mill scale) prosedural di tepi & sudut
 *   penampang melalui noise 2D + efek Fresnel/edge cooling.
 * - Intensitas kerak berkurang tajam pasca-Descaler (uScaleAmount rendah) lalu
 *   terbentuk tipis kembali selama pengerolan.
 * - Ditandai `userData.isThermalSubject = true` agar ThermalModeController
 *   tetap mewarnainya dengan palet FLIR Ironbow saat mode Termal IR aktif.
 * - Menyertakan material halo selektif (AdditiveBlending) sebagai pengganti
 *   selective Bloom yang sangat ringan tanpa dependency postprocessing &
 *   tanpa mengubah warna latar putih CAD #F4F5F7.
 * ---------------------------------------------------------------------------
 */

const BILLET_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BILLET_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTemp;         // Suhu baja aktif (°C), 45..1250
  uniform float uFlowOffset;   // Pergeseran aliran sepanjang sumbu +X
  uniform float uScaleAmount;  // Fraksi kerak oksida (0.08 pasca-descaler .. 0.42 keluar furnace)
  uniform float uGlowBoost;    // Faktor penguat pijar mengikuti setpoint furnace
  uniform float uIsRound;      // 0.0 untuk persegi (billet), 1.0 untuk silinder (batang Ø16)
  uniform vec3 uLightDir;      // Arah key light studio untuk shading baja dingin & scale

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm2(vec2 p) {
    float v = 0.65 * vnoise(p);
    v += 0.35 * vnoise(p * 2.13 + vec2(13.1, 7.7));
    return v;
  }

  // Kurva warna pijar baja (blackbody 45 °C -> 1250 °C: inti kuning-putih terang ke tepi oranye-merah)
  vec3 blackbodySteel(float tempC) {
    float t = clamp((tempC - 460.0) / (1250.0 - 460.0), 0.0, 1.0);
    vec3 coldSteel  = vec3(0.21, 0.25, 0.31);  // #36404F baja dingin
    vec3 darkCherry = vec3(0.46, 0.06, 0.01);  // ~580 °C
    vec3 cherryRed  = vec3(0.84, 0.14, 0.02);  // ~820 °C
    vec3 brightOrg  = vec3(0.96, 0.38, 0.04);  // ~1050 °C
    vec3 hotYellow  = vec3(0.98, 0.52, 0.10);  // ~1170 °C (bara oranye kaya, nyaman di mata)
    vec3 whiteCore  = vec3(1.00, 0.64, 0.20);  // ~1230+ °C inti pijar oranye-emas hangat tanpa silau putih

    if (t <= 0.001) return coldSteel;
    if (t < 0.22) return mix(coldSteel, darkCherry, t / 0.22);
    if (t < 0.48) return mix(darkCherry, cherryRed, (t - 0.22) / 0.26);
    if (t < 0.74) return mix(cherryRed, brightOrg, (t - 0.48) / 0.26);
    if (t < 0.90) return mix(brightOrg, hotYellow, (t - 0.74) / 0.16);
    return mix(hotYellow, whiteCore, (t - 0.90) / 0.10);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);

    // Koordinat noise mengalir sepanjang +X mengikuti aliran billet (2-octave fbm + 1 detail sample: hemat ALU GPU)
    vec2 flowCoord = vec2(vWorldPos.x * 2.6 - uFlowOffset, (vWorldPos.y + vWorldPos.z) * 6.5);
    float n1 = fbm2(flowCoord);
    float n2 = vnoise(flowCoord * 3.1 + vec2(4.2, 9.1));

    // Pendinginan tepi/sudut billet (edge cooling + grazing Fresnel)
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.65);

    // Tepi UV pada kotak billet lebih cepat dingin -> muncul kerak oksida gelap di tepi
    vec2 uvEdge = abs(vUv - 0.5) * 2.0;
    float cornerCool = mix(smoothstep(0.62, 1.0, max(uvEdge.x, uvEdge.y)), fresnel * 0.75, uIsRound);

    // Masker kerak oksida (mill scale): pekat di sudut/tepi dan bercak acak memanjang
    float scaleNoise = smoothstep(0.46 - uScaleAmount * 0.45, 0.76, n1 * 0.72 + n2 * 0.28 + cornerCool * 0.34);
    float scaleMask = clamp(scaleNoise * (0.35 + uScaleAmount * 1.15), 0.0, 0.82);

    // Suhu permukaan lokal: inti menghadap kamera berpendar kuning-putih, tepi & kerak lebih dingin (oranye-merah)
    float hotFactor = clamp((uTemp - 480.0) / (1250.0 - 480.0), 0.0, 1.0);
    float coreLift = (0.55 + 0.45 * ndotv) * (1.0 - cornerCool * 0.85);
    float localTemp = uTemp + coreLift * 42.0 * hotFactor - (cornerCool * 125.0 + scaleMask * 235.0) * hotFactor + (n1 - 0.5) * 28.0 * hotFactor;

    vec3 glowColor = blackbodySteel(localTemp);

    // Shading fisik baja dingin + kerak oksida gelap (#262326) agar tetap berdimensi di segala suhu
    float diff = max(dot(N, L), 0.0);
    float rim = pow(1.0 - ndotv, 2.5) * 0.22;
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 32.0) * (1.0 - scaleMask * 0.85) * 0.42;

    vec3 coldBase = vec3(0.22, 0.26, 0.32) * (0.45 + 0.65 * diff) + vec3(spec + rim * 0.35);
    vec3 scaleColor = vec3(0.14, 0.10, 0.10) * (0.42 + 0.55 * diff);

    // Campuran pijar inti (self-illuminated) dengan kerak oksida gelap & baja dingin
    float emissiveGain = mix(1.0, (0.96 + hotFactor * 0.34) * uGlowBoost, hotFactor);
    vec3 incandescent = glowColor * emissiveGain;

    // Inti panas berpendar terang, tepi berkerak menampilkan oksida gelap yang menyerap pijar
    vec3 surface = mix(incandescent, scaleColor + glowColor * 0.24, scaleMask * (0.44 + 0.42 * hotFactor));
    vec3 finalColor = mix(coldBase, surface, smoothstep(0.0, 0.16, hotFactor));

    // Tambahan pendar inti HDR oranye-emas halus (memicu Selective Bloom tipis tanpa klip putih polos)
    float hot2 = hotFactor * hotFactor;
    finalColor += mix(vec3(0.98, 0.34, 0.04), vec3(1.0, 0.56, 0.14), coreLift * hotFactor) * hot2 * (1.0 - scaleMask * 0.92) * (0.09 + 0.10 * ndotv);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

const SHARED_LIGHT_DIR = new THREE.Vector3(28, 38, 26).normalize();

/**
 * Membuat instance ShaderMaterial billet panas dengan uniform terpisah per segmen.
 * Tidak boleh dipanggil di dalam useFrame — buat sekali lewat useMemo dan update uniformnya.
 */
export function createHotBilletMaterial({
  temp = 1200,
  scaleAmount = 0.22,
  glowBoost = 1.0,
  isRound = false,
} = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BILLET_VERTEX_SHADER,
    fragmentShader: BILLET_FRAGMENT_SHADER,
    uniforms: {
      uTemp: { value: temp },
      uFlowOffset: { value: 0 },
      uScaleAmount: { value: scaleAmount },
      uGlowBoost: { value: glowBoost },
      uIsRound: { value: isRound ? 1.0 : 0.0 },
      uLightDir: { value: SHARED_LIGHT_DIR },
    },
    toneMapped: false,
  });
  // Tandai sebagai subjek termal agar ThermalModeController tetap memetakan warna Ironbow
  mat.userData.isThermalSubject = true;
  return mat;
}

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    // Falloff eliptis halus di tepi quad (nol garis batas keras)
    vec2 p = (vUv - 0.5) * 2.0;
    float radial = 1.0 - smoothstep(0.0, 1.0, length(p));
    float soft = pow(radial, 2.2) * uIntensity;
    if (soft < 0.002) discard;
    gl_FragColor = vec4(uColor * soft, soft);
  }
`;

/**
 * Material halo pijar selektif ringan (AdditiveBlending, depthWrite: false)
 * untuk menggantikan selective Bloom secara aman pada latar putih CAD #F4F5F7.
 */
export function createSelectiveGlowMaterial({ color = '#FF6A1A', intensity = 0.34 } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  mat.userData.hideInThermal = true;
  return mat;
}
