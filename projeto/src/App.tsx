import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import {
  HUDStateSnapshot,
  WorldLocation,
} from './game/types';
import { DEFAULT_PROFILE, VERSION_MARK } from './game/worldData';
import { MISSOES_HISTORIA, PROTAGONISTA } from './game/historia';
import { GameHUD } from './components/GameHUD';
import { JobsPanel } from './components/JobsPanel';
import { SearchModal } from './components/SearchModal';
import { ShopAndCustomizeModal } from './components/ShopAndCustomizeModal';
import { PhoneModal } from './components/PhoneModal';
import { OnlinePanel } from './components/OnlinePanel';
import {
  GameOverModal,
  PauseModal,
  TitleScreen,
} from './components/TitleAndStatusScreens';

const INITIAL_HUD: HUDStateSnapshot = {
  screen: 'title',
  hp: 100,
  maxHp: 100,
  armor: 25,
  stamina: 100,
  cash: DEFAULT_PROFILE.cash,
  bankBalance: DEFAULT_PROFILE.bankBalance,
  ammo: DEFAULT_PROFILE.ammo,
  wantedStars: 0,
  medkits: 1,
  waterBottles: 1,
  gasCanisters: 0,
  currentVehicleName: null,
  currentVehicleKind: null,
  speedKmh: 0,
  altitudeM: 0,
  nearbyLocation: null,
  nearbyVehicle: null,
  nearbyNpc: null,
  activeMission: MISSOES_HISTORIA[0],
  activeMissionStepIndex: 0,
  gpsTarget: null,
  gpsDistance: null,
  voiceSubtitle: null,
  toastMessage: null,
  playerX: 0,
  playerZ: 8,
  playerYaw: Math.PI,
  minimapBlips: [],
  totalRobberies: 0,
  totalEarned: 0,
  totalSpent: 0,
  completedMissionCount: 0,
  robCooldowns: {},
  gameOverReason: '',
  muted: false,
  interior: null,
  cutscene: null,
  playerActionState: 'idle',
  job: null,
  jobProgress: {},
  activeJobId: null,
  versionMark: VERSION_MARK,
  regionName: 'Lagoa do Mato',
  protagonistName: PROTAGONISTA.nome,
  bairroName: PROTAGONISTA.bairro,
  storyChoice: null,
  sirenOn: false,
  isEmergencyVehicle: false,
  isCrouching: false,
  isAiming: false,
  isSprinting: false,
  radio: null,
  clock: '09:30',
  weather: 'sol',
  weaponName: 'Pistola',
  weaponId: 'pistola',
  weaponMag: 12,
  respect: 0,
  fuel: null,
  vehicleHealth: null,
  swimming: false,
  breath: 100,
  houseAction: null,
  ownedHouses: [],
  qualityMode: 'normal',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HUDStateSnapshot>(INITIAL_HUD);
  const [searchOpen, setSearchOpen] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [mobileHudForced, setMobileHudForced] = useState(false);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const sync = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);
  const coarsePointer =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches ||
      new URLSearchParams(window.location.search).get('girar') === '1');
  const girado = coarsePointer && viewport.h > viewport.w;
  useEffect(() => {
    document.body.dataset.girado = girado ? '1' : '0';
  }, [girado]);
  const startLandscape = async () => {
    if (coarsePointer) {
      try {
        await document.documentElement.requestFullscreen();
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        await orient.lock?.('landscape');
      } catch {
        // sem permissão: o jogo gira sozinho (wrapper girado)
      }
    }
    engineRef.current?.startGame();
  };
  const [shopModal, setShopModal] = useState<{
    open: boolean;
    location: WorldLocation | null;
  }>({ open: false, location: null });

  const openSearchRef = useRef(() => {});
  openSearchRef.current = () => {
    setSearchOpen(true);
    engineRef.current?.setModalPaused(true);
  };

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(
      mount,
      (snapshot) => setHud(snapshot),
      (loc) => {
        setShopModal({ open: true, location: loc });
        engine.setModalPaused(true);
      },
      () => {
        setJobsOpen((prev) => {
          engine.setModalPaused(!prev);
          return !prev;
        });
      }
    );
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    } else {
      document.body.dataset.state = 'title';
    }

    const onKeyM = (e: KeyboardEvent) => {
      if (
        e.code === 'KeyM' &&
        document.body.dataset.state === 'playing' &&
        !(e.target instanceof HTMLInputElement)
      ) {
        openSearchRef.current();
      }
    };
    window.addEventListener('keydown', onKeyM);

    return () => {
      window.removeEventListener('keydown', onKeyM);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const closeJobs = () => {
    setJobsOpen(false);
    engineRef.current?.setModalPaused(false);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    engineRef.current?.setModalPaused(false);
  };

  const closeShop = () => {
    setShopModal({ open: false, location: null });
    engineRef.current?.setModalPaused(false);
  };

  const openCustomize = () => {
    setShopModal({ open: true, location: null });
    engineRef.current?.setModalPaused(true);
  };

  const currentProfile = engineRef.current?.getProfileSnapshot() ?? DEFAULT_PROFILE;


  return (
    <main
      className={`relative overflow-hidden bg-[#0b1016] ${girado ? 'paisagem-girado' : 'h-screen w-screen'}`}
      style={
        girado
          ? {
              width: viewport.h,
              height: viewport.w,
              transform: 'rotate(90deg) translateY(-100%)',
              transformOrigin: 'top left',
              position: 'absolute',
              top: 0,
              left: 0,
            }
          : undefined
      }
    >
      {/* Isolated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 h-full w-full"
      />

      {hud.screen === 'title' && (
        <TitleScreen
          onStart={() => void startLandscape()}
          onOpenCustomize={openCustomize}
          onOpenOnline={() => setOnlineOpen(true)}
        />
      )}

      {hud.screen === 'playing' && (
        <GameHUD
          hud={hud}
          mobileHudEnabled={mobileHudForced}
          onToggleMobileHud={() => setMobileHudForced((prev) => !prev)}
          onOpenSearch={() => {
            setSearchOpen(true);
            engineRef.current?.setModalPaused(true);
          }}
          onOpenJobs={() => {
            setJobsOpen(true);
            engineRef.current?.setModalPaused(true);
          }}
          onJobAction={() => engineRef.current?.triggerJobAction()}
          onOpenCustomize={openCustomize}
          onOpenInteriorCounter={() => engineRef.current?.openCurrentInteriorShop()}
          onSkipCutscene={() => engineRef.current?.skipCutscene()}
          onRob={() => engineRef.current?.triggerRobbery()}
          onToggleVehicle={() => engineRef.current?.toggleVehicle()}
          onInteractNpc={() => engineRef.current?.triggerInteract()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
          onVirtualMove={(x, z) => engineRef.current?.setVirtualMove(x, z)}
          onThrottle={(v) => engineRef.current?.setVirtualThrottle(v)}
          onToggleSprint={() => engineRef.current?.toggleSprint()}
          onToggleCrouch={() => engineRef.current?.toggleCrouch()}
          onToggleAim={() => engineRef.current?.toggleAim()}
          onFire={() => engineRef.current?.fireAction()}
          onJump={() => engineRef.current?.triggerJump()}
          onCycleRadio={(dir) => engineRef.current?.cycleRadio(dir)}
          onToggleSiren={() => engineRef.current?.toggleSiren()}
          onAscend={(v) => engineRef.current?.setVirtualAscend(v)}
          onHonk={() => engineRef.current?.honk()}
          onHouseAction={() => engineRef.current?.doHouseAction()}
          onCycleWeapon={() => engineRef.current?.cycleWeapon()}
          onSurrender={() => engineRef.current?.surrenderToPolice()}
          onPayBail={() => engineRef.current?.payPrisonBail()}
          onWakeDeath={() => engineRef.current?.wakeFromDeath()}
          onStoryChoice={(id) => engineRef.current?.chooseStory(id)}
        />
      )}

      {hud.screen === 'playing' && !phoneOpen && (
        <button type="button" aria-label="Abrir celular"
          onClick={() => { setPhoneOpen(true); engineRef.current?.setModalPaused(true); }}
          className="absolute left-3 top-24 z-30 rounded-full bg-amber-400 px-3.5 py-2.5 text-xl shadow-lg">
          📱
        </button>
      )}
      {phoneOpen && (
        <PhoneModal
          onClose={() => { setPhoneOpen(false); engineRef.current?.setModalPaused(false); }}
          capturePhoto={(front) => engineRef.current?.capturePhoto(front) ?? null}
          onCallEffect={(id) => engineRef.current?.phoneCallEffect(id)}
          onAcceptMission={(id) => engineRef.current?.selectMission(id)}
          getBank={() => engineRef.current?.getBankInfo() ?? { cash: 0, bankBalance: 0, transactions: [] }}
          onBankTransfer={(mode, amt) => engineRef.current?.bankTransfer(mode, amt) ?? { success: false, message: 'Banco indisponível.' }}
          onTransferNpc={(name, amt) => engineRef.current?.transferToNpc(name, amt) ?? { success: false, message: 'Banco indisponível.' }}
          clockLabel={hud.clock}
          respect={hud.respect}
          protagonistName={hud.protagonistName}
          weatherLabel={hud.weather === 'sol' ? '☀️ Sol' : hud.weather === 'chuva' ? '🌧️ Chuva' : '🌫️ Neblina'}
        />
      )}

      {onlineOpen && (
        <OnlinePanel
          engine={() => engineRef.current}
          onStartGame={() => { if (hud.screen === 'title') void startLandscape(); }}
          onClose={() => setOnlineOpen(false)}
        />
      )}

      {hud.screen === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resumeGame()}
          onCustomize={openCustomize}
          onTitle={() => engineRef.current?.returnToTitle()}
          qualityMode={hud.qualityMode}
          onQuality={(mode) => engineRef.current?.setQualityMode(mode)}
        />
      )}

      {hud.screen === 'gameover' && (
        <GameOverModal
          hud={hud}
          onRetry={() => engineRef.current?.restartAfterGameOver()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {jobsOpen && (
        <JobsPanel
          activeJobId={hud.activeJobId}
          jobProgress={hud.jobProgress}
          onStartJob={(id) => {
            engineRef.current?.startJob(id);
            closeJobs();
          }}
          onQuitJob={() => {
            engineRef.current?.quitJob();
            closeJobs();
          }}
          onClose={closeJobs}
        />
      )}

      {searchOpen && (
        <SearchModal
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          activeMission={hud.activeMission}
          completedMissionCount={hud.completedMissionCount}
          onSelectGps={(loc) => engineRef.current?.setGpsTarget(loc)}
          onSelectMission={(id) => engineRef.current?.selectMission(id)}
          ownedHouses={hud.ownedHouses}
          cash={hud.cash}
          onBuyHouse={(id) => engineRef.current?.buyHouseById(id)}
          onStartDynamicMission={() => engineRef.current?.startDynamicMission()}
          onClose={closeSearch}
        />
      )}

      {shopModal.open && (
        <ShopAndCustomizeModal
          initialLocation={shopModal.location}
          profile={currentProfile}
          onBuyItem={(item) =>
            engineRef.current?.buyShopItem(item) ?? {
              success: false,
              message: 'Jogo indisponível.',
            }
          }
          onBankTransfer={(mode, amt) =>
            engineRef.current?.bankTransfer(mode, amt) ?? {
              success: false,
              message: 'Banco indisponível.',
            }
          }
          onChangeSkinTone={(tone) => {
            const cur = engineRef.current?.getProfileSnapshot();
            if (!cur || !engineRef.current) return;
            engineRef.current.rebuildPlayerAppearance({
              ...cur.customization,
              skinTone: tone,
            });
          }}
          onRobLocation={() => engineRef.current?.triggerRobbery()}
          onClose={closeShop}
        />
      )}
    </main>
  );
}
