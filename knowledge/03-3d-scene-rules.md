# 03 — 3D Scene & React Three Fiber Rules (HRM-STEEL)

Dokumen ini menetapkan standar teknis arsitektur scene 3D untuk **HRM-STEEL** menggunakan **React Three Fiber (`@react-three/fiber`)**, **Drei (`@react-three/drei`)**, dan **Three.js**. Seluruh koordinat disinkronkan langsung dengan `src/components/three/shared/layout.js`, `src/data/plantCalculations.js`, `src/components/three/CameraRig.jsx`, dan komponen zona 3D yang berjalan saat ini.

---

## 1. Sistem Koordinat Global & Peta Bounding Box Zona

Konvensi sumbu (1 unit Three.js = 1 meter skala model pabrik):
- **Sumbu `+X`**: Arah aliran proses lini utama dari Barat (`X = -35`) ke Timur (`X = +36`).
- **Sumbu `+Y`**: Ketinggian vertikal dari lantai pabrik (`Y = 0.00`).
  - Lantai utama: `Y = 0.00` · Grid: `Y = 0.02` · Pad zona: `Y = 0.055` · Slab area mesin: `Y = 0.085` (top `0.105`) — jarak minimal `0.02–0.03` wajib dijaga untuk **nol z-fighting**.
  - Sumbu roller table: `ROLLER_Y = 0.68` · Sumbu pusat billet: `LINE_Y = 0.95`.
  - Rel overhead crane: `RAIL_Y = 6.20` · Eave atap gedung utama: `H_EAVE = 8.20`.
- **Sumbu `Z`**: Melintang terhadap jalur produksi (`Z = 0.00` = sumbu lini billet).
  - `Z < 0` (Sisi Utara / Belakang): area utilitas (motor rolling mill, recuperator, cerobong, pompa HP, tangki air, pipa sirkulasi, cooling tower).
  - `Z > 0` (Sisi Selatan / Depan): area inspeksi operator, cooling bed, exit roller table, Cold Shear, bundling, dan loading dock.

### 1.1 Bounding Box 5 Zona Utama (+ Sub-Zona Descaler `Z3` di `src/`)

| Zona | Kode `src/` | Rentang X (m) | Rentang Y (m) | Rentang Z (m) | Sub-Komponen & Clearance Anti-Clipping |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1. Billet Yard** | `Z1` | `-34.0` s.d. `-26.0` *(pusat `-30.0`)* | `0.00` s.d. `7.60` | `-6.30` s.d. `+6.35` | Tumpukan billet di `Z = ±3.7` (bebas jalur tengah `Z ∈ [-1.2, +1.2]`); pusher di `X = -24.6, Z = +1.6`; rel crane `CR-101` `X ∈ [-34.8, -25.6]`. **Celah ke Z2: 2,0 m (`-26` ke `-24`)**. |
| **2. Reheating Furnace** | `Z2` | `-24.0` s.d. `-14.0` *(pusat `-19.0`)* | `0.00` s.d. `4.28` *(cerobong `13.72`)* | `-8.65` s.d. `+3.75` | Badan tungku `X ∈ [-23.5, -14.5]`, `Z ∈ [-3.0, +3.0]`; header gas `Z = +3.6`; recuperator `X ∈ [-18.0, -15.0], Z ∈ [-6.2, -4.4]`; cerobong di `(-16.5, -7.7)`. **Celah ke Z3: 2,0 m (`-14` ke `-12`)**. |
| **2b. HP Descaler** *(sub-zona masuk Mill)* | `Z3` | `-12.0` s.d. `-8.0` *(pusat `-10.0`)* | `0.00` s.d. `2.95` *(tangki `3.95`)* | `-9.75` s.d. `+1.80` | Box semprot `X ∈ [-11.5, -8.5]`, `Z ∈ [-1.5, +1.5]`; pompa HP di `(-8.6, -6.1)`; tangki air di `(-10.0, -8.4)`. **Celah ke Z4: 2,0 m (`-8` ke `-6`)**. |
| **3. Multi-Stand Rolling Mill** | `Z4` | `-6.0` s.d. `+8.0` *(pusat `+1.0`)* | `0.00` s.d. `4.15` | `-6.00` s.d. `+2.80` | `R1=-5.0`, `R2=-3.0`, `R3=-1.0` (`w=1.1`); Crop Shear `CS-204` di `X=+0.5` (bak scrap `Z=+2.3`); `F1=+2.0`, `F2=+3.6`, `F3=+5.2`, `F4=+6.8` (`w=0.8`); gearbox `Z=-3.75`; motor `Z=-5.0`. **Celah ke Quench/Z5: 0,6 m (`7.2` ke `8.4`)**. |
| **4. Cooling Bed** | `Z5` | `+10.0` s.d. `+22.0` *(Quench `+8.4..+9.6`, Shear `+22.4`)* | `0.00` s.d. `2.55` *(Cooling Tower `4.60`)* | `-10.80` s.d. `+6.20` | Quench Box `X=+9.0, Z=0`; meja kisi `X ∈ [10.8, 21.6], Z ∈ [0.85, 4.6]`; exit roller `X ∈ [11.2, 26.2], Z=+5.35`; Cold Shear `X=+22.4, Z=+5.35`; Cooling Tower 2 sel `X ∈ [12.8, 19.2], Z ∈ [-10.8, -7.4]`. |
| **5. Warehouse & Bundling** | `Z6` | `+24.0` s.d. `+36.0` *(pusat `+30.0`)* | `0.00` s.d. `6.98` *(crane `7.60`)* | `-6.15` s.d. `+6.45` | Mesin `BD-303` di `(26.9, 5.35)`; stok bundel `X=25.9, Z=+1.0 & -2.6`; gedung gudang `X ∈ [28.5, 36.0], Z ∈ [-6.0, +6.0], H=6.2`; crane gudang `CR-304` `X ∈ [22.8, 28.4]`. |

