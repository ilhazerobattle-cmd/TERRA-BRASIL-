import { HUDStateSnapshot } from '../game/types';
import { VERSION_MARK } from '../game/worldData';
import { PROTAGONISTA } from '../game/historia';

interface TitleScreenProps {
  onStart: () => void;
  onOpenCustomize: () => void;
  onOpenOnline?: () => void;
}

export function TitleScreen({
  onStart,
  onOpenCustomize,
  onOpenOnline,
}: TitleScreenProps) {
  return (
    <div className="title-screen pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {/* Fundo brasileiro garantido: pôr do sol + mar + palmeiras, por cima
          do voo 3D da cidade (translúcido pra cena aparecer atrás). */}
      <div className="title-bg" aria-hidden="true">
        <svg
          className="title-scene"
          viewBox="0 0 915 412"
          preserveAspectRatio="xMidYMax slice"
        >
          {/* sol */}
          <circle cx="742" cy="252" r="46" fill="#fff7cc" opacity="0.95" />
          <circle cx="742" cy="252" r="72" fill="#fde68a" opacity="0.35" />
          {/* prédios da cidade (silhueta) */}
          <g fill="#134e4a" opacity="0.55">
            <rect x="470" y="238" width="42" height="96" />
            <rect x="518" y="206" width="34" height="128" />
            <rect x="558" y="252" width="48" height="82" />
            <rect x="612" y="222" width="30" height="112" />
            <rect x="822" y="232" width="40" height="102" />
            <rect x="866" y="258" width="49" height="76" />
          </g>
          <g fill="#fef9c3" opacity="0.85">
            <rect x="480" y="254" width="7" height="9" /><rect x="494" y="274" width="7" height="9" />
            <rect x="527" y="224" width="7" height="9" /><rect x="527" y="248" width="7" height="9" />
            <rect x="570" y="268" width="7" height="9" /><rect x="620" y="240" width="7" height="9" />
            <rect x="834" y="250" width="7" height="9" /><rect x="878" y="274" width="7" height="9" />
          </g>
          {/* mar */}
          <rect x="0" y="330" width="915" height="82" fill="#0e7490" opacity="0.75" />
          <path d="M0 330 Q 60 320 120 330 T 240 330 T 360 330 T 480 330 T 600 330 T 720 330 T 840 330 T 960 330 V412 H0 Z" fill="#0891b2" opacity="0.8" />
          <g stroke="#ecfeff" strokeWidth="3" strokeLinecap="round" opacity="0.75">
            <path d="M640 356 h52" /><path d="M716 374 h64" /><path d="M596 388 h44" />
            <path d="M800 352 h40" /><path d="M120 366 h48" /><path d="M250 384 h56" />
          </g>
          {/* areia */}
          <path d="M0 412 V386 Q 220 368 430 386 T 915 392 V412 Z" fill="#fde68a" opacity="0.9" />
          {/* palmeiras */}
          <g stroke="#14532d" strokeWidth="9" strokeLinecap="round" fill="none" opacity="0.9">
            <path d="M52 412 Q 58 340 44 292" />
            <path d="M44 292 Q 8 268 -18 282" /><path d="M44 292 Q 22 258 -6 252" />
            <path d="M44 292 Q 52 256 82 246" /><path d="M44 292 Q 78 272 104 284" />
            <path d="M872 412 Q 866 348 880 306" />
            <path d="M880 306 Q 848 284 822 296" /><path d="M880 306 Q 862 274 836 268" />
            <path d="M880 306 Q 890 272 918 264" /><path d="M880 306 Q 910 288 934 300" />
          </g>
        </svg>
      </div>

      <div className="title-layout">
        {/* Coluna esquerda: título + descrição + marca */}
        <div className="title-left">
          <svg
            viewBox="0 0 600 165"
            className="title-logo"
            role="img"
            aria-label="Terra Brasil 3D"
          >
            <defs>
              <linearGradient id="brRibbon" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#16a34a" />
                <stop offset="50%" stopColor="#facc15" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
              <linearGradient id="brGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="55%" stopColor="#facc15" />
                <stop offset="100%" stopColor="#16a34a" />
              </linearGradient>
            </defs>
            <polygon points="10,20 46,8 82,20 46,32" fill="#facc15" stroke="#090d12" strokeWidth="3" />
            <circle cx="46" cy="20" r="6" fill="#1d4ed8" />
            <text
              x="96"
              y="28"
              fill="#ffffff"
              stroke="#090d12"
              strokeWidth="4"
              paintOrder="stroke fill"
              fontFamily="Chakra Petch, sans-serif"
              fontSize="16"
              fontWeight="700"
              letterSpacing="4"
            >
              MUNDO ABERTO 3D · EDIÇÃO ESPECIAL
            </text>
            <text
              x="6"
              y="124"
              fill="url(#brGold)"
              stroke="#090d12"
              strokeWidth="10"
              paintOrder="stroke fill"
              fontFamily="Anton, Impact, sans-serif"
              fontSize="68"
              letterSpacing="3"
            >
              TERRA BRASIL
            </text>
            <rect x="8" y="138" width="520" height="8" rx="4" fill="url(#brRibbon)" />
          </svg>

          <p className="title-desc" data-testid="story-intro">
            🎓 {PROTAGONISTA.intro}
          </p>
          <p className="title-desc">
            Missões da história, bicicleta, feira, rodoviária, sertão e praia —
            mais trabalhos do Brasil e cidade viva. Arraste a tela pra mover a câmera.
          </p>
          <p data-testid="version-mark-title" className="title-mark">
            {VERSION_MARK}
          </p>
        </div>

        {/* Coluna direita: botões, JOGAR primeiro e grande */}
        <div className="title-actions pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="title-btn title-btn-play"
          >
            ▶ Jogar Offline
          </button>
          <button
            type="button"
            onClick={onOpenOnline}
            className="title-btn title-btn-side"
          >
            🌐 Jogar Online (sala com código)
          </button>
          <button
            type="button"
            onClick={onOpenCustomize}
            className="title-btn title-btn-side"
          >
            Personalizar Personagem
          </button>
          <p className="title-keys">
            Joystick mover · Arrastar = visão · Trabalhos · Mapa · Sirene
          </p>
        </div>
      </div>

      <p className="title-credits">
        Créditos: avião/helicóptero de jeremy via Poly Pizza (CC BY 3.0) ·
        personagens, carros, árvores e lancha reais do Kenney (Mini
        Characters, Car Kit, Nature Kit, Watercraft Kit — CC0) · sons CC0 do Freesound
      </p>
    </div>
  );
}

