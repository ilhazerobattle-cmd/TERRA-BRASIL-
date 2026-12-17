import {
  CharacterActionState,
  JobId,
  JobProgress,
  VehicleKind,
} from './types';
import { WORLD_LOCATIONS } from './worldData';

export type JobKind =
  | 'resgate' // médico SAMU
  | 'incendio' // bombeiro
  | 'patrulha' // policial
  | 'veiculo_passageiro' // mototáxi, táxi, ônibus
  | 'veiculo_entrega' // entregador de app
  | 'ape'; // ir ao local/NPC e trabalhar com animação

export interface JobDef {
  id: JobId;
  name: string;
  icon: string;
  description: string;
  kind: JobKind;
  /** Local base do trabalho no mapa. */
  baseLocationId: string;
  /** Veículo exigido (quando o trabalho é de veículo). */
  vehicleKind?: VehicleKind;
  vehicleName?: string;
  uniform: { shirt: string; pants: string; hat?: string };
  payBase: number;
  xpPerCall: number;
  /** Animação de trabalho a pé. */
  action: CharacterActionState;
  actionLabel: string;
  /** Segundos da ação de trabalho. */
  actionSeconds: number;
}

export const JOB_DEFS: JobDef[] = [
  {
    id: 'medico',
    name: 'Médico SAMU 192',
    icon: '🚑',
    description: 'Atenda chamados, salve pacientes caídos e leve de ambulância ao hospital.',
    kind: 'resgate',
    baseLocationId: 'hospital',
    vehicleKind: 'ambulancia',
    vehicleName: 'Ambulância SAMU',
    uniform: { shirt: '#f8fafc', pants: '#0f766e', hat: '#dc2626' },
    payBase: 420,
    xpPerCall: 34,
    action: 'salvar_pessoa',
    actionLabel: 'Salvar pessoa',
    actionSeconds: 4.5,
  },
  {
    id: 'bombeiro',
    name: 'Bombeiro 193',
    icon: '🚒',
    description: 'Apague incêndios em casas e prédios com a mangueira do caminhão.',
    kind: 'incendio',
    baseLocationId: 'bombeiros',
    vehicleKind: 'bombeiro',
    vehicleName: 'Caminhão de Bombeiros',
    uniform: { shirt: '#b91c1c', pants: '#7f1d1d', hat: '#facc15' },
    payBase: 460,
    xpPerCall: 36,
    action: 'apagar_fogo',
    actionLabel: 'Apagar o fogo',
    actionSeconds: 6,
  },
  {
    id: 'policial',
    name: 'Policial Militar',
    icon: '🚓',
    description: 'Patrulhe a cidade de viatura e aborde suspeitos.',
    kind: 'patrulha',
    baseLocationId: 'delegacia',
    vehicleKind: 'policia',
    vehicleName: 'Viatura PM',
    uniform: { shirt: '#1e293b', pants: '#0f172a', hat: '#1e3a8a' },
    payBase: 380,
    xpPerCall: 30,
    action: 'abordar',
    actionLabel: 'Abordar suspeito',
    actionSeconds: 3.5,
  },
  {
    id: 'entregador',
    name: 'Entregador de Aplicativo',
    icon: '🛵',
    description: 'Pegue o pedido no mercadinho e entregue de moto na casa do cliente.',
    kind: 'veiculo_entrega',
    baseLocationId: 'mercadinho',
    vehicleKind: 'moto',
    vehicleName: 'Moto de Entrega',
    uniform: { shirt: '#ea580c', pants: '#1e293b', hat: '#ea580c' },
    payBase: 180,
    xpPerCall: 22,
    action: 'entregar_caixa',
    actionLabel: 'Entregar pedido',
    actionSeconds: 2.5,
  },
  {
    id: 'mototaxi',
    name: 'Mototáxi',
    icon: '🏍️',
    description: 'Leve passageiros de moto pela cidade, rápido e barato.',
    kind: 'veiculo_passageiro',
    baseLocationId: 'shopping',
    vehicleKind: 'moto',
    vehicleName: 'Moto do Mototáxi',
    uniform: { shirt: '#facc15', pants: '#1e293b', hat: '#facc15' },
    payBase: 160,
    xpPerCall: 20,
    action: 'trabalhar',
    actionLabel: 'Embarcar passageiro',
    actionSeconds: 2,
  },
  {
    id: 'taxista',
    name: 'Taxista',
    icon: '🚕',
    description: 'Corrida de táxi com passageiro, do ponto até o destino.',
    kind: 'veiculo_passageiro',
    baseLocationId: 'shopping',
    vehicleKind: 'taxi',
    vehicleName: 'Táxi',
    uniform: { shirt: '#e2e8f0', pants: '#334155' },
    payBase: 220,
    xpPerCall: 24,
    action: 'trabalhar',
    actionLabel: 'Embarcar passageiro',
    actionSeconds: 2,
  },
  {
    id: 'motorista_onibus',
    name: 'Motorista de Van/Ônibus',
    icon: '🚐',
    description: 'Transporte passageiros entre a escola, o centro e os bairros.',
    kind: 'veiculo_passageiro',
    baseLocationId: 'escola',
    vehicleKind: 'van_onibus',
    vehicleName: 'Van Escolar',
    uniform: { shirt: '#0284c7', pants: '#1e293b' },
    payBase: 260,
    xpPerCall: 26,
    action: 'trabalhar',
    actionLabel: 'Embarcar passageiros',
    actionSeconds: 2.5,
  },
  {
    id: 'mecanico',
    name: 'Mecânico',
    icon: '🔧',
    description: 'Conserte motor, freio e suspensão na oficina.',
    kind: 'ape',
    baseLocationId: 'oficina',
    uniform: { shirt: '#334155', pants: '#1e293b', hat: '#f97316' },
    payBase: 240,
    xpPerCall: 26,
    action: 'mexer_motor',
    actionLabel: 'Mexer no motor',
    actionSeconds: 4,
  },
  {
    id: 'frentista',
    name: 'Frentista de Posto',
    icon: '⛽',
    description: 'Abasteça os carros no Posto BR e confira óleo e água.',
    kind: 'ape',
    baseLocationId: 'posto',
    uniform: { shirt: '#16a34a', pants: '#14532d', hat: '#16a34a' },
    payBase: 170,
    xpPerCall: 20,
    action: 'trabalhar',
    actionLabel: 'Abastecer carro',
    actionSeconds: 3.5,
  },
  {
    id: 'carteiro',
    name: 'Carteiro dos Correios',
    icon: '📬',
    description: 'Pegue as encomendas nos Correios e entregue nas casas.',
    kind: 'ape',
    baseLocationId: 'correios',
    uniform: { shirt: '#facc15', pants: '#1d4ed8', hat: '#facc15' },
    payBase: 190,
    xpPerCall: 22,
    action: 'entregar_caixa',
    actionLabel: 'Entregar encomenda',
    actionSeconds: 2.5,
  },
  {
    id: 'gari',
    name: 'Coletor de Lixo (Gari)',
    icon: '🧹',
    description: 'Varra as ruas e deixe a Vila Brasil limpa.',
    kind: 'ape',
    baseLocationId: 'sine',
    uniform: { shirt: '#f97316', pants: '#9a3412', hat: '#f97316' },
    payBase: 150,
    xpPerCall: 18,
    action: 'varrer',
    actionLabel: 'Varrer a rua',
    actionSeconds: 4,
  },
  {
    id: 'ambulante',
    name: 'Vendedor Ambulante',
    icon: '🍧',
    description: 'Venda água, picolé e lanche na praça e na orla.',
    kind: 'ape',
    baseLocationId: 'shopping',
    uniform: { shirt: '#06b6d4', pants: '#f97316', hat: '#facc15' },
    payBase: 140,
    xpPerCall: 18,
    action: 'trabalhar',
    actionLabel: 'Vender pro cliente',
    actionSeconds: 3,
  },
  {
    id: 'pedreiro',
    name: 'Pedreiro',
    icon: '🧱',
    description: 'Levante parede e reboco nas obras das casas.',
    kind: 'ape',
    baseLocationId: 'casa_joao_pedreiro',
    uniform: { shirt: '#d6d3d1', pants: '#57534e', hat: '#facc15' },
    payBase: 230,
    xpPerCall: 25,
    action: 'martelar',
    actionLabel: 'Trabalhar na obra',
    actionSeconds: 4.5,
  },
  {
    id: 'eletricista',
    name: 'Eletricista',
    icon: '⚡',
    description: 'Conserte a fiação e o quadro de luz das casas e lojas.',
    kind: 'ape',
    baseLocationId: 'valegas',
    uniform: { shirt: '#1d4ed8', pants: '#1e293b', hat: '#facc15' },
    payBase: 250,
    xpPerCall: 26,
    action: 'trabalhar',
    actionLabel: 'Consertar a fiação',
    actionSeconds: 4,
  },
  {
    id: 'encanador',
    name: 'Encanador',
    icon: '🚿',
    description: 'Desentupa cano e conserte vazamento nas casas.',
    kind: 'ape',
    baseLocationId: 'loja_agua',
    uniform: { shirt: '#0ea5e9', pants: '#334155' },
    payBase: 210,
    xpPerCall: 23,
    action: 'mexer_motor',
    actionLabel: 'Consertar o cano',
    actionSeconds: 4,
  },
  {
    id: 'professor',
    name: 'Professor(a)',
    icon: '📚',
    description: 'Dê aula na Escola Municipal Vila Brasil.',
    kind: 'ape',
    baseLocationId: 'escola',
    uniform: { shirt: '#7c3aed', pants: '#1e293b' },
    payBase: 200,
    xpPerCall: 24,
    action: 'ensinar',
    actionLabel: 'Dar aula',
    actionSeconds: 5,
  },
  {
    id: 'garcom',
    name: 'Garçom / Lanchonete',
    icon: '🍔',
    description: 'Sirva os clientes no mercadinho e na praça de alimentação.',
    kind: 'ape',
    baseLocationId: 'mercadinho',
    uniform: { shirt: '#f8fafc', pants: '#18181b' },
    payBase: 160,
    xpPerCall: 20,
    action: 'trabalhar',
    actionLabel: 'Servir o cliente',
    actionSeconds: 3,
  },
  {
    id: 'barbeiro',
    name: 'Barbeiro',
    icon: '💈',
    description: 'Corte na régua e degradê na Barbearia do Cria.',
    kind: 'ape',
    baseLocationId: 'barbearia',
    uniform: { shirt: '#18181b', pants: '#334155', hat: '#38bdf8' },
    payBase: 180,
    xpPerCall: 21,
    action: 'trabalhar',
    actionLabel: 'Cortar o cabelo',
    actionSeconds: 4,
  },
];

