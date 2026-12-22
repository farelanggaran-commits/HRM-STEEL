import { FileText, Printer } from 'lucide-react';
import {
  ENGINEERING_REFERENCES,
  EQUIPMENT_SPECS,
  PLANT_DESIGN_BASIS,
  STUDENT_IDENTITY,
  ZONE_SPECS,
} from '../data/engineeringSpecs';
import { fmt } from '../utils/format';

export default function LaporanAkhirPage({ params, metrics }) {
  const { massa, energi, listrik } = metrics;

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-4">
      {/* Toolbar Dokumen (Disembunyikan saat Print) */}
      <div className="no-print cad-panel flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-2 text-[12px] text-[#94A3B8]">
          <FileText size={14} className="shrink-0 text-[#F97316]" />
          <span>Lembar Laporan Teknis Otomatis — Sinkron Real-Time dengan Parameter Simulasi Aktif</span>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="flex items-center gap-1.5 rounded-[4px] border border-[#F97316] bg-[#F97316] px-3 py-1.5 text-[11.5px] font-medium text-white transition-colors hover:bg-[#EA580C]"
        >
          <Printer size={13} />
          <span>Cetak / Simpan PDF</span>
        </button>
      </div>

      {/* Dokumen Laporan Teknis (Dark Mode di layar, putih bersih saat dicetak) */}
      <article className="cad-panel flex flex-col gap-5 p-6 sm:p-8 print:border-[#D1D5DB] print:bg-white print:text-[#111827]">
        {/* Kop Laporan */}
        <header className="border-b-2 border-white/[0.15] pb-4 print:border-[#111827]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="num text-[10.5px] font-semibold uppercase tracking-widest text-[#F97316] print:text-[#D94E1F]">
                LAPORAN AKHIR REKAYASA · {STUDENT_IDENTITY.mataKuliah}
              </div>
              <h1 className="mt-1 text-[20px] font-bold tracking-tight text-[#F8FAFC] print:text-[#111827]">
                {STUDENT_IDENTITY.judulProyek}
              </h1>
              <p className="mt-1 text-[12px] text-[#94A3B8] print:text-[#4B5563]">
                Analisis Tata Letak 3D, Neraca Massa–Energi, dan Performa Lini Pengerolan Panas Baja Karbon{' '}
                <span className="num font-semibold text-[#F8FAFC] print:text-[#111827]">{PLANT_DESIGN_BASIS.materialBaja}</span>
              </p>
            </div>

            <div className="rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/65 px-3 py-2 text-[11px] print:border-[#D1D5DB] print:bg-[#F4F5F7]">
              <div className="font-semibold text-[#F8FAFC] print:text-[#111827]">{STUDENT_IDENTITY.namaLengkap}</div>
              <div className="num text-[#94A3B8] print:text-[#4B5563]">
                {STUDENT_IDENTITY.nim ? `NIM: ${STUDENT_IDENTITY.nim} · ` : ''}Kelas {STUDENT_IDENTITY.kelas}
              </div>
              <div className="text-[#94A3B8] print:text-[#4B5563]">{STUDENT_IDENTITY.programStudi}</div>
            </div>
          </div>
        </header>

        {/* 1. Ringkasan Eksekutif & Performa Lini */}
        <section>
          <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-[#F8FAFC] print:text-[#111827]">
            1. Ringkasan Performa Lini pada Kondisi Operasi Aktif
          </h2>
          <p className="mb-3 text-[12px] leading-relaxed text-[#CBD5E1] print:text-[#4B5563]">
            Pada titik operasi simulasi saat ini—umpan billet <span className="num font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(params.kapasitasTonJam, 0)} ton/jam</span>,
            temperatur keluar Reheating Furnace <span className="num font-semibold text-[#F97316] print:text-[#D94E1F]">{fmt(params.suhuFurnace)} °C</span>, dan kecepatan keluar Finishing Mill F4{' '}
            <span className="num font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(params.kecepatanRolling, 1)} m/s</span>—lini HRM-STEEL menghasilkan produk baja canai panas{' '}
            <span className="num font-semibold text-[#F8FAFC] print:text-[#111827]">Ø 16,0 mm</span> sebesar{' '}
            <span className="num font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(massa.produkTonJam, 2)} ton/jam</span> ({fmt(massa.produksiTahunan)} ton/tahun pada 7.500 jam operasi, atau{' '}
            <span className="num font-semibold text-[#F97316] print:text-[#D94E1F]">{fmt(massa.persenKapasitasDesain, 1)}%</span> terhadap kapasitas desain 300.000 ton/tahun).
          </p>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2.5 print:border-[#D1D5DB] print:bg-[#F4F5F7]">
              <div className="text-[10px] uppercase text-[#94A3B8] print:text-[#4B5563]">Produk Jadi (Yield 96%)</div>
              <div className="num mt-0.5 text-[15px] font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(massa.produkTonJam, 2)} t/jam</div>
              <div className="num text-[10.5px] text-[#94A3B8] print:text-[#4B5563]">{fmt(massa.produksiTahunan)} t/th</div>
            </div>
            <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2.5 print:border-[#D1D5DB] print:bg-[#F4F5F7]">
              <div className="text-[10px] uppercase text-[#94A3B8] print:text-[#4B5563]">Input Termal (Q_fuel)</div>
              <div className="num mt-0.5 text-[15px] font-semibold text-[#F97316] print:text-[#D94E1F]">{fmt(energi.qFuelMw, 2)} MW</div>
              <div className="num text-[10.5px] text-[#94A3B8] print:text-[#4B5563]">{fmt(energi.gasNm3Jam)} Nm³/jam</div>
            </div>
            <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2.5 print:border-[#D1D5DB] print:bg-[#F4F5F7]">
              <div className="text-[10px] uppercase text-[#94A3B8] print:text-[#4B5563]">Total Beban Listrik</div>
              <div className="num mt-0.5 text-[15px] font-semibold text-[#38BDF8] print:text-[#111827]">{fmt(listrik.pElecMw, 2)} MW</div>
              <div className="num text-[10.5px] text-[#94A3B8] print:text-[#4B5563]">{fmt(energi.intensitasListrikKwhPerTon, 1)} kWh/ton</div>
            </div>
            <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2.5 print:border-[#D1D5DB] print:bg-[#F4F5F7]">
              <div className="text-[10px] uppercase text-[#94A3B8] print:text-[#4B5563]">Intensitas Termal</div>
              <div className="num mt-0.5 text-[15px] font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(energi.intensitasTermalGjPerTon, 2)} GJ/t</div>
              <div className="num text-[10.5px] text-[#94A3B8] print:text-[#4B5563]">Efisiensi Tungku 60%</div>
            </div>
          </div>
        </section>

        {/* 2. Ringkasan Konfigurasi Zona Proses */}
        <section>
          <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-[#F8FAFC] print:text-[#111827]">
            2. Konfigurasi Zona Proses & Peralatan Utama ({EQUIPMENT_SPECS.length} Unit)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-white/[0.08] text-left text-[11.5px] print:border-[#D1D5DB]">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#0B0F19]/75 text-[10px] font-semibold uppercase text-[#94A3B8] print:border-[#D1D5DB] print:bg-[#ECEFF3] print:text-[#4B5563]">
                  <th className="px-3 py-1.5">Zona</th>
                  <th className="px-3 py-1.5">Tag Alat</th>
                  <th className="px-3 py-1.5">Suhu Operasi</th>
                  <th className="px-3 py-1.5">Kapasitas & Beban</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] print:divide-[#ECEFF3]">
                {ZONE_SPECS.map((z) => (
                  <tr key={z.id}>
                    <td className="px-3 py-1.5 font-medium text-[#F8FAFC] print:text-[#111827]">
                      <span className="num mr-1.5 font-semibold text-[#F97316] print:text-[#D94E1F]">{z.kode}</span>
                      {z.nama}
                    </td>
                    <td className="num px-3 py-1.5 text-[#38BDF8] print:text-[#4B5563]">{z.unitTags.join(', ')}</td>
                    <td className="num px-3 py-1.5 text-[#F8FAFC] print:text-[#111827]">{z.suhuOperasiLabel}</td>
                    <td className="num px-3 py-1.5 text-[#94A3B8] print:text-[#4B5563]">{z.bebanEnergiRingkas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Rekapitulasi Neraca Massa & Energi */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="min-w-0">
            <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-[#F8FAFC] print:text-[#111827]">
              3A. Rekapitulasi Neraca Massa Baja
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-white/[0.08] text-[11.5px] print:border-[#D1D5DB]">
                <tbody className="divide-y divide-white/[0.06] print:divide-[#ECEFF3]">
                  <tr>
                    <td className="px-3 py-1.5 text-[#94A3B8] print:text-[#4B5563]">Umpan Billet Masuk (100,0%)</td>
                    <td className="num whitespace-nowrap px-3 py-1.5 text-right font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(massa.mIn)} kg/jam</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 text-[#94A3B8] print:text-[#4B5563]">Mill Scale Loss di Descaler (1,8%)</td>
                    <td className="num whitespace-nowrap px-3 py-1.5 text-right text-red-400 print:text-[#DC2626]">−{fmt(massa.millScale)} kg/jam</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 text-[#94A3B8] print:text-[#4B5563]">Crop End Scrap di Shear (2,2%)</td>
                    <td className="num whitespace-nowrap px-3 py-1.5 text-right text-red-400 print:text-[#DC2626]">−{fmt(massa.cropEnd)} kg/jam</td>
                  </tr>
                  <tr className="bg-[#F97316]/12 print:bg-[#FDF2EE]">
                    <td className="px-3 py-1.5 font-semibold text-[#F8FAFC] print:text-[#111827]">Produk Baja Jadi (Yield 96,0%)</td>
                    <td className="num whitespace-nowrap px-3 py-1.5 text-right font-bold text-[#F97316] print:text-[#D94E1F]">{fmt(massa.mOut)} kg/jam</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-[#F8FAFC] print:text-[#111827]">
              3B. Rekapitulasi Distribusi Kalor
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-white/[0.08] text-[11.5px] print:border-[#D1D5DB]">
                <tbody className="divide-y divide-white/[0.06] print:divide-[#ECEFF3]">
                  {metrics.panasDilepas.map((p) => (
                    <tr key={p.area}>
                      <td className="px-3 py-1.5 text-[#94A3B8] print:text-[#4B5563]">
                        {p.area} <span className="num text-[10px]">({p.persenBasis})</span>
                      </td>
                      <td className="num whitespace-nowrap px-3 py-1.5 text-right font-semibold text-[#F8FAFC] print:text-[#111827]">{fmt(p.mw, 2)} MW</td>
                    </tr>
                  ))}
                  <tr className="bg-[#0B0F19]/70 print:bg-[#F4F5F7]">
                    <td className="px-3 py-1.5 font-semibold text-[#F8FAFC] print:text-[#111827]">Total Input Energi (Termal + Listrik)</td>
                    <td className="num whitespace-nowrap px-3 py-1.5 text-right font-bold text-[#38BDF8] print:text-[#111827]">{fmt(energi.totalInputMw, 2)} MW</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4. Referensi */}
        <section className="border-t border-white/[0.08] pt-3 print:border-[#D1D5DB]">
          <h2 className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-[#F8FAFC] print:text-[#111827]">
            4. Daftar Pustaka Utama
          </h2>
          <ul className="space-y-1 text-[11px] text-[#94A3B8] print:text-[#4B5563]">
            {ENGINEERING_REFERENCES.map((r) => (
              <li key={r.kode}>
                <span className="num font-semibold text-[#F8FAFC] print:text-[#111827]">[{r.kode}]</span> {r.penulis} <em>{r.judul}</em>. {r.penerbit}.
              </li>
            ))}
          </ul>
        </section>
      </article>
    </div>
  );
}
