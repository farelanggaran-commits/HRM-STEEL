import {
  Box,
  CheckCircle2,
  Code2,
  Cpu,
  ExternalLink,
  Factory,
  Globe,
  GraduationCap,
  Sparkles,
  Target,
  User,
} from 'lucide-react';

/* =========================================================================
 * IDENTITAS PEMBUAT PROYEK (Publik — bebas data pribadi sensitif)
 * ========================================================================= */
const IDENTITAS_PEMBUAT = {
  namaLengkap: 'Farel Anggara',
  programStudi: 'S1 Teknik Mesin',
  universitas: 'Universitas Muhammadiyah Yogyakarta',
  afiliasiRingkas: 'Farel Anggara — S1 Teknik Mesin, Universitas Muhammadiyah Yogyakarta',
  mataKuliah: 'MKWU Dasar-Dasar AI',
  semester: 'Tugas Individu Digital Twin',
  githubProfileUrl: 'https://github.com/farelanggaran-commits',
  githubRepoUrl: 'https://github.com/farelanggaran-commits/HRM-STEEL',
  liveDemoUrl: 'https://tugas-ai-mkwu.vercel.app',
};

const TUJUAN_MANFAAT = [
  {
    judul: 'Visualisasi Sistem Manufaktur Terpadu',
    isi: 'Membantu mahasiswa Teknik Mesin memahami tata letak linier pabrik Hot Rolling Mill (6 zona proses dari Billet Yard hingga Gudang) melalui model 3D prosedural interaktif tanpa perlu berkunjung langsung ke lokasi industri.',
  },
  {
    judul: 'Simulasi Parametrik Real-Time',
    isi: 'Menghubungkan teori Termodinamika, Perpindahan Panas, dan Proses Manufaktur secara langsung: perubahan kapasitas produksi, suhu furnace, dan kecepatan rolling langsung memperbarui neraca massa, energi, dan animasi 3D.',
  },
  {
    judul: 'Dokumentasi Rekayasa Standar Industri',
    isi: 'Menyajikan Process Flow Diagram (PFD) 2D interaktif, tabel neraca massa & energi tertutup, serta katalog spesifikasi 13 peralatan utama yang mudah dipresentasikan di kelas.',
  },
  {
    judul: 'Penerapan AI dalam Rekayasa Modern',
    isi: 'Menunjukkan bagaimana kolaborasi mahasiswa teknik bersama perangkat bantu AI mempercepat perancangan aplikasi rekayasa berbasis web (Digital Twin) yang akurat, modular, dan siap dikembangkan lebih lanjut.',
  },
];

const TECH_STACK = [
  {
    nama: 'React 19 + Vite',
    peran: 'Kerangka UI reaktif & bundler super cepat dengan arsitektur komponen modular.',
  },
  {
    nama: 'Three.js · @react-three/fiber · drei',
    peran: 'Visualisasi 3D pabrik 100% geometri prosedural, animasi real-time, dan kamera lerp.',
  },
  {
    nama: 'Tailwind CSS v4',
    peran: 'Sistem styling Industrial Dark Mode Studio & Floating HUD dengan angka tabular-nums.',
  },
  {
    nama: 'Recharts + SVG Blueprint',
    peran: 'Grafik profil suhu & panas dilepas real-time serta diagram PFD 2D interaktif.',
  },
  {
    nama: 'Lucide Icons',
    peran: 'Ikonografi vektor minimalis yang konsisten di seluruh navigasi dan kartu KPI.',
  },
  {
    nama: 'plantCalculations.js',
    peran: 'Satu sumber kebenaran (single source of truth) untuk seluruh rumus teknik mesin.',
  },
];

