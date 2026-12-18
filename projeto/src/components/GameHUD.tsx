import { useEffect, useState } from 'react';
import { press } from './press';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,

  MapPin,
  Pause,
  Radio,
  Search,
  Shirt,
  ShoppingBag,
  SkipForward,
  Smartphone,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CharacterActionState, HUDStateSnapshot, WorldLocation } from '../game/types';
import { Minimap } from './Minimap';
import { MobileControls } from './MobileControls';


/** Silhueta da arma equipada no HUD (combina com o modelo na mao). */
function WeaponIcon({ id }: { id: string }) {
  const paths: Record<string, string> = {
    pistola: 'M3 9h13l1 3h-6l1.5 6h-4L7 12H3z',
    revolver: 'M2 8h12a4 4 0 1 1-2 6l1.5 5h-4L8 13H2z',
    faca: 'M3 15L14 4l4-1-1 4L6 18l-2-1zM3 15l3 3-2 2-3-3z',
    espingarda: 'M1 10h15l7 2-1 3-6-1-2 3h-3l1-3H6l-1 4H2l1-4H1z',
    smg: 'M2 9h13l6 1v3h-6l-1 6h-3l1-6H8l-1 5H4l1-5H2z',
    rifle: 'M1 10h14l8 1v3h-7l-2 4h-3l1-4H7l-1 4H3l1-4H1zM9 7h6v3H9z',
    sniper: 'M1 11h16l6 1v2h-6l-2 4h-3l1-4H6l-1 4H2l1-4H1zM8 6h7v3H8z',
  };
  return (
    <svg viewBox="0 0 24 24" className="inline h-3.5 w-6 align-[-2px]" fill="currentColor" aria-hidden="true">
      <path d={paths[id] ?? paths.pistola} />
    </svg>
  );
}

interface GameHUDProps {
  hud: HUDStateSnapshot;
  mobileHudEnabled: boolean;
  onToggleMobileHud: () => void;
  onOpenSearch: () => void;
  onOpenJobs: () => void;
  onJobAction: () => void;
  onOpenCustomize: () => void;
  onOpenInteriorCounter: () => void;
  onSkipCutscene: () => void;
  onRob: () => void;
  onToggleVehicle: () => void;
  onInteractNpc: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onVirtualMove: (x: number, z: number) => void;
  onThrottle: (v: number) => void;
  onToggleSprint: () => void;
  onToggleCrouch: () => void;
  onToggleAim: () => void;
  onFire: () => void;
  onJump: () => void;
  onCycleRadio: (dir: 1 | -1) => void;
  onToggleSiren: () => void;
  onAscend: (v: number) => void;
  onHonk: () => void;
  onHouseAction: () => void;
  onCycleWeapon: () => void;
  onSurrender: () => void;
  onPayBail: () => void;
  onWakeDeath: () => void;
  onStoryChoice: (choiceId: string) => void;
}

const ACTION_LABELS: Record<CharacterActionState, string> = {
  idle: 'Parado',
  andar: 'Andando',
  correr: 'Correndo',
  agachar: 'Agachado',
  mirar: 'Mirando',
  atirar: 'Atirando',
  roubar: 'Roubando',
  sair_veiculo: 'Saindo',
  pular: 'Pulando',
  salvar_pessoa: 'Salvando pessoa',
  apagar_fogo: 'Apagando fogo',
  carregar_maca: 'Com a maca',
  martelar: 'Na obra',
  mexer_motor: 'Consertando',
  entregar_caixa: 'Entregando',
  varrer: 'Varrendo',
  ensinar: 'Ensinando',
  trabalhar: 'Trabalhando',
  abordar: 'Abordando',
  caido: 'Caído',
  levantando: 'Levantando',
  nadar: 'Nadando',
  sentado: 'Sentado',
  celular: 'No celular',
  maos_cabeca: 'Mãos na cabeça',
  algemado: 'Algemado',
  morto: 'Morto',
  mancando: 'Mancando',
  sentado_preso: 'Na cela',
  pedalar: 'Pedalando',
};

