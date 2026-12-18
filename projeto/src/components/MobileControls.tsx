import { useRef, useState } from 'react';
import { press } from './press';
import {
  ArrowDown,
  ArrowUp,
  Car,
  Crosshair,
  Footprints,
  Hand,
  Radio,
  ShieldAlert,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import { CharacterActionState } from '../game/types';

interface MobileControlsProps {
  visible: boolean;
  inVehicle: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  isAiming: boolean;
  playerActionState: CharacterActionState;
  canEnterVehicle: boolean;
  canInteract: boolean;
  interactLabel?: string;
  canRob: boolean;
  canSurrender?: boolean;
  onSurrender?: () => void;
  onMove: (x: number, z: number) => void;
  onThrottle: (v: number) => void;
  onToggleSprint: () => void;
  onToggleCrouch: () => void;
  onToggleAim: () => void;
  onFire: () => void;
  onRob: () => void;
  onJump: () => void;
  onToggleVehicle: () => void;
  onInteract: () => void;
  onCycleRadio: () => void;
}

const ACTION_LABEL_MAP: Record<CharacterActionState, string> = {
  idle: 'Parado',
  andar: 'Andando',
  correr: 'Correndo',
  agachar: 'Agachado',
  mirar: 'Mirando',
  atirar: 'Atirando',
  roubar: 'Roubando',
  sair_veiculo: 'Saindo do Carro',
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

export function MobileControls({
  visible,
  inVehicle,
  isSprinting,
  isCrouching,
  isAiming,
  playerActionState,
  canEnterVehicle,
  canInteract,
  interactLabel,
  canRob,
  canSurrender,
  onSurrender,
  onMove,
  onThrottle,
  onToggleSprint,
  onToggleCrouch,
  onToggleAim,
  onFire,
  onRob,
  onJump,
  onToggleVehicle,
  onInteract,
  onCycleRadio,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  if (!visible) return null;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    if (document.body.dataset.girado === '1') {
      const t = dx; dx = dy; dy = -t; // paisagem girado: converte eixos
    }
    const dist = Math.hypot(dx, dy);
    const clamped = dist > maxR && dist > 0 ? maxR / dist : 1;
    const nx = dx * clamped;
    const ny = dy * clamped;
    setKnob({ x: nx, y: ny });
    onMove(nx / maxR, ny / maxR);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      data-testid="mobile-controls-hud"
      className="pointer-events-none fixed inset-0 z-20 select-none"
    >
      {/* Left Virtual Analog Pad (positioned cleanly above Minimap + GPS bar) */}
      <div className="pointer-events-auto fixed bottom-[84px] left-1.5 flex flex-col items-center gap-0.5">
        <div
          ref={padRef}
          data-testid="mobile-joystick"
          onPointerDown={(e) => {
            e.preventDefault();
            if (activePointerId.current !== null) return;
            activePointerId.current = e.pointerId;
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* toque sintético sem captura */ }
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointerId.current !== e.pointerId) return;
            updateStickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (activePointerId.current !== e.pointerId) return;
            resetStick();
          }}
          onPointerCancel={(e) => {
            if (activePointerId.current !== e.pointerId) return;
            resetStick();
          }}
          className="relative flex h-16 w-16 touch-none items-center justify-center rounded-full border border-white/25 bg-black/35 shadow backdrop-blur-[2px]"
        >
          <div className="pointer-events-none absolute inset-1.5 rounded-full border border-white/15" />
          <span className="pointer-events-none absolute top-0.5 text-[7px] font-bold tracking-wider text-stone-300/80">
            {inVehicle ? 'FRENTE' : 'ANDAR'}
          </span>
          <div
            className="pointer-events-none h-8 w-8 rounded-full border border-amber-200/70 bg-amber-400/70 shadow"
            style={{
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
        <span
          data-testid="mobile-stance-label"
          className="rounded-full bg-black/40 px-1.5 py-px text-[8px] font-bold leading-tight tracking-wide text-amber-200 backdrop-blur-sm"
        >
          {inVehicle ? 'Dirigindo' : ACTION_LABEL_MAP[playerActionState]}
        </span>
      </div>

      {/* Right Action Buttons Cluster */}
      <div
        className={`pointer-events-auto fixed right-1.5 flex flex-col items-end gap-1 ${
          inVehicle ? 'bottom-[62px]' : 'bottom-1.5'
        }`}
      >
        {/* Contextual quick buttons */}
        <div className="hud-contextual flex max-w-[190px] flex-wrap justify-end gap-1">
          {!inVehicle && canInteract && (
            <button
              type="button"
              {...press(onInteract)}
              data-testid="mobile-btn-interact"
              className="flex items-center gap-1 rounded-full border border-emerald-400/70 bg-black/50 px-2 py-1 text-[9px] font-bold text-emerald-200 active:scale-95 backdrop-blur-sm"
            >
              <Sparkles className="h-3 w-3" />
              {interactLabel ?? 'Ação'}
            </button>
          )}
          {!inVehicle && canSurrender && onSurrender && (
            <button
              type="button"
              {...press(onSurrender)}
              data-testid="mobile-btn-surrender"
              className="flex items-center gap-1 rounded-full border border-sky-300 bg-sky-700/85 px-2.5 py-1.5 text-[10px] font-black text-white active:scale-95 backdrop-blur-sm"
            >
              🙌 Render-se
            </button>
          )}
          {(canEnterVehicle || inVehicle) && (
            <button
              type="button"
              {...press(onToggleVehicle)}
              data-testid="mobile-btn-vehicle"
              className="flex items-center gap-1 rounded-full border border-cyan-400/70 bg-black/50 px-2 py-1 text-[9px] font-bold text-cyan-200 active:scale-95 backdrop-blur-sm"
            >
              <Car className="h-3 w-3" />
              {inVehicle ? 'Sair' : 'Entrar'}
            </button>
          )}
        </div>

        {inVehicle ? (
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              {...press(onCycleRadio)}
              data-testid="mobile-btn-radio"
              className="flex h-10 w-12 flex-col items-center justify-center rounded-lg border border-amber-400/70 bg-black/45 backdrop-blur-sm px-2 text-[8px] font-bold leading-none text-amber-300 active:scale-95"
            >
              <Radio className="h-3.5 w-3.5" />
              Rádio
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* toque sintético sem captura */ }
                onThrottle(-1);
              }}
              onPointerUp={() => onThrottle(0)}
              onPointerCancel={() => onThrottle(0)}
              data-testid="mobile-btn-brake"
              className="flex h-10 w-12 touch-none flex-col items-center justify-center rounded-lg border border-red-400/70 bg-red-950/55 backdrop-blur-sm px-2 text-[8px] font-bold leading-none text-red-200 active:scale-95"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Ré/Freio
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* toque sintético sem captura */ }
                onThrottle(1);
              }}
              onPointerUp={() => onThrottle(0)}
              onPointerCancel={() => onThrottle(0)}
              data-testid="mobile-btn-gas"
              className="flex h-10 w-12 touch-none flex-col items-center justify-center rounded-lg border border-emerald-400/80 bg-emerald-950/55 backdrop-blur-sm px-2 text-[8px] font-bold leading-none text-emerald-200 active:scale-95"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              Acelerar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              {...press(onToggleSprint)}
              data-testid="mobile-btn-sprint"
              className={`flex h-10 w-12 flex-col items-center justify-center rounded-lg border text-[8px] font-bold leading-none active:scale-95 ${
                isSprinting
                  ? 'border-emerald-400 bg-emerald-900/65 backdrop-blur-sm text-emerald-200'
                  : 'border-white/20 bg-black/45 backdrop-blur-sm text-stone-200'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" />
              Correr
            </button>

            <button
              type="button"
              {...press(onToggleCrouch)}
              data-testid="mobile-btn-crouch"
              className={`flex h-10 w-12 flex-col items-center justify-center rounded-lg border text-[8px] font-bold leading-none active:scale-95 ${
                isCrouching
                  ? 'border-cyan-400 bg-cyan-900/65 backdrop-blur-sm text-cyan-200'
                  : 'border-white/20 bg-black/45 backdrop-blur-sm text-stone-200'
              }`}
            >
              <UserRound className="h-3.5 w-3.5" />
              Agachar
            </button>

            <button
              type="button"
              {...press(onToggleAim)}
              data-testid="mobile-btn-aim"
              className={`flex h-10 w-12 flex-col items-center justify-center rounded-lg border text-[8px] font-bold leading-none active:scale-95 ${
                isAiming
                  ? 'border-amber-400 bg-amber-900/65 backdrop-blur-sm text-amber-200'
                  : 'border-white/20 bg-black/45 backdrop-blur-sm text-stone-200'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              Mirar
            </button>

            <button
              type="button"
              {...press(onFire)}
              data-testid="mobile-btn-shoot"
              className="flex h-10 w-12 flex-col items-center justify-center rounded-lg border border-red-500 bg-red-950/60 backdrop-blur-sm text-[8px] font-bold leading-none text-red-100 active:scale-95"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              Atirar
            </button>

            <button
              type="button"
              {...press(onRob)}
              data-testid="mobile-btn-rob"
              className={`flex h-10 w-12 flex-col items-center justify-center rounded-lg border text-[8px] font-bold leading-none active:scale-95 ${
                canRob
                  ? 'border-amber-400 bg-red-900/65 backdrop-blur-sm text-amber-200'
                  : 'border-white/15 bg-black/45 backdrop-blur-sm text-stone-300'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
              Roubar
            </button>

            <button
              type="button"
              {...press(onJump)}
              data-testid="mobile-btn-jump"
              className="flex h-10 w-12 flex-col items-center justify-center rounded-lg border border-white/20 bg-black/45 backdrop-blur-sm text-[8px] font-bold leading-none text-stone-100 active:scale-95"
            >
              <Hand className="h-3.5 w-3.5 text-sky-300" />
              Pular
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
