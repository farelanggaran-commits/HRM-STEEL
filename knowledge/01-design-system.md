# 01 — Design System & Visual Standards (HRM-STEEL)

Dokumen ini menetapkan standar visual resmi untuk aplikasi Digital Twin **HRM-STEEL** agar tampil seperti perangkat lunak Digital Twin industri modern bergaya **Industrial Dark Mode Studio + Floating HUD**.

---

## 1. Tema Utama & Palet Warna

Aplikasi menggunakan tema **Industrial Dark Mode** dengan latar gelap terkontrol, panel *glassmorphism* semi-transparan (*Floating HUD*), garis batas presisi tipis, dan pasangan warna aksen termal–utilitas yang disiplin.

### 1.1 Warna Permukaan, Garis, & Teks

| Token | Nilai | Peran Visual | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B0F19` | Background utama halaman & studio 3D | Latar aplikasi, latar scene 3D dark industrial studio, kanvas halaman |
| `--bg-surface` | `#111827` | Permukaan panel & kartu solid/dasar | Basis panel data, dropdown, drawer mobile, latar tabel |
| `--bg-hud` | `rgba(17, 24, 39, 0.75)` (`#111827/75`) | Permukaan Floating HUD (*glassmorphism*) | Header melayang, kontrol simulasi, HUD telemetri, bar zona kamera, inspector (`backdrop-blur-md`) |
| `--bg-subtle` | `rgba(30, 41, 59, 0.65)` | Permukaan sekunder ringan | Header tabel, baris hover, tombol non-aktif, sub-kartu |
| `--border-thin` | `rgba(255, 255, 255, 0.08)` | Garis batas tipis (1px solid) | Pembatas panel HUD, sel tabel, divider, tombol sekunder |
| `--border-strong` | `rgba(255, 255, 255, 0.14)` | Garis batas hover / fokus netral | Border hover kartu, batas input/slider aktif |
| `--text-primary` | `#F1F5F9` (`#F8FAFC`) | Teks utama & nilai numerik | Judul, label aktif, angka telemetri utama |
| `--text-secondary` | `#94A3B8` | Teks sekunder & satuan | Label sumbu grafik, keterangan teknis, metadata unit |
| `--text-muted` | `#64748B` | Teks tersier / placeholder | Catatan kaki, tag kode sekunder, label grid |

### 1.2 Warna Aksen & Semantik

| Token | Nilai HEX | Peran | Aturan Pemakaian |
| :--- | :--- | :--- | :--- |
| `--accent-hot` | `#F97316` / `#FF5A1F` | **Oranye Panas Baja** (Aksen Utama) | Tab aktif, status operasi aktif, slider aktif, pendar billet panas, indikator kritis & titik fokus zona |
| `--accent-hot-soft` | `rgba(249, 115, 22, 0.14)` | Latar tipis aksen aktif | Highlight baris aktif, badge stasiun panas, tombol toggle aktif |
| `--accent-utility` | `#38BDF8` | **Cyan / Biru Dingin** (Aksen Utilitas) | Sistem air pendingin, Descaler, Cooling Bed, garis aliran air PFD, garis dimensi/utilitas |
| `--accent-utility-soft` | `rgba(56, 189, 248, 0.12)` | Latar tipis utilitas | Badge utilitas, highlight aliran air pendingin |
| `--semantic-warning` | `#F59E0B` | Peringatan (Warning) | Parameter mendekati batas atas/bawah, marka keselamatan lantai, item `[BASELINE]` |
| `--semantic-error` | `#EF4444` | Kesalahan / Batas Kritis (Error) | Overheat, cobble alert, rugi massa/loss (scale & scrap) |

> **Prinsip Disiplin Warna:** Seluruh antarmuka memakai skala slate gelap (`#0B0F19` / `#111827`) dengan dua aksen fungsional saja: **Oranye Panas (`#F97316` / `#FF5A1F`)** untuk proses termal & status aktif, serta **Cyan Dingin (`#38BDF8`)** untuk utilitas & pendinginan. Hindari gradasi pelangi atau warna dekoratif yang tidak memiliki makna rekayasa.

---

## 2. Tipografi & Penjajaran Angka

