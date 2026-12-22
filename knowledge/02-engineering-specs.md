# 02 — Engineering Specifications (HRM-STEEL)

Dokumen ini merangkum spesifikasi teknis pabrik **Hot Rolling Mill (HRM-STEEL)** yang disinkronkan langsung dengan kode perhitungan di `src/data/plantCalculations.js` dan katalog peralatan di `src/data/equipmentCatalog.js`.

> **Konvensi Status Data:**
> - Parameter tanpa tag = **Sudah terdefinisi aktif di `src/`**.
> - Parameter dengan label **`[BASELINE - PERLU VERIFIKASI USER]`** = belum dirinci pada kode `src/` saat ini dan ditetapkan sebagai nilai teknik awal yang menunggu konfirmasi sebelum digunakan dalam perhitungan final.

---

## 1. Basis Desain Pabrik (Plant Design Basis)

| Parameter | Nilai | Rentang Simulasi | Sumber / Status |
| :--- | :--- | :--- | :--- |
| Nama Pabrik | `HRM-STEEL` | — | `plantCalculations.js` |
| Kapasitas Desain Tahunan | `300.000 ton/tahun` | — | `plantCalculations.js` |
| Jam Operasi Tahunan | `7.500 jam/tahun` | — | `plantCalculations.js` |
| Kapasitas Umpan Billet ($\dot{m}_{in}$) | `40 ton/jam` (`40.000 kg/jam`) | `20 – 60 ton/jam` (step `1`) | `plantCalculations.js` |
| Suhu Keluar Furnace ($T_{furnace}$) | `1.200 °C` | `1.100 – 1.250 °C` (step `5`) | `plantCalculations.js` |
| Kecepatan Rolling Keluar F4 ($v_{F4}$) | `12,0 m/s` | `6,0 – 18,0 m/s` (step `0,5`) | `plantCalculations.js` |
| Material Baja | Baja Karbon `AISI 1045` | — | `plantCalculations.js` (`S-01`) |
| Dimensi Billet Awal | `150 × 150 × 6.000 mm` | — | `plantCalculations.js` |
| Densitas & Massa per Billet | `ρ ≈ 7.850 kg/m³` · `±1.060 kg/batang` | — | `plantCalculations.js` |
| Dimensi Produk Akhir | Batang bulat `Ø 16,0 mm` · panjang `12,0 m` | — | `plantCalculations.js` |
| Reduksi Luas Total | `99,1 %` ($22.500 \text{ mm}^2 \rightarrow 201{,}06 \text{ mm}^2$) | — | `plantCalculations.js` |
| Yield Produk Jadi | `96,0 %` (`38,40 t/jam` · `288.000 t/th` pada basis 40 t/jam) | — | `plantCalculations.js` |
| Mill Scale Loss | `1,8 %` (`720 kg/jam` pada 40 t/jam) | — | `plantCalculations.js` |
| Crop End Scrap | `2,2 %` (`880 kg/jam` pada 40 t/jam) | — | `plantCalculations.js` |
| Kapasitas Panas Spesifik Baja ($c_p$) | `0,62 kJ/kg·K` (rata-rata 30–1.250 °C) | — | `plantCalculations.js` |
| Suhu Lingkungan ($T_{amb}$) | `30 °C` | — | `plantCalculations.js` |
| Efisiensi Termal Furnace ($\eta_{furnace}$) | `60,0 %` (`0,60`) | — | `plantCalculations.js` |
| Bahan Bakar & LHV | Gas Alam (`CH₄`) · `LHV = 37,2 MJ/Nm³` · `ρ = 0,72 kg/Nm³` | — | `plantCalculations.js` |

> **Catatan Konsistensi Kode `[BASELINE - PERLU VERIFIKASI USER]`:**
> 1. Pada kapasitas umpan default `40 ton/jam` dengan yield `96%` dan `7.500 jam/tahun`, produksi tahunan aktual adalah `288.000 ton/tahun` (`96,0%` dari kapasitas desain `300.000 ton/tahun`). Untuk mencapai tepat `300.000 ton/tahun` produk jadi, umpan billet perlu `41,67 ton/jam`.
> 2. **Cooling Tower (`CT-402`) — Terverifikasi 2 Sel:** Seluruh model 3D (`CoolingBed.jsx`, `FactoryEnvironment.jsx`), katalog alat (`equipmentCatalog.js`, `engineeringSpecs.ts`), dan telemetri (`plantCalculations.js`) telah diseragamkan menjadi **2 sel Induced-Draft** (`450 m³/jam`, kapasitas kalor nominal `6,5 MW`).
> 3. **Acuan `Q_cool`:** Total porsi pelepasan panas area Cooling Bed & Quench pada basis default (`40 t/j`, `1.200 °C`) adalah `0,70 · Q_steel = 5,64 MW`; setelah dikurangi panas sensibel tersisa pada produk jadi (`Q_prod = 0,10 MW` pada `45 °C`), panas bersih yang dilepas ke air pendingin & udara adalah **`Q_cool = 0,70 · Q_steel − Q_prod = 5,54 MW`**.