export function getJobDef(id: JobId): JobDef {
  return JOB_DEFS.find((j) => j.id === id) ?? JOB_DEFS[0];
}

export function jobLevelFromXp(xp: number): number {
  return 1 + Math.floor(Math.max(0, xp) / 100);
}

export function jobPayForLevel(payBase: number, level: number): number {
  return Math.round(payBase * (1 + (Math.max(1, level) - 1) * 0.12));
}

/** Aplica um chamado concluído ao progresso salvo (puro, testável). */
export function applyJobCompletion(
  progress: Record<string, JobProgress> | undefined,
  jobId: JobId,
  xpGain: number
): { jobs: Record<string, JobProgress>; entry: JobProgress; leveledUp: boolean } {
  const jobs: Record<string, JobProgress> = { ...(progress ?? {}) };
  const prev = jobs[jobId] ?? { xp: 0, level: 1, done: 0 };
  const xp = prev.xp + xpGain;
  const level = jobLevelFromXp(xp);
  const entry: JobProgress = { xp, level, done: prev.done + 1 };
  jobs[jobId] = entry;
  return { jobs, entry, leveledUp: level > prev.level };
}

export interface JobTargetSpot {
  name: string;
  x: number;
  z: number;
  locationId?: string;
}

/** Pontos de chamado pela cidade (frente dos locais + praça/orla). */
export function jobTargetSpots(): JobTargetSpot[] {
  const spots: JobTargetSpot[] = WORLD_LOCATIONS.filter(
    (l) => l.id !== 'aeroporto' && Math.hypot(l.x, l.z) < 300
  ).map((l) => ({
    name: l.name,
    x: l.interactX,
    z: l.interactZ,
    locationId: l.id,
  }));
  spots.push(
    { name: 'Praça Central', x: 8, z: 10 },
    { name: 'Praça Central', x: -9, z: -9 },
    { name: 'Orla da Praia', x: 18, z: 92 },
    { name: 'Orla da Praia', x: -20, z: 92 },
    { name: 'Avenida Central', x: 3, z: -30 },
    { name: 'Avenida Central', x: -3, z: 34 }
  );
  return spots;
}

/** Escolha determinística de alvo (seed = número do chamado). */
export function pickJobSpot(seed: number, avoidLocationId?: string): JobTargetSpot {
  const spots = jobTargetSpots().filter((s) => s.locationId !== avoidLocationId);
  const idx = Math.abs(Math.floor(seed * 2654435761) % spots.length);
  return spots[idx];
}

/** Casas/prédios que podem pegar fogo (frente do prédio). */
export function fireSpots(): JobTargetSpot[] {
  const ids = [
    'casa_dona_cida',
    'casa_seu_nilo',
    'casa_familia_santos',
    'casa_joao_pedreiro',
    'mercadinho',
    'valegas',
    'loja_agua',
    'farmacia',
    'roupas',
    'barbearia',
  ];
  return WORLD_LOCATIONS.filter((l) => ids.includes(l.id)).map((l) => ({
    name: l.name,
    x: l.interactX,
    z: l.interactZ,
    locationId: l.id,
  }));
}

export function pickFireSpot(seed: number): JobTargetSpot {
  const spots = fireSpots();
  const idx = Math.abs(Math.floor(seed * 40503 + 7) % spots.length);
  return spots[idx];
}
