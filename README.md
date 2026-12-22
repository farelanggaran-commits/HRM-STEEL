# HRM-STEEL — 3D Digital Twin Hot Rolling Mill

<!-- TODO Zenodo DOI Badge: Tempel badge DOI Zenodo di baris bawah ini setelah rilis v1.0.0 terbit di Zenodo -->
<!-- [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.XXXXXXX.svg)](https://doi.org/10.5281/zenodo.XXXXXXX) -->

Aplikasi web **3D Digital Twin** interaktif untuk pabrik **Hot Rolling Mill** baja karbon (**AISI 1045**, kapasitas desain **300.000 ton/tahun**; 288.000 ton/tahun pada basis umpan default 40 ton/jam, *yield* 96%, 7.500 jam operasi/tahun).

- **Pembuat:** Farel Anggara (S1 Teknik Mesin, Universitas Muhammadiyah Yogyakarta)
- **ORCID:** https://orcid.org/0009-0003-6352-7950
- **Live Demo:** https://mkwu.vercel.app
- **Profil GitHub:** https://github.com/farelanggaran-commits
- **Repositori:** https://github.com/farelanggaran-commits/HRM-STEEL

---

## Ringkasan Proyek

HRM-STEEL memodelkan lini produksi pengerolan panas baja secara utuh dalam ruang 3D prosedural berbasis web (tanpa file model `.glb`/`.gltf` eksternal maupun CDN) yang terhubung langsung dengan modul perhitungan fisika teknik mesin (`src/data/plantCalculations.js` dan `src/data/engineeringSpecs.ts`). Perubahan tiga parameter operasi utama (**Kapasitas Umpan** 20–60 ton/jam, **Suhu Furnace** 1.100–1.250 °C, dan **Kecepatan Rolling** 6–18 m/s) langsung memperbarui animasi 3D, warna pijar baja, grafik profil suhu, Process Flow Diagram (PFD), serta neraca massa dan energi secara real-time.

## Zona Proses Produksi (Z1–Z6)

| Zona | Unit Utama | Peran Proses | Rentang Suhu Baja |
| :--- | :--- | :--- | :---: |
| **Z1 — Billet Yard** | `CR-101` Gantry Crane (20 t), Charging Roller Table, Hydraulic Pusher | Penyimpanan dan pengumpanan billet AISI 1045 `150×150×6.000 mm` | `30 °C` |
| **Z2 — Reheating Furnace** | `RF-102` Walking-Beam Furnace, `RC-103` Metallic Recuperator & Stack | Pemanasan billet (efisiensi termal 60%, bahan bakar gas alam LHV 37,2 MJ/Nm³) | `30 → 1.200 °C` |
| **Z3 — High-Pressure Descaler** | `DS-201` HP Water Descaler (180 bar), `WP-401` Scale Pit & Pump | Pengelupasan kerak oksida primer (*mill scale* 1,8%) dengan jet air bertekanan tinggi | `1.200 → 1.140 °C` |
| **Z4 — Multi-Stand Rolling Mill** | `RM-202` Roughing (`R1–R3`), `CS-204` Rotary Crop Shear, `FM-203` Finishing (`F1–F4`) | Reduksi luas penampang 99,1% (`150×150 mm → Ø 16,0 mm`), *crop end scrap* 2,2% | `1.140 → 920 °C` |
| **Z5 — Cooling Bed** | Quench Box TMT, `CB-301` Walking-Beam Cooling Bed, `SH-302` Cold Shear, `CT-402` Cooling Tower (2 sel) | Pendinginan terkontrol TMT & udara alami serta pemotongan panjang komersial `12,0 m` | `920 → 180 °C` |
| **Z6 — Bundling & Warehouse** | `BD-303` Automatic Bundling & Strapping, `CR-304` Overhead Crane (15 t), Gudang HRM-STEEL | Pengikatan bundel (±2 ton/bundel, 4 ikatan) dan penyimpanan siap kirim | `180 → 45 °C` |

## Fitur Utama

- **`3D Plant` (Industrial Dark Mode Studio + Floating HUD):** Visualisasi pabrik 3D *full-bleed* dengan kontrol kamera preset (`ALL`, `Z1`–`Z6`), *inspector* mesin interaktif, grafik Recharts, dan panel telemetri live `tabular-nums`.
- **`Alur Proses` (Inspeksi CAD & Fly-Through):** Tampilan studio mesin terisolasi per stasiun (01–06) dengan kamera *fly-through* otomatis, tombol dimensi, aliran baja, dan *exploded view*.
- **Mode `Cutaway` & `Termal IR`:** Penampang irisan dinding `02 Furnace`, `03 Descaler`, `04 Rolling Mill`, dan gudang untuk inspeksi interior, serta simulasi kamera termografi inframerah (palet FLIR Ironbow).
- **`PFD` (Process Flow Diagram 2D):** Diagram aliran proses SVG interaktif (`S-01` s.d. `S-10`) dengan nilai laju massa dan suhu real-time.
- **`Neraca` (Neraca Massa & Energi):** Rekapitulasi tertutup massa baja, input termal gas alam, beban listrik motor, dan distribusi pelepasan kalor.
- **`Equipment` & `Data & Asumsi`:** Katalog spesifikasi 13 peralatan utama, konstanta fisika baja AISI 1045, serta basis persamaan teknik mesin.
- **Arsitektur 100% Offline-First:** Seluruh tekstur PBR (`map`, `roughnessMap`, `bumpMap`, `emissiveMap`) dibuat secara prosedural dengan `CanvasTexture` tanpa aset eksternal, mendukung ekspor HTML tunggal mandiri (`npm run build:offline`).
- **Responsif Desktop & Mobile (`< 768px`):** Header hamburger, panel telemetri 1 baris *collapsible*, bar kamera scroll horizontal, dan *safe-area padding*.

## Tech Stack

Sesuai `package.json`:

- **React** `19.1.1` & **React DOM** `19.1.1`
- **Vite** `7.1.7` (`@vitejs/plugin-react` `5.0.3`)
- **Three.js** `0.180.0`, **@react-three/fiber** `9.3.0`, **@react-three/drei** `10.7.6`
- **Tailwind CSS** `4.1.13` (`@tailwindcss/vite` `4.1.13`)
- **Recharts** `3.2.1`
- **Lucide React** (ikonografi vektor)

## Cara Menjalankan Lokal

Pastikan **Node.js** (disarankan v20+) sudah terpasang:

```bash
# 1. Pasang dependensi
npm install

# 2. Jalankan server pengembangan lokal
npm run dev

# 3. Build produksi standar (output ke dist/)
npm run build

# 4. Build HTML tunggal offline mandiri (output ke produk-ai/index.html)
npm run build:offline
```

## Cara Sitasi / Citation

<!-- TODO Zenodo DOI: Setelah rilis v1.0.0 terindeks Zenodo, ganti placeholder DOI di bawah ini dengan DOI asli -->
Metadata sitasi resmi tersedia pada berkas [`CITATION.cff`](CITATION.cff) (kompatibel dengan GitHub *Cite this repository*, Zenodo, dan ORCID):

```bibtex
@software{anggara_2026_hrm_steel,
  author       = {Anggara, Farel},
  title        = {{HRM-STEEL — 3D Hot Rolling Mill Digital Twin}},
  version      = {1.0.0},
  year         = {2026},
  month        = dec,
  publisher    = {Zenodo},
  % doi        = {10.5281/zenodo.XXXXXXX},
  url          = {https://mkwu.vercel.app},
  note         = {S1 Teknik Mesin, Universitas Muhammadiyah Yogyakarta. Source: https://github.com/farelanggaran-commits/HRM-STEEL}
}
```

## Lisensi

Proyek ini dirilis di bawah lisensi **MIT** — lihat berkas [`LICENSE`](LICENSE) untuk detail lengkap.