---

## 2. Spesifikasi 5 Zona Utama Hot Rolling Mill

> **Catatan Pemetaan Zona dengan `src/`:** Di dalam kode `src/` saat ini, **High-Pressure Water Descaler (`DS-201`, kode `Z3`, `X = -12 s.d. -8 m`)** dipisah menjadi zona tersendiri di antara *Reheating Furnace* dan *Rolling Mill*. Pada ringkasan 5 zona utama di bawah, *Descaler* diintegrasikan sebagai sub-stasiun masuk pada **Zona 3 (Multi-Stand Rolling Mill)** dengan tetap mempertahankan tag `Z3 / DS-201` agar 100% sinkron dengan scene 3D dan PFD.

| No | Zona Utama | Kode di `src/` | Peralatan Utama (`equipmentCatalog.js`) | Rentang Suhu Baja | Kapasitas & Parameter Kunci | Beban Energi / Listrik |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Billet Yard** | `Z1` | `CR-101` Overhead Billet Crane (20 t), Charging Roller Table & Pusher | `30 → 30 °C` | Umpan `40 t/jam` (`±37,7 billet/jam`, siklus `~95 s/billet`); billet `150×150×6.000 mm` | `CR-101`: `180 kW` (bagian dari total crane & conveyor `450 kW`) |
| **2** | **Reheating Furnace** | `Z2` | `RF-102` Walking-Beam Furnace (45 t/jam nominal), `RC-103` Metallic Recuperator & Stack | `30 → 1.200 °C` (setpoint `1.100–1.250 °C`) | 14 low-NOx gas burner, `η = 60%`, flue gas keluar cerobong `420 °C`, udara bakar dipanaskan `±400 °C` | Termal pada 40 t/j & 1.200 °C: `Q_steel = 8,06 MW`, `Q_fuel = 13,43 MW` (`48,36 GJ/jam`, `1.300 Nm³/jam`); listrik bantu `120 kW` + blower `55 kW` |
| **3** | **Multi-Stand Rolling Mill** *(termasuk Sub-zona Descaler `Z3`)* | `Z3` + `Z4` | `DS-201` HP Descaler (180 bar, 95 m³/j), `RM-202` 3-Stand Roughing (`R1–R3`), `CS-204` Rotary Crop Shear, `FM-203` 4-Stand Finishing (`F1–F4`), `WP-401` Scale Pit & Pump | `1.200 → 1.140 °C` (Descaler) → `1.050 °C` (R1–R3) → `920 °C` (F1–F4) | Reduksi `150×150 mm → Ø16 mm` (`99,1%`); mill scale `1,8%`; crop end `2,2%`; kecepatan keluar `12,0 m/s` (`6–18 m/s`) | Motor rolling `90 kWh/ton` (`3,60 MW` pada 40 t/j: `RM-202` `1.500 kW` + `FM-203` `2.100 kW`); `CS-204` `90 kW`; pompa `WP-401` `490 kW` |
| **4** | **Cooling Bed** | `Z5` | Quench Box (TMT), `CB-301` Walking-Beam Cooling Bed (`48×12 m`), `SH-302` Cold Dividing Shear (`1.200 kN`), `CT-402` Induced-Draft Cooling Tower (`2 sel`, `450 m³/j`) | `920 → 180 °C` | Pendinginan TMT + udara alami; panjang potong komersial `12,0 m`; porsi area cooling `70% Q_steel` (`5,64 MW`), kalor bersih dilepas `Q_cool = 0,70·Q_steel − Q_prod` (`5,54 MW`) | `CB-301` `110 kW`, `SH-302` `75 kW`, `CT-402` `160 kW` (bagian dari sistem pompa/cooling `650 kW`) |
| **5** | **Warehouse & Bundling** | `Z6` | `BD-303` Automatic Bundling & Strapping, `CR-304` Warehouse Overhead Crane (15 t), Gudang HRM & Loading Dock | `180 → 45 °C` | Produk jadi `38,40 t/jam` (`~19,2 bundel/jam`, `±2 ton/bundel`, 4 ikatan kawat); estimasi `~38 truk/hari` (24 t/truk) | `BD-303` `45 kW`, `CR-304` `135 kW` (bagian dari total crane & conveyor `450 kW`) |

---

## 3. Profil Suhu Detail Sepanjang Lini Produksi

### 3.1 Titik Suhu yang Sudah Aktif di `src/data/plantCalculations.js`