interface PauseModalProps {
  onResume: () => void;
  onCustomize: () => void;
  onTitle: () => void;
  qualityMode: 'leve' | 'normal' | 'bonito';
  onQuality: (mode: 'leve' | 'normal' | 'bonito') => void;
}

export function PauseModal({
  onResume,
  onCustomize,
  onTitle,
  qualityMode,
  onQuality,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Jogo Pausado"
    >
      <div className="w-full max-w-sm rounded-xl border border-stone-700 bg-[#10161d] p-6 text-center shadow-2xl">
        <h2 className="font-display-gta text-3xl tracking-wide text-amber-400">
          PAUSADO
        </h2>
        <p className="mt-1 text-xs text-stone-400">
          Escolha uma opção para continuar na cidade.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full rounded-lg bg-amber-400 py-2.5 font-hud text-sm font-bold text-stone-950 hover:bg-amber-300"
          >
            Retomar Jogo
          </button>
          <div className="rounded-lg border border-stone-800 bg-stone-900 p-2">
            <p className="mb-1.5 text-[11px] font-bold tracking-wide text-stone-400">
              QUALIDADE (fica salva)
            </p>
            <div className="flex gap-1.5">
              {(
                [
                  ['leve', 'Leve'],
                  ['normal', 'Normal'],
                  ['bonito', 'Bonito'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onQuality(mode)}
                  className={`flex-1 rounded-md py-1.5 font-hud text-xs font-bold ${
                    qualityMode === mode
                      ? 'bg-emerald-400 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-stone-500">
              Normal ajusta sozinho se travar. Leve roda liso, Bonito é o mais bonito.
            </p>
          </div>
          <button
            type="button"
            onClick={onCustomize}
            className="w-full rounded-lg border border-stone-700 bg-stone-800 py-2.5 font-hud text-sm font-bold text-white hover:bg-stone-700"
          >
            Personalizar Personagem
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full rounded-lg border border-stone-800 bg-stone-900 py-2.5 font-hud text-sm font-semibold text-stone-300 hover:bg-stone-800"
          >
            Menu Inicial
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  hud: HUDStateSnapshot;
  onRetry: () => void;
  onTitle: () => void;
}

export function GameOverModal({ hud, onRetry, onTitle }: GameOverModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Fim de Jornada"
    >
      <div className="w-full max-w-md rounded-xl border border-red-900/60 bg-[#10161d] p-7 text-center shadow-2xl">
        <h2 className="font-display-gta text-4xl tracking-wider text-red-500">
          VOCÊ MORREU
        </h2>
        <p className="mt-1 text-sm font-semibold text-stone-300">
          {hud.deathCause || hud.gameOverReason || 'Você foi levado ao Hospital SAMU'}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-stone-800 bg-stone-900 p-3">
          <div>
            <div className="text-[11px] text-stone-400">Dinheiro</div>
            <div className="font-mono-num text-sm font-bold text-emerald-400">
              R$ {hud.cash}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Missões</div>
            <div className="font-mono-num text-sm font-bold text-amber-400">
              {hud.completedMissionCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Assaltos</div>
            <div className="font-mono-num text-sm font-bold text-red-400">
              {hud.totalRobberies}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="w-full rounded-lg bg-amber-400 py-3 font-hud text-sm font-bold text-stone-950 hover:bg-amber-300"
          >
            Sair do Hospital e Continuar
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full rounded-lg border border-stone-800 bg-stone-900 py-2.5 font-hud text-sm font-semibold text-stone-300 hover:bg-stone-800"
          >
            Menu Inicial
          </button>
        </div>
      </div>
    </div>
  );
}