| Jenis | Font Family | Berat (Weight) | Fitur CSS Wajib | Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| **UI & Label** | `'Inter', system-ui, sans-serif` | `400`, `500`, `600`, `700` | `-webkit-font-smoothing: antialiased` | Navigasi, judul seksi, deskripsi proses, label tombol |
| **Data & Telemetri** | `'JetBrains Mono', ui-monospace, monospace` | `400`, `500`, `600`, `700` | `font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1;` | Seluruh angka suhu (`°C`), dimensi (`mm`), laju massa (`kg/jam`, `t/jam`), daya (`kW`, `MW`), koordinat (`X, Y, Z`), kode tag (`RF-102`, `S-01`) |

### Skala Ukuran Teks Standar

| Elemen | Ukuran | Line Height | Tracking |
| :--- | :--- | :--- | :--- |
| Judul Halaman / Laporan | `18px–20px` | `1.3` | `-0.015em` |
| Judul Panel / Seksi | `13px–14px` | `1.35` | `-0.01em` |
| Eyebrow / Header Tabel | `10px–11px` (uppercase) | `1.2` | `+0.06em` |
| Body / Sel Tabel | `12px–13px` | `1.45` | `0` |
| Nilai Telemetri HUD | `14px–16px` (`JetBrains Mono`) | `1.15` | `-0.02em` |
| Satuan & Sub-label | `11px` | `1.2` | `0` |

---

## 3. Geometri Komponen, Spasi, & Elevasi

- **Radius Sudut Maksimal:** `4px` untuk tombol, input, badge, dan tab; `6px–8px` untuk panel Floating HUD, kartu KPI, dan container grafik.
- **Permukaan Glassmorphism HUD:** Latar `rgba(17, 24, 39, 0.75)` (`bg-[#111827]/75`), `backdrop-filter: blur(12px)` (`backdrop-blur-md`), dan garis batas halus `1px solid rgba(255, 255, 255, 0.08)`.
- **Bayangan (Shadow):** Untuk panel melayang di atas canvas 3D (HUD, Toolbar, Inspector): `0 8px 24px rgba(0, 0, 0, 0.45)`.
- **Ikonografi:** Gunakan `lucide-react` dengan ketebalan garis konsisten `strokeWidth={1.75}` dan ukuran `14px–16px`.
- **Mode Cetak (`@media print`):** Khusus tab `Laporan Akhir`, override warna cetak tetap putih bersih (`#FFFFFF`) dengan teks gelap agar nyaman dicetak/diekspor PDF.

---

## 4. Aturan Ketat (WAJIB DIPATUHI)

Seluruh kontributor dan iterasi kode ke depan **WAJIB** mematuhi aturan berikut:

1. **DILARANG menggunakan emoji** di seluruh UI (judul, tab, tombol, badge, tooltip, tabel, label 3D, maupun pesan status). Gunakan ikon vektor tipis `lucide-react` atau kode teks teknik (`Z1`, `RF-102`, `OK`, `WARN`).
2. **WAJIB menjaga kontras teks di Dark Mode:** Tidak boleh ada teks gelap/hitam (`#0F172A`, `#111827`) di atas permukaan gelap (`#0B0F19`, `#111827`). Semua tab (`3D Plant`, `Alur Proses`, `PFD`, `Neraca`, `Equipment`, `Data & Asumsi`, `Laporan Akhir`, `Tentang Proyek`) wajib seragam menggunakan tema Dark Mode.
3. **DILARANG memakai kotak putih polos opak** yang memblokir layar di atas viewport 3D. Gunakan panel **Dark Floating HUD** semi-transparan (`#111827/75` + `backdrop-blur-md`) menempel di tepi (*edge-pinned*) agar minimal **75%–85% luas viewport 3D** terlihat bebas di desktop.
4. **WAJIB menjaga responsivitas mobile (`< 768px`):** Pertahankan header hamburger, panel telemetri collapsible 1 baris, bar kamera scroll horizontal dengan fade gelap, dan padding bawah *safe-area*.
5. **DILARANG membiarkan angka telemetri bergeser secara horizontal** saat nilai berubah real-time — setiap angka live wajib menggunakan `JetBrains Mono` + `tabular-nums`.