| Stasiun | Rumus di `src/` | Nilai pada Default ($T_f = 1.200\text{ °C}$) | Rentang pada $T_f \in [1.100, 1.250]\text{ °C}$ |
| :--- | :--- | :---: | :---: |
| Billet Yard | Konstan `30` | `30 °C` | `30 °C` |
| Reheating Furnace (Exit) | `suhuFurnace` | `1.200 °C` | `1.100 – 1.250 °C` |
| High-Pressure Descaler | `suhuFurnace - 60` | `1.140 °C` | `1.040 – 1.190 °C` |
| Roughing Mill (`R1–R3`) | `suhuFurnace - 150` | `1.050 °C` | `950 – 1.100 °C` |
| Finishing Mill (`F1–F4`) | `suhuFurnace - 280` | `920 °C` | `820 – 970 °C` |
| Cooling Bed (Exit) | Konstan `180` | `180 °C` | `180 °C` |
| Bundling / Warehouse | Konstan `45` | `45 °C` | `45 °C` |

### 3.2 Sub-Profil Suhu & Waktu Tinggal — `[BASELINE - PERLU VERIFIKASI USER]`

| Sub-Zona / Titik | Suhu Target | Waktu Tinggal / Durasi | Status |
| :--- | :---: | :---: | :--- |
| Furnace — Preheating Zone | `30 → 750 °C` | `~35 menit` | `[BASELINE - PERLU VERIFIKASI USER]` |
| Furnace — Heating Zone | `750 → 1.150 °C` | `~35 menit` | `[BASELINE - PERLU VERIFIKASI USER]` |
| Furnace — Soaking Zone | `1.150 → 1.200 °C` | `~20 menit` (Total `~90 menit`) | `[BASELINE - PERLU VERIFIKASI USER]` |
| Keluar Water Quench Box (Self-Tempering TMT) | `~620 °C` (sinkron visual `MovingBillets.jsx`) | `~1,5 – 2,5 detik` | `[BASELINE - PERLU VERIFIKASI USER]` |
| Waktu Tinggal di Cooling Bed (`620 → 180 °C`) | `620 → 180 °C` | `~25 – 35 menit` | `[BASELINE - PERLU VERIFIKASI USER]` |

---

## 4. Jadwal Reduksi Penampang & Beban Listrik per Stand (`R1–R3`, `F1–F4`)

Kode `src/` saat ini mendefinisikan penampang awal `150 × 150 mm`, penampang akhir `Ø 16,0 mm`, serta daya total terpasang `RM-202 = 1.500 kW` (`3 × 500 kW`) dan `FM-203 = 2.100 kW` (`4 × 525 kW`), dengan konsumsi spesifik `90 kWh/ton` (`3,60 MW` pada `40 ton/jam`). Rincian **per stand individual** berikut adalah usulan teknis awal:

> **Seluruh angka distribusi per stand di bawah berstatus `[BASELINE - PERLU VERIFIKASI USER]`** (catatan: secara industri nyata, reduksi `150×150 mm` ke `Ø16 mm` dengan reduksi luas 99,1% umumnya membutuhkan 14–18 pass; pada model 7 stand HRM-STEEL ini setiap stand merepresentasikan *stage/kelompok pass* ekuivalen agar konsisten dengan 7 stand 3D).

| Stand | Tipe | Penampang Keluar (Ekuivalen) | Luas Penampang $A_i$ ($\text{mm}^2$) | Reduksi Luas per Stage (%) | Kecepatan Keluar $v_i$ pada $v_{F4}=12\text{ m/s}$ | Suhu Keluar Estimasi ($T_f=1200\text{ °C}$) | Beban Listrik Operasi (MW @ 40 t/j) | Status |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| *Masuk* | Billet | `150 × 150 mm` | `22.500` | — | `0,11 m/s` | `1.140 °C` | — | Dari `src/` (kecepatan `[BASELINE]`) |
| **R1** | Roughing 1 | `112 × 112 mm` | `12.544` | `44,2 %` | `0,19 m/s` | `1.110 °C` | `0,58 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| **R2** | Roughing 2 | `82 × 82 mm` | `6.724` | `46,4 %` | `0,36 m/s` | `1.080 °C` | `0,52 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| **R3** | Roughing 3 | `58 × 58 mm` | `3.364` | `50,0 %` | `0,72 m/s` | `1.050 °C` | `0,46 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| *CS* | Crop Shear | Potong ujung (`2,2%`) | `3.364` | `0 %` | `0,72 m/s` | `1.035 °C` | `0,09 MW` *(intermiten)* | `[BASELINE - PERLU VERIFIKASI USER]` |
| **F1** | Finishing 1 | `Ø 42,0 mm` | `1.385` | `58,8 %` | `1,74 m/s` | `1.005 °C` | `0,54 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| **F2** | Finishing 2 | `Ø 30,0 mm` | `707` | `49,0 %` | `3,41 m/s` | `975 °C` | `0,52 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| **F3** | Finishing 3 | `Ø 22,0 mm` | `380` | `46,2 %` | `6,35 m/s` | `945 °C` | `0,50 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| **F4** | Finishing 4 | `Ø 16,0 mm` | `201` | `47,1 %` | `12,00 m/s` | `920 °C` | `0,48 MW` | `[BASELINE - PERLU VERIFIKASI USER]` |
| **Total** | **7 Stand** | **150×150 → Ø16** | **Reduksi 99,1%** | — | **Kontinuitas $A \cdot v$** | **ΔT = −220 °C** | **`3,60 MW`** *(sinkron `src/`)* | Agregat dari `src/` |

