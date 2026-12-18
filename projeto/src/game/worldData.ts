import {
  CharacterCustomization,
  MissionDef,
  PlayerProfile,
  RadioStationDef,
  ShopItem,
  WorldLocation,
} from './types';

export const VERSION_MARK = 'terra-brasil sertao-de-verdade · 18/12';

export const WORLD_HALF_EXTENT = 3000; // mundo 6.000 x 6.000 m
export const ROAD_COORDS = [-60, 0, 60] as const;
export const ROAD_HALF_WIDTH = 5.5;
export const SIDEWALK_WIDTH = 2.5;

/**
 * ESTACIONAMENTO (correção 17/12, "por que os carros tá na calçada?"):
 * carro parado SÓ em vaga marcada (pad de asfalto com linhas) ou na
 * pista/pátio próprio (aeroporto, água). O grosso dos carros virou
 * trânsito PASSANDO com motorista; estacionado solto na calçada,
 * calçadão, praça ou no meio da faixa não existe mais.
 * `bayAxis` = eixo ao longo do qual as vagas se enfileiram.
 */
export interface ParkingPad {
  id: string; x: number; z: number; w: number; d: number;
  bayAxis: 'x' | 'z'; bays: number; existing?: boolean;
}
export const PARKING_PADS: ParkingPad[] = [
  // Shopping Vila Brasil (pad já existia; vagas perpendiculares)
  { id: 'shopping', x: 28, z: -8, w: 30, d: 7, bayAxis: 'x', bays: 8, existing: true },
  // Pátios de serviço na frente dos prédios (fora da calçada/rua)
  { id: 'delegacia', x: -68.7, z: -24, w: 6.6, d: 17, bayAxis: 'z', bays: 2 },
  { id: 'hospital', x: -68.3, z: 24, w: 5.8, d: 17, bayAxis: 'z', bays: 2 },
  { id: 'bombeiros', x: 68.3, z: 24, w: 5.6, d: 19, bayAxis: 'z', bays: 1 },
  // Vaga de moto na rua da base do Morro (beira do asfalto, fora do calçadão)
  { id: 'moto_morro', x: 238, z: -44.5, w: 8, d: 3, bayAxis: 'x', bays: 2 },
  // Uma vaga marcada por cidade/vilarejo (ao lado da rua principal)
  { id: 'porto', x: 1828.8, z: 1704, w: 6.6, d: 14, bayAxis: 'z', bays: 2 },
  { id: 'sertao', x: -1828.8, z: -1736, w: 6.6, d: 14, bayAxis: 'z', bays: 2 },
  { id: 'serra', x: -1711.2, z: 1604, w: 6.6, d: 14, bayAxis: 'z', bays: 2 },
  { id: 'esperanca', x: 908.8, z: -14, w: 6.6, d: 14, bayAxis: 'z', bays: 2 },
  { id: 'cruzeiro', x: 38.8, z: -966, w: 6.6, d: 14, bayAxis: 'z', bays: 2 },
];

export interface ParkedVehicleSpec {
  id: string; kind: string; name: string;
  x: number; z: number; yaw: number; color: string;
  /** pad de vaga marcada, ou 'pista' (aeroporto) / 'agua' (lancha) */
  spot: string;
}
/** Poucos estacionados, todos em vaga marcada (auditado em teste). */
export const PARKED_VEHICLES: ParkedVehicleSpec[] = [
  // Shopping: vagas marcadas do estacionamento
  { id: 'veh_taxi_1', kind: 'taxi', name: 'Táxi do Ponto', x: 17.3, z: -8, yaw: Math.PI, color: '#c2a95c', spot: 'shopping' },
  { id: 'veh_gol_1', kind: 'carro_gol', name: 'Gol Quadrado Prata', x: 24.5, z: -8, yaw: Math.PI, color: '#cbd5e1', spot: 'shopping' },
  { id: 'veh_sport_1', kind: 'carro_esportivo', name: 'Esportiva Vermelha', x: 31.7, z: -8, yaw: Math.PI, color: '#c8102e', spot: 'shopping' },
  { id: 'veh_moto_entrega', kind: 'moto', name: 'Moto de Entrega', x: 35.3, z: -8, yaw: Math.PI, color: '#a06a44', spot: 'shopping' },
  { id: 'veh_van_1', kind: 'van_onibus', name: 'Van Escolar', x: 38.9, z: -8, yaw: Math.PI, color: '#5d7a8c', spot: 'shopping' },
  // Serviço: pátio próprio com vaga (policial em pé do lado, não sentado)
  { id: 'veh_pm_1', kind: 'policia', name: 'Viatura Polícia Militar', x: -68.7, z: -28.5, yaw: Math.PI / 2, color: '#1e293b', spot: 'delegacia' },
  { id: 'veh_pm_2', kind: 'policia', name: 'Viatura Patrulha Centro', x: -68.7, z: -19.5, yaw: Math.PI / 2, color: '#1e293b', spot: 'delegacia' },
  { id: 'veh_samu_1', kind: 'ambulancia', name: 'Ambulância SAMU 192', x: -68.3, z: 19.5, yaw: Math.PI / 2, color: '#f8fafc', spot: 'hospital' },
  { id: 'veh_bombeiro_1', kind: 'bombeiro', name: 'Caminhão de Bombeiros 193', x: 68.3, z: 24, yaw: 0, color: '#b04a3e', spot: 'bombeiros' },
  // Morro: moto na vaga da rua da base (calçadão livre)
  { id: 'veh_moto_morro', kind: 'moto', name: 'Moto do Morro', x: 238, z: -44.5, yaw: Math.PI / 2, color: '#b04a3e', spot: 'moto_morro' },
  // Regiões: 1 carro por cidade/vilarejo, na vaga marcada
  { id: 'veh_suv_praia', kind: 'carro_suv', name: 'SUV do Porto', x: 1828.8, z: 1700.5, yaw: -Math.PI / 2, color: '#5d8296', spot: 'porto' },
  { id: 'veh_sedan_sertao', kind: 'carro_gol', name: 'Sedã Vermelho do Sertão', x: -1828.8, z: -1739.5, yaw: Math.PI / 2, color: '#b04a3e', spot: 'sertao' },
  { id: 'veh_suv_serra', kind: 'carro_suv', name: 'SUV Serra Verde', x: -1711.2, z: 1600.5, yaw: -Math.PI / 2, color: '#5c7a52', spot: 'serra' },
  { id: 'veh_sedan_esperanca', kind: 'carro_gol', name: 'Sedã Vila Esperança', x: 908.8, z: -17.5, yaw: -Math.PI / 2, color: '#7a6d8c', spot: 'esperanca' },
  { id: 'veh_pickup_cruzeiro', kind: 'picape', name: 'Picape Alto do Cruzeiro', x: 38.8, z: -969.5, yaw: -Math.PI / 2, color: '#b45309', spot: 'cruzeiro' },
  // Bicicletas pedaláveis (v3.0): casa do Cauã, escola, feira, rodoviária, praia e sertão
  { id: 'veh_bike_caua', kind: 'bicicleta', name: 'Bicicleta do Cauã', x: 48, z: -35.5, yaw: Math.PI / 2, color: '#b91c1c', spot: 'bicicletario' },
  { id: 'veh_bike_escola', kind: 'bicicleta', name: 'Bicicleta da Escola', x: 18, z: -38.6, yaw: Math.PI / 2, color: '#1d4ed8', spot: 'bicicletario' },
  { id: 'veh_bike_feira', kind: 'bicicleta', name: 'Bicicleta da Feira', x: -50, z: -66.7, yaw: 0, color: '#16a34a', spot: 'bicicletario' },
  { id: 'veh_bike_rodoviaria', kind: 'bicicleta', name: 'Bicicleta da Rodoviária', x: 13.5, z: 86, yaw: Math.PI, color: '#d97706', spot: 'bicicletario' },
  { id: 'veh_bike_praia', kind: 'bicicleta', name: 'Bicicleta da Beira-Mar', x: 1908, z: 1700, yaw: Math.PI / 2, color: '#0891b2', spot: 'bicicletario' },
  { id: 'veh_bike_sertao', kind: 'bicicleta', name: 'Bicicleta do Sertão', x: -1736, z: -1644, yaw: -Math.PI / 2, color: '#92400e', spot: 'bicicletario' },
  // Aeroporto e água (pátio próprio)
  { id: 'veh_heli_1', kind: 'helicoptero', name: 'Helicóptero Águia BR (jeremy)', x: 86, z: -28, yaw: -Math.PI / 2, color: '#55688a', spot: 'pista' },
  { id: 'veh_plane_1', kind: 'aviao', name: 'Jato Vila Brasil (jeremy)', x: 88, z: -56, yaw: Math.PI, color: '#f8fafc', spot: 'pista' },
  { id: 'veh_lancha_praia', kind: 'lancha', name: 'Lancha Copacabana do Porto', x: 2095, z: 1712, yaw: Math.PI / 2, color: '#5d7a8c', spot: 'agua' },
  { id: 'veh_lancha_rio', kind: 'lancha', name: 'Barco do Rio Claro', x: 60, z: 620, yaw: Math.PI / 2, color: '#5c7a52', spot: 'agua' },
];

export const DEFAULT_CUSTOMIZATION: CharacterCustomization = {
  skinTone: '#b87a52',
  hairStyle: 'degrade',
  hairColor: '#1b1817',
  outfit: 'selecao',
  pants: 'bermuda_cargo',
  accessory: 'juliete',
  tattoo: 'none',
};

export const DEFAULT_PROFILE: PlayerProfile = {
  cash: 1500,
  bankBalance: 3200,
  hp: 100,
  maxHp: 100,
  armor: 25,
  stamina: 100,
  ammo: 36,
  gasCanisters: 0,
  waterBottles: 1,
  medkits: 1,
  wantedStars: 0,
  wantedDecayTimer: 0,
  completedMissions: [],
  ownedItems: [
    'outfit_selecao',
    'pants_bermuda_cargo',
    'hair_degrade',
    'acc_juliete',
  ],
  customization: { ...DEFAULT_CUSTOMIZATION },
  totalRobberies: 0,
  totalEarned: 0,
  totalSpent: 0,
  jobs: {},
  ownedHouses: ['casa_caua'],
  spawnHouseId: 'casa_caua',
  garageVehicle: null,
  weapons: ['pistola'],
  currentWeapon: 'pistola',
  respect: 0,
  deaths: 0,
  arrests: 0,
  prisonRemaining: 0,
  prisonBail: 0,
  prisonStars: 0,
};


