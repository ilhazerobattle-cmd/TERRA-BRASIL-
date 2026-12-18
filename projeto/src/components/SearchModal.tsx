import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, Search, Target, X } from 'lucide-react';
import { MissionDef, WorldLocation } from '../game/types';
import { HIGHWAYS, MISSIONS, REGIONS, RIVER, WORLD_LOCATIONS } from '../game/worldData';
import { BAIRROS_CEARA, MISSOES_HISTORIA } from '../game/historia';
import { distance2D, housePrice, searchLocations } from '../game/worldLogic';

interface SearchModalProps {
  playerX: number;
  playerZ: number;
  activeMission: MissionDef | null;
  completedMissionCount: number;
  onSelectGps: (loc: WorldLocation | null) => void;
  onSelectMission: (missionId: string) => void;
  ownedHouses: string[];
  cash: number;
  onBuyHouse: (id: string) => void;
  onStartDynamicMission: () => void;
  onClose: () => void;
}

const CATEGORIES: { id: string; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'loja', label: 'Lojas' },
  { id: 'banco', label: 'Banco' },
  { id: 'saude', label: 'Saúde' },
  { id: 'policia', label: 'Polícia' },
  { id: 'estilo', label: 'Estilo & Visual' },
  { id: 'transporte', label: 'Aéreo' },
  { id: 'trabalho', label: 'Trabalhos' },
  { id: 'moradia', label: 'Casas' },
  { id: 'bairro', label: '🏘️ Bairros/Favela' },
];