**Aturan Anti-Clipping Wajib:**
1. Setiap peralatan baru di jalur `Z = 0` **wajib didaftarkan** rentang `[xMin, xMax]`-nya ke array `LINE_OBSTACLES` di `src/components/three/shared/layout.js` agar `MainLine` (`RollerTable`) memotong otomatis tanpa menembus mesin.
2. Jarak bebas minimal antar-bounding-box peralatan terpisah: **`≥ 0,40 m`** (jalur proses) dan **`≥ 1,00 m`** (koridor inspeksi / pipa utilitas).
3. Rangka portal gedung utama (`PlantArchitecture.jsx`: `X ∈ [-35.0, +28.5], Z ∈ [-6.3, +6.7]`) menempatkan kolom hanya pada `FRAME_XS = [-35, -25.5, -13.5, -7, 1, 9, 18.5, 28.5]` — jangan menempatkan peralatan di titik `X` kolom pada `Z = -6.3` atau `Z = +6.7`.

---

## 2. Standar Pencahayaan Dark Industrial Studio, Ketajaman HD, & Selective Bloom

Konfigurasi final terverifikasi pada stack **`three@0.180.0` + `@react-three/fiber@9.3` + `@react-three/drei@10.7`** (100% offline, tanpa aset eksternal) untuk kualitas render **Dark Mode Studio** yang tajam, realistis, dan stabil di desktop maupun mobile:

1. **Atmosfer Studio Gelap & Fog Tipis:**
   - Latar belakang scene: `#0B0F19` (macro full plant) hingga `#0E1525` (studio close-up), dilengkapi fog jarak jauh halus `<fog attach="fog" args={['#0B0F19', 90, 215]} />` untuk kedalaman visual tanpa memotong mesin di tepi kompleks.
   - Pada mode **Termal IR**, latar berpindah ke `#070B1E`, fog dinonaktifkan sementara, `polygonOffset` tetap disalin agar MainDeck bebas *z-fighting*, dan pass bloom di-bypass penuh agar warna peta suhu FLIR Ironbow tetap murni.
2. **Environment Map Metalik Prosedural (IBL) & Tekstur PBR:**
   - `PMREMGenerator` + `RoomEnvironment` gelap terkalibrasi (`scene.environmentIntensity = 0.72`) dipadukan tekstur PBR multi-channel (`CanvasTexture` prosedural `map`, `roughnessMap`, `bumpMap`, `emissiveMap` di `proceduralTextures.js`) dan `envMapIntensity` per kategori material (`1,55–1,65` logam bubut, `1,18–1,28` baja struktural, `0,85–1,12` cat mesin, `0,28–0,32` beton/refraktori matte).