/** Cidades e vilarejos do mapa grande (nomes brasileiros originais). */
export interface RegionDef {
  name: string;
  x: number;
  z: number;
  radius: number;
  kind: 'cidade' | 'vilarejo' | 'favela';
  /** Ponto do GPS quando difere do centro (entrada da favela). */
  gpsX?: number;
  gpsZ?: number;
}

export const REGIONS: RegionDef[] = [
  { name: 'Vila Brasil', x: 0, z: 0, radius: 300, kind: 'cidade' },
  { name: 'Porto das Palmeiras', x: 1820, z: 1720, radius: 320, kind: 'cidade' },
  { name: 'Santa Rita do Sertão', x: -1820, z: -1720, radius: 320, kind: 'cidade' },
  { name: 'Serra Verde', x: -1720, z: 1620, radius: 320, kind: 'cidade' },
  { name: 'Vila Esperança', x: 900, z: -30, radius: 190, kind: 'vilarejo' },
  { name: 'Alto do Cruzeiro', x: 30, z: -950, radius: 190, kind: 'vilarejo' },
  { name: 'Rio Claro', x: -30, z: 950, radius: 190, kind: 'vilarejo' },
  { name: 'Vila do Peixe', x: 950, z: 1740, radius: 190, kind: 'vilarejo' },
  { name: 'Pedra Branca', x: -950, z: -1740, radius: 190, kind: 'vilarejo' },
  { name: 'Santa Luzia', x: -1740, z: 850, radius: 190, kind: 'vilarejo' },
  // Favela a leste da Vila Brasil, subindo o morro ao norte da Rodovia do Sol
  { name: 'Morro da Esperança', x: 190, z: -92, radius: 125, kind: 'favela', gpsX: 190, gpsZ: -14 },
];

/**
 * FAVELA — Morro da Esperança (pedido do Gilberto 17/12).
 * Morro em terraços ao norte da Rodovia do Sol, a ~190 m do spawn:
 * entrada com arco na rodovia, quadra e vendinha na base, escadaria
 * principal subindo o morro, becos laterais em cada nível, casinhas
 * coloridas empilhadas e laje mirante no topo. A gangue de vermelho
 * guarda os becos; moradores comuns vivem lá também.
 */
export const FAVELA = {
  name: 'Morro da Esperança',
  // Retângulo do morro (dentro dele o chão é o terraço/beco/escadaria)
  x0: 106, x1: 274, z0: -132, z1: -8,
  entranceX: 190, entranceZ: -14,
  stairX: 190, stairHalfW: 3.1, stairZ0: -46, stairZ1: -112, stairTopY: 12.8,
  // Becos leste-oeste em cada nível (z do centro + altura do piso)
  becos: [
    { z: -62, y: 3.2 },
    { z: -78, y: 6.4 },
    { z: -94, y: 9.6 },
    { z: -110, y: 12.8 },
  ],
  quadra: { x0: 146, x1: 172, z0: -36, z1: -14 },
} as const;

/**
 * MORRO SÓLIDO (correção 17/12 19:28, print do Gilberto: "a favela
 * está flutuando"). Antes cada terraço era uma caixa de só 3,5 m de
 * altura: de frente parecia assentado (muros empilhados), mas de
 * lado/trás via-se o vão escuro embaixo da plataforma suspensa — e
 * no LOD do meio as casinhas flutuavam sem terraço nenhum. Agora
 * cada faixa do morro desce até MORRO_BOTTOM (abaixo do terreno e
 * do oceano), nos 3 níveis de LOD: encosta sólida até o chão, sem
 * vão, de qualquer ângulo e distância.
 */
export const MORRO_BOTTOM = -2.5;
export const MORRO_SOLID: { x: number; z: number; w: number; d: number; topY: number }[] = [
  { x: 190, z: -27, w: 172, d: 38, topY: 0 }, // base: quadra/calçadão/lojas
  { x: 190, z: -52.8, w: 168, d: 14, topY: 0 }, // faixa das casas da base
  { x: 190, z: -62, w: 168, d: 5.2, topY: 3.2 }, // beco 1
  { x: 190, z: -70, w: 168, d: 11.6, topY: 3.2 }, // terraço 2
  { x: 190, z: -78, w: 168, d: 5.2, topY: 6.4 }, // beco 2
  { x: 190, z: -86, w: 168, d: 11.6, topY: 6.4 }, // terraço 3
  { x: 190, z: -94, w: 168, d: 5.2, topY: 9.6 }, // beco 3
  { x: 190, z: -102, w: 168, d: 11.6, topY: 9.6 }, // terraço 4
  { x: 190, z: -110, w: 168, d: 5.2, topY: 12.8 }, // beco 4
  { x: 190, z: -121, w: 168, d: 22.4, topY: 12.8 }, // topo/mirante
];

/** Altura do piso da escadaria principal num z (sobe pro norte,
 *  alinhada com o piso de cada beco: 3,2 / 6,4 / 9,6 / 12,8). */
export function favelaStairY(z: number): number {
  const t = Math.max(0, Math.min(1, (FAVELA.stairZ0 - z) / 64));
  return t * FAVELA.stairTopY;
}

export interface FavelaHouse {
  x: number; z: number; w: number; d: number;
  baseY: number; h: number;
  color: string; accent: string;
  waterTank: boolean; clothesline: boolean;
}

// Estilo da foto do Gilberto (17/12): tijolo aparente, bloco de
// concreto cinza sem reboco, bege apagado e um azul/verde/vermelho
// pontual. Nada de casinha colorida de brinquedo.
const FAVELA_COLORS = [
  '#9a5a40', '#8d8578', '#a06a4a', '#7e7a72', '#b09a7d', '#8a4f3a',
  '#6f7d74', '#97826a', '#7a5c48', '#5f707c', '#a38b6d', '#8d6a52',
  '#767268', '#9c6b4f', '#6b7a6a', '#857468',
];
const FAVELA_ACCENTS = ['#5c4033', '#4a4a44', '#6b4a35', '#3f4a44', '#5a4632', '#44403c'];

/** Casinhas empilhadas em 4 terraços + fileira do topo (determinístico). */
export const FAVELA_HOUSES: FavelaHouse[] = (() => {
  const houses: FavelaHouse[] = [];
  let seed = 17122026;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  // Faixas de casas entre os becos: [zSul, zNorte, baseY]
  const bands: [number, number, number][] = [
    [-47, -59.6, 0],
    [-64.4, -75.6, 3.2],
    [-80.4, -91.6, 6.4],
    [-96.4, -107.6, 9.6],
    [-116, -127, 12.8],
  ];
  let idx = 0;
  for (const [zSul, zNorte, baseY] of bands) {
    const depth = Math.abs(zSul - zNorte);
    for (const [xStart, xEnd] of [[110, 184.5], [195.5, 270]] as const) {
      let x = xStart;
      while (x < xEnd - 6) {
        const w = Math.min(xEnd - x, 7.5 + rand() * 3.5);
        const floors = rand() < 0.45 ? 2 : 1;
        houses.push({
          x: x + w / 2,
          z: (zSul + zNorte) / 2,
          w: w - 0.55,
          d: depth - 0.7,
          baseY,
          h: floors === 2 ? 5.6 + rand() * 0.9 : 3.1 + rand() * 0.7,
          color: FAVELA_COLORS[idx % FAVELA_COLORS.length],
          accent: FAVELA_ACCENTS[idx % FAVELA_ACCENTS.length],
          waterTank: rand() < 0.55,
          clothesline: rand() < 0.5,
        });
        idx += 1;
        x += w;
      }
    }
  }
  return houses;
})();

/**
 * AS 20 FAVELAS (v2.7, pedido do Gilberto): Morro da Esperança +
 * 19 comunidades separadas pelo mapa, todas no estilo da foto
 * (tijolo aparente/bloco cinza, laje, telha ondulada, caixa azul),
 * SEM placa na entrada (17/12) e barricada que barra carro/viatura
 * (passagem estreita só pedestre/moto devagar). baseY = altura da
 * plataforma assentada no terreno (auditada fora de rua/água/prédio).
 */
export interface MiniFavela {
  id: string;
  name: string;
  x: number;
  z: number;
  baseY: number;
  gang: boolean;
  seed: number;
}
export const MINI_FAVELAS: MiniFavela[] = [
  { id: 'fav_alemaozinho', name: 'Morro do Alemãozinho', x: -260, z: 180, baseY: 0, gang: true, seed: 11 },
  { id: 'fav_vila_sapo', name: 'Vila do Sapo', x: 320, z: 240, baseY: 5.6, gang: false, seed: 12 },
  { id: 'fav_caixa_agua', name: 'Morro da Caixa d\'Água', x: -340, z: -260, baseY: 0, gang: false, seed: 13 },
  { id: 'fav_beco_ze', name: 'Beco do Zé', x: 420, z: -180, baseY: 4.7, gang: false, seed: 14 },
  { id: 'fav_mirante', name: 'Morro do Mirante', x: -180, z: -330, baseY: 0, gang: false, seed: 15 },
  { id: 'fav_nova_aurora', name: 'Vila Nova Aurora', x: 560, z: 320, baseY: 4.8, gang: false, seed: 16 },
  { id: 'fav_farol', name: 'Morro do Farol', x: 1760, z: 1420, baseY: 0, gang: false, seed: 17 },
  { id: 'fav_rio', name: 'Comunidade do Rio', x: 240, z: 760, baseY: 0, gang: false, seed: 18 },
  { id: 'fav_pedreira', name: 'Morro da Pedreira', x: -620, z: -420, baseY: 0, gang: true, seed: 19 },
  { id: 'fav_vila_porto', name: 'Vila do Porto', x: 1620, z: 1960, baseY: 0, gang: false, seed: 20 },
  { id: 'fav_sol_nascente', name: 'Morro do Sol Nascente', x: 760, z: -320, baseY: 1.5, gang: false, seed: 21 },
  { id: 'fav_beco_laje', name: 'Beco da Laje', x: -760, z: 360, baseY: 0, gang: false, seed: 22 },
  { id: 'fav_cruzeiro', name: 'Morro do Cruzeiro', x: 180, z: -1080, baseY: 0, gang: false, seed: 23 },
  { id: 'fav_esperanca_norte', name: 'Vila Esperança do Norte', x: 1020, z: 180, baseY: 0.4, gang: false, seed: 24 },
  { id: 'fav_antena', name: 'Morro da Antena', x: -420, z: 980, baseY: 3.7, gang: true, seed: 25 },
  { id: 'fav_ponte', name: 'Comunidade da Ponte', x: 120, z: 470, baseY: 2.4, gang: false, seed: 26 },
  { id: 'fav_jardim', name: 'Morro do Jardim', x: -1080, z: -180, baseY: 1.9, gang: false, seed: 27 },
  { id: 'fav_pescador', name: 'Vila do Pescador', x: 1180, z: 1580, baseY: 0, gang: false, seed: 28 },
  { id: 'fav_alto_serra', name: 'Morro Alto da Serra', x: -1560, z: 1420, baseY: 0, gang: true, seed: 29 },
];
export const MINI_FAVELA_W = 64;
export const MINI_FAVELA_D = 44;