export default function TentangProyekPage() {
  return (
    <div className="flex flex-col gap-5">
      {/* Banner Proyek + Kartu Identitas Mahasiswa */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="card flex flex-col justify-between p-6 lg:col-span-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F97316]/40 bg-[#F97316]/15 px-3 py-1 text-xs font-semibold text-[#FDBA74]">
              <Sparkles size={13} className="text-[#F97316]" /> {IDENTITAS_PEMBUAT.mataKuliah} · {IDENTITAS_PEMBUAT.semester}
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#F8FAFC]">
              Digital Twin: Pabrik Hot Rolling Mill Baja &ldquo;HRM-STEEL&rdquo; (300.000 Ton/Tahun)
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
              Aplikasi web interaktif yang memodelkan keseluruhan lini produksi pengerolan panas baja karbon (
              <span className="font-semibold text-[#F8FAFC]">AISI 1045</span>) mulai dari Billet Yard, Reheating
              Furnace, High-Pressure Descaler, 7-Stand Continuous Rolling Mill (R1–R3 &amp; F1–F4), Walking-Beam
              Cooling Bed, hingga Bundling &amp; Pengiriman. Seluruh model 3D, diagram PFD, grafik, dan neraca massa–energi
              dihitung secara real-time dari satu modul perhitungan fisika terpusat.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-4">
            <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">Kapasitas Desain</div>
              <div className="num mt-0.5 text-sm font-bold text-[#F8FAFC]">300.000 t/th</div>
            </div>
            <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">Zona Proses 3D</div>
              <div className="num mt-0.5 text-sm font-bold text-[#38BDF8]">6 Zona · 7 Stand</div>
            </div>
            <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">Aliran PFD &amp; Neraca</div>
              <div className="num mt-0.5 text-sm font-bold text-[#F97316]">S-01 s.d. S-10</div>
            </div>
            <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 px-3 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">Katalog Peralatan</div>
              <div className="num mt-0.5 text-sm font-bold text-[#F8FAFC]">13 Unit Utama</div>
            </div>
          </div>
        </section>

        {/* Kartu Kredit & Identitas Pembuat */}
        <aside className="card flex flex-col justify-between overflow-hidden lg:col-span-4">
          <div className="border-b border-white/[0.08] bg-[#0B0F19]/80 px-5 py-4 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F97316]">
              <GraduationCap size={15} /> Kredit Pembuat Proyek
            </div>
            <div className="mt-1 text-base font-bold text-[#F8FAFC]">{IDENTITAS_PEMBUAT.namaLengkap}</div>
            <div className="mt-0.5 text-xs text-[#38BDF8]">
              {IDENTITAS_PEMBUAT.afiliasiRingkas}
            </div>
          </div>

          <dl className="flex flex-1 flex-col justify-center gap-3 p-5 text-sm">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-[#94A3B8]">
                <User size={14} /> Pembuat
              </dt>
              <dd className="text-right font-semibold text-[#F8FAFC]">{IDENTITAS_PEMBUAT.namaLengkap}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-[#94A3B8]">
                <Factory size={14} /> Afiliasi
              </dt>
              <dd className="text-right text-xs font-semibold text-[#E2E8F0]">
                {IDENTITAS_PEMBUAT.programStudi}, {IDENTITAS_PEMBUAT.universitas}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-[#94A3B8]">
                <Cpu size={14} /> Mata Kuliah
              </dt>
              <dd className="text-right font-semibold text-[#F97316]">{IDENTITAS_PEMBUAT.mataKuliah}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-[#94A3B8]">
                <Globe size={14} /> Profil GitHub
              </dt>
              <dd className="min-w-0 truncate text-right">
                <a
                  href={IDENTITAS_PEMBUAT.githubProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] transition-colors hover:text-[#7DD3FC] hover:underline"
                >
                  <span>@farelanggaran-commits</span>
                  <ExternalLink size={12} className="shrink-0" />
                </a>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-[#94A3B8]">
                <Code2 size={14} /> Repositori
              </dt>
              <dd className="min-w-0 truncate text-right">
                <a
                  href={IDENTITAS_PEMBUAT.githubRepoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#FDBA74] transition-colors hover:text-[#F97316] hover:underline"
                >
                  <span>HRM-STEEL</span>
                  <ExternalLink size={12} className="shrink-0" />
                </a>
              </dd>
            </div>
          </dl>

          <div className="border-t border-white/[0.08] bg-[#0B0F19]/60 px-5 py-2.5 text-[11px] text-[#94A3B8]">
            Digital Twin HRM-STEEL · Lisensi MIT · 2026
          </div>
        </aside>
      </div>

      {/* Tujuan & Manfaat */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
            <Target size={17} strokeWidth={1.9} />
          </div>
          <div>
            <div className="eyebrow">Latar Belakang Akademik</div>
            <h2 className="text-[15px] font-semibold text-[#F8FAFC]">Tujuan &amp; Manfaat bagi Mahasiswa Teknik Mesin</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TUJUAN_MANFAAT.map((item) => (
            <div key={item.judul} className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/60 p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#F97316]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">{item.judul}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{item.isi}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Arsitektur Teknologi */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
            <Box size={17} strokeWidth={1.9} />
          </div>
          <div>
            <div className="eyebrow">Arsitektur Aplikasi Web</div>
            <h2 className="text-[15px] font-semibold text-[#F8FAFC]">Teknologi &amp; Struktur Modular</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TECH_STACK.map((t) => (
            <div key={t.nama} className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/60 p-4">
              <div className="text-sm font-semibold text-[#F8FAFC]">{t.nama}</div>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{t.peran}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
