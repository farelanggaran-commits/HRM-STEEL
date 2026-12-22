import { useMemo, useState } from 'react';
import {
  Cog,
  Cpu,
  Gauge,
  Info,
  Layers,
  LayoutGrid,
  Ruler,
  Search,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import { EQUIPMENT_AREAS, EQUIPMENT_SPECS } from '../data/engineeringSpecs';
import { fmt } from '../utils/format';

const STATUS_STYLE = {
  OPERASI: 'border-[#F97316]/40 bg-[#F97316]/15 text-[#FDBA74]',
  INTERMITEN: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  UTILITAS: 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#7DD3FC]',
};

const AREA_THEME = {
  'Area Furnace & Charging': {
    badge: 'bg-[#F97316]/15 text-[#FDBA74] border-[#F97316]/35',
    dot: 'bg-[#F97316]',
  },
  'Area Rolling Mill': {
    badge: 'bg-[#1E293B] text-[#E2E8F0] border-white/[0.12]',
    dot: 'bg-[#E2E8F0]',
  },
  'Area Cooling & Finishing': {
    badge: 'bg-[#FF5A1F]/15 text-[#FDBA74] border-[#FF5A1F]/35',
    dot: 'bg-[#FF5A1F]',
  },
  'Area Utilitas': {
    badge: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35',
    dot: 'bg-[#38BDF8]',
  },
};

export default function EquipmentPage() {
  const [query, setQuery] = useState('');
  const [activeArea, setActiveArea] = useState('Semua');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' (asli dikelompokkan per area) | 'table'

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EQUIPMENT_SPECS.filter((eq) => {
      const matchArea = activeArea === 'Semua' || eq.area === activeArea;
      if (!matchArea) return false;
      if (!q) return true;
      return (
        eq.kode.toLowerCase().includes(q) ||
        eq.nama.toLowerCase().includes(q) ||
        eq.area.toLowerCase().includes(q) ||
        eq.zona.toLowerCase().includes(q) ||
        eq.fungsi.toLowerCase().includes(q) ||
        eq.kapasitas.toLowerCase().includes(q) ||
        eq.material.toLowerCase().includes(q) ||
        eq.spesifikasi.toLowerCase().includes(q)
      );
    });
  }, [query, activeArea]);

  const groupedByArea = useMemo(
    () =>
      (activeArea === 'Semua' ? EQUIPMENT_AREAS : [activeArea])
        .map((area) => ({
          area,
          items: filtered.filter((eq) => eq.area === area),
        }))
        .filter((g) => g.items.length > 0),
    [filtered, activeArea],
  );

  const totalListrikKw = useMemo(
    () => EQUIPMENT_SPECS.reduce((sum, eq) => sum + eq.dayaListrikKw, 0),
    [],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Header & Filter Bar */}
      <section className="cad-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
              <Cog size={18} strokeWidth={1.8} />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold text-[#F8FAFC]">
                Daftar Spesifikasi Peralatan — Pabrik HRM-STEEL
              </h1>
              <p className="text-xs text-[#94A3B8]">
                Katalog teknis{' '}
                <span className="num font-semibold text-[#F8FAFC]">{EQUIPMENT_SPECS.length} unit utama</span> di 4 area pabrik
                (total daya listrik terpasang ±
                <span className="num font-semibold text-[#38BDF8]">{fmt(totalListrikKw / 1000, 2)} MW</span> +{' '}
                <span className="num font-semibold text-[#F97316]">13,43 MW</span> termal).
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            {/* Search Box */}
            <div className="relative flex-1 sm:w-72 sm:flex-none">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode (RF-102), nama, fungsi, material..."
                className="w-full rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/75 py-1.5 pl-8 pr-7 text-xs text-[#F8FAFC] outline-none transition-colors placeholder:text-[#64748B] focus:border-[#F97316]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F8FAFC]"
                  aria-label="Hapus pencarian"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Toggle Tampilan Kartu vs Tabel */}
            <div
              className="inline-flex h-8 overflow-hidden rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/75"
              role="group"
              aria-label="Mode tampilan katalog"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1 px-2.5 text-[11px] font-medium transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-[#F97316] text-white'
                    : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                }`}
              >
                <LayoutGrid size={12} />
                <span>Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1 border-l border-white/[0.08] px-2.5 text-[11px] font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#F97316] text-white'
                    : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                }`}
              >
                <Table2 size={12} />
                <span>Tabel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter Area + Counter */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {['Semua', ...EQUIPMENT_AREAS].map((area) => {
              const active = activeArea === area;
              const count =
                area === 'Semua'
                  ? EQUIPMENT_SPECS.length
                  : EQUIPMENT_SPECS.filter((e) => e.area === area).length;
              return (
                <button
                  key={area}
                  type="button"
                  onClick={() => setActiveArea(area)}
                  className={`num flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#F97316]/70 bg-[#F97316]/15 text-[#FDBA74]'
                      : 'border-white/[0.08] bg-[#0B0F19]/60 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span>{area}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                      active ? 'bg-[#F97316] text-white' : 'bg-[#1E293B] text-[#94A3B8]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="num text-xs text-[#94A3B8]">
            Menampilkan <b className="text-[#F8FAFC]">{filtered.length}</b> dari {EQUIPMENT_SPECS.length} unit
          </span>
        </div>
      </section>

      {/* Hasil Kosong + Tombol Reset Filter */}
      {filtered.length === 0 ? (
        <section className="cad-panel p-10 text-center">
          <p className="text-sm font-semibold text-[#F8FAFC]">
            Tidak ada peralatan yang cocok dengan pencarian &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveArea('Semua');
            }}
            className="mt-3 rounded-[4px] border border-white/[0.1] bg-[#1E293B] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:bg-[#334155]"
          >
            Reset Filter
          </button>
        </section>
      ) : viewMode === 'cards' ? (
        /* ==================== MODE KARTU PER AREA ==================== */
        <div className="flex flex-col gap-5">
          {groupedByArea.map(({ area, items }) => {
            const theme = AREA_THEME[area] ?? AREA_THEME['Area Utilitas'];
            return (
              <section key={area} className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${theme.dot}`} />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#F8FAFC]">
                      {area}
                    </h2>
                  </div>
                  <span className="num text-xs text-[#94A3B8]">{items.length} peralatan</span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((eq) => (
                    <article
                      key={eq.kode}
                      className="cad-panel flex flex-col justify-between p-5 transition-colors hover:border-white/[0.18]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num rounded-[4px] bg-[#1E293B] px-2.5 py-1 text-xs font-bold tracking-wide text-[#F8FAFC]">
                              {eq.kode}
                            </span>
                            <span className={`rounded-[4px] border px-2 py-0.5 text-[10.5px] font-semibold ${theme.badge}`}>
                              {eq.zona}
                            </span>
                          </div>
                          <span
                            className={`num shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                              STATUS_STYLE[eq.statusOperasi]
                            }`}
                          >
                            {eq.statusOperasi}
                          </span>
                        </div>
                        <h3 className="mt-3 text-[15px] font-semibold text-[#F8FAFC]">{eq.nama}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">{eq.fungsi}</p>
                      </div>

                      <dl className="mt-4 flex flex-col gap-2 border-t border-white/[0.08] pt-3.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="flex shrink-0 items-center gap-1.5 text-[#94A3B8]">
                            <Gauge size={13} /> Kapasitas
                          </dt>
                          <dd className="num text-right font-semibold text-[#F8FAFC]">{eq.kapasitas}</dd>
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <dt className="flex shrink-0 items-center gap-1.5 text-[#94A3B8]">
                            <Zap size={13} className="text-[#F97316]" /> Daya Terpasang
                          </dt>
                          <dd className="num text-right font-semibold text-[#F97316]">{eq.dayaLabel}</dd>
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <dt className="flex shrink-0 items-center gap-1.5 text-[#94A3B8]">
                            <Ruler size={13} /> Dimensi Estimasi
                          </dt>
                          <dd className="num text-right font-medium text-[#CBD5E1]">{eq.dimensi}</dd>
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <dt className="flex shrink-0 items-center gap-1.5 text-[#94A3B8]">
                            <Layers size={13} /> Material
                          </dt>
                          <dd className="text-right font-medium text-[#CBD5E1]">{eq.material}</dd>
                        </div>
                        <div className="mt-1 rounded-[4px] border border-white/[0.07] bg-[#0B0F19]/65 px-2.5 py-2 text-[11px] leading-relaxed text-[#94A3B8]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#E2E8F0]">
                            <Info size={11} className="text-[#38BDF8]" /> Catatan Teknis:
                          </span>{' '}
                          {eq.spesifikasi}
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* ==================== MODE TABEL RINGKAS CAD ==================== */
        <section className="cad-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#0B0F19]/65 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  <th className="px-3.5 py-2.5">Tag</th>
                  <th className="px-3.5 py-2.5">Nama Peralatan, Fungsi &amp; Catatan Teknis</th>
                  <th className="px-3.5 py-2.5">Zona</th>
                  <th className="px-3.5 py-2.5">Kapasitas Desain</th>
                  <th className="px-3.5 py-2.5 text-right">Daya</th>
                  <th className="px-3.5 py-2.5">Dimensi &amp; Material</th>
                  <th className="px-3.5 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((eq) => (
                  <tr key={eq.kode} className="align-top hover:bg-white/[0.03]">
                    <td className="px-3.5 py-2.5">
                      <span className="num inline-block rounded-[4px] bg-[#1E293B] px-1.5 py-0.5 text-[11px] font-semibold text-[#F8FAFC]">
                        {eq.kode}
                      </span>
                    </td>
                    <td className="max-w-[330px] px-3.5 py-2.5">
                      <div className="font-semibold text-[#F8FAFC]">{eq.nama}</div>
                      <div className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">{eq.fungsi}</div>
                      <div className="mt-1 text-[10.5px] text-[#94A3B8]">
                        <b className="text-[#CBD5E1]">Catatan Teknis:</b> {eq.spesifikasi}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-[11px] text-[#38BDF8]">{eq.zona}</td>
                    <td className="num px-3.5 py-2.5 text-[11.5px] text-[#F8FAFC]">{eq.kapasitas}</td>
                    <td className="num whitespace-nowrap px-3.5 py-2.5 text-right font-semibold text-[#F97316]">
                      {eq.dayaLabel}
                    </td>
                    <td className="max-w-[260px] px-3.5 py-2.5 text-[11px] text-[#94A3B8]">
                      <div className="num text-[#E2E8F0]">{eq.dimensi}</div>
                      <div className="mt-0.5 text-[10.5px] text-[#94A3B8]">{eq.material}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <span
                        className={`num inline-block rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                          STATUS_STYLE[eq.statusOperasi]
                        }`}
                      >
                        {eq.statusOperasi}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Catatan Kaki Katalog */}
      <div className="flex items-center gap-2 px-1 text-[11px] text-[#94A3B8]">
        <Cpu size={13} className="shrink-0 text-[#38BDF8]" />
        <span>
          Daya terpasang katalog mencakup kapasitas puncak desain peralatan (45–60 ton/jam); beban operasi aktual pada tab 3D Plant &amp; Neraca dihitung dinamis berdasarkan slider kapasitas.
        </span>
      </div>
    </div>
  );
}