export interface MiniFavelaHouse extends FavelaHouse {
  favelaId: string;
  style: 'tijolo' | 'bloco' | 'reboco';
  ondulada: boolean;
}
export const MINI_FAVELA_HOUSES: MiniFavelaHouse[] = (() => {
  const houses: MiniFavelaHouse[] = [];
  for (const f of MINI_FAVELAS) {
    let seed = 17123000 + f.seed * 7919;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    // 3 fileiras em terraços (0 / +2,8 / +5,6), beco central livre
    const rows: [number, number][] = [[9, 0], [-1, 2.8], [-11, 5.6], [-19, 5.6]];
    let idx = 0;
    for (const [zo, ty] of rows) {
      for (const [xStart, xEnd] of [[-31, -3.2], [3.2, 31]] as const) {
        let lx = xStart;
        while (lx < xEnd - 5.5) {
          const w = Math.min(xEnd - lx, 6.5 + rand() * 3);
          const floors = rand() < 0.42 ? 2 : 1;
          houses.push({
            favelaId: f.id,
            x: f.x + lx + w / 2,
            z: f.z + zo,
            w: w - 0.35, // encostadas, sem vão pra atravessar
            d: zo === -19 ? 5.4 : 8.6,
            baseY: f.baseY + ty,
            h: floors === 2 ? 5.6 + rand() * 0.9 : 3.1 + rand() * 0.7,
            color: FAVELA_COLORS[idx % FAVELA_COLORS.length],
            accent: FAVELA_ACCENTS[idx % FAVELA_ACCENTS.length],
            waterTank: rand() < 0.6,
            clothesline: rand() < 0.45,
            style: idx % 9 < 4 ? 'tijolo' : idx % 9 < 7 ? 'bloco' : 'reboco',
            ondulada: idx % 3 === 0,
          });
          idx += 1;
          lx += w;
        }
      }
    }
  }
  return houses;
})();

