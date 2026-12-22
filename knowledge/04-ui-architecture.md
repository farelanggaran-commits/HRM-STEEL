# 04 — UI Architecture & Page Structure (HRM-STEEL)

Dokumen ini menetapkan arsitektur antarmuka **Dark Floating HUD** dan struktur 8 halaman **HRM-STEEL** mengikuti standar software Digital Twin industri modern untuk desktop (`>= 768px`) maupun mobile (`< 768px`).

---

## 1. Navigasi Tab Atas (Top Bar)

Header tetap (*sticky top*, tinggi `52px`, latar *glassmorphism* gelap `rgba(11, 15, 25, 0.84)` + `backdrop-blur-md`, garis bawah `1px solid rgba(255, 255, 255, 0.08)`) berisi 3 area horizontal:
- **Kiri:** Identitas ringkas `HRM-STEEL` (tipografi tegas `#F8FAFC`, tanda hubung oranye `#F97316`, sub-label `Hot Rolling Mill · 300 ktpa`).
- **Tengah (Desktop `>= 768px`):** **8 Tab Navigasi Utama** dengan indikator garis bawah `2px` warna `#F97316` pada tab aktif.
- **Kanan:** Status simulasi (titik status oranye `#F97316` + tombol reset parameter global) dan tombol **Hamburger Menu** pada mobile (`< 768px`) yang membuka drawer navigasi gelap tanpa menumpuk di header.

### Struktur 8 Tab Navigasi Aktif (`src/App.jsx`)

| No | Tab Aktif | Peran Utama | Komponen |
| :-: | :--- | :--- | :--- |
| **1** | **`3D Plant`** | Viewport 3D full-bleed dominan + Dark Floating HUD (kontrol simulasi, telemetri, kamera Z1–Z5/Z6, inspector) + KPI & grafik | `Plant3DPage.jsx` |
| **2** | **`Alur Proses`** | Inspeksi detail close-up 6 stasiun (01–06) dengan studio 3D, kurva suhu stasiun, & spesifikasi proses | `AlurProsesPage.jsx` |
| **3** | **`PFD`** | Process Flow Diagram interaktif gelap (`S-01` s.d. `S-10`) dengan inspeksi aliran & unit live | `PfdPage.jsx` |
| **4** | **`Neraca`** | Neraca Massa & Neraca Energi real-time + grafik profil suhu, beban listrik, & diagram reduksi penampang | `NeracaPage.jsx` |
| **5** | **`Equipment`** | Katalog spesifikasi 13 peralatan utama (filter area, pencarian, daya & material) | `EquipmentPage.jsx` |
| **6** | **`Data & Asumsi`** | Basis desain, konstanta fisika, rentang operasi, persamaan, dan penandaan `[BASELINE]` | `DataAsumsiPage.jsx` |
| **7** | **`Laporan Akhir`** | Ringkasan eksekutif, metodologi, hasil simulasi, evaluasi, dan cetak PDF (`@media print` bersih) | `LaporanAkhirPage.jsx` |
| **8** | **`Tentang Proyek`** | Profil proyek individu MKWU Dasar-Dasar AI, stack teknologi, dan kartu identitas mahasiswa | `TentangProyekPage.jsx` |

---

## 2. Tata Letak Tab `3D Plant` (Full-Bleed Dark Floating HUD)

Di desktop (`>= 768px`), viewport 3D mengisi penuh layar di bawah header (`height: calc(100vh - 52px)`) secara **full-bleed** dengan seluruh kontrol melayang (*Floating HUD*) di atas canvas tanpa kotak putih polos yang memblokir layar.

```text
+---------------------------------------------------------------------------------+
| HRM-STEEL | [3D Plant] [Alur] [PFD] [Neraca] [Equip] [Data] [Laporan] [Tentang] |
+---------------------------------------------------------------------------------+
| [Floating Top Sim Bar: RUN/PAUSE | Play | Reset | 0.5x 1x 2x | Billet Zone Pill]|
|                                                                                 |
| +------------------------+                                 +------------------+ |
| | HUD Telemetri (Glass)  |                                 | Inspector Mesin  | |
| | [Collapse/Expand]      |                                 | (Muncul saat     | |
| | - Kapasitas : 40 t/j   |                                 |  mesin diklik)   | |
| | - T Furnace : 1.200 °C |       FULL-BLEED 3D STUDIO      | - Tag & Nama     | |
| | - v Rolling : 12,0 m/s |      (React Three Fiber)        | - Suhu In -> Out | |
| | - Q_fuel    : 13,43 MW |                                 | - Daya / Beban   | |
| | - P_elec    : 4,70 MW  |                                 | - Mode Cutaway   | |
| | [Slider Parameter]     |                                 | [Tutup]          | |
| +------------------------+                                 +------------------+ |
|                                                                                 |
|          +-------------------------------------------------------------+        |
|          | Kamera: [ALL] [Z1] [Z2] [Z3] [Z4] [Z5] [Z6]                 |        |
|          | View  : [Cutaway] [Termal] [Label] [Ukuran] [Tur] [Reset]   |        |
|          +-------------------------------------------------------------+        |
+---------------------------------------------------------------------------------+
```

### Aturan Komponen Overlay & Responsif Mobile (`< 768px`)
1. **HUD Telemetri Tipis (Kiri Atas, Collapsible):**
   - Latar glassmorphism gelap `bg-[#111827]/75 backdrop-blur-md`, border `rgba(255,255,255,0.08)`, angka `JetBrains Mono` + `tabular-nums`.
   - **Desktop (`>= 768px`):** Terbuka ramping di sisi kiri (`w-[252px]`), dapat di-collapse ke pill tipis.
   - **Mobile (`< 768px`):** Default **collapsed menjadi 1 baris kompak** (`40 t/j · 1.200°C · 12 m/s · 288 kt/th`) agar viewport 3D tetap lega dan dapat diperluas saat disentuh.
2. **Bar Kontrol Kamera & Mode CAD (Bawah Tengah):**
   - Satu baris melayang di bawah viewport dengan `backdrop-blur-md`.
   - **Mobile (`< 768px`):** Scroll horizontal mulus (`.no-scrollbar`) dengan *dark edge fade* (`from-[#111827]`) di tepi kanan-kiri serta padding aman `.mobile-safe-bottom`.
3. **Panel Inspeksi Komponen (Kanan, On-Demand):**
   - Muncul hanya saat mesin/zona dipilih, dapat ditutup (`X`). Di mobile tampil sebagai *bottom sheet* gelap yang tidak menumpuk dengan header.

---

## 3. Spesifikasi Visualisasi & Tab Analisis

- **Grafik Recharts (`Plant3DPage`, `NeracaPage`, `AlurProsesPage`):** Permukaan kartu gelap `#111827/75`, grid halus `rgba(255,255,255,0.07)` (`strokeDasharray="3 3"`), label sumbu `Inter 11px #94A3B8`, tooltip gelap `#0F172A` dengan border `rgba(255,255,255,0.12)`, aksen seri panas `#F97316` dan seri utilitas/listrik `#38BDF8`.
- **PFD SVG (`PfdPage`):** Latar blueprint gelap `#0D1322` dengan dot-grid halus `#1E293B`, node peralatan slate gelap `#111827`, aliran baja oranye panas `#F97316`, aliran air pendingin cyan `#38BDF8`, aliran gas alam amber `#F59E0B`.
- **Laporan Akhir (`LaporanAkhirPage`):** Mengikuti tema Dark Mode di layar, dan otomatis beralih ke skema kertas putih teks hitam bersih saat dicetak (`@media print`).