3. **3-Point Lighting Kontras Tinggi & Shadow Map Ketat:**
   - **Key Light (Hangat Lembut):** `directionalLight` utama `position={[28, 38, 26]}` menarget `[0.5, 0.5, -2.5]`, warna `#FFE8CC`, `intensity={2.35}`, `castShadow`, frustum ketat mengikuti Z1–Z5 (`left/right = ±41`, `top/bottom = ±21`, `near = 14`, `far = 108`), `shadow-bias={-0.00025}`, `shadow-normalBias={0.022}`, `shadow-radius={2.0}`, resolusi `2048×2048` di desktop (`1024×1024` di mobile), dan di-bake statis via `ShadowMapController` (`autoUpdate = false`) hanya saat struktur berubah.
   - **Fill Light (Biru Dingin Redup):** `position={[-28, 18, 22]}`, `#38BDF8`, `intensity={0.68}` (tanpa shadow).
   - **Rim Light (Tajam Belakang-Atas):** `position={[-16, 28, -34]}`, `#BAE6FD`, `intensity={1.65}` (tanpa shadow) untuk menegaskan siluet mesin baja terhadap latar `#0B0F19`.
   - **Penyeimbang Ambient/Hemisphere:** `ambientLight` (`intensity={0.20}`, `#CBD5E1`) + `hemisphereLight` (`['#94A3B8', '#0B0F19', 0.44]`).
4. **Lantai Beton Gelap Matte & Contact AO:**
   - Dek utama menggunakan PBR multi-channel beton matte (`#182132`, `roughnessMap` lebih rendah pada patina aus Descaler/Rolling Mill/Quench, `bumpMap` sambungan beton) + grid teknikal tipis + marka keselamatan kuning redup, diperkuat lapisan **Contact AO** ringan (2 `InstancedMesh`, `opacity: 0,62–0,68`, tanpa SSAO berat) di bawah seluruh pondasi Z1–Z5, rel crane Z1, stand/pinion/catwalk Z4, dan kabinet/catwalk Z5.
5. **Anti-Aliasing HD, Urutan Pass, & Selective HDR Bloom (`SelectiveBloomEffect.jsx`):**
   - **Jalur Utama WebGL2 (Desktop `>= 768px`, non-Termal):** `RenderPass` (Linear HDR ke `HalfFloatType WebGLRenderTarget` dengan hardware MSAA `samples = min(4, maxSamples)`) → `UnrealBloomPass` (resolusi `0.5×`, `threshold = 1.15`, `strength = 0.34`, `radius = 0.38`) → `OutputPass` (`ACESFilmicToneMapping`, `toneMappingExposure = 1.06`, konversi `Linear → sRGB` tunggal tanpa exposure ganda).
   - **Fallback Non-MSAA (WebGL1 / `maxSamples === 0`):** otomatis menyisipkan `SMAAPass` di ruang `linear-srgb` tepat sebelum `OutputPass` (sesuai kontrak `three@0.180.0`).
   - Ambang `threshold = 1.15` memastikan hanya billet pijar panas (`hotBilletShader.js`), celah/burner Furnace Z2, tepi masuk panas Cooling Bed Z5, dan LED/beacon kecil (`toneMapped={false}`) yang berpendar; label 3D sprite (`luma ≤ 1.0`), HUD, grid lantai, dan refleksi baja standar tidak ikut buram.
6. **Batas DPR, Anisotropy, Fallback Mobile (`< 768px`), & Disposal Memori:**
   - **DPR:** Desktop maks **`2.0`** (`dpr={[1, 2]}`), Mobile (`< 768px`) maks **`1.5`** (`dpr={[1, 1.5]}`), dipantau otomatis oleh `AdaptiveDprController` (`2.0 → 1.5 → 1.0 → 0.85` hanya saat frame time `> 30/46 ms`).
   - **Anisotropy `CanvasTexture`:** Diatur dinamis lewat `AnisotropyController` (`Math.min(8, maxAnisotropy)` di desktop; `Math.min(4, maxAnisotropy)` di mobile) untuk lantai beton, baja miring, dan papan nama pabrik.
   - **Strategi Fallback Mobile (`< 768px`):** `SelectiveBloomEffect` di-bypass penuh (direct renderer + halo aditif ringan), shadow map turun ke `1024×1024`, dan DPR dibatasi `1.5` demi kestabilan FPS.
   - **Disposal Memori:** Seluruh `BufferGeometry`, `ShaderMaterial`, `CanvasTexture`, dan pass composer memiliki `.dispose()` saat unmount; cache `SHARED_MAT_CACHE` & `proceduralTextures` dibersihkan otomatis berbasis *ref-count* (`350 ms` grace delay) saat seluruh konteks WebGL keluar dari tab 3D.