/** Rodovias que ligam as cidades (segmentos retos, dirigíveis). */
export interface HighwayDef {
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export const HIGHWAYS: HighwayDef[] = [
  { name: 'Rodovia do Sol', x1: -2400, z1: 0, x2: 2400, z2: 0 },
  { name: 'Rodovia Central', x1: 0, z1: -2400, x2: 0, z2: 2400 },
  { name: 'Estrada das Palmeiras', x1: 1900, z1: 0, x2: 1900, z2: 1800 },
  { name: 'Estrada do Litoral', x1: 0, z1: 1800, x2: 1900, z2: 1800 },
  { name: 'Estrada do Sertão', x1: -1900, z1: -1800, x2: 0, z2: -1800 },
  { name: 'Estrada da Caatinga', x1: -1900, z1: -1800, x2: -1900, z2: 0 },
  { name: 'Estrada da Serra', x1: -1800, z1: 0, x2: -1800, z2: 1700 },
  { name: 'Estrada da Floresta', x1: -1800, z1: 1700, x2: 0, z2: 1700 },
];

/** Rio que corta o mapa (ponte onde a rodovia cruza). */
export const RIVER = { z0: 580, z1: 660, bridgesX: [0, 1900, -1800] };

function extraLoc(
  partial: Partial<WorldLocation> &
    Pick<WorldLocation, 'id' | 'name' | 'shortName' | 'category' | 'x' | 'z' | 'interactX' | 'interactZ'>
): WorldLocation {
  return {
    description: `${partial.name} — porta automática de vidro, entre andando.`,
    width: 12,
    depth: 10,
    height: 6,
    primaryColor: '#f1f5f9',
    accentColor: '#16a34a',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
    ...partial,
  };
}

export const WORLD_LOCATIONS: WorldLocation[] = [
  {
    id: 'banco',
    name: 'Banco do Brasil',
    shortName: 'Banco BR',
    category: 'banco',
    shopType: 'banco',
    description: 'Agência central para depósitos, saques ou grande assalto ao cofre.',
    x: -24,
    z: -24,
    width: 18,
    depth: 16,
    height: 15,
    interactX: -14,
    interactZ: -14,
    primaryColor: '#facc15',
    accentColor: '#1d4ed8',
    robbable: true,
    robPayoutMin: 2800,
    robPayoutMax: 5200,
    robStars: 3,
  },
  {
    id: 'shopping',
    name: 'Shopping Vila Brasil',
    shortName: 'Shopping',
    category: 'loja',
    shopType: 'shopping',
    description: 'Centro comercial completo com praça, eletrônicos, joalheria e segurança.',
    x: 28,
    z: -26,
    width: 24,
    depth: 20,
    height: 14,
    interactX: 16,
    interactZ: -14,
    primaryColor: '#e2e8f0',
    accentColor: '#0f766e',
    robbable: true,
    robPayoutMin: 1600,
    robPayoutMax: 3000,
    robStars: 2,
  },
  {
    id: 'mercadinho',
    name: 'Mercadinho do Zé',
    shortName: 'Mercadinho',
    category: 'loja',
    shopType: 'mercadinho',
    description: 'Coxinha, guaraná, pão na chapa e caixa rápido do bairro.',
    x: -22,
    z: 22,
    width: 12,
    depth: 10,
    height: 6,
    interactX: -14,
    interactZ: 15,
    primaryColor: '#fb923c',
    accentColor: '#16a34a',
    robbable: true,
    robPayoutMin: 450,
    robPayoutMax: 950,
    robStars: 1,
  },
  {
    id: 'valegas',
    name: 'Vale Gás Express',
    shortName: 'Vale Gás',
    category: 'loja',
    shopType: 'valegas',
    description: 'Depósito de botijões P13, entregas rápidas pela cidade e serviço.',
    x: 22,
    z: 22,
    width: 12,
    depth: 10,
    height: 5.5,
    interactX: 14,
    interactZ: 15,
    primaryColor: '#38bdf8',
    accentColor: '#f97316',
    robbable: true,
    robPayoutMin: 500,
    robPayoutMax: 1100,
    robStars: 1,
  },
  {
    id: 'loja_agua',
    name: 'Loja de Água Cristalina',
    shortName: 'Loja Água',
    category: 'loja',
    shopType: 'loja_agua',
    description: 'Galões de 20L, água mineral gelada e reposição total de fôlego.',
    x: 22,
    z: 42,
    width: 10,
    depth: 9,
    height: 5,
    interactX: 15,
    interactZ: 42,
    primaryColor: '#0ea5e9',
    accentColor: '#e0f2fe',
    robbable: true,
    robPayoutMin: 300,
    robPayoutMax: 650,
    robStars: 1,
  },
  {
    id: 'farmacia',
    name: 'Farmácia Popular',
    shortName: 'Farmácia',
    category: 'saude',
    shopType: 'farmacia',
    description: 'Remédios, kits médicos de emergência e coletes protetores.',
    x: -22,
    z: 42,
    width: 11,
    depth: 9,
    height: 5.5,
    interactX: -14,
    interactZ: 42,
    primaryColor: '#f8fafc',
    accentColor: '#ef4444',
    robbable: true,
    robPayoutMin: 400,
    robPayoutMax: 850,
    robStars: 1,
  },
  {
    id: 'hospital',
    name: 'Hospital Municipal SAMU',
    shortName: 'Hospital',
    category: 'saude',
    shopType: 'hospital',
    description: 'Pronto-socorro 24h com ambulâncias SAMU e atendimento imediato.',
    x: -82,
    z: 24,
    width: 22,
    depth: 18,
    height: 12,
    interactX: -69,
    interactZ: 24,
    primaryColor: '#f1f5f9',
    accentColor: '#dc2626',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'delegacia',
    name: 'Delegacia Polícia Militar',
    shortName: 'Delegacia',
    category: 'policia',
    shopType: 'delegacia',
    description: 'Quartel da PM com viaturas, setor de fianças e registros.',
    x: -82,
    z: -24,
    width: 20,
    depth: 16,
    height: 10,
    interactX: -69,
    interactZ: -24,
    primaryColor: '#475569',
    accentColor: '#2563eb',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'roupas',
    name: 'Loja de Roupas Maloka',
    shortName: 'Roupas',
    category: 'estilo',
    shopType: 'roupas',
    description: 'Camisas da Seleção, streetwear, jaquetas e bermudas estilosas.',
    x: -42,
    z: -20,
    width: 11,
    depth: 10,
    height: 6,
    interactX: -42,
    interactZ: -12,
    primaryColor: '#1e293b',
    accentColor: '#eab308',
    robbable: true,
    robPayoutMin: 550,
    robPayoutMax: 1050,
    robStars: 1,
  },
  {
    id: 'acessorios',
    name: 'Banca de Acessórios & Joias',
    shortName: 'Acessórios',
    category: 'estilo',
    shopType: 'acessorios',
    description: 'Óculos Juliete, bonés, correntes de ouro 18k e mochilas.',
    x: -42,
    z: 20,
    width: 10,
    depth: 9,
    height: 5,
    interactX: -42,
    interactZ: 12,
    primaryColor: '#78350f',
    accentColor: '#fbbf24',
    robbable: true,
    robPayoutMin: 700,
    robPayoutMax: 1400,
    robStars: 2,
  },
  {
    id: 'barbearia',
    name: 'Barbearia do Cria (Penteados)',
    shortName: 'Barbearia',
    category: 'estilo',
    shopType: 'barbearia',
    description: 'Degradê na régua, Nevou platinado, Black Power, Moicano e Tranças.',
    x: 42,
    z: 20,
    width: 10,
    depth: 9,
    height: 5.5,
    interactX: 42,
    interactZ: 12,
    primaryColor: '#334155',
    accentColor: '#38bdf8',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'tatuagens',
    name: 'Estúdio Tattoo Brasil',
    shortName: 'Tatuagens',
    category: 'estilo',
    shopType: 'tatuagens',
    description: 'Arte na pele: Dragão, Tribal, Coroa e Rosa com pigmento real.',
    x: 42,
    z: -16,
    width: 10,
    depth: 9,
    height: 5.5,
    interactX: 42,
    interactZ: -9,
    primaryColor: '#18181b',
    accentColor: '#f43f5e',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'aeroporto',
    name: 'Heliporto & Pista Aérea',
    shortName: 'Aeroporto',
    category: 'transporte',
    description: 'Base aérea com helicóptero e avião prontos para decolagem.',
    x: 88,
    z: -42,
    width: 26,
    depth: 54,
    height: 4,
    interactX: 73,
    interactZ: -42,
    primaryColor: '#334155',
    accentColor: '#facc15',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'bombeiros',
    name: 'Quartel de Bombeiros 193',
    shortName: 'Bombeiros 193',
    category: 'trabalho',
    description: 'Quartel do Corpo de Bombeiros: caminhão com escada, equipe de plantão e chamados de incêndio.',
    x: 82,
    z: 24,
    width: 22,
    depth: 18,
    height: 10,
    interactX: 69,
    interactZ: 24,
    primaryColor: '#b91c1c',
    accentColor: '#facc15',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'oficina',
    name: 'Oficina Mecânica do Tonho',
    shortName: 'Oficina',
    category: 'trabalho',
    description: 'Mecânica geral: motor, freio, suspensão e aquele jeitinho brasileiro.',
    x: -42,
    z: 42,
    width: 12,
    depth: 10,
    height: 5.5,
    interactX: -42,
    interactZ: 34,
    primaryColor: '#334155',
    accentColor: '#f97316',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'posto',
    name: 'Posto de Gasolina BR',
    shortName: 'Posto BR',
    category: 'trabalho',
    description: 'Combustível, calibragem e loja de conveniência. Frentista de plantão.',
    x: 42,
    z: 42,
    width: 14,
    depth: 10,
    height: 5,
    interactX: 42,
    interactZ: 34,
    primaryColor: '#f8fafc',
    accentColor: '#16a34a',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'correios',
    name: 'Agência dos Correios',
    shortName: 'Correios',
    category: 'trabalho',
    description: 'Cartas, encomendas e entregas para toda a Vila Brasil.',
    x: -24,
    z: -44,
    width: 14,
    depth: 10,
    height: 6,
    interactX: -24,
    interactZ: -37,
    primaryColor: '#facc15',
    accentColor: '#1d4ed8',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'escola',
    name: 'Escola Municipal Lagoa do Mato — SEJA',
    shortName: 'Escola SEJA',
    category: 'trabalho',
    description: 'Escola do bairro Lagoa do Mato com turma do SEJA (jovens e adultos): salas, carteiras, quadro e a Professora Marta.',
    x: 24,
    z: -46,
    width: 18,
    depth: 12,
    height: 7,
    interactX: 24,
    interactZ: -38,
    primaryColor: '#fef3c7',
    accentColor: '#0284c7',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'sine',
    name: 'Central de Trabalhos SINE',
    shortName: 'SINE Trabalhos',
    category: 'trabalho',
    description: 'Central de empregos: escolha uma profissão do Brasil e comece a trabalhar.',
    x: -24,
    z: 78,
    width: 18,
    depth: 12,
    height: 7,
    interactX: -24,
    interactZ: 69,
    primaryColor: '#e0f2fe',
    accentColor: '#16a34a',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'casa_dona_cida',
    name: 'Casa da Dona Cida',
    shortName: 'Casa D. Cida',
    category: 'moradia',
    description: 'Casa de família na rua de baixo.',
    x: -42,
    z: 78,
    width: 12,
    depth: 10,
    height: 5,
    interactX: -42,
    interactZ: 70,
    primaryColor: '#fda4af',
    accentColor: '#9f1239',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'casa_seu_nilo',
    name: 'Casa do Seu Nilo',
    shortName: 'Casa S. Nilo',
    category: 'moradia',
    description: 'Casa com quintal e churrasqueira.',
    x: 24,
    z: 78,
    width: 14,
    depth: 11,
    height: 5.5,
    interactX: 24,
    interactZ: 69,
    primaryColor: '#93c5fd',
    accentColor: '#1e40af',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'casa_familia_santos',
    name: 'Casa da Família Santos',
    shortName: 'Casa Santos',
    category: 'moradia',
    description: 'Sobrado da família Santos.',
    x: -42,
    z: -78,
    width: 13,
    depth: 11,
    height: 7,
    interactX: -42,
    interactZ: -69,
    primaryColor: '#fde68a',
    accentColor: '#b45309',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  {
    id: 'casa_joao_pedreiro',
    name: 'Casa do João Pedreiro',
    shortName: 'Casa João',
    category: 'moradia',
    description: 'Casa em obra, sempre levantando um cômodo novo.',
    x: 42,
    z: -78,
    width: 13,
    depth: 11,
    height: 5,
    interactX: 42,
    interactZ: -69,
    primaryColor: '#d6d3d1',
    accentColor: '#ea580c',
    robbable: false,
    robPayoutMin: 0,
    robPayoutMax: 0,
    robStars: 0,
  },
  // Casa do Cauã Bezerra (protagonista v3.0), ao lado da escola do SEJA
  extraLoc({ id: 'casa_caua', name: 'Casa do Cauã Bezerra', shortName: 'Casa do Cauã', category: 'moradia', x: 46, z: -46, interactX: 46, interactZ: -38, width: 12, depth: 10, height: 5, primaryColor: '#fde68a', accentColor: '#b45309', description: 'Casa do Cauã, estudante do SEJA, no bairro Lagoa do Mato. A bicicleta fica encostada na frente.' }),
  extraLoc({ id: 'padaria', name: 'Padaria Pão Dourado', shortName: 'Padaria', category: 'loja', shopType: 'mercadinho', x: 82, z: 72, interactX: 70, interactZ: 72, primaryColor: '#fef3c7', accentColor: '#d97706', robbable: true, robPayoutMin: 300, robPayoutMax: 700, robStars: 1 }),
  extraLoc({ id: 'boteco', name: 'Boteco do Seu Zé', shortName: 'Boteco do Zé', category: 'loja', shopType: 'mercadinho', x: -82, z: 72, interactX: -70, interactZ: 72, primaryColor: '#dcfce7', accentColor: '#15803d', robbable: true, robPayoutMin: 250, robPayoutMax: 600, robStars: 1 }),
  extraLoc({ id: 'feira', name: 'Feira Livre do Sol', shortName: 'Feira do Sol', category: 'loja', shopType: 'mercadinho', x: -62, z: -72, interactX: -62, interactZ: -60, primaryColor: '#fef9c3', accentColor: '#ca8a04', robbable: true, robPayoutMin: 350, robPayoutMax: 800, robStars: 1 }),
  extraLoc({ id: 'quiosque', name: 'Quiosque do Açaí da Praia', shortName: 'Quiosque Açaí', category: 'loja', shopType: 'mercadinho', x: 62, z: 92, interactX: 62, interactZ: 82, primaryColor: '#f5d0fe', accentColor: '#a21caf', robbable: true, robPayoutMin: 200, robPayoutMax: 500, robStars: 1 }),
  extraLoc({ id: 'loja_armas', name: 'Casa das Armas do Capitão', shortName: 'Casa das Armas', category: 'loja', shopType: 'armas', x: 62, z: -72, interactX: 62, interactZ: -60, primaryColor: '#d6cfb8', accentColor: '#3f4a2e', robbable: true, robPayoutMin: 800, robPayoutMax: 1600, robStars: 2, description: 'Casa das Armas: espingarda, rifle, munição e colete. O Capitão atende atrás do balcão.' }),
  // Favela Morro da Esperança: bairro (GPS/minimapa) + vendinha e barbearia na base
  extraLoc({ id: 'morro_esperanca', name: 'Morro da Esperança (Favela)', shortName: 'Morro da Esperança', category: 'bairro', x: 190, z: -92, interactX: 190, interactZ: -14, width: 168, depth: 124, height: 20, primaryColor: '#f59e0b', accentColor: '#dc2626', description: 'Favela do Morro da Esperança: escadaria, becos, quadra, vendinha e laje mirante no topo. Cuidado: a gangue de vermelho guarda os becos.' }),
  extraLoc({ id: 'vendinha_morro', name: 'Vendinha do Morro', shortName: 'Vendinha do Morro', category: 'loja', shopType: 'mercadinho', x: 222, z: -27, interactX: 222, interactZ: -16, width: 18, depth: 14, height: 6, primaryColor: '#fef3c7', accentColor: '#dc2626', robbable: true, robPayoutMin: 250, robPayoutMax: 600, robStars: 1, description: 'Vendinha na base do Morro da Esperança: coxinha, guaraná e fiado pros moradores.' }),
  extraLoc({ id: 'barbearia_morro', name: 'Barbearia do Cria — Morro', shortName: 'Barbearia do Morro', category: 'estilo', shopType: 'barbearia', x: 202, z: -27, interactX: 202, interactZ: -16, width: 12, depth: 14, height: 5.5, primaryColor: '#fef08a', accentColor: '#111827', description: 'Barbearia na entrada do Morro da Esperança: degradê na régua e nevou.' }),

  // ---- Favela expandida: lojas de visual + servicos no calcadao ----
  extraLoc({ id: 'roupas_morro', name: 'Roupas do Morro — Estilo Cria', shortName: 'Roupas do Morro', category: 'estilo', shopType: 'roupas', x: 238, z: -27, interactX: 238, interactZ: -16, width: 12, depth: 14, height: 5.5, primaryColor: '#fde68a', accentColor: '#b91c1c', description: 'Camisas, calcas, bermudas e tenis no calcadao do Morro.' }),
  extraLoc({ id: 'tattoo_morro', name: 'Tattoo do Morro', shortName: 'Tattoo do Morro', category: 'estilo', shopType: 'tatuagens', x: 252, z: -27, interactX: 252, interactZ: -16, width: 11, depth: 14, height: 5.5, primaryColor: '#1f2937', accentColor: '#f59e0b', description: 'Tatuagens originais: tribal, ancora, estrela, BRASIL, aguia e o morro.' }),
  extraLoc({ id: 'acessorios_morro', name: 'Acessorios do Calcadao', shortName: 'Acessorios Morro', category: 'estilo', shopType: 'acessorios', x: 116, z: -27, interactX: 116, interactZ: -16, width: 11, depth: 14, height: 5, primaryColor: '#fef3c7', accentColor: '#0369a1', description: 'Bone, oculos, corrente, relogio e mochila.' }),
  extraLoc({ id: 'igreja_morro', name: 'Igrejinha do Morro', shortName: 'Igreja do Morro', category: 'trabalho', x: 130, z: -27, interactX: 130, interactZ: -16, width: 12, depth: 14, height: 8, primaryColor: '#ffffff', accentColor: '#7c3aed', description: 'Igrejinha da comunidade do Morro da Esperanca.' }),
  extraLoc({ id: 'associacao_morro', name: 'Associacao de Moradores', shortName: 'Associacao Morro', category: 'trabalho', x: 266, z: -27, interactX: 266, interactZ: -16, width: 11, depth: 14, height: 5.5, primaryColor: '#dcfce7', accentColor: '#15803d', description: 'Associacao de moradores do Morro da Esperanca.' }),
  // ---- Estruturas novas nos vazios da Vila Brasil ----
  extraLoc({ id: 'prefeitura', name: 'Prefeitura de Vila Brasil', shortName: 'Prefeitura', category: 'trabalho', x: -82, z: 72, interactX: -68, interactZ: 72, width: 20, depth: 16, height: 12, primaryColor: '#f5f0e1', accentColor: '#166534', description: 'Prefeitura de Vila Brasil: saguao de atendimento, gabinete do prefeito e praca na frente.' }),
  extraLoc({ id: 'predio_aurora', name: 'Edificio Aurora', shortName: 'Ed. Aurora', category: 'moradia', x: 114, z: -72, interactX: 114, interactZ: -60, width: 18, depth: 14, height: 30, primaryColor: '#e7ddc8', accentColor: '#8a6d3b', description: 'Predio residencial com portaria e varandas.' }),
  extraLoc({ id: 'predio_serra_azul', name: 'Edificio Serra Azul', shortName: 'Ed. Serra Azul', category: 'moradia', x: -88, z: -78, interactX: -88, interactZ: -66, width: 16, depth: 14, height: 24, primaryColor: '#d8dee2', accentColor: '#54677d', description: 'Predio residencial de varios andares.' }),
  extraLoc({ id: 'hotel_vila', name: 'Hotel Vila Brasil', shortName: 'Hotel Vila', category: 'trabalho', x: 82, z: 72, interactX: 82, interactZ: 60, width: 18, depth: 14, height: 18, primaryColor: '#e8e0cc', accentColor: '#7a4a2b', description: 'Hotel com recepcao e quartos pra viajante.' }),
  extraLoc({ id: 'supermercado', name: 'Supermercado Bom Preco', shortName: 'Supermercado', category: 'loja', shopType: 'mercadinho', x: -22, z: -72, interactX: -22, interactZ: -60, width: 20, depth: 14, height: 8, primaryColor: '#e2e8f0', accentColor: '#b91c1c', robbable: true, robPayoutMin: 600, robPayoutMax: 1200, robStars: 2, description: 'Supermercado grande com estacionamento.' }),
  extraLoc({ id: 'rodoviaria', name: 'Rodoviária Lagoa do Mato', shortName: 'Rodoviária', category: 'transporte', x: 24, z: 104, interactX: 24, interactZ: 92, width: 22, depth: 14, height: 9, primaryColor: '#d9d4c5', accentColor: '#1d4ed8', description: 'Terminal rodoviário: guichê, bancos de espera e ônibus pro sertão e pra praia.' }),
  extraLoc({ id: 'ginasio', name: 'Ginasio Poliesportivo', shortName: 'Ginasio', category: 'trabalho', x: -42, z: 104, interactX: -42, interactZ: 92, width: 22, depth: 16, height: 11, primaryColor: '#cfd8dc', accentColor: '#0f766e', description: 'Quadra coberta da cidade.' }),
  extraLoc({ id: 'galpao', name: 'Galpao de Distribuicao', shortName: 'Galpao', category: 'trabalho', x: 104, z: 42, interactX: 92, interactZ: 42, width: 20, depth: 16, height: 10, primaryColor: '#c9c2b4', accentColor: '#57534e', description: 'Deposito e distribuidora.' }),
  extraLoc({ id: 'prefeitura_praia', name: 'Prefeitura do Porto', shortName: 'Pref. do Porto', category: 'trabalho', x: 1720, z: 1580, interactX: 1732, interactZ: 1580, width: 16, depth: 14, height: 10, primaryColor: '#f5f0e1', accentColor: '#166534', description: 'Prefeitura do Porto das Palmeiras.' }),
  extraLoc({ id: 'hotel_praia', name: 'Hotel Beira-Mar', shortName: 'Hotel Beira-Mar', category: 'trabalho', x: 1860, z: 1780, interactX: 1860, interactZ: 1768, width: 18, depth: 14, height: 16, primaryColor: '#e8e0cc', accentColor: '#0369a1', description: 'Hotel de frente pro mar.' }),
  // ---- Porto das Palmeiras (cidade de praia) ----
  extraLoc({ id: 'mercadinho_praia', name: 'Mercadinho Beira-Mar', shortName: 'Merc. Beira-Mar', category: 'loja', shopType: 'mercadinho', x: 1780, z: 1680, interactX: 1792, interactZ: 1680, primaryColor: '#fef3c7', accentColor: '#0891b2', robbable: true, robPayoutMin: 450, robPayoutMax: 950, robStars: 1 }),
  extraLoc({ id: 'farmacia_praia', name: 'Farmácia do Porto', shortName: 'Farmácia Porto', category: 'saude', shopType: 'farmacia', x: 1780, z: 1740, interactX: 1792, interactZ: 1740, accentColor: '#ef4444' }),
  extraLoc({ id: 'hospital_praia', name: 'Hospital do Porto', shortName: 'Hospital Porto', category: 'saude', shopType: 'hospital', x: 1860, z: 1640, interactX: 1860, interactZ: 1654, width: 20, depth: 16, height: 11, accentColor: '#dc2626' }),
  extraLoc({ id: 'posto_praia', name: 'Posto Beira-Mar', shortName: 'Posto Beira-Mar', category: 'trabalho', x: 1860, z: 1740, interactX: 1860, interactZ: 1728, width: 14, accentColor: '#16a34a' }),
  extraLoc({ id: 'barbearia_praia', name: 'Barbearia do Porto', shortName: 'Barbearia Porto', category: 'estilo', shopType: 'barbearia', x: 1720, z: 1710, interactX: 1732, interactZ: 1710, primaryColor: '#334155', accentColor: '#38bdf8' }),
  extraLoc({ id: 'casa_praia_1', name: 'Casa do Pescador Zé', shortName: 'Casa do Zé', category: 'moradia', x: 1720, z: 1650, interactX: 1732, interactZ: 1650, primaryColor: '#bae6fd', accentColor: '#0369a1' }),
  extraLoc({ id: 'casa_praia_2', name: 'Casa da Dona Rita', shortName: 'Casa Dona Rita', category: 'moradia', x: 1720, z: 1770, interactX: 1732, interactZ: 1770, primaryColor: '#fde68a', accentColor: '#b45309' }),
  // ---- Santa Rita do Sertão (caatinga) ----
  extraLoc({ id: 'mercadinho_sertao', name: 'Mercadinho do Sertão', shortName: 'Merc. Sertão', category: 'loja', shopType: 'mercadinho', x: -1780, z: -1680, interactX: -1792, interactZ: -1680, primaryColor: '#fef3c7', accentColor: '#ea580c', robbable: true, robPayoutMin: 400, robPayoutMax: 850, robStars: 1 }),
  extraLoc({ id: 'farmacia_sertao', name: 'Farmácia Santa Rita', shortName: 'Farmácia S. Rita', category: 'saude', shopType: 'farmacia', x: -1780, z: -1740, interactX: -1792, interactZ: -1740, accentColor: '#ef4444' }),
  extraLoc({ id: 'delegacia_sertao', name: 'Delegacia de Santa Rita', shortName: 'Delegacia S. Rita', category: 'policia', shopType: 'delegacia', x: -1860, z: -1640, interactX: -1860, interactZ: -1654, width: 18, depth: 14, height: 9, primaryColor: '#475569', accentColor: '#2563eb' }),
  extraLoc({ id: 'posto_sertao', name: 'Posto Sertão', shortName: 'Posto Sertão', category: 'trabalho', x: -1860, z: -1740, interactX: -1860, interactZ: -1728, width: 14, accentColor: '#f59e0b' }),
  extraLoc({ id: 'igreja_sertao', name: 'Igreja de Santa Rita', shortName: 'Igreja S. Rita', category: 'trabalho', x: -1720, z: -1710, interactX: -1732, interactZ: -1710, width: 12, depth: 16, height: 10, primaryColor: '#ffffff', accentColor: '#7c3aed' }),
  extraLoc({ id: 'casa_sertao_1', name: 'Casa de Taipa do Seu Mané', shortName: 'Casa Seu Mané', category: 'moradia', x: -1720, z: -1650, interactX: -1732, interactZ: -1650, primaryColor: '#fde68a', accentColor: '#92400e' }),
  extraLoc({ id: 'casa_sertao_2', name: 'Casa da Comadre Lúcia', shortName: 'Casa Comadre Lúcia', category: 'moradia', x: -1720, z: -1770, interactX: -1732, interactZ: -1770, primaryColor: '#fecaca', accentColor: '#991b1b' }),
  // ---- Serra Verde (floresta/serra) ----
  extraLoc({ id: 'mercadinho_serra', name: 'Mercadinho Serra Verde', shortName: 'Merc. Serra Verde', category: 'loja', shopType: 'mercadinho', x: -1680, z: 1580, interactX: -1668, interactZ: 1580, primaryColor: '#dcfce7', accentColor: '#15803d', robbable: true, robPayoutMin: 420, robPayoutMax: 900, robStars: 1 }),
  extraLoc({ id: 'farmacia_serra', name: 'Farmácia da Serra', shortName: 'Farmácia Serra', category: 'saude', shopType: 'farmacia', x: -1680, z: 1640, interactX: -1668, interactZ: 1640, accentColor: '#ef4444' }),
  extraLoc({ id: 'oficina_serra', name: 'Oficina da Serra', shortName: 'Oficina Serra', category: 'trabalho', x: -1760, z: 1540, interactX: -1760, interactZ: 1552, primaryColor: '#e2e8f0', accentColor: '#475569' }),
  extraLoc({ id: 'escola_serra', name: 'Escola Serra Verde', shortName: 'Escola Serra Verde', category: 'trabalho', x: -1760, z: 1640, interactX: -1760, interactZ: 1628, width: 18, depth: 12, height: 7, accentColor: '#2563eb' }),
  extraLoc({ id: 'casa_serra_1', name: 'Chalé da Dona Flora', shortName: 'Chalé Dona Flora', category: 'moradia', x: -1620, z: 1610, interactX: -1632, interactZ: 1610, primaryColor: '#bbf7d0', accentColor: '#166534' }),
  extraLoc({ id: 'casa_serra_2', name: 'Casa do Lenhadô Tião', shortName: 'Casa Tião', category: 'moradia', x: -1620, z: 1550, interactX: -1632, interactZ: 1550, primaryColor: '#fde68a', accentColor: '#78350f' }),
  // ---- Vilarejos e paradas de estrada ----
  extraLoc({ id: 'posto_esperanca', name: 'Posto Vila Esperança', shortName: 'Posto Esperança', category: 'trabalho', x: 900, z: -48, interactX: 900, interactZ: -36, width: 14, accentColor: '#16a34a' }),
  extraLoc({ id: 'mercadinho_esperanca', name: 'Mercadinho Esperança', shortName: 'Merc. Esperança', category: 'loja', shopType: 'mercadinho', x: 845, z: -48, interactX: 845, interactZ: -36, accentColor: '#ea580c' }),
  extraLoc({ id: 'casa_esperanca', name: 'Casa da Vila Esperança', shortName: 'Casa Esperança', category: 'moradia', x: 955, z: -48, interactX: 955, interactZ: -36, primaryColor: '#fde68a', accentColor: '#b45309' }),
  extraLoc({ id: 'posto_cruzeiro', name: 'Posto Alto do Cruzeiro', shortName: 'Posto Cruzeiro', category: 'trabalho', x: 48, z: -950, interactX: 36, interactZ: -950, width: 14, accentColor: '#2563eb' }),
  extraLoc({ id: 'casa_cruzeiro', name: 'Casa do Alto do Cruzeiro', shortName: 'Casa Cruzeiro', category: 'moradia', x: 48, z: -895, interactX: 36, interactZ: -895, primaryColor: '#e0e7ff', accentColor: '#4338ca' }),
  extraLoc({ id: 'mercadinho_rioclaro', name: 'Mercadinho Rio Claro', shortName: 'Merc. Rio Claro', category: 'loja', shopType: 'mercadinho', x: -48, z: 950, interactX: -36, interactZ: 950, accentColor: '#0891b2' }),
  extraLoc({ id: 'casa_rioclaro', name: 'Casa do Rio Claro', shortName: 'Casa Rio Claro', category: 'moradia', x: -48, z: 1005, interactX: -36, interactZ: 1005, primaryColor: '#bae6fd', accentColor: '#0369a1' }),
  extraLoc({ id: 'mercadinho_peixe', name: 'Mercadinho Vila do Peixe', shortName: 'Merc. Vila do Peixe', category: 'loja', shopType: 'mercadinho', x: 950, z: 1740, interactX: 950, interactZ: 1752, accentColor: '#0d9488' }),
  extraLoc({ id: 'casa_peixe', name: 'Casa do Pescador Chico', shortName: 'Casa Chico', category: 'moradia', x: 895, z: 1740, interactX: 895, interactZ: 1752, primaryColor: '#ccfbf1', accentColor: '#0f766e' }),
  extraLoc({ id: 'posto_pedra', name: 'Posto Pedra Branca', shortName: 'Posto Pedra Branca', category: 'trabalho', x: -950, z: -1740, interactX: -950, interactZ: -1752, width: 14, accentColor: '#f59e0b' }),
  extraLoc({ id: 'casa_pedra', name: 'Casa Pedra Branca', shortName: 'Casa Pedra Branca', category: 'moradia', x: -895, z: -1740, interactX: -895, interactZ: -1752, primaryColor: '#f5f5f4', accentColor: '#78716c' }),
  extraLoc({ id: 'mercadinho_luzia', name: 'Mercadinho Santa Luzia', shortName: 'Merc. Santa Luzia', category: 'loja', shopType: 'mercadinho', x: -1740, z: 850, interactX: -1752, interactZ: 850, accentColor: '#db2777' }),
  extraLoc({ id: 'casa_luzia', name: 'Casa de Santa Luzia', shortName: 'Casa Santa Luzia', category: 'moradia', x: -1740, z: 905, interactX: -1752, interactZ: 905, primaryColor: '#fce7f3', accentColor: '#9d174d' }),

];

export const SHOP_CATALOG: ShopItem[] = [
  // Mercadinho
  {
    id: 'merc_coxinha',
    name: 'Coxinha com Catupiry',
    description: 'Restaura +30 de Vida imediatamente.',
    price: 25,
    shopType: 'mercadinho',
    effectType: 'heal',
    effectValue: 30,
  },
  {
    id: 'merc_guarana',
    name: 'Guaraná Gelado 2L',
    description: 'Recupera +50 de Fôlego e +15 de Vida.',
    price: 20,
    shopType: 'mercadinho',
    effectType: 'stamina',
    effectValue: 50,
  },
  {
    id: 'merc_churrasco',
    name: 'Marmita Completa',
    description: 'Restaura +70 de Vida.',
    price: 55,
    shopType: 'mercadinho',
    effectType: 'heal',
    effectValue: 70,
  },

  // Loja de Água
  {
    id: 'merc_pastel',
    name: 'Pastel de Feira com Caldo de Cana',
    description: 'Pastel crocante de queijo + caldo de cana gelado. Restaura +35 de Vida.',
    price: 18,
    shopType: 'mercadinho',
    effectType: 'heal',
    effectValue: 35,
  },
  {
    id: 'merc_acai',
    name: 'Açaí com Banana e Granola',
    description: 'Açaí geladinho brasileiro. Restaura +30 de Vida.',
    price: 25,
    shopType: 'mercadinho',
    effectType: 'heal',
    effectValue: 30,
  },
  {
    id: 'merc_cafe',
    name: 'Café Coado com Pão de Queijo',
    description: 'Cafezinho passado na hora. Recupera +40 de Fôlego.',
    price: 12,
    shopType: 'mercadinho',
    effectType: 'stamina',
    effectValue: 40,
  },
  {
    id: 'agua_500',
    name: 'Água Mineral 500ml',
    description: 'Hidratação rápida: +40 de Fôlego.',
    price: 10,
    shopType: 'loja_agua',
    effectType: 'stamina',
    effectValue: 40,
  },
  {
    id: 'agua_galao',
    name: 'Galão de Água 20L',
    description: 'Fôlego 100% +15 de Vida.',
    price: 35,
    shopType: 'loja_agua',
    effectType: 'stamina',
    effectValue: 100,
  },

  // Vale Gás
  {
    id: 'gas_p13',
    name: 'Botijão Vale Gás P13',
    description: 'Adiciona 1 botijão ao inventário para entregas ou uso.',
    price: 110,
    shopType: 'valegas',
    effectType: 'gas_canister',
    effectValue: 1,
  },

  // Farmácia
  {
    id: 'farm_curativo',
    name: 'Kit Primeiros Socorros',
    description: 'Recupera +60 de Vida.',
    price: 80,
    shopType: 'farmacia',
    effectType: 'heal',
    effectValue: 60,
  },
  {
    id: 'farm_energia',
    name: 'Vitamina + Isotônico',
    description: 'Recupera 100% de Fôlego.',
    price: 45,
    shopType: 'farmacia',
    effectType: 'stamina',
    effectValue: 100,
  },
  {
    id: 'farm_colete',
    name: 'Colete Reforçado',
    description: 'Adiciona +50 de Colete protetor.',
    price: 320,
    shopType: 'farmacia',
    effectType: 'armor',
    effectValue: 50,
  },

  // Casa das Armas do Capitão (loja de armas de verdade)
  { id: 'arma_faca', name: '🔪 Faca de Caça', description: 'Golpe forte de perto, sem gastar munição. Já sai equipada. Troque de arma no botão de arma.', price: 250, shopType: 'armas', effectType: 'ammo', effectValue: 0 },
  { id: 'arma_revolver', name: '🔫 Revólver do Capitão', description: 'Tambor de 6 tiros, dano alto. Já sai equipado e com 12 munições. Troque de arma no botão de arma.', price: 900, shopType: 'armas', effectType: 'ammo', effectValue: 12 },
  { id: 'arma_espingarda', name: '🔫 Espingarda do Capitão', description: 'Dano alto de perto. Já sai equipada e com 12 munições. Troque de arma no botão de arma ou teclas 1/2/3.', price: 1800, shopType: 'armas', effectType: 'ammo', effectValue: 12 },
  { id: 'arma_smg', name: '🔫 Submetralhadora', description: 'Rajada rapidíssima de perto. Já sai equipada e com 64 munições. Troque de arma no botão de arma.', price: 2600, shopType: 'armas', effectType: 'ammo', effectValue: 64 },
  { id: 'arma_rifle', name: '🔫 Rifle Automático', description: 'Tiro rápido e preciso. Já sai equipado e com 48 munições. Troque de arma no botão de arma ou teclas 1/2/3.', price: 3200, shopType: 'armas', effectType: 'ammo', effectValue: 48 },
  { id: 'arma_sniper', name: '🎯 Rifle de Precisão', description: 'Luneta e dano gigante de longe. Já sai equipado e com 10 munições. Troque de arma no botão de arma.', price: 4500, shopType: 'armas', effectType: 'ammo', effectValue: 10 },
  { id: 'arma_municao_pistola', name: '🧰 Munição de Pistola (+24)', description: '+24 munições pra recarregar sua pistola.', price: 90, shopType: 'armas', effectType: 'ammo', effectValue: 24 },
  { id: 'arma_municao_espingarda', name: '🧰 Cartuchos de Espingarda (+12)', description: '+12 munições pra sua espingarda.', price: 110, shopType: 'armas', effectType: 'ammo', effectValue: 12 },
  { id: 'arma_municao_rifle', name: '🧰 Munição de Rifle (+48)', description: '+48 munições pro seu rifle.', price: 160, shopType: 'armas', effectType: 'ammo', effectValue: 48 },
  { id: 'arma_colete', name: '🦺 Colete à Prova de Balas (+50)', description: 'Adiciona +50 de colete. Segura tiro da gangue e da polícia.', price: 450, shopType: 'armas', effectType: 'armor', effectValue: 50 },
  { id: 'arma_colete_total', name: '🦺 Colete Completo (100)', description: 'Enche o colete até 100.', price: 700, shopType: 'armas', effectType: 'armor', effectValue: 100 },
  // Shopping
  {
    id: 'shop_colete_pro',
    name: 'Colete Tático Premium',
    description: 'Enche o Colete até 100.',
    price: 600,
    shopType: 'shopping',
    effectType: 'armor',
    effectValue: 100,
  },
  {
    id: 'shop_municao',
    name: 'Pacote de Munição (+24)',
    description: 'Recarrega +24 munições.',
    price: 280,
    shopType: 'shopping',
    effectType: 'ammo',
    effectValue: 24,
  },
  {
    id: 'shop_praca',
    name: 'Combo Praça de Alimentação',
    description: 'Vida +80 e Fôlego +80.',
    price: 90,
    shopType: 'shopping',
    effectType: 'heal',
    effectValue: 80,
  },

  // Hospital
  {
    id: 'hosp_tratamento',
    name: 'Atendimento SAMU Completo',
    description: 'Recupera 100% da Vida.',
    price: 150,
    shopType: 'hospital',
    effectType: 'heal',
    effectValue: 100,
  },

  // Delegacia
  {
    id: 'del_fianca',
    name: 'Pagar Fiança na Delegacia',
    description: 'Zera todas as estrelas de procurado.',
    price: 450,
    shopType: 'delegacia',
    effectType: 'clear_wanted',
    effectValue: 0,
  },

  // Loja de Roupas
  {
    id: 'outfit_selecao',
    name: 'Camisa Seleção Canarinho',
    description: 'Amarela clássica com detalhes verdes.',
    price: 0,
    shopType: 'roupas',
    effectType: 'outfit',
    styleValue: 'selecao',
  },
  {
    id: 'outfit_regata_branca',
    name: 'Regata Branca Clássica',
    description: 'Estilo raiz das ruas de San Andreas.',
    price: 120,
    shopType: 'roupas',
    effectType: 'outfit',
    styleValue: 'regata_branca',
  },
  {
    id: 'outfit_flamengo_street',
    name: 'Camisa Rubro-Negra Street',
    description: 'Listras vermelhas e pretas marcantes.',
    price: 240,
    shopType: 'roupas',
    effectType: 'outfit',
    styleValue: 'flamengo_street',
  },
  {
    id: 'outfit_jaqueta_preta',
    name: 'Jaqueta Corta-Vento Preta',
    description: 'Visual noturno discreto e estiloso.',
    price: 380,
    shopType: 'roupas',
    effectType: 'outfit',
    styleValue: 'jaqueta_preta',
  },
  {
    id: 'outfit_camisa_floral',
    name: 'Camisa Tropical Praia',
    description: 'Estampa leve azul turquesa.',
    price: 260,
    shopType: 'roupas',
    effectType: 'outfit',
    styleValue: 'camisa_floral',
  },
  {
    id: 'pants_bermuda_cargo',
    name: 'Bermuda Tactel / Cargo',
    description: 'Conforto urbano para o calor.',
    price: 0,
    shopType: 'roupas',
    effectType: 'pants',
    styleValue: 'bermuda_cargo',
  },
  {
    id: 'pants_jeans_azul',
    name: 'Calça Jeans Tradicional',
    description: 'Jeans azul clássico.',
    price: 180,
    shopType: 'roupas',
    effectType: 'pants',
    styleValue: 'jeans_azul',
  },
  {
    id: 'pants_calca_preta',
    name: 'Calça Jogger Preta',
    description: 'Corte esportivo escuro.',
    price: 220,
    shopType: 'roupas',
    effectType: 'pants',
    styleValue: 'calca_preta',
  },
  {
    id: 'pants_shorts_praia',
    name: 'Shorts Laranja Verão',
    description: 'Vibrante para a orla.',
    price: 140,
    shopType: 'roupas',
    effectType: 'pants',
    styleValue: 'shorts_praia',
  },

  // Acessórios
  {
    id: 'acc_none',
    name: 'Sem Acessório',
    description: 'Remove óculos, boné ou corrente.',
    price: 0,
    shopType: 'acessorios',
    effectType: 'accessory',
    styleValue: 'none',
  },
  {
    id: 'acc_juliete',
    name: 'Óculos Juliete Espelhado',
    description: 'Armação metálica e lente espelhada.',
    price: 0,
    shopType: 'acessorios',
    effectType: 'accessory',
    styleValue: 'juliete',
  },
  {
    id: 'acc_bone_aba',
    name: 'Boné Aba Reta',
    description: 'Boné preto e dourado de quebrada.',
    price: 160,
    shopType: 'acessorios',
    effectType: 'accessory',
    styleValue: 'bone_aba',
  },
  {
    id: 'acc_corrente_ouro',
    name: 'Corrente de Ouro 18k',
    description: 'Cordão grosso brilhante no pescoço.',
    price: 550,
    shopType: 'acessorios',
    effectType: 'accessory',
    styleValue: 'corrente_ouro',
  },
  {
    id: 'acc_mochila',
    name: 'Mochila Tática Urbana',
    description: 'Mochila preta reforçada nas costas.',
    price: 300,
    shopType: 'acessorios',
    effectType: 'accessory',
    styleValue: 'mochila',
  },

  // Barbearia / Penteados
  {
    id: 'hair_degrade',
    name: 'Degradê na Régua',
    description: 'Corte clássico disfarçado.',
    price: 0,
    shopType: 'barbearia',
    effectType: 'hair',
    styleValue: 'degrade',
    colorValue: '#1b1817',
  },
  {
    id: 'hair_nevou',
    name: 'Platinado Nevou',
    description: 'Descolorido estilo fim de ano.',
    price: 150,
    shopType: 'barbearia',
    effectType: 'hair',
    styleValue: 'nevou',
    colorValue: '#f3f4f6',
  },
  {
    id: 'hair_blackpower',
    name: 'Black Power Alto',
    description: 'Volume marcante clássico.',
    price: 130,
    shopType: 'barbearia',
    effectType: 'hair',
    styleValue: 'blackpower',
    colorValue: '#171413',
  },
  {
    id: 'hair_moicano',
    name: 'Moicano Dourado',
    description: 'Crista central estilizada.',
    price: 180,
    shopType: 'barbearia',
    effectType: 'hair',
    styleValue: 'moicano',
    colorValue: '#eab308',
  },
  {
    id: 'hair_trancas',
    name: 'Tranças Nagô',
    description: 'Tranças alinhadas para trás.',
    price: 220,
    shopType: 'barbearia',
    effectType: 'hair',
    styleValue: 'trancas',
    colorValue: '#27201c',
  },
  {
    id: 'hair_curto',
    name: 'Raspado Máquina 1',
    description: 'Baixinho e prático.',
    price: 70,
    shopType: 'barbearia',
    effectType: 'hair',
    styleValue: 'curto',
    colorValue: '#201c1a',
  },

  // Tatuagens
  {
    id: 'tat_none',
    name: 'Remover Tatuagens',
    description: 'Deixa os braços e tronco limpos.',
    price: 50,
    shopType: 'tatuagens',
    effectType: 'tattoo',
    styleValue: 'none',
  },
  {
    id: 'tat_tribal',
    name: 'Tatuagem Tribal no Braço',
    description: 'Traços geométricos pretos nos braços.',
    price: 220,
    shopType: 'tatuagens',
    effectType: 'tattoo',
    styleValue: 'tribal',
  },
  {
    id: 'tat_dragao',
    name: 'Dragão Oriental',
    description: 'Arte detalhada escura e vermelha.',
    price: 420,
    shopType: 'tatuagens',
    effectType: 'tattoo',
    styleValue: 'dragao',
  },
  {
    id: 'tat_coroa',
    name: 'Coroa Imperial',
    description: 'Símbolo dourado e preto no antebraço.',
    price: 310,
    shopType: 'tatuagens',
    effectType: 'tattoo',
    styleValue: 'coroa',
  },
  {
    id: 'tat_rosa',
    name: 'Rosa dos Ventos',
    description: 'Bússola e rosas clássicas.',
    price: 290,
    shopType: 'tatuagens',
    effectType: 'tattoo',
    styleValue: 'rosa',
  },

  { id: 'outfit_camisa_preta', name: 'Camisa Preta Basica', description: 'Camisa preta de manga curta.', price: 180, shopType: 'roupas', effectType: 'outfit', styleValue: 'camisa_preta' },
  { id: 'outfit_moletom', name: 'Moletom Vermelho', description: 'Moletom vermelho com capuz.', price: 320, shopType: 'roupas', effectType: 'outfit', styleValue: 'moletom_vermelho' },
  { id: 'pants_cargo_verde', name: 'Calca Cargo Verde', description: 'Calca cargo verde militar.', price: 220, shopType: 'roupas', effectType: 'pants', styleValue: 'calca_cargo_verde' },
  { id: 'pants_bermuda_jeans', name: 'Bermuda Jeans + Tenis Branco', description: 'Bermuda jeans e tenis branco novo.', price: 260, shopType: 'roupas', effectType: 'pants', styleValue: 'bermuda_jeans' },
  { id: 'acc_relogio', name: 'Relogio Dourado', description: 'Relogio dourado no pulso.', price: 450, shopType: 'acessorios', effectType: 'accessory', styleValue: 'relogio_ouro' },
  { id: 'acc_bone_vermelho', name: 'Bone Vermelho Aba Reta', description: 'Bone vermelho aba reta.', price: 120, shopType: 'acessorios', effectType: 'accessory', styleValue: 'bone_vermelho' },
  { id: 'hair_cor_azul', name: 'Pintar de Azul', description: 'Degrade pintado de azul.', price: 150, shopType: 'barbearia', effectType: 'hair', styleValue: 'degrade', colorValue: '#2563eb' },
  { id: 'hair_cor_vermelho', name: 'Pintar de Vermelho', description: 'Degrade pintado de vermelho.', price: 150, shopType: 'barbearia', effectType: 'hair', styleValue: 'degrade', colorValue: '#dc2626' },
  { id: 'hair_cor_loiro', name: 'Pintar de Loiro', description: 'Degrade loiro dourado.', price: 150, shopType: 'barbearia', effectType: 'hair', styleValue: 'degrade', colorValue: '#d9a441' },
  { id: 'tat_ancora', name: 'Tatuagem Ancora', description: 'Ancora no braco.', price: 300, shopType: 'tatuagens', effectType: 'tattoo', styleValue: 'ancora' },
  { id: 'tat_estrela', name: 'Tatuagem Estrela', description: 'Estrela no braco.', price: 260, shopType: 'tatuagens', effectType: 'tattoo', styleValue: 'estrela' },
  { id: 'tat_brasil', name: 'Tatuagem BRASIL', description: 'BRASIL escrito no braco.', price: 340, shopType: 'tatuagens', effectType: 'tattoo', styleValue: 'brasil' },
  { id: 'tat_aguia', name: 'Tatuagem Aguia', description: 'Aguia no braco.', price: 420, shopType: 'tatuagens', effectType: 'tattoo', styleValue: 'aguia' },
  { id: 'tat_morro', name: 'Tatuagem do Morro', description: 'Casinhas do morro no braco.', price: 380, shopType: 'tatuagens', effectType: 'tattoo', styleValue: 'morro' },
];

export const MISSIONS: MissionDef[] = [

  {
    id: 'missao_valegas',
    title: 'Entrega Relâmpago do Vale Gás',
    giver: 'Seu Jorge (Vale Gás)',
    description: 'Pegue um botijão no Vale Gás e entregue no Mercadinho do Zé.',
    rewardCash: 950,
    steps: [
      {
        id: 'step_vg_1',
        label: 'Vá até o Vale Gás Express para retirar o botijão',
        targetX: 14,
        targetZ: 15,
        radius: 6,
        kind: 'goto',
        requiredLocationId: 'valegas',
      },
      {
        id: 'step_vg_2',
        label: 'Entregue o botijão no Mercadinho do Zé',
        targetX: -14,
        targetZ: 15,
        radius: 6,
        kind: 'deliver',
        requiredLocationId: 'mercadinho',
      },
    ],
  },
  {
    id: 'missao_mercadinho',
    title: 'Acerto no Mercadinho',
    giver: 'Parceiro da Quebrada',
    description: 'Entre no Mercadinho, faça o assalto [R] e fuja para a Barbearia para despistar.',
    rewardCash: 1600,
    steps: [
      {
        id: 'step_merc_1',
        label: 'Vá ao Mercadinho do Zé e pressione [R] para roubar o caixa',
        targetX: -14,
        targetZ: 15,
        radius: 7,
        kind: 'rob',
        requiredLocationId: 'mercadinho',
      },
      {
        id: 'step_merc_2',
        label: 'Corra até a Barbearia do Cria para mudar o visual e despistar',
        targetX: 42,
        targetZ: 12,
        radius: 7,
        kind: 'goto',
        requiredLocationId: 'barbearia',
      },
    ],
  },
  {
    id: 'missao_samu',
    title: 'Resgate Urgente SAMU',
    giver: 'Central 192',
    description: 'Pegue a Ambulância no Hospital, busque o paciente na Praça Central e volte ao Hospital.',
    rewardCash: 1900,
    steps: [
      {
        id: 'step_samu_1',
        label: 'Entre na Ambulância SAMU em frente ao Hospital [F]',
        targetX: -66,
        targetZ: 18,
        radius: 10,
        kind: 'vehicle',
        requiredVehicleKind: 'ambulancia',
      },
      {
        id: 'step_samu_2',
        label: 'Dirija até a Praça Central (Shopping) para embarcar o paciente',
        targetX: 0,
        targetZ: 0,
        radius: 9,
        kind: 'goto',
      },
      {
        id: 'step_samu_3',
        label: 'Leve o paciente de volta ao Hospital Municipal SAMU',
        targetX: -69,
        targetZ: 24,
        radius: 9,
        kind: 'deliver',
      },
    ],
  },
  {
    id: 'missao_heli',
    title: 'Patrulha Aérea sobre a Cidade',
    giver: 'Piloto Comandante',
    description: 'Decole com o Helicóptero no Aeroporto e sobrevoe o Banco do Brasil.',
    rewardCash: 2500,
    steps: [
      {
        id: 'step_heli_1',
        label: 'Vá ao Aeroporto e embarque no Helicóptero [F]',
        targetX: 84,
        targetZ: -28,
        radius: 12,
        kind: 'vehicle',
        requiredVehicleKind: 'helicoptero',
      },
      {
        id: 'step_heli_2',
        label: 'Sobrevoe o centro acima do Banco do Brasil (altitude > 12m)',
        targetX: -24,
        targetZ: -24,
        targetY: 12,
        radius: 18,
        kind: 'fly',
      },
    ],
  },
  {
    id: 'missao_banco',
    title: 'O Grande Golpe no Banco do Brasil',
    giver: 'Chefe do Plano',
    description: 'Assalte o cofre do Banco do Brasil [R] e fuja até a pista do Aeroporto!',
    rewardCash: 5500,
    steps: [
      {
        id: 'step_banco_1',
        label: 'Vá ao Banco do Brasil e aperte [R] para assaltar o cofre',
        targetX: -14,
        targetZ: -14,
        radius: 8,
        kind: 'rob',
        requiredLocationId: 'banco',
      },
      {
        id: 'step_banco_2',
        label: 'Fuja com a grana até o Heliporto & Pista Aérea',
        targetX: 73,
        targetZ: -42,
        radius: 12,
        kind: 'deliver',
      },
    ],
  },
];

export const NPC_VOICE_BANK: Record<
  | 'cidadao'
  | 'comerciante'
  | 'policial'
  | 'paramedico'
  | 'medico'
  | 'enfermeiro'
  | 'bombeiro'
  | 'paciente'
  | 'trabalhador',
  string[]
> = {
  cidadao: [
    'E aí mano, tudo tranquilo aqui na Vila Brasil?',
    'Cuidado atravessando a avenida, o trânsito hoje tá maluco!',
    'Ouvi dizer que o Shopping tá cheio de promoção hoje.',
    'O calor tá bravo, vou passar lá na Loja de Água pegar um galão.',
    'Se a polícia colar aqui, eu não vi nada não, beleza?',
    'Olha esse corte na régua, foi lá na Barbearia do Cria!',
  ],
  comerciante: [
    'Seja bem-vindo! Pode chegar que hoje tem desconto no balcão.',
    'Temos produto fresquinho e preço justo pra quem é da quebrada.',
    'Não vai tentar nenhum assalto aqui não, hein! Tô de olho.',
    'Vale Gás e Água Cristalina é só aqui na frente, qualidade garantida.',
  ],
  policial: [
    'Polícia Militar na área! Mantenha a ordem nas ruas.',
    'Documentação em dia, cidadão? Circulando sem confusão.',
    'Atenção central, viatura em patrulhamento pelo centro comercial.',
    'Se tentar assaltar o Banco do Brasil, o cerco fecha na hora!',
  ],
  paramedico: [
    'SAMU 192 sempre pronto! Se precisar de atendimento, vá ao Hospital.',
    'Dirija com cuidado pelas avenidas e use cinto de segurança.',
    'Na Farmácia Popular também temos kits de primeiros socorros.',
  ],
  medico: [
    'Plantão tranquilo por enquanto. Se passar mal, procura a recepção.',
    'Saúde em primeiro lugar: bebe água e descansa direito.',
  ],
  enfermeiro: [
    'A triagem é rapidinha, já te chamam pelo nome.',
    'Pressão, temperatura e glicemia: tudo conferido.',
  ],
  bombeiro: [
    'Bombeiro 193: viu fumaça, liga pra gente na hora!',
    'Caminhão abastecido e mangueira pronta pro próximo chamado.',
  ],
  paciente: [
    'Obrigado por me salvar, doutor!',
    'Tô me sentindo bem melhor agora.',
  ],
  trabalhador: [
    'Trabalho honesto todo dia, graças a Deus.',
    'O Brasil gira é com quem trabalha!',
  ],
};

export const RADIO_STATIONS: RadioStationDef[] = [
  {
    id: 'samba_fm',
    name: 'Rádio Samba & Pagode',
    frequency: '98.5 FM',
    genre: 'samba',
    bpm: 104,
    djName: 'Locutor Zé Pagode',
    tracks: [
      'Tarde no Morro (Ao Vivo)',
      'Roda de Samba da Praça',
      'Pandeiro e Cavaquinho',
    ],
    locucoes: [
      'Alô Brasil! Você está na 98.5 FM com o melhor do samba raiz pro seu rolê!',
      'Aquele abraço pra galera do Mercadinho e da Barbearia! Solta o cavaco!',
      'Trânsito tranquilo na avenida central, aproveita e aumenta o som do carro!',
    ],
  },
  {
    id: 'funk_br',
    name: 'Baile Funk Brasil',
    frequency: '104.1 FM',
    genre: 'funk',
    bpm: 130,
    djName: 'DJ Paulista',
    tracks: [
      'Tamborzão da Quebrada',
      'Grave no Gol Quadrado',
      'Fluxo da Praia Sul',
    ],
    locucoes: [
      'Segura o grave na 104.1 FM! Direto do baile pro seu possante!',
      'DJ Paulista no comando! Abaixa o vidro que o tamborzão tá batendo forte!',
      'Salve pra geral que tá acelerando na pista! Só pancadão nacional!',
    ],
  },
  {
    id: 'forro_estrada',
    name: 'Sertanejo & Forró Estrada',
    frequency: '92.3 FM',
    genre: 'forro',
    bpm: 116,
    djName: 'Locutora Clarinha',
    tracks: [
      'Sanfona do Sertão',
      'Poeira na Rodovia',
      'Forró da Orla Sul',
    ],
    locucoes: [
      'Sintonizado na 92.3 FM! Música boa pra pegar a estrada ou voar pelos céus!',
      'Um salve especial pros entregadores de Vale Gás e Água Cristalina da cidade!',
      'Fique ligado na previsão: sol forte na praia e animação o dia inteiro!',
    ],
  },
  {
    id: 'piseiro_fm',
    name: 'Rádio Piseiro & Forró',
    frequency: '91.3 FM',
    genre: 'forro',
    bpm: 142,
    djName: 'Locutora Maria Sanfona',
    tracks: ['Piseiro da Vila Brasil', 'Sanfona Chorando no Sertão', 'Arrocha do Porto das Palmeiras'],
    locucoes: [
      'Alô, meu povo! Piseiro bom é aqui na 91.3, direto da Vila Brasil!',
      'Segura essa sanfona, parceiro! Bora dançar até o sol nascer!',
    ],
  },
  {
    id: 'radio_off',
    name: 'Rádio Desligada',
    frequency: '--.- FM',
    genre: 'off',
    bpm: 0,
    djName: '',
    tracks: ['Silêncio na cabine'],
    locucoes: [],
  },
];
