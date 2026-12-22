import { useEffect, useState } from 'react';
import { Factory, Menu, X } from 'lucide-react';

/**
 * Top Header Bar Dark Floating HUD glassmorphism setinggi 52px (h-[52px]):
 * - Desktop (>= 768px / md:): Judul HRM-STEEL (kiri) · 8 Tab Navigasi 1 baris utuh (tengah) ·
 *   Pil Status Simulasi Real-time (kanan).
 * - Mobile (< 768px): Judul ringkas (kiri) · Pil status ringkas Live/Jeda + tombol Hamburger
 *   yang membuka drawer gelap 8 tab navigasi rapi tanpa teks terpotong.
 */
export default function Header({
  tabs,
  active,
  onChange,
  isRunning,
  speedMultiplier = 1,
  onToggleRun,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Tutup drawer mobile saat Escape ditekan atau viewport melebar ke desktop (>= 768px)
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  const activeTabObj = tabs.find((t) => t.id === active) ?? tabs[0];

  const handleSelectMobileTab = (id) => {
    onChange(id);
    setMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 h-[52px] select-none border-b border-white/[0.08] bg-[#0B0F19]/85 text-[#F1F5F9] backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-2 px-3 md:gap-3 md:px-4">
        {/* Kiri: Identitas Proyek */}
        <div className="flex min-w-0 shrink-0 items-center gap-2 md:gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
            <Factory size={14} strokeWidth={1.8} />
          </div>
          <div className="min-w-0 leading-none">
            <div className="flex items-center gap-1.5">
              <span className="whitespace-nowrap text-[14px] font-bold tracking-tight text-[#F8FAFC]">
                HRM<span className="text-[#F97316]">-</span>STEEL
              </span>
              <span className="hidden rounded-[4px] border border-white/[0.08] bg-[#111827]/80 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wider text-[#38BDF8] xl:inline">
                DIGITAL TWIN
              </span>
            </div>
            <div className="mt-0.5 hidden text-[10px] text-[#94A3B8] md:block">
              Hot Rolling Mill · 300.000 t/th
            </div>
          </div>
        </div>

        {/* Tengah (Desktop >= 768px): 8 Tab Navigasi Lengkap dalam 1 Baris Lega */}
        <nav
          className="no-scrollbar hidden h-full min-w-0 items-center justify-center gap-1 overflow-x-auto md:flex"
          aria-label="Navigasi Utama"
        >
          {tabs.map(({ id, label, icon: Icon }) => {
            const isActive = id === active;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(id)}
                className={`relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[12px] font-medium transition-colors xl:px-3 ${
                  isActive
                    ? 'font-semibold text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon
                  size={13.5}
                  strokeWidth={1.8}
                  className={isActive ? 'text-[#F97316]' : 'text-[#64748B]'}
                />
                <span>{label}</span>
                <span
                  className={`absolute inset-x-1.5 bottom-0 h-[2px] transition-opacity ${
                    isActive
                      ? 'bg-[#F97316] opacity-100 shadow-[0_0_8px_rgba(249,115,22,0.75)]'
                      : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Kanan: Pil Status Real-time (ringkas di mobile) + Tombol Hamburger khusus mobile (< 768px) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRun}
            title={isRunning ? 'Simulasi berjalan — klik untuk jeda' : 'Simulasi dijeda — klik untuk jalankan'}
            className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border border-white/[0.1] bg-[#111827]/80 px-2 text-[10.5px] font-medium text-[#F1F5F9] transition-colors hover:border-[#F97316]/50 hover:bg-[#1E293B] md:px-2.5 md:text-[11px]"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isRunning
                  ? 'bg-[#F97316] shadow-[0_0_8px_rgba(249,115,22,0.85)]'
                  : 'bg-[#64748B]'
              }`}
            />
            <span className="whitespace-nowrap md:hidden">
              {isRunning ? 'Live' : 'Jeda'}
            </span>
            <span className="hidden whitespace-nowrap md:inline">
              {isRunning ? 'Real-time' : 'Dijeda'}
            </span>
            {speedMultiplier !== 1 && (
              <span className="num rounded-[3px] bg-[#F97316] px-1 py-0.5 text-[9.5px] font-semibold text-white">
                {speedMultiplier}x
              </span>
            )}
          </button>

          {/* Tombol Hamburger Menu 8 Tab (khusus mobile < 768px) */}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            className={`flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border px-2 text-[11px] font-semibold transition-colors md:hidden ${
              menuOpen
                ? 'border-[#F97316] bg-[#F97316] text-white'
                : 'border-white/[0.1] bg-[#111827]/80 text-[#F1F5F9] hover:bg-[#1E293B]'
            }`}
          >
            {menuOpen ? <X size={14} strokeWidth={2} /> : <Menu size={14} strokeWidth={2} />}
            <span className="max-w-[92px] truncate">{activeTabObj?.label ?? 'Menu'}</span>
          </button>
        </div>
      </div>

      {/* Drawer / Dropdown 8 Tab Navigasi Mobile (< 768px) */}
      {menuOpen && (
        <>
          <div
            className="fixed inset-x-0 bottom-0 top-[52px] z-30 bg-black/60 backdrop-blur-[2px] md:hidden"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            id="mobile-nav-drawer"
            aria-label="Navigasi Mobile"
            className="fixed inset-x-0 top-[52px] z-40 border-b border-white/[0.1] bg-[#0B0F19]/95 p-3 shadow-2xl backdrop-blur-md md:hidden"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Menu Navigasi · 8 Halaman
              </span>
              <span className="num text-[10px] text-[#38BDF8]">HRM-STEEL 300k t/th</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {tabs.map(({ id, label, icon: Icon }) => {
                const isActive = id === active;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectMobileTab(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-[40px] items-center gap-2 rounded-[4px] border px-2.5 py-2 text-left text-[12px] transition-colors ${
                      isActive
                        ? 'border-[#F97316]/70 bg-[#F97316]/15 font-semibold text-[#FDBA74]'
                        : 'border-white/[0.08] bg-[#111827]/85 font-medium text-[#E2E8F0] hover:bg-[#1E293B]'
                    }`}
                  >
                    <Icon
                      size={14}
                      strokeWidth={1.9}
                      className={isActive ? 'shrink-0 text-[#F97316]' : 'shrink-0 text-[#94A3B8]'}
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </>
      )}
    </header>
  );
}