export function SearchModal({
  playerX,
  playerZ,
  activeMission,
  onSelectGps,
  onSelectMission,
  ownedHouses,
  cash,
  onBuyHouse,
  onStartDynamicMission,
  onClose,
}: SearchModalProps) {
  const [tab, setTab] = useState<'mapa' | 'locais' | 'missoes' | 'casas'>('mapa');
  const mapRef = useRef<HTMLCanvasElement | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('todos');

  const filtered = searchLocations(query, category);

  useEffect(() => {
    if (tab !== 'mapa') return;
    const canvas = mapRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const toX = (x: number) => ((x + 3000) / 6000) * W;
    const toY = (z: number) => ((z + 3000) / 6000) * H;
    // Biomas
    ctx.fillStyle = '#5d9b4a'; ctx.fillRect(0, 0, W, H); // campo
    ctx.fillStyle = '#c2a15c'; ctx.fillRect(toX(450), 0, W - toX(450), toY(-450)); // caatinga NE
    ctx.fillStyle = '#2f6b35'; ctx.fillRect(0, 0, toX(-450), toY(-450)); // serra NW
    ctx.fillStyle = '#2e7d3b'; ctx.fillRect(0, toY(450), toX(-450), H - toY(450)); // floresta SW
    ctx.fillStyle = '#e6cc8f'; ctx.fillRect(toX(1200), toY(900), W - toX(1200), H - toY(900)); // praia SE
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, toY(2620), W, H - toY(2620));
    ctx.fillRect(toX(2620), 0, W - toX(2620), H);
    ctx.fillRect(0, 0, toX(-2620), H);
    ctx.fillRect(0, 0, W, toY(-2620));
    // Rio
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(0, toY(RIVER.z0), W, toY(RIVER.z1) - toY(RIVER.z0));
    // Rodovias
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    for (const hw of HIGHWAYS) {
      ctx.beginPath();
      ctx.moveTo(toX(hw.x1), toY(hw.z1));
      ctx.lineTo(toX(hw.x2), toY(hw.z2));
      ctx.stroke();
    }
    // Lojas/serviços
    ctx.fillStyle = '#facc15';
    for (const loc of WORLD_LOCATIONS) {
      ctx.fillRect(toX(loc.x) - 2, toY(loc.z) - 2, 4, 4);
    }
    // Cidades e vilarejos com nome
    ctx.textAlign = 'center';
    for (const r of REGIONS) {
      const cx = toX(r.x);
      const cy = toY(r.z);
      ctx.beginPath();
      ctx.fillStyle = r.kind === 'favela' ? '#f97316' : r.kind === 'cidade' ? '#ef4444' : '#f97316';
      ctx.arc(cx, cy, r.kind === 'cidade' ? 6 : r.kind === 'favela' ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090d12';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = r.kind === 'cidade' ? 'bold 15px sans-serif' : 'bold 11px sans-serif';
      ctx.strokeStyle = '#090d12';
      ctx.lineWidth = 4;
      ctx.strokeText(r.name, cx, cy - 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(r.name, cx, cy - 11);
    }
    // Jogador
    ctx.beginPath();
    ctx.fillStyle = '#22d3ee';
    ctx.arc(toX(playerX), toY(playerZ), 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090d12';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = 'bold 12px sans-serif';
    ctx.strokeText('VOCÊ', toX(playerX), toY(playerZ) + 20);
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText('VOCÊ', toX(playerX), toY(playerZ) + 20);
  }, [tab, playerX, playerZ]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisa GPS e Missões"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-stone-700 bg-[#10161d] text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <Navigation className="h-5 w-5 text-amber-400" />
            <h2 className="font-hud text-xl font-bold tracking-wide text-white">
              Mapa GPS & Central de Missões
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Pesquisa"
            className="rounded-lg border border-stone-700 bg-stone-800 p-2 text-stone-300 hover:bg-stone-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-stone-800 px-6 py-3">
          <button
            type="button"
            onClick={() => setTab('mapa')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'mapa'
                ? 'bg-amber-400 text-stone-950'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            🗺️ Mapa Grande 6.000×6.000
          </button>
          <button
            type="button"
            onClick={() => setTab('locais')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'locais'
                ? 'bg-amber-400 text-stone-950'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            Pesquisar Locais ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('missoes')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'missoes'
                ? 'bg-amber-400 text-stone-950'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            Missões da Cidade ({MISSOES_HISTORIA.length + MISSIONS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('casas')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'casas' ? 'bg-amber-400 text-stone-950' : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            🏠 Imobiliária
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectGps(null);
              onClose();
            }}
            className="ml-auto rounded-lg border border-stone-700 px-3 py-2 text-xs font-medium text-stone-300 hover:bg-stone-800 whitespace-nowrap"
          >
            Limpar Rota GPS
          </button>
        </div>

        {tab === 'mapa' ? (
          <div className="flex flex-1 flex-col items-center overflow-y-auto p-4">
            <canvas ref={mapRef} width={680} height={330} className="h-[232px] w-full max-w-[680px] rounded-lg border border-stone-700" />
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const loc = WORLD_LOCATIONS[0];
                  onSelectGps({ ...loc, name: 'Praia de Porto das Palmeiras', interactX: 1965, interactZ: 1712 });
                  onClose();
                }}
                className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
              >
                🏖️ Praia / Oceano
              </button>
              {REGIONS.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  onClick={() => {
                    const loc = WORLD_LOCATIONS.reduce((best, l) =>
                      Math.hypot(l.x - r.x, l.z - r.z) < Math.hypot(best.x - r.x, best.z - r.z) ? l : best
                    );
                    onSelectGps({ ...loc, name: r.name, interactX: r.gpsX ?? r.x, interactZ: r.gpsZ ?? r.z });
                    onClose();
                  }}
                  className="rounded-md bg-stone-800 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-stone-700"
                >
                  {r.kind === 'favela' ? '🏘️' : '📍'} {r.name} · {Math.round(Math.hypot(r.x - playerX, r.z - playerZ))} m
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {BAIRROS_CEARA.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    const loc = WORLD_LOCATIONS[0];
                    onSelectGps({ ...loc, name: b.nome, interactX: b.x, interactZ: b.z });
                    onClose();
                  }}
                  className="rounded-md bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-800"
                >
                  🪧 Bairro {b.nome} · {Math.round(Math.hypot(b.x - playerX, b.z - playerZ))} m
                </button>
              ))}
            </div>
            <p className="mt-2 text-center text-xs text-stone-400">
              Toque numa cidade ou bairro pra marcar a rota no GPS. Rodovias ligam Vila Brasil, Porto das
              Palmeiras, Santa Rita do Sertão e Serra Verde.
            </p>
          </div>
        ) : tab === 'casas' ? (
          <div className="flex-1 space-y-2 overflow-y-auto p-6 pt-4">
            <p className="text-sm text-stone-300">
              Seu dinheiro: <b className="text-emerald-300">R$ {cash.toLocaleString('pt-BR')}</b> ·
              Casa comprada tem cama pra dormir/salvar, garagem e placa com seu nome.
            </p>
            {WORLD_LOCATIONS.filter((l) => l.category === 'moradia').map((loc) => {
              const owned = ownedHouses.includes(loc.id);
              const price = housePrice(loc);
              return (
                <div key={loc.id} className="flex items-center justify-between gap-3 rounded-lg border border-stone-800 bg-stone-900/90 p-3.5">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-white">
                      {owned ? '🏠 Casa de IIBERTOX' : loc.name}
                    </h3>
                    <p className="text-xs text-stone-400">
                      {Math.round(distance2D(playerX, playerZ, loc.x, loc.z))}m · {owned ? 'Sua casa!' : `À VENDA R$ ${price.toLocaleString('pt-BR')}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {!owned && (
                      <button type="button" onClick={() => onBuyHouse(loc.id)}
                        className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-black text-stone-950 hover:bg-amber-300 whitespace-nowrap">
                        Comprar
                      </button>
                    )}
                    <button type="button" onClick={() => { onSelectGps(loc); onClose(); }}
                      className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-stone-950 hover:bg-cyan-400 whitespace-nowrap">
                      GPS
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : tab === 'locais' ? (
          <div className="flex flex-1 flex-col overflow-hidden p-6 pt-4">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="relative flex-1">
                <span className="sr-only">Pesquisar local na cidade</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar Banco do Brasil, Hospital, Vale Gás, Roupas, Tattoo..."
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 py-2.5 pl-10 pr-4 text-sm text-white placeholder-stone-500 focus:border-amber-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="mb-4 flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    category === cat.id
                      ? 'bg-cyan-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-stone-400">
                  Nenhum local encontrado para "{query}".
                </p>
              ) : (
                filtered.map((loc) => {
                  const dist = Math.round(
                    distance2D(playerX, playerZ, loc.interactX, loc.interactZ)
                  );
                  return (
                    <div
                      key={loc.id}
                      className="flex items-center justify-between gap-4 rounded-lg border border-stone-800 bg-stone-900/90 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-amber-400" />
                          <h3 className="truncate font-semibold text-white">{loc.name}</h3>
                          <span className="font-mono-num text-xs text-stone-400">
                            · {dist}m
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-stone-400">{loc.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectGps(loc);
                          onClose();
                        }}
                        className="shrink-0 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-cyan-400 whitespace-nowrap"
                      >
                        Ir até lá
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 space-y-3 overflow-y-auto p-6">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-4">
              <div>
                <h3 className="font-semibold text-emerald-300">Gerar Missão Dinâmica na Cidade</h3>
                <p className="mt-0.5 text-xs text-stone-300">
                  Cria um novo contrato com marcador no minimapa, cutscene e diálogo dublado em português.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onStartDynamicMission();
                  onClose();
                }}
                className="shrink-0 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-emerald-300 whitespace-nowrap"
              >
                Gerar Missão Dinâmica
              </button>
            </div>

            {[...MISSOES_HISTORIA, ...MISSIONS].map((m) => {
              const isActive = activeMission?.id === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-4 rounded-lg border p-4 ${
                    isActive
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-stone-800 bg-stone-900/90'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Target className="h-4 w-4 text-amber-400" />
                      <h3 className="font-semibold text-white">{m.title}</h3>
                      <span className="font-mono-num text-xs font-bold text-emerald-400">
                        +R$ {m.rewardCash}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-400">
                      Contratante: {m.giver} · {m.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMission(m.id);
                      onClose();
                    }}
                    className={`shrink-0 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap ${
                      isActive
                        ? 'bg-stone-700 text-stone-200'
                        : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                    }`}
                  >
                    {isActive ? 'Em Andamento' : 'Iniciar Missão'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