---

## 3. Tabel Standar Material PBR (`meshStandardMaterial`)

| Kategori Material | Contoh Penerapan | Warna Dasar (HEX) | `metalness` | `roughness` | Catatan Tambahan |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Baja Brushed / Machined Steel** | Work roll, backup roll, spindle, roller table, piston hidraulik | `#94A3B8` – `#CBD5E1` | `0.85` | `0.26` | Memantulkan `PMREM RoomEnvironment` gelap dengan highlight metalik tajam |
| **Baja Struktural / Cast Housing** | Housing stand R1–F4, gearbox, rangka cooling bed, kolom portal | `#64748B` – `#94A3B8` | `0.68` | `0.40` | Kontras siluet dipertegas oleh Rim Light belakang-atas |
| **Cat Mesin Industri Doff** | Motor listrik (`#3E5373`), casing descaler (`#CBD5E1`), crane (`#D97706`), pipa air (`#38BDF8`) | Sesuai kode fungsi | `0.18` | `0.58` | Aksen panas memakai `#F97316` / `#FF5A1F`, utilitas air memakai `#38BDF8` |
| **Dinding Furnace / Refractory** | Casing luar tungku (`#334155`), bata refraktori dalam (`#9A3412` / `#78716C`), cladding atas (`#CBD5E1`) | `#334155` / `#78716C` | `0.08` | `0.86` | Permukaan matte; celah jendela & bagian cutaway diberi pijar oranye `#FF5A1F` |
| **Lantai Beton Gelap Pabrik** | Deck utama, slab zona mesin, fondasi plinth, dunnage beton | `#151D2C` – `#1F2937` | `0.04` | `0.90` | `receiveShadow={true}`, `castShadow={false}`, tekstur beton matte + garis keselamatan kuning redup |
| **Billet Dingin / Produk Dingin** | Tumpukan billet Yard, batang dingin Cooling Bed, bundel Warehouse | `#475569` – `#64748B` | `0.60` | `0.52` | Tekstur oksida baja gelap (mill finish) yang tetap terbaca oleh Rim Light |
| **Billet Baja Pijar (Emisif)** | Billet keluar Furnace → Descaler → R1–F4 → Quench | `#FF5A1F` – `#FFE082` (dinamis via `heatColor(T)`) | `0.18` | `0.40` | `emissive="#FF5A1F"` s.d. `"#FF8C24"`, `toneMapped={false}` + halo aditif lembut agar bersinar kontras di studio gelap |

---

## 4. Daftar Detail Mekanikal Wajib (Upgrade Geometri CAD)

Setiap upgrade komponen 3D **dilarang** meninggalkan mesin sebagai kubus atau silinder polos. Detail mekanikal berikut wajib diterapkan secara bertahap (gunakan `InstancedMesh` untuk elemen berulang agar draw calls tetap rendah):

1. **Fondasi Beton / Plinth & Anchor Plate:**
   - Setiap unit berat (`RF-102`, `DS-201`, `R1–F4`, `CS-204`, `SH-302`, `BD-303`, `CT-402`) wajib berdiri di atas plinth beton ber-chamfer/bertingkat dengan pelat dasar baja (*baseplate*) dan baut angkur sudut.
2. **Flange Pipa, Elbow, & Pipe Support:**
   - Setiap sambungan pipa gas (`RF-102`), pipa air tekanan tinggi (`DS-201`), dan jaringan utilitas (`UtilityNetwork`) wajib memiliki cincin flange pada sambungan & belokan, valve handwheel/aktuator pada titik kontrol, serta klem/sleeper penyangga.
3. **Baut, Rib Penguat (Stiffener), & Sirip Pendingin:**
   - Housing Rolling Mill (`R1–F4`), badan Furnace (`RF-102`), dan rangka Shear (`CS-204`, `SH-302`) dilengkapi rib penguat vertikal/horizontal, baut kepala heksagonal (instanced) pada tutup bearing/chock, dan sirip pendingin radial pada casing motor utama.
