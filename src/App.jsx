import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import {
  Box,
  Cog,
  Database,
  FileText,
  GitBranch,
  Info,
  Network,
  Scale,
} from 'lucide-react';
import Header from './components/layout/Header';
import Plant3DPage from './pages/Plant3DPage';

// Lazy-load 7 tab non-utama agar render awalan & bundle awal localhost jauh lebih ringan
// (tetap ter-inline mulus pada build:offline berkat inlineDynamicImports: true)
const AlurProsesPage = lazy(() => import('./pages/AlurProsesPage'));
const PfdPage = lazy(() => import('./pages/PfdPage'));
const NeracaPage = lazy(() => import('./pages/NeracaPage'));
const EquipmentPage = lazy(() => import('./pages/EquipmentPage'));
const DataAsumsiPage = lazy(() => import('./pages/DataAsumsiPage'));
const LaporanAkhirPage = lazy(() => import('./pages/LaporanAkhirPage'));
const TentangProyekPage = lazy(() => import('./pages/TentangProyekPage'));
import {
  DEFAULT_PARAMS,
  calculateEngineeringMetrics,
  clampParam,
} from './data/engineeringSpecs';
import { calculatePlant } from './data/plantCalculations';
import {
  useFallbackSimulationTicker,
  useSimulationControls,
} from './simulation/simulationStore';

const TABS = [
  { id: 'plant3d', label: '3D Plant', icon: Box },
  { id: 'alur', label: 'Alur Proses', icon: GitBranch },
  { id: 'pfd', label: 'PFD', icon: Network },
  { id: 'neraca', label: 'Neraca', icon: Scale },
  { id: 'equipment', label: 'Equipment', icon: Cog },
  { id: 'data', label: 'Data & Asumsi', icon: Database },
  { id: 'laporan', label: 'Laporan Akhir', icon: FileText },
  { id: 'tentang', label: 'Tentang Proyek', icon: Info },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('plant3d');
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [activeStation, setActiveStation] = useState(0);
  const [cameraResetToken, setCameraResetToken] = useState(0);

  const {
    isPlaying,
    speedMultiplier,
    togglePlaying,
    setSpeedMultiplier,
    resetSimulation,
  } = useSimulationControls();

  // Fallback RAF ticker saat user berada di tab non-3D (PFD / Neraca / dll.)
  useFallbackSimulationTicker(params.kecepatanRolling);

  const metrics = useMemo(() => calculateEngineeringMetrics(params), [params]);
  const legacyResults = useMemo(() => calculatePlant(params), [params]);

  const handleParamChange = useCallback((key, value) => {
    setParams((p) => ({ ...p, [key]: clampParam(key, value) }));
  }, []);

  const handleParamReset = useCallback(() => {
    setParams(DEFAULT_PARAMS);
  }, []);

  const handleResetAll = useCallback(() => {
    setParams(DEFAULT_PARAMS);
    resetSimulation({ keepPlaying: true });
    setCameraResetToken((n) => n + 1);
  }, [resetSimulation]);

  const handleOpenStationDetail = useCallback((stationIdx) => {
    setActiveStation(Math.max(0, Math.min(5, stationIdx)));
    setActiveTab('alur');
  }, []);

  const isFullViewport = activeTab === 'plant3d' || activeTab === 'alur';

  let page;
  switch (activeTab) {
    case 'alur':
      page = (
        <AlurProsesPage
          params={params}
          results={legacyResults}
          activeStation={activeStation}
          onStationChange={setActiveStation}
          onParamChange={handleParamChange}
          onParamReset={handleParamReset}
        />
      );
      break;
    case 'pfd':
      page = (
        <PfdPage
          params={params}
          metrics={metrics}
          isRunning={isPlaying}
          speedMultiplier={speedMultiplier}
        />
      );
      break;
    case 'neraca':
      page = <NeracaPage params={params} metrics={metrics} />;
      break;
    case 'equipment':
      page = <EquipmentPage />;
      break;
    case 'data':
      page = <DataAsumsiPage />;
      break;
    case 'laporan':
      page = <LaporanAkhirPage params={params} metrics={metrics} />;
      break;
    case 'tentang':
      page = <TentangProyekPage />;
      break;
    default:
      page = (
        <Plant3DPage
          params={params}
          metrics={metrics}
          isRunning={isPlaying}
          speedMultiplier={speedMultiplier}
          onSpeedChange={setSpeedMultiplier}
          onToggleRun={togglePlaying}
          onResetAll={handleResetAll}
          cameraResetToken={cameraResetToken}
          onParamChange={handleParamChange}
          onNavigateTab={setActiveTab}
          onOpenStationDetail={handleOpenStationDetail}
        />
      );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-[#F1F5F9]">
      <Header
        tabs={TABS}
        active={activeTab}
        onChange={setActiveTab}
        isRunning={isPlaying}
        speedMultiplier={speedMultiplier}
        onToggleRun={togglePlaying}
      />
      {isFullViewport ? (
        <main className="w-full">
          <Suspense
            fallback={
              <div className="flex h-[60vh] items-center justify-center text-xs font-medium text-[#94A3B8]">
                Memuat tampilan…
              </div>
            }
          >
            {page}
          </Suspense>
        </main>
      ) : (
        <main className="mobile-safe-bottom mx-auto max-w-[1440px] px-4 py-4 lg:px-6">
          <Suspense
            fallback={
              <div className="cad-panel flex h-40 items-center justify-center text-xs font-medium text-[#94A3B8]">
                Memuat halaman…
              </div>
            }
          >
            {page}
          </Suspense>
        </main>
      )}
    </div>
  );
}