export function GameHUD({
  hud,
  mobileHudEnabled,
  onToggleMobileHud,
  onOpenSearch,
  onOpenJobs,
  onJobAction,
  onOpenCustomize,
  onOpenInteriorCounter,
  onSkipCutscene,
  onRob,
  onToggleVehicle,
  onInteractNpc,
  onToggleMute,
  onPause,
  onVirtualMove,
  onThrottle,
  onToggleSprint,
  onToggleCrouch,
  onToggleAim,
  onFire,
  onJump,
  onCycleRadio,
  onToggleSiren,
  onAscend,
  onHonk,
  onHouseAction,
  onCycleWeapon,
  onSurrender,
  onPayBail,
  onWakeDeath,
  onStoryChoice,
}: GameHUDProps) {
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px), (pointer: coarse)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const showMobileControls = mobileHudEnabled || isMobileViewport;
  const activeStep = hud.activeMission?.steps[hud.activeMissionStepIndex];

  if (hud.cutscene?.active) {
    return (
      <div
        data-testid="cutscene-overlay"
        className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between"
      >
        <div className="flex items-center justify-between bg-black/95 px-6 py-4">
          <div>
            <span className="font-hud text-[11px] font-bold tracking-widest text-amber-400">
              CENA CINEMATOGRÁFICA · BRASIL
            </span>
            <h2 className="font-display-gta text-2xl tracking-wide text-white">
              {hud.cutscene.title}
            </h2>
          </div>
          <button
            type="button"
            {...press(onSkipCutscene)}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-stone-600 bg-stone-900 px-3.5 py-2 text-xs font-bold text-stone-100 hover:bg-stone-800"
          >
            <SkipForward className="h-3.5 w-3.5 text-amber-400" />
            Pular Cutscene [Espaço]
          </button>
        </div>

        <div className="bg-black/95 px-6 py-5">
          <div className="mx-auto max-w-3xl">
            <p className="font-hud text-xs font-bold uppercase tracking-wider text-amber-400">
              {hud.cutscene.speaker}
            </p>
            <p className="mt-1 text-base font-medium text-white sm:text-lg">
              "{hud.cutscene.dialogue}"
            </p>
            <div className="mt-3 h-1 w-full overflow-hidden rounded bg-stone-800">
              <div
                className="h-full bg-amber-400 transition-all duration-100"
                style={{ width: `${Math.round(hud.cutscene.progress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleMobileInteract = () => {
    if (hud.interior) {
      onOpenInteriorCounter();
    } else if (hud.nearbyNpc) {
      onInteractNpc();
    }
  };

  const canInteract = Boolean(hud.interior || hud.nearbyNpc);
  const interactLabel = hud.interior ? 'Balcão' : hud.nearbyNpc ? 'Falar' : undefined;

  return (
    <div data-vehicle={hud.currentVehicleName ? '1' : undefined} className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-1.5">
      {/* Center Aim Reticle when Aiming on Foot */}
      {hud.isAiming && !hud.currentVehicleName && (
        <div
          data-testid="aim-reticle"
          className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative h-6 w-6 rounded-full border border-amber-400/90">
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
          </div>
        </div>
      )}


      {/* v2.6: dano na tela + direção de onde veio */}
      {((hud.damageFlash ?? 0) > 0.01 || hud.lowHp) && hud.deathPhase !== 'dead' && (
        <div
          data-testid="damage-overlay"
          className="pointer-events-none fixed inset-0 z-30"
          style={{
            background: `radial-gradient(ellipse at center, transparent 42%, rgba(190,10,10,${Math.min(0.78, (hud.damageFlash ?? 0) * 0.72 + (hud.lowHp ? 0.24 : 0))}) 100%)`,
          }}
        />
      )}
      {(hud.damageFlash ?? 0) > 0.08 && hud.damageAngle !== null && hud.damageAngle !== undefined && (
        <div
          data-testid="damage-direction"
          className="pointer-events-none fixed left-1/2 top-1/2 z-30 h-28 w-28 -translate-x-1/2 -translate-y-1/2"
          style={{ transform: `translate(-50%,-50%) rotate(${hud.damageAngle}deg)`, opacity: Math.min(1, hud.damageFlash ?? 0) }}
        >
          <div className="mx-auto h-0 w-0 border-x-[18px] border-b-[30px] border-x-transparent border-b-red-500/90 drop-shadow-[0_0_8px_rgba(255,0,0,0.9)]" />
        </div>
      )}

      {(hud.deathPhase === 'falling' || hud.deathPhase === 'dead') && (
        <div data-testid="death-overlay" className="pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/45 px-4 text-center">
          <div className="font-display-gta text-5xl tracking-[0.16em] text-red-600 drop-shadow-[0_3px_0_#000] sm:text-7xl">
            VOCÊ MORREU
          </div>
          <p className="mt-2 text-sm font-bold text-stone-100 hud-text-stroke">{hud.deathCause || hud.gameOverReason}</p>
          {hud.deathPhase === 'dead' && (
            <>
              <p className="mt-2 max-w-md rounded-lg bg-black/55 px-3 py-2 text-xs leading-relaxed text-stone-100">
                Perdeu <b className="text-red-300">R$ {hud.deathCashLost ?? 0}</b> do bolso · conta do hospital{' '}
                <b className="text-amber-300">R$ {hud.hospitalBill ?? 250}</b> · banco seguro · armas e munição mantidas.
              </p>
              <button
                type="button"
                data-testid="wake-hospital-btn"
                {...press((el) => { el.blur(); onWakeDeath(); })}
                className="pointer-events-auto mt-4 rounded-full border border-red-300 bg-red-700/90 px-5 py-2.5 font-hud text-sm font-black text-white shadow-lg active:scale-95"
              >
                🏥 Acordar no hospital
              </button>
            </>
          )}
        </div>
      )}

      {hud.storyChoice && (
        <div data-testid="story-choice" className="pointer-events-auto fixed bottom-24 left-1/2 z-30 w-[min(420px,94vw)] -translate-x-1/2 rounded-2xl border border-amber-300/70 bg-black/75 px-4 py-3 text-center text-white shadow-2xl backdrop-blur-sm">
          <div className="font-display-gta text-base tracking-wider text-amber-300">🎓 {hud.storyChoice.prompt}</div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            {hud.storyChoice.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`story-choice-${opt.id}`}
                {...press((el) => { el.blur(); onStoryChoice(opt.id); })}
                className="flex-1 rounded-full border border-amber-200 bg-amber-500/90 px-3 py-2 font-hud text-sm font-black text-stone-950 shadow active:scale-95"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {hud.arrestLabel && (
        <div data-testid="arrest-banner" className="pointer-events-none fixed left-1/2 top-14 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-sky-300/70 bg-blue-950/75 px-4 py-1.5 text-center font-hud text-sm font-black text-white shadow-lg backdrop-blur-sm">
          🚔 {hud.arrestLabel}
        </div>
      )}

      {hud.canSurrender && !hud.arrestPhase && (
        <button
          type="button"
          data-testid="surrender-btn"
          {...press((el) => { el.blur(); onSurrender(); })}
          className="pointer-events-auto fixed bottom-28 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-sky-200 bg-sky-700/90 px-4 py-2 font-hud text-sm font-black text-white shadow-lg active:scale-95"
        >
          🙌 Render-se [X] — mãos na cabeça
        </button>
      )}

      {(hud.prisonRemaining ?? 0) > 0 && (
        <div data-testid="prison-panel" className="pointer-events-auto fixed bottom-2 left-1/2 z-30 w-[min(300px,92vw)] -translate-x-1/2 rounded-2xl border border-stone-400/60 bg-black/70 px-3 py-2 text-center text-white shadow-2xl backdrop-blur-sm">
          <div className="font-display-gta text-base tracking-wider text-amber-300">🔒 VOCÊ ESTÁ PRESO</div>
          <div className="mt-0.5 text-xs text-stone-200">
            Tempo na cela: <b className="font-mono-num text-base text-white">{Math.ceil(hud.prisonRemaining ?? 0)}s</b>
            {' · '}Fiança: <b className="text-emerald-300">R$ {hud.prisonBail ?? 0}</b>
          </div>
          <p className="mt-1 text-[11px] leading-tight text-stone-300">
            {hud.prisonMessage || 'Armas ilegais e colete foram apreendidos. Ao sair, você fica sem estrela.'}
          </p>
          <button
            type="button"
            data-testid="pay-bail-btn"
            disabled={!hud.prisonCanPay}
            {...press((el) => { el.blur(); onPayBail(); })}
            className="mt-1.5 rounded-full border border-emerald-200 bg-emerald-600/90 px-3 py-1.5 font-hud text-sm font-black text-white shadow active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            💸 Pagar fiança (bolso/banco)
          </button>
          {!hud.prisonCanPay && <div className="mt-1 text-[11px] font-bold text-red-300">Sem saldo pra fiança — espera o tempo acabar.</div>}
        </div>
      )}

      {/* Top Row: Left Mission/Subtitle, Right Vitality/Cash/Stars/Utility */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Active Mission + Interior Badge + NPC Voice Subtitle */}
        <div className="flex max-w-[230px] flex-col items-start gap-1">
          {hud.interior && (
            <div
              data-testid="interior-badge"
              className="rounded-full border border-emerald-500/40 bg-black/45 px-2 py-0.5 text-[10px] font-bold text-emerald-300 backdrop-blur-sm"
            >
              INTERIOR · {hud.interior.location.name}
            </div>
          )}

          {hud.activeMission && activeStep && !hud.job && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mission-chip"
              aria-expanded={missionOpen}
              {...press((el) => { el.blur(); setMissionOpen((v) => !v); })}
              className="pointer-events-auto max-w-[230px] rounded-full border border-amber-400/40 bg-black/45 py-1 pl-2 pr-2.5 text-left backdrop-blur-sm active:scale-[0.98]"
            >
              <span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold text-white">
                <span aria-hidden>🎯</span>
                <span className="max-w-[152px] truncate">{hud.activeMission.title}</span>
                {hud.gpsDistance !== null && (
                  <span className="font-mono-num text-cyan-300">{hud.gpsDistance}m</span>
                )}
                <span className="font-mono-num text-emerald-400">+R${hud.activeMission.rewardCash}</span>
                {(hud.activeMission.rewardRespect ?? 0) > 0 && (
                  <span className="font-mono-num text-amber-300">⭐+{hud.activeMission.rewardRespect}</span>
                )}
                <span aria-hidden className="text-amber-300">{missionOpen ? '▴' : '▾'}</span>
              </span>
              <span data-testid="mission-objective" className="mt-0.5 block whitespace-normal text-[10px] font-semibold leading-tight text-amber-100">
                {activeStep.label}
              </span>
              {missionOpen && (
                <span className="mt-0.5 block whitespace-normal text-[10px] leading-tight text-stone-200">
                  {hud.activeMission.giver} · {hud.activeMission.description}
                </span>
              )}
            </button>
          )}

          {hud.job && (
            <div
              data-testid="job-card"
              className="max-w-[230px] rounded-lg border border-emerald-500/40 bg-black/45 px-2 py-1 backdrop-blur-sm"
            >
              <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold text-white">
                <span className="text-emerald-300">{hud.job.icon} {hud.job.jobName}</span>
                <span className="font-mono-num text-amber-300">Nv{hud.job.level}</span>
                {hud.job.distanceM !== null && (
                  <span className="font-mono-num text-cyan-300">📍{hud.job.distanceM}m</span>
                )}
              </div>
              <p className="max-w-[214px] truncate text-[10px] leading-tight text-stone-200">
                {hud.job.stageLabel}
                {hud.job.distanceM !== null ? ` · ${hud.job.targetName}` : ''}
              </p>
              {hud.job.progress !== null && (
                <div className="mt-0.5">
                  <div className="flex justify-between text-[9px] font-bold leading-none text-orange-300">
                    <span>{hud.job.progressLabel}</span>
                    <span>{Math.round(hud.job.progress * 100)}%</span>
                  </div>
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded bg-stone-800/80">
                    <div
                      data-testid="job-progress-bar"
                      className="h-full bg-orange-400 transition-all duration-150"
                      style={{ width: `${Math.round(hud.job.progress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}


          {hud.toastMessage && (
            <div className="hud-toast max-w-[210px] rounded-full border border-cyan-500/40 bg-black/50 px-2.5 py-1 text-[10px] font-semibold leading-tight text-cyan-100 backdrop-blur-sm">
              {hud.toastMessage}
            </div>
          )}
        </div>

        {/* Top-Right: Cash, Economy, Wanted Stars, Vitality Bars & Utility Buttons */}
        <div className="flex flex-col items-end gap-1">
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onToggleMobileHud(); })}
              aria-label="Alternar HUD Mobile"
              data-testid="toggle-mobile-hud-btn"
              title="Controles na tela"
              className={`hidden h-7 w-7 items-center justify-center rounded-full border backdrop-blur-sm lg:flex ${
                mobileHudEnabled
                  ? 'border-amber-400/70 bg-amber-950/60 text-amber-300'
                  : 'border-white/15 bg-black/45 text-stone-200'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="open-jobs-btn"
              {...press((el) => { el.blur(); onOpenJobs(); })}
              aria-label="Trabalhos do Brasil"
              title="Trabalhos"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-emerald-400/70 bg-emerald-950/60 text-emerald-200 backdrop-blur-sm"
            >
              <Briefcase className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onOpenSearch(); })}
              aria-label="Pesquisar no Mapa"
              title="Mapa / Pesquisa"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-stone-200 backdrop-blur-sm"
            >
              <Search className="h-3.5 w-3.5 text-amber-400" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onOpenCustomize(); })}
              aria-label="Design de Personagem"
              title="Visual"
              className="hidden h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-stone-200 backdrop-blur-sm sm:flex"
            >
              <Shirt className="h-3.5 w-3.5 text-cyan-400" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onToggleMute(); })}
              aria-label={hud.muted ? 'Ativar Som' : 'Silenciar Som'}
              className="hidden h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-stone-200 backdrop-blur-sm sm:flex"
            >
              {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onPause(); })}
              aria-label="Pausar Jogo"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-stone-200 backdrop-blur-sm"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Cash & Wanted Stars */}
          <div className="hud-cash mt-0.5 flex flex-col items-end gap-[5px]">
            <div className="font-display-gta hud-text-stroke text-base leading-none tracking-wide text-emerald-400 font-mono-num">
              R$ {hud.cash}
            </div>
            <div data-testid="hud-respect" className="hud-text-stroke whitespace-nowrap text-[9px] font-bold leading-none text-amber-300 font-mono-num">
              ⭐ Respeito {hud.respect} · {hud.protagonistName ?? 'Cauã Bezerra'}
            </div>
            <div className="hud-text-stroke whitespace-nowrap text-[9px] font-bold leading-none text-amber-200 font-mono-num">
              {hud.weather === 'chuva' ? '🌧️ Chuva' : hud.weather === 'neblina' ? '🌫️ Neblina' : (parseInt(hud.clock) >= 18 || parseInt(hud.clock) < 6) ? '🌙 Noite' : '☀️ Sol'} {hud.clock}
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="weapon-btn"
              {...press((el) => { el.blur(); onCycleWeapon(); })}
              className="pointer-events-auto mt-0.5 rounded-full border border-white/15 bg-black/45 px-2 py-0.5 text-[9px] font-bold leading-tight text-stone-100 whitespace-nowrap backdrop-blur-sm"
            >
              <WeaponIcon id={hud.weaponId} /> {hud.weaponName}{' '}
              {hud.weaponId === 'faca' || hud.weaponId === 'punho' ? '∞' : `${hud.weaponMag}/${hud.ammo}`}
            </button>
            {hud.wantedStars > 0 && (
            <div
              className="mt-0.5 flex items-center gap-0.5"
              aria-label={`Nível de procurado: ${hud.wantedStars} estrelas`}
            >
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`h-3 w-3 ${
                    s <= hud.wantedStars
                      ? 'fill-amber-400 text-stone-950'
                      : 'fill-stone-900/60 text-stone-600'
                  }`}
                />
              ))}
            </div>
            )}
          </div>

          {/* Health, Armor, Stamina Bars & Stance */}
          <div className="hud-vitality w-[92px] space-y-[3px] rounded-lg bg-black/30 px-1.5 py-1 backdrop-blur-sm">
            <div className="flex items-center justify-between text-[8px] font-bold leading-none text-stone-200 hud-text-stroke">
              <span>VIDA</span>
              <span className="font-mono-num">{hud.hp}%</span>
            </div>
            <div className="h-[5px] w-full overflow-hidden rounded bg-black/60">
              <div
                className="h-full bg-red-500 transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
              />
            </div>

            <div className="h-[4px] w-full overflow-hidden rounded bg-black/60">
              <div
                className="h-full bg-cyan-400 transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, hud.armor))}%` }}
              />
            </div>

            <div className="h-[4px] w-full overflow-hidden rounded bg-black/60">
              <div
                className="h-full bg-emerald-400 transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, hud.swimming ? hud.breath : hud.stamina))}%` }}
              />
            </div>

            <div className="hud-postura sr-only">
              <span>POSTURA</span>
              <span data-testid="hud-stance-value">
                {hud.currentVehicleName ? 'Veículo' : ACTION_LABELS[hud.playerActionState]}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Left Minimap, Center Context Action, Right Vehicle Radio & Speedometer */}
      <div className="flex items-end justify-between gap-2">
        <div className="flex flex-col items-start gap-1">
          {hud.gpsTarget && hud.gpsDistance !== null && (
            <div className="flex items-center gap-1 rounded-full border border-cyan-500/40 bg-black/45 px-2 py-0.5 text-[9px] text-cyan-100 backdrop-blur-sm">
              <MapPin className="h-3 w-3 text-cyan-400" />
              <span className="max-w-[84px] truncate">{hud.gpsTarget.name}</span>
              <span className="font-mono-num font-bold">{hud.gpsDistance}m</span>
            </div>
          )}
          <Minimap
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            blips={hud.minimapBlips}
            gpsTarget={hud.gpsTarget}
            onOpenSearch={onOpenSearch}
          />
        </div>

        {/* Bottom-Center Context Actions (hidden on narrow mobile when MobileControls handles them outside) */}
        <div
          className={`pointer-events-auto flex-wrap items-center justify-center gap-1.5 pb-0.5 ${
            showMobileControls && !hud.interior ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {hud.interior && (
            <>
              <button
                type="button"
                tabIndex={-1}
                {...press((el) => { el.blur(); onOpenInteriorCounter(); })}
                className="flex items-center gap-1.5 rounded-full border border-amber-400/70 bg-black/55 px-2.5 py-1 text-[10px] font-bold text-amber-200 whitespace-nowrap backdrop-blur-sm"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                [E] {hud.interior.location.shopType ? 'Balcão' : 'Atendimento'} ({hud.interior.location.shortName})
              </button>

              {hud.interior.location.robbable && (
                <button
                  type="button"
                  tabIndex={-1}
                  {...press((el) => { el.blur(); onRob(); })}
                  className="rounded-full border border-red-500/70 bg-red-950/60 px-2.5 py-1 text-[10px] font-bold text-red-100 whitespace-nowrap backdrop-blur-sm"
                >
                  [R] Assaltar
                </button>
              )}

            </>
          )}


          {!hud.interior && hud.nearbyLocation?.robbable && !hud.currentVehicleName && (
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onRob(); })}
              className="rounded-full border border-red-500/70 bg-red-950/60 px-2.5 py-1 text-[10px] font-bold text-red-100 whitespace-nowrap backdrop-blur-sm"
            >
              [R] Assaltar {hud.nearbyLocation.shortName}
            </button>
          )}

          {!hud.interior && hud.nearbyVehicle && !hud.currentVehicleName && (
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onToggleVehicle(); })}
              className="rounded-full border border-cyan-400/70 bg-black/55 px-2.5 py-1 text-[10px] font-bold text-cyan-200 whitespace-nowrap backdrop-blur-sm"
            >
              [F] {hud.nearbyVehicle.kind === 'bicicleta' ? 'Pedalar' : 'Dirigir'} {hud.nearbyVehicle.name}
            </button>
          )}

          {hud.currentVehicleName && (
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onToggleVehicle(); })}
              className="rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-bold text-stone-100 whitespace-nowrap backdrop-blur-sm"
            >
              [F] {hud.currentVehicleKind === 'bicicleta' ? 'Largar a bicicleta' : `Sair de ${hud.currentVehicleName}`}
            </button>
          )}

          {!hud.interior && hud.nearbyNpc && !hud.currentVehicleName && (
            <button
              type="button"
              tabIndex={-1}
              {...press((el) => { el.blur(); onInteractNpc(); })}
              className="rounded-full border border-emerald-400/70 bg-black/55 px-2.5 py-1 text-[10px] font-bold text-emerald-200 whitespace-nowrap backdrop-blur-sm"
            >
              [E] Falar com {hud.nearbyNpc.name}
            </button>
          )}
        </div>

        {/* Bottom-Right: Vehicle Radio + Speedometer OR Keyboard Controls Summary */}
        <div className="flex flex-col items-end gap-1.5">
          {hud.currentVehicleName && hud.radio && (
            <div
              data-testid="vehicle-radio-panel"
              className="pointer-events-auto fixed left-1/2 top-1.5 z-20 w-[150px] -translate-x-1/2 sm:w-[196px] rounded-full border border-amber-500/40 bg-black/45 px-2.5 py-1 backdrop-blur-sm"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1 text-[9px] font-bold text-amber-300">
                  <Radio className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{hud.radio.frequency}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    tabIndex={-1}
                    {...press((el) => { el.blur(); onCycleRadio(-1); })}
                    aria-label="Estação Anterior"
                    className="rounded border border-stone-700 bg-stone-900 p-0.5 text-stone-200 hover:bg-stone-800"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    {...press((el) => { el.blur(); onCycleRadio(1); })}
                    aria-label="Próxima Estação"
                    data-testid="next-radio-btn"
                    className="rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-stone-800"
                  >
                    N
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    {...press((el) => { el.blur(); onCycleRadio(1); })}
                    aria-label="Avançar Estação"
                    className="rounded border border-stone-700 bg-stone-900 p-0.5 text-stone-200 hover:bg-stone-800"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="hidden truncate text-[10px] font-bold leading-tight text-white sm:block">
                {hud.radio.stationName}
              </div>
              {hud.radio.active && (
                <div className="hidden truncate text-[9px] leading-tight text-emerald-300 sm:block">
                  ♪ {hud.radio.trackName}
                </div>
              )}
              {hud.radio.locucaoText && (
                <div
                  data-testid="radio-dj-locucao"
                  className="hud-radio-locucao mt-0.5 line-clamp-1 rounded-full bg-amber-950/60 px-1.5 py-0.5 text-left text-[9px] leading-tight text-amber-200"
                >
                  <span className="font-bold">{hud.radio.djName}:</span> "{hud.radio.locucaoText}"
                </div>
              )}
            </div>
          )}

          {hud.currentVehicleName ? (
            <div className="rounded-lg bg-black/35 px-2 py-1 text-right backdrop-blur-sm">
              <div className="font-hud text-[9px] font-bold leading-none text-amber-300 hud-text-stroke">
                {hud.currentVehicleName}
              </div>
              <div className="font-display-gta text-lg leading-none text-white font-mono-num hud-text-stroke">
                {hud.speedKmh} <span className="text-[9px] font-hud text-stone-300">KM/H</span>
              </div>
              {hud.fuel !== null && (
                <div className="text-[9px] font-bold leading-tight text-stone-200 font-mono-num hud-text-stroke">
                  ⛽ {hud.fuel}% · 🔧 Carro {hud.vehicleHealth}%
                </div>
              )}
              {(hud.currentVehicleKind === 'helicoptero' ||
                hud.currentVehicleKind === 'aviao') && (
                <div className="text-[9px] leading-tight text-sky-300 font-mono-num hud-text-stroke">
                  Alt: {hud.altitudeM}m · Espaço Sobe · C Desce
                </div>
              )}
            </div>
          ) : (
            <div className="hud-keys hidden rounded-full bg-black/35 px-2.5 py-1 text-[9px] text-stone-300 backdrop-blur-sm lg:block">
              WASD Mover · Arrastar mouse = visão · T Trabalhos · E Ação/Entrar · F Veículo · H Sirene · Shift Correr · Espaço Pular · R Roubar · N Rádio
            </div>
          )}
        </div>
      </div>

      {hud.voiceSubtitle && (
        <div
          data-testid="npc-voice-subtitle"
          className="hud-subtitle pointer-events-none fixed bottom-5 left-1/2 z-20 w-[min(360px,44vw)] -translate-x-1/2 rounded-full border border-amber-400/40 bg-black/50 px-3 py-1 text-center backdrop-blur-sm"
        >
          <p className="font-hud text-[9px] font-bold leading-none text-amber-300">
            {hud.voiceSubtitle.speaker}
          </p>
          <p className="text-[11px] leading-tight text-white">"{hud.voiceSubtitle.text}"</p>
        </div>
      )}

      {hud.houseAction && (
        <div className="hud-house-action pointer-events-auto fixed bottom-16 left-1/2 z-30 -translate-x-1/2">
          <button
            type="button"
            tabIndex={-1}
            data-testid="house-action-btn"
            {...press((el) => { el.blur(); onHouseAction(); })}
            className="rounded-full border border-amber-200 bg-amber-500/90 px-3 py-1.5 font-hud text-xs font-black text-stone-950 shadow-lg active:scale-95 whitespace-nowrap"
          >
            {hud.houseAction.label} [G]
          </button>
        </div>
      )}

      {/* Botão grande de ação do trabalho (salvar, apagar fogo, entregar...) */}
      {hud.job?.actionLabel && (
        <div className="hud-job-action pointer-events-auto fixed bottom-24 left-1/2 z-30 -translate-x-1/2">
          <button
            type="button"
            tabIndex={-1}
            data-testid="job-action-btn"
            {...press((el) => { el.blur(); onJobAction(); })}
            className="animate-pulse rounded-full border border-emerald-200 bg-emerald-600/90 px-3.5 py-1.5 font-hud text-xs font-bold text-white shadow-lg active:scale-95"
          >
            {hud.job.icon} {hud.job.actionLabel} [E]
          </button>
        </div>
      )}

      <div
        data-testid="version-mark"
        className="fixed bottom-0.5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/30 px-1.5 py-px text-[8px] font-medium text-stone-300/90"
      >
        {hud.regionName ? `📍 ${hud.regionName} · ` : ''}{hud.versionMark}
      </div>

      {/* Mobile Touch HUD Overlay */}
      {(hud.currentVehicleKind === 'aviao' || hud.currentVehicleKind === 'helicoptero') && (
        <div className="absolute left-1.5 top-[70px] z-30 flex flex-col gap-1.5">
          <button
            type="button"
            data-testid="ascend-up-btn"
            className="pointer-events-auto rounded-full border border-sky-300/70 bg-sky-600/80 px-3 py-1.5 text-[11px] font-black text-white shadow backdrop-blur-sm"
            onPointerDown={(e) => { e.preventDefault(); onAscend(1); }}
            onPointerUp={() => onAscend(0)}
            onPointerLeave={() => onAscend(0)}
            onPointerCancel={() => onAscend(0)}
          >
            ⬆ Subir
          </button>
          <button
            type="button"
            data-testid="ascend-down-btn"
            className="pointer-events-auto rounded-full border border-white/25 bg-black/55 px-3 py-1.5 text-[11px] font-black text-white shadow backdrop-blur-sm"
            onPointerDown={(e) => { e.preventDefault(); onAscend(-1); }}
            onPointerUp={() => onAscend(0)}
            onPointerLeave={() => onAscend(0)}
            onPointerCancel={() => onAscend(0)}
          >
            ⬇ Descer
          </button>
        </div>
      )}

      {hud.currentVehicleName && !hud.isEmergencyVehicle && hud.currentVehicleKind !== 'aviao' && hud.currentVehicleKind !== 'helicoptero' && (
        <button
          type="button"
          data-testid="honk-btn"
          {...press(onHonk)}
          className="pointer-events-auto absolute left-1.5 top-[70px] z-30 rounded-full border border-white/25 bg-black/50 px-3 py-1.5 text-[11px] font-black text-stone-100 shadow backdrop-blur-sm"
        >
          📣 Buzina [B]
        </button>
      )}

      {hud.isEmergencyVehicle && (
        <button
          type="button"
          data-testid="siren-btn"
          {...press(onToggleSiren)}
          className={`pointer-events-auto absolute left-1.5 top-[70px] z-30 rounded-full border px-3 py-1.5 text-[11px] font-black shadow backdrop-blur-sm ${
            hud.sirenOn
              ? 'border-red-300 bg-red-600/90 text-white'
              : 'border-white/25 bg-black/50 text-stone-100'
          }`}
        >
          🚨 Sirene [H] {hud.sirenOn ? 'LIGADA' : 'desligada'}
        </button>
      )}

      <MobileControls
        visible={showMobileControls}
        inVehicle={Boolean(hud.currentVehicleName)}
        isSprinting={hud.isSprinting}
        isCrouching={hud.isCrouching}
        isAiming={hud.isAiming}
        playerActionState={hud.playerActionState}
        canEnterVehicle={Boolean(!hud.interior && hud.nearbyVehicle)}
        canInteract={canInteract}
        interactLabel={interactLabel}
        canRob={Boolean(
          (hud.interior && hud.interior.location.robbable) ||
            (!hud.interior && hud.nearbyLocation?.robbable)
        )}
        onMove={onVirtualMove}
        onThrottle={onThrottle}
        onToggleSprint={onToggleSprint}
        onToggleCrouch={onToggleCrouch}
        onToggleAim={onToggleAim}
        onFire={onFire}
        onRob={onRob}
        onJump={onJump}
        onToggleVehicle={onToggleVehicle}
        onInteract={handleMobileInteract}
        onCycleRadio={() => onCycleRadio(1)}
        canSurrender={Boolean(hud.canSurrender && !hud.arrestPhase)}
        onSurrender={onSurrender}
      />
    </div>
  );
}