4. **Catwalk, Tangga Akses, & Handrail Keselamatan:**
   - Platform inspeksi dengan grating tipis, tiang handrail setinggi `1,05 m` (2 rel horizontal + toe-board), serta tangga miring pada sisi depan/samping Reheating Furnace, jembatan penyeberangan di area Rolling Mill, dan akses puncak Cooling Tower.

---

## 5. Preset Kamera (`OrbitControls`) & Rencana Mode Cutaway

### 5.1 Daftar Preset Kamera per Zona

Disinkronkan dengan `CameraRig.jsx` dan `getProcessStations()` di `src/data/plantCalculations.js` (seluruh transisi menggunakan damped lerp eksponensial; pengguna dapat mengambil alih orbit kapan saja lewat event `start` pada `OrbitControls`):

| Preset | Kode | `camera.position` `[X, Y, Z]` | `controls.target` `[X, Y, Z]` | Keterangan Framing |
| :--- | :---: | :---: | :---: | :--- |
| **Overview (Full Plant)** | `ALL` | `[26.0, 26.0, 48.0]` | `[1.0, 1.2, -1.0]` | Sudut isometrik 3/4 menampilkan seluruh lini `X = -35..+36` |
| **Billet Yard** | `Z1` | `[-21.5, 8.2, 13.0]` | `[-30.0, 1.6, 0.0]` | Fokus tumpukan billet, pusher, dan overhead crane `CR-101` |
| **Reheating Furnace** | `Z2` | `[-10.5, 8.0, 13.5]` | `[-19.0, 2.0, -0.4]` | Fokus badan tungku, burner gas, jendela pijar, recuperator & cerobong |
| **HP Descaler** *(opsional sub-preset)* | `Z3` | `[-3.0, 6.8, 11.2]` | `[-10.0, 1.4, -0.5]` | Fokus kotak semprot 180 bar, kabut uap, pompa HP & tangki air |
| **Multi-Stand Rolling Mill** | `Z4` | `[10.0, 7.8, 13.5]` | `[1.0, 1.5, -0.4]` | Fokus 7 stand (`R1–R3`, `CS-204`, `F1–F4`), spindle & deretan motor |
| **Cooling Bed** | `Z5` | `[23.8, 8.4, 14.5]` | `[16.5, 1.3, 2.2]` | Fokus Quench Box, meja walking-beam, batang mendingin & Cold Shear |
| **Warehouse & Bundling** | `Z6` | `[37.0, 9.0, 16.5]` | `[29.8, 2.1, 3.0]` | Fokus mesin bundling `BD-303`, stok bundel, gedung gudang & crane `CR-304` |

### 5.2 Rencana Mode Cutaway Inspeksi Mesin

Saat ini `PlantScene.jsx` sudah memiliki toggle `cutaway` global (menyembunyikan `PlantArchitecture` & `OverheadCranes`, serta membuat cangkang `ReheatingFurnace`, `Descaler`, dan `BundlingWarehouse` semi-transparan). Rencana peningkatan mode cutaway inspeksi:

1. **Level 1 — Plant Cutaway (Global):** Menyembunyikan atap/portal gedung & crane agar seluruh lini mesin terlihat terbuka dari atas/isometrik.
2. **Level 2 — Equipment Section Cutaway (Per Mesin Terpilih):**
   - **Reheating Furnace (`RF-102`):** Membuka dinding sisi depan (`Z = +3.0`) untuk memperlihatkan lapisan refraktori, balok *walking-beam* berpendingin air, susunan billet bergerak di 3 zona (Preheating, Heating, Soaking), dan arah nyala burner.
   - **High-Pressure Descaler (`DS-201`):** Membuka dinding depan box pelindung untuk memperlihatkan 2 pasang header nozzle *flat-jet* atas-bawah dan saluran buangan scale ke *scale pit*.
   - **Rolling Mill Stand (`R1–F4`):** Menjadikan housing sisi depan semi-transparan (`opacity: 0.18`) agar chock bearing, celah *roll gap* antara work roll & backup roll, dan reduksi penampang billet terlihat jelas saat berputar.
   - **Warehouse (`BD-303` / Gudang):** Membuka fasad depan/atap gudang untuk memperlihatkan rak penyimpanan bundel dan area *side-loading* truk.
3. **Prinsip Performa Cutaway:** Tidak boleh memakai `CSG` berat saat runtime; cukup gunakan pemisahan sub-mesh dinding depan (toggle `visible` atau `opacity` + `depthWrite={false}`) atau `clippingPlanes` lokal yang ringan.