---

## 5. Rumus Neraca Massa & Neraca Panas

### 5.1 Rumus Aktif di `src/data/plantCalculations.js`

1. **Neraca Massa Baja ($\text{kg/jam}$):**
   $$\dot{m}_{in} = \text{Kapasitas (ton/jam)} \times 1000$$
   $$\dot{m}_{scale} = 0{,}018 \cdot \dot{m}_{in}, \qquad \dot{m}_{crop} = 0{,}022 \cdot \dot{m}_{in}, \qquad \dot{m}_{out} = 0{,}96 \cdot \dot{m}_{in}$$
2. **Panas Diserap Baja di Furnace ($\text{kW}$):**
   $$Q_{steel} = \left(\frac{\dot{m}_{in}}{3600}\right) \cdot c_p \cdot (T_{furnace} - T_{amb})$$
3. **Input Energi Bahan Bakar & Laju Gas Alam:**
   $$Q_{fuel} = \frac{Q_{steel}}{\eta_{furnace}} \text{ (kW)}, \qquad Q_{fuel,GJ} = Q_{fuel} \times 0{,}0036 \text{ (GJ/jam)}, \qquad \dot{V}_{gas} = \frac{Q_{fuel} \times 3{,}6}{\text{LHV}} \text{ (Nm}^3\text{/jam)}$$
4. **Distribusi Pelepasan Panas ($\text{MW}$):**
   - Flue Gas Cerobong: $Q_{flue} = 0{,}30 \cdot Q_{fuel}$
   - Dinding Furnace: $Q_{wall} = 0{,}10 \cdot Q_{fuel}$
   - Descaler & Rolling Mill: $Q_{roll} = 0{,}30 \cdot Q_{steel}$
   - Cooling Bed & Quench: porsi total area `0,70 · Q_steel` (`5,64 MW` pada desain default), dengan kalor bersih dilepas ke air & udara $Q_{cool} = 0{,}70 \cdot Q_{steel} - Q_{prod}$ (`5,54 MW`), di mana $Q_{prod} = (\dot{m}_{out}/3600) \cdot c_p \cdot (45 - T_{amb})$ (`0,10 MW`)
5. **Beban Listrik Total ($\text{MW}$):**
   $$P_{elec} = \frac{90 \cdot \text{Kapasitas (t/j)} + 650 + 450}{1000}$$

### 5.2 Persamaan Perpindahan Panas Lanjutan (Untuk Validasi Laporan) — `[BASELINE - PERLU VERIFIKASI USER]`

| Mekanisme | Persamaan | Parameter Baseline | Status |
| :--- | :--- | :--- | :--- |
| Radiasi Termal (Furnace & Cooling Bed) | $q_{rad} = \varepsilon \cdot \sigma \cdot A \cdot (T_s^4 - T_\infty^4)$ | Emisivitas baja teroksidasi $\varepsilon = 0{,}80$; $\sigma = 5{,}67 \times 10^{-8}\text{ W/m}^2\text{K}^4$ | `[BASELINE - PERLU VERIFIKASI USER]` |
| Konveksi Paksa (Descaler / Quench) | $q_{conv} = h \cdot A \cdot (T_s - T_w)$ | $h_{descaler} \approx 8.000\text{–}15.000\text{ W/m}^2\text{K}$; $T_w = 32\text{ °C}$ | `[BASELINE - PERLU VERIFIKASI USER]` |
| Konveksi Alami Udara (Cooling Bed) | $q_{air} = h_{air} \cdot A \cdot (T_s - T_{amb})$ | $h_{air} \approx 12\text{–}20\text{ W/m}^2\text{K}$; $T_{amb} = 30\text{ °C}$ | `[BASELINE - PERLU VERIFIKASI USER]` |
| Energi Deformasi Plastis (Rolling) | $\Delta T_{def} = \frac{\eta_{def} \cdot \bar{\sigma} \cdot \bar{\varepsilon}}{\rho \cdot c_p}$ | Fraksi kerja menjadi panas $\eta_{def} = 0{,}90$; $\bar{\sigma} \approx 80\text{–}140\text{ MPa}$ | `[BASELINE - PERLU VERIFIKASI USER]` |
