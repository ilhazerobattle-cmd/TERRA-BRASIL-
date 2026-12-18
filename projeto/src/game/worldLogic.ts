import {
  FAVELA,
  FAVELA_HOUSES,
  MINI_FAVELAS,
  MINI_FAVELA_HOUSES,
  MINI_FAVELA_W,
  MINI_FAVELA_D,
  favelaStairY,
  HIGHWAYS,
  PARKING_PADS,
  RADIO_STATIONS,
  REGIONS,
  RIVER,
  ROAD_COORDS,
  ROAD_HALF_WIDTH,
  SHOP_CATALOG,
  WORLD_HALF_EXTENT,
  WORLD_LOCATIONS,
} from './worldData';
import {
  CharacterActionState,
  MissionDef,
  NpcBehaviorState,
  PlayerProfile,
  RadioStationDef,
  ShopItem,
  WorldLocation,
} from './types';

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

export type Biome = 'cidade' | 'campo' | 'caatinga' | 'serra' | 'floresta' | 'praia' | 'rio';

/** Centro do Sertão do Açude (Santa Rita): caatinga de verdade. */
export const SERTAO_CENTRO = { x: -1820, z: -1720 };
/** Açude do sertão: elipse da água no nível do chão (sem disco). */
export const ACUDE_SERTAO = { x: -1975, z: -1545, rx: 27, rz: 19, waterY: 0.02 };

/**
 * Secura do sertão: 1 no coração da caatinga, 0 longe. Transição
 * gradual (a grama vai secando) entre 950 m e 420 m do centro,
 * sem corte brusco de cor nem de vegetação.
 */
export function sertaoDryness(x: number, z: number): number {
  const d = distance2D(x, z, SERTAO_CENTRO.x, SERTAO_CENTRO.z);
  const t = Math.min(1, Math.max(0, (950 - d) / 530));
  return t * t * (3 - 2 * t);
}

export function biomeAt(x: number, z: number): Biome {
  if (z >= RIVER.z0 && z <= RIVER.z1) return 'rio';
  // Sertão do Açude É caatinga (antes caía em 'serra'/'cidade' e
  // nasciam árvores-bola gigantes verde-água no meio do açude)
  if (sertaoDryness(x, z) > 0.45) return 'caatinga';
  for (const r of REGIONS) {
    if (distance2D(x, z, r.x, r.z) < r.radius * 0.75) return 'cidade';
  }
  if (z > 2250 || x > 2450) return 'praia';
  if (x > 450 && z < -450) return 'caatinga';
  if (x < -450 && z < -450) return 'serra';
  if (x < -450 && z > 450) return 'floresta';
  if (x > 1200 && z > 900) return 'praia';
  return 'campo';
}

export function regionAt(x: number, z: number): (typeof REGIONS)[number] | null {
  let best: (typeof REGIONS)[number] | null = null;
  let bestD = Infinity;
  for (const r of REGIONS) {
    const d = distance2D(x, z, r.x, r.z);
    if (d < r.radius && d < bestD) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

function distToSegment(x: number, z: number, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / lenSq));
  return distance2D(x, z, x1 + t * dx, z1 + t * dz);
}

export function highwayDistance(x: number, z: number): number {
  let best = Infinity;
  for (const h of HIGHWAYS) {
    best = Math.min(best, distToSegment(x, z, h.x1, h.z1, h.x2, h.z2));
  }
  return best;
}

export function isOnHighway(x: number, z: number): boolean {
  return highwayDistance(x, z) <= 7;
}

function isOnBridge(x: number, z: number): boolean {
  return (
    z >= RIVER.z0 - 30 &&
    z <= RIVER.z1 + 30 &&
    RIVER.bridgesX.some((bx) => Math.abs(x - bx) <= 9)
  );
}

/** Chão dentro da favela: base, escadaria, becos, terraços e lajes. */
export function favelaGroundHeightAt(x: number, z: number): number | null {
  if (x < FAVELA.x0 || x > FAVELA.x1 || z < FAVELA.z0 || z > FAVELA.z1) return null;
  // Escadaria principal (corredor central subindo o morro)
  if (Math.abs(x - FAVELA.stairX) <= 4.6 && z <= -44 && z >= -114) {
    return favelaStairY(z);
  }
  // Becos leste-oeste em cada nível
  for (const beco of FAVELA.becos) {
    if (Math.abs(z - beco.z) <= 2.4) return beco.y;
  }
  // Topo: laje mirante
  if (z <= -110) {
    for (const h of FAVELA_HOUSES) {
      if (Math.abs(x - h.x) <= h.w / 2 && Math.abs(z - h.z) <= h.d / 2) {
        return h.baseY + h.h + 0.25;
      }
    }
    return 12.8;
  }
  // Base (quadra, vendinha, rua da entrada)
  if (z >= -46) return 0;
  // Terraços: em cima da laje da casinha, ou no piso do terraço
  for (const h of FAVELA_HOUSES) {
    if (Math.abs(x - h.x) <= h.w / 2 && Math.abs(z - h.z) <= h.d / 2) {
      return h.baseY + h.h + 0.25;
    }
  }
  if (z > -64.4) return 0;
  if (z > -80.4) return 3.2;
  if (z > -96.4) return 6.4;
  return 9.6;
}

/**
 * ALTURA ÚNICA DA SUPERFÍCIE (v2.7 tudo-com-fisica, reclamação do
 * Gilberto: "os carros tá fundo, estou atravessando a grama a terra").
 * Causa: a física usava y=0 na cidade, mas o asfalto desenhado fica
 * com topo em 0,10 e a praça/calçada em 0,04 — carro e pé afundavam
 * 10 cm. No campo, a malha do terreno tem vértices a cada 10 m e a
 * física usava a altura analítica: em ladeira o chão desenhado e o
 * chão da física divergiam até metros (atravessava a terra).
 * Agora groundHeightAt = topo EXATO do que é desenhado:
 * asfalto 0,10 · praça/região 0,04 · vaga 0,08 · rodovia 0,055 ·
 * ponte 0,37 · favela (calçadão 0,18/quadra 0,145/rua 0,14/beco
 * +0,065) · areia da praia pelo mesmo perfil · terreno = bilinear
 * dos vértices da malha (TERRAIN_SEG), igual ao desenho.
 */
export const TERRAIN_SEG = 30; // vértices a cada 10 m no pedaço de 300 m

/** Altura do vértice da malha do terreno (engine usa a MESMA). */
export function terrainVertexHeightAt(wx: number, wz: number): number {
  if (wx > 98 && wx < 282 && wz > -142 && wz < 0) return -0.12;
  return naturalGroundHeightAt(wx, wz) - 0.07;
}

export function terrainMeshHeightAt(x: number, z: number): number {
  const step = 300 / TERRAIN_SEG;
  const gx = Math.floor(x / step) * step;
  const gz = Math.floor(z / step) * step;
  const fx = (x - gx) / step;
  const fz = (z - gz) / step;
  const h00 = terrainVertexHeightAt(gx, gz);
  const h10 = terrainVertexHeightAt(gx + step, gz);
  const h01 = terrainVertexHeightAt(gx, gz + step);
  const h11 = terrainVertexHeightAt(gx + step, gz + step);
  return (
    h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) +
    h01 * (1 - fx) * fz + h11 * fx * fz
  );
}

/**
 * Calçada brasileira elevada (topo 0,16, meio-fio de 6 cm sobre o
 * asfalto): faixa de 2,5 m ao lado das ruas da Vila Brasil e das
 * ruas cruzadas das cidades/vilarejos. Esquina fica livre (rampa).
 * Carro não sobe: engine bloqueia entrar na faixa dirigindo.
 */
export function isSidewalkAt(x: number, z: number): boolean {
  const inStrip = (d: number) => d > ROAD_HALF_WIDTH && d <= ROAD_HALF_WIDTH + 2.5;
  if (Math.abs(x) <= 115 && z >= -94 && z <= 104) {
    for (const r of ROAD_COORDS) {
      if (inStrip(Math.abs(x - r)) && z >= -93 && z <= 103 &&
          !ROAD_COORDS.some((c) => Math.abs(z - c) <= 8)) return true;
      if (inStrip(Math.abs(z - r)) && Math.abs(x) <= 112 &&
          !ROAD_COORDS.some((c) => Math.abs(x - c) <= 8)) return true;
    }
    return false;
  }
  for (const r of REGIONS) {
    if (r.name === 'Vila Brasil' || r.kind === 'favela') continue;
    const size = r.kind === 'cidade' ? 210 : 150;
    if (Math.abs(x - r.x) > size / 2 || Math.abs(z - r.z) > (size * 0.9) / 2) continue;
    if (inStrip(Math.abs(z - r.z)) && Math.abs(x - r.x) > 8) return true;
    if (inStrip(Math.abs(x - r.x)) && Math.abs(z - r.z) > 8) return true;
  }
  return false;
}

export function groundHeightAt(x: number, z: number): number {
  // Calçadão/rua de entrada do Morro (parte fora do retângulo da favela)
  if (z >= -13.3 && z <= -7.7 && x >= 104 && x <= 276) return 0.18;
  if (Math.abs(x - 190) <= 4 && z >= -8 && z <= 2) return 0.14;
  // Favela: topo desenhado de cada piso
  const favelaY = favelaGroundHeightAt(x, z);
  if (favelaY !== null) {
    if (z >= -13.3 && z <= -7.7 && x >= 104 && x <= 276) return 0.18; // calçadão
    if (x >= 146 && x <= 172 && z >= -36 && z <= -14) return 0.145; // quadra
    if (Math.abs(x - 190) <= 4 && z >= -46 && z <= 2) return 0.14; // rua entrada
    if (z >= -46 && z <= -38) return 0.14; // rua da base
    for (const beco of FAVELA.becos) {
      if (Math.abs(z - beco.z) <= 2.45 && Math.abs(x - FAVELA.stairX) > 4.6) {
        return beco.y + 0.065; // piso do beco desenhado
      }
    }
    return favelaY;
  }
  // Vagas marcadas (pad de asfalto, topo 0,11)
  for (const pad of PARKING_PADS) {
    if (Math.abs(x - pad.x) <= pad.w / 2 && Math.abs(z - pad.z) <= pad.d / 2) return 0.11;
  }
  // Aeroporto: pad do pátio topo 0,12 / pista 0,06 (antes da Vila,
  // senão a praça 0,04 engolia e o pé afundava no pad)
  if (Math.abs(x - 88) <= 13 && z >= -69 && z <= -15) return 0.12;
  if (Math.abs(x - 88) <= 8 && z >= -102 && z <= 18) return 0.06;
  // Mini-favelas (19): plataforma assentada, terraços e beco central
  // em rampa/escada; laje da casinha só pra quem já está nela.
  for (const f of MINI_FAVELAS) {
    if (Math.abs(x - f.x) <= MINI_FAVELA_W / 2 && Math.abs(z - f.z) <= MINI_FAVELA_D / 2) {
      const lz = z - f.z;
      if (Math.abs(x - f.x) <= 2.6 && lz <= 14) {
        // beco/escadaria central: sobe suave do nível 0 ao topo
        const t = Math.min(1, Math.max(0, (14 - lz) / 31));
        return f.baseY + t * 5.6;
      }
      for (const h of MINI_FAVELA_HOUSES) {
        if (h.favelaId !== f.id) continue;
        if (Math.abs(x - h.x) <= h.w / 2 && Math.abs(z - h.z) <= h.d / 2) {
          return h.baseY + h.h + 0.25;
        }
      }
      if (lz > 13.5) return f.baseY; // rua da entrada
      if (lz > 3.5) return f.baseY;
      if (lz > -6.5) return f.baseY + 2.8;
      return f.baseY + 5.6;
    }
  }
  // Vila Brasil: rua (0,10) · CALÇADA ELEVADA com meio-fio (0,16) ·
  // praça/lote (0,04). Calçada refeita v2.7: faixa de 2,5 m dos dois
  // lados de cada rua, sem fechar esquina (rampa/faixa de pedestre).
  if (Math.abs(x) <= 115 && z >= -94 && z <= 104) {
    for (const r of ROAD_COORDS) {
      if (Math.abs(x - r) <= ROAD_HALF_WIDTH && z >= -93 && z <= 103) return 0.1;
      if (Math.abs(z - r) <= ROAD_HALF_WIDTH && Math.abs(x) <= 112) return 0.1;
    }
    if (isSidewalkAt(x, z)) return 0.16;
    return 0.04;
  }
  // Aeroporto: pista (topo 0,06) e heliponto (topo 0,08)
  if (Math.abs(x - 88) <= 8 && z >= -102 && z <= 18) return 0.06;
  if (Math.hypot(x - 86, z + 28) <= 5) return 0.08;
  // Cidades/vilarejos: rua cruzada (0,10) sobre a laje (0,04)
  for (const r of REGIONS) {
    if (r.name === 'Vila Brasil' || r.kind === 'favela') continue;
    const size = r.kind === 'cidade' ? 210 : 150;
    if (Math.abs(x - r.x) <= size / 2 && Math.abs(z - r.z) <= (size * 0.9) / 2) {
      if (Math.abs(z - r.z) <= ROAD_HALF_WIDTH || Math.abs(x - r.x) <= ROAD_HALF_WIDTH) return 0.1;
      if (isSidewalkAt(x, z)) return 0.16;
      return 0.04;
    }
  }
  // Praia de Porto das Palmeiras: calçadão (0,095) + areia (perfil)
  if (z >= 1470 && z <= 1930 && x >= 1928 && x <= 2045) {
    if (x >= 1934.5 && x <= 1941.5) return 0.095;
    const t = Math.max(0, Math.min(1, (x - 1970) / 46));
    const smooth = t * t * (3 - 2 * t);
    const ramp = 0.04 - smooth * 1.12;
    const terrain = x > 1980 ? -((x - 1980) / 220) * 3.4 + 0.04 : 0.04;
    return Math.max(ramp, terrain);
  }
  // Ponte sobre o rio (tabuleiro topo 0,37) e rodovia (topo 0,055)
  if (isOnBridge(x, z) && highwayDistance(x, z) <= 7.5) return 0.37;
  if (highwayDistance(x, z) <= 6.5) return 0.055;
  // Campo/grama/terra/morro: exatamente a malha desenhada
  return terrainMeshHeightAt(x, z);
}

function naturalGroundHeightAt(x: number, z: number): number {
  // Perto da Vila Brasil: geografia original (morro do mirante + praia)
  const dOrigin = Math.hypot(x, z);
  if (dOrigin < 300) {
    if (z < -95) {
      const hillFactor = Math.min(1, (-95 - z) / 65);
      const ridge = Math.sin(x * 0.04) * 2.5 + Math.cos(x * 0.09) * 1.5;
      return hillFactor * (14 + ridge);
    }
    if (z > 105) {
      const slope = Math.min(1, (z - 105) / 25);
      return -slope * 2.2;
    }
    return 0;
  }
  const biome = biomeAt(x, z);
  const amp =
    biome === 'serra' ? 30 : biome === 'floresta' ? 15 : biome === 'caatinga' ? 6 : biome === 'praia' ? 2 : 7;
  const noise =
    Math.sin(x * 0.0041) * Math.cos(z * 0.0037) +
    0.6 * Math.sin((x + z) * 0.0016) +
    0.4 * Math.cos(x * 0.0011 - z * 0.0023);
  let h = Math.max(0, noise) * amp * 0.55;
  // Achata perto de rodovia e de cidade/vilarejo (estrada e rua planas)
  const flatRoad = Math.min(1, Math.max(0, (highwayDistance(x, z) - 14) / 90));
  let flatCity = 1;
  for (const r of REGIONS) {
    const d = distance2D(x, z, r.x, r.z);
    flatCity = Math.min(flatCity, Math.min(1, Math.max(0, (d - r.radius * 0.72) / 160)));
  }
  h *= Math.min(flatRoad, flatCity);
  // Rio: leito abaixo da água, menos na ponte
  if (z >= RIVER.z0 && z <= RIVER.z1 && !isOnBridge(x, z)) {
    const edge = Math.min(z - RIVER.z0, RIVER.z1 - z) / 40;
    h = Math.min(h, -2.8 * Math.min(1, Math.max(0.15, edge)));
  }
  // Praia de Porto das Palmeiras: areia desce pro oceano a leste da cidade
  if (z > 1100 && x > 1980) {
    const t = Math.min(1, (x - 1980) / 220);
    h = h * (1 - t) - t * 3.4;
  }
  // Açude do sertão: depressão suave no terreno (água no nível do
  // chão, margem de terra úmida — nada de plataforma/disco)
  {
    const ex = (x - ACUDE_SERTAO.x) / (ACUDE_SERTAO.rx + 9);
    const ez = (z - ACUDE_SERTAO.z) / (ACUDE_SERTAO.rz + 7);
    const e = ex * ex + ez * ez;
    if (e < 1) {
      const t = 1 - e;
      h = h * e - 1.05 * t * t * (3 - 2 * t);
    }
  }
  // Costa e bordas do mapa descem pro mar
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > 2620) h -= ((edgeDist - 2620) / 380) * 5;
  if (z > 2380) h -= ((z - 2380) / 620) * 3.5;
  return h;
}

/* ------------------------------------------------------------------ */
/* Streaming de terreno SEM BURACO (correção 17/12 19:28: dirigindo   */
/* "pisca no mapa, aparece água embaixo e do nada aparece a grama").  */
/* Causa: ao cruzar a fronteira de um pedaço (300 m), o anel de       */
/* vários pedaços mudava e eles eram APAGADOS de uma vez, remontando */
/* só 3 por vez — no buraco aparecia o plano do oceano que fica      */
/* embaixo do mapa inteiro. Agora pedaço que só muda de nível fica   */
/* VISÍVEL até o substituto estar pronto (troca sem buraco); só sai  */
/* de cena quem ficou fora do alcance (longe, atrás da névoa).       */
/* ------------------------------------------------------------------ */

export interface ChunkPlan {
  /** Pedaços a (re)montar agora, do mais perto pro mais longe. */
  build: { key: string; cx: number; cz: number; ring: number }[];
  /** Pedaços que sobraram na fila pra próxima rodada. */
  queue: { key: string; cx: number; cz: number; ring: number }[];
  /** Pedaços fora do alcance: podem sair de cena. */
  remove: string[];
  /** Pedaços mantidos visíveis enquanto o substituto não fica pronto. */
  keepVisible: string[];
}

export function planChunkStreaming(
  playerX: number,
  playerZ: number,
  existing: ReadonlyMap<string, number>,
  budget: number
): ChunkPlan {
  const CH = 300;
  const pcx = Math.floor((playerX + 3000) / CH);
  const pcz = Math.floor((playerZ + 3000) / CH);
  const wanted = new Map<string, number>();
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const cx = pcx + dx;
      const cz = pcz + dz;
      if (cx < 0 || cz < 0 || cx > 19 || cz > 19) continue;
      wanted.set(`${cx},${cz}`, Math.max(Math.abs(dx), Math.abs(dz)));
    }
  }
  const remove: string[] = [];
  const keepVisible: string[] = [];
  for (const [key, level] of existing) {
    const ring = wanted.get(key);
    if (ring === undefined) remove.push(key);
    else if (ring !== level) keepVisible.push(key);
  }
  const missing = [...wanted.entries()]
    .filter(([key, ring]) => existing.get(key) !== ring)
    .sort((a, b) => a[1] - b[1])
    .map(([key, ring]) => {
      const [cx, cz] = key.split(',').map(Number);
      return { key, cx, cz, ring };
    });
  return {
    build: missing.slice(0, budget),
    queue: missing.slice(budget),
    remove,
    keepVisible,
  };
}

export function isOnRoad(x: number, z: number): boolean {
  if (isOnHighway(x, z)) return true;
  if (Math.hypot(x, z) > 300) return false;
  for (const r of ROAD_COORDS) {
    if (Math.abs(x - r) <= ROAD_HALF_WIDTH || Math.abs(z - r) <= ROAD_HALF_WIDTH) {
      return true;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Trânsito PASSANDO na pista (correção 17/12): mão certa brasileira,  */
/* centro da faixa, curva dentro do asfalto, semáforo antes da faixa.  */
/* ------------------------------------------------------------------ */

/**
 * Deslocamento do centro da faixa em relação ao eixo da via.
 * Mão direita: indo pra +Z a faixa fica a oeste (-X); indo pra +X a
 * faixa fica ao sul (+Z). (Antes era o contrário: carro na contramão
 * encostado no meio-fio, parecendo estar na calçada.)
 */
export function trafficLaneOffset(axis: 'x' | 'z', dir: 1 | -1, halfWidth: number): number {
  return (axis === 'z' ? -dir : dir) * (halfWidth / 2);
}

/** Ponto (x,z) de um carro na rota: eixo, coordenada da via, posição. */
export function trafficPoint(
  axis: 'x' | 'z', road: number, dir: 1 | -1, pos: number, halfWidth: number,
  laneShift = 0
): { x: number; z: number } {
  const lane = road + trafficLaneOffset(axis, dir, halfWidth) + laneShift;
  return axis === 'z' ? { x: lane, z: pos } : { x: pos, z: lane };
}

/** Curva de conversão: Bézier quadrática entrada -> canto -> saída. */
export function turnBezierPoint(
  p0: { x: number; z: number }, pc: { x: number; z: number },
  p1: { x: number; z: number }, t: number
): { x: number; z: number; yaw: number } {
  const u = 1 - t;
  const x = u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x;
  const z = u * u * p0.z + 2 * u * t * pc.z + t * t * p1.z;
  const dx = 2 * u * (pc.x - p0.x) + 2 * t * (p1.x - pc.x);
  const dz = 2 * u * (pc.z - p0.z) + 2 * t * (p1.z - pc.z);
  return { x, z, yaw: Math.atan2(dx, dz) };
}

/**
 * Geometria de uma conversão num cruzamento da grade: entrada 7 m
 * antes do centro, saída 7 m depois, controle no encontro das linhas
 * de centro das faixas (curva nunca corta calçada/esquina).
 */
export function trafficTurnGeometry(
  axis: 'x' | 'z', road: number, dir: 1 | -1, cross: number,
  turn: 'direita' | 'esquerda', halfWidth: number
): {
  p0: { x: number; z: number }; pc: { x: number; z: number };
  p1: { x: number; z: number };
  newAxis: 'x' | 'z'; newRoad: number; newDir: 1 | -1; endPos: number;
} {
  const hx = axis === 'x' ? dir : 0;
  const hz = axis === 'z' ? dir : 0;
  // Direita de quem dirige (mão brasileira)
  const rx = -hz;
  const rz = hx;
  const s = turn === 'direita' ? 1 : -1;
  const nhx = rx * s;
  const nhz = rz * s;
  const newAxis: 'x' | 'z' = axis === 'z' ? 'x' : 'z';
  const newDir = (newAxis === 'x' ? nhx : nhz) as 1 | -1;
  const p0 = trafficPoint(axis, road, dir, cross - dir * 7, halfWidth);
  const endPos = road + newDir * 7;
  const p1 = trafficPoint(newAxis, cross, newDir, endPos, halfWidth);
  const pc = axis === 'z' ? { x: p0.x, z: p1.z } : { x: p1.x, z: p0.z };
  return { p0, pc, p1, newAxis, newRoad: cross, newDir, endPos };
}

/** Está sobre asfalto de verdade (rua/avenida/rodovia/rua de região)? */
export function isOnAsphalt(x: number, z: number): boolean {
  if (isOnHighway(x, z)) return true;
  if (Math.abs(x) < 130 && Math.abs(z) < 125) {
    for (const r of ROAD_COORDS) {
      if (Math.abs(x - r) <= ROAD_HALF_WIDTH && z > -96 && z < 106) return true;
      if (Math.abs(z - r) <= ROAD_HALF_WIDTH && x > -115 && x < 115) return true;
    }
  }
  // Ruas em cruz das cidades/vilarejos
  for (const r of REGIONS) {
    if (r.kind === 'favela' || r.name === 'Vila Brasil') continue;
    const size = r.kind === 'cidade' ? 210 : 150;
    if (Math.abs(x - r.x) <= ROAD_HALF_WIDTH && Math.abs(z - r.z) <= size * 0.45) return true;
    if (Math.abs(z - r.z) <= ROAD_HALF_WIDTH && Math.abs(x - r.x) <= size / 2) return true;
  }
  // Morro: rua de entrada + rua da base (calçadão NÃO é asfalto de carro)
  if (Math.abs(x - 190) <= 4 && z > -47 && z < 2) return true;
  if (Math.abs(z + 42) <= 4 && x > 104 && x < 276) return true;
  return false;
}

/** Ciclo do semáforo (24 s): avenida (z) e rua (x) alternam. */
export function trafficLightAt(phase: number, axis: 'x' | 'z'): 'verde' | 'amarelo' | 'vermelho' {
  const t = ((phase % 24) + 24) % 24;
  if (axis === 'z') return t < 9 ? 'verde' : t < 11 ? 'amarelo' : 'vermelho';
  return t < 11 ? 'vermelho' : t < 20 ? 'verde' : t < 22 ? 'amarelo' : 'vermelho';
}

/**
 * Ponto da pista mais perto do jogador pra táxi/SAMU/bombeiro/garagem
 * pararem NA RUA perto dele (nunca em cima da calçada onde ele está).
 */
export function nearestRoadStop(
  px: number, pz: number, ahead = 11
): { x: number; z: number; yaw: number } {
  interface Cand { axis: 'x' | 'z'; road: number; half: number; lo: number; hi: number }
  const cands: Cand[] = [];
  if (Math.abs(px) < 170 && Math.abs(pz) < 170) {
    for (const r of ROAD_COORDS) {
      cands.push({ axis: 'z', road: r, half: ROAD_HALF_WIDTH, lo: -90, hi: 100 });
      cands.push({ axis: 'x', road: r, half: ROAD_HALF_WIDTH, lo: -108, hi: 108 });
    }
  }
  for (const r of REGIONS) {
    if (r.kind === 'favela' || r.name === 'Vila Brasil') continue;
    if (distance2D(px, pz, r.x, r.z) < 300) {
      cands.push({ axis: 'z', road: r.x, half: ROAD_HALF_WIDTH, lo: r.z - 95, hi: r.z + 95 });
      cands.push({ axis: 'x', road: r.z, half: ROAD_HALF_WIDTH, lo: r.x - 95, hi: r.x + 95 });
    }
  }
  for (const h of HIGHWAYS) {
    if (h.z1 === h.z2) cands.push({ axis: 'x', road: h.z1, half: 6.5, lo: Math.min(h.x1, h.x2), hi: Math.max(h.x1, h.x2) });
    else cands.push({ axis: 'z', road: h.x1, half: 6.5, lo: Math.min(h.z1, h.z2), hi: Math.max(h.z1, h.z2) });
  }
  let best: Cand | null = null;
  let bestD = Infinity;
  for (const c of cands) {
    const along = c.axis === 'z' ? pz : px;
    const across = c.axis === 'z' ? px : pz;
    if (along < c.lo - 40 || along > c.hi + 40) continue;
    const d = Math.abs(across - c.road);
    if (d < bestD) { bestD = d; best = c; }
  }
  const c = best ?? { axis: 'x' as const, road: 0, half: 6.5, lo: -2400, hi: 2400 };
  const along = c.axis === 'z' ? pz : px;
  // Para um pouco à frente, na faixa certa do sentido que passa perto
  const dir: 1 | -1 = along + ahead <= c.hi ? 1 : -1;
  const pos = Math.max(c.lo + 4, Math.min(c.hi - 4, along + dir * ahead));
  const p = trafficPoint(c.axis, c.road, dir, pos, c.half);
  const yaw = c.axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  return { x: p.x, z: p.z, yaw };
}

export function clampToWorldBounds(x: number, z: number): { x: number; z: number } {
  const lim = WORLD_HALF_EXTENT - 10;
  return {
    x: Math.max(-lim, Math.min(lim, x)),
    z: Math.max(-lim, Math.min(lim, z)),
  };
}

/** Loja/serviço entrávvel andando pela porta automática (casa e aeroporto não). */
export function isEnterableLocation(loc: WorldLocation): boolean {
  // Casa também é entrávvel — mas a porta só abre pro dono (engine confere).
  // Aeroporto e o bairro da favela não são interiores.
  return loc.id !== 'aeroporto' && loc.id !== 'morro_esperanca';
}

export interface Doorway {
  faceAngle: number;
  frontDist: number;
  halfFacade: number;
  outX: number;
  outZ: number;
  doorX: number;
  doorZ: number;
  counterX: number;
  counterZ: number;
}

/** Fachada da porta: lado do prédio virado pro ponto de interação. */
export function doorwayFor(loc: WorldLocation): Doorway {
  const dx = loc.interactX - loc.x;
  const dz = loc.interactZ - loc.z;
  let outX = 0;
  let outZ = 1;
  let faceAngle = 0;
  let frontDist = loc.depth / 2;
  let halfFacade = loc.width / 2;
  if (Math.abs(dx) > Math.abs(dz)) {
    outX = dx >= 0 ? 1 : -1;
    outZ = 0;
    faceAngle = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
    frontDist = loc.width / 2;
    halfFacade = loc.depth / 2;
  } else {
    outZ = dz >= 0 ? 1 : -1;
    faceAngle = dz >= 0 ? 0 : Math.PI;
  }
  return {
    faceAngle,
    frontDist,
    halfFacade,
    outX,
    outZ,
    doorX: loc.x + outX * frontDist,
    doorZ: loc.z + outZ * frontDist,
    counterX: loc.x - outX * (frontDist - 2.6),
    counterZ: loc.z - outZ * (frontDist - 2.6),
  };
}

export function isInsideLocation(loc: WorldLocation, x: number, z: number): boolean {
  return (
    isEnterableLocation(loc) &&
    Math.abs(x - loc.x) < loc.width / 2 - 0.2 &&
    Math.abs(z - loc.z) < loc.depth / 2 - 0.2
  );
}

interface LocalBox { u0: number; u1: number; v0: number; v1: number; glass?: boolean }

/** Colisão de parede de loja entrávvel, no referencial da fachada
 *  (u = lateral, v = pra fora). Vão da porta só passa com ela aberta. */
function resolveEnterableWalls(
  loc: WorldLocation,
  x: number,
  z: number,
  radius: number,
  doorOpen: boolean
): { x: number; z: number; collided: boolean } {
  const d = doorwayFor(loc);
  const latX = d.outZ;
  const latZ = -d.outX;
  let u = (x - loc.x) * latX + (z - loc.z) * latZ;
  let v = (x - loc.x) * d.outX + (z - loc.z) * d.outZ;
  const hf = d.halfFacade;
  const hd = d.frontDist;
  const t = 0.19;
  const counterHalf = Math.min(3, hf - 1.2);
  const boxes: LocalBox[] = [
    { u0: -hf - t, u1: hf + t, v0: -hd - t, v1: -hd + t }, // fundo
    { u0: -hf - t, u1: -hf + t, v0: -hd, v1: hd }, // lateral esq
    { u0: hf - t, u1: hf + t, v0: -hd, v1: hd }, // lateral dir
    { u0: -hf - t, u1: -1.5, v0: hd - t, v1: hd + t }, // frente esq
    { u0: 1.5, u1: hf + t, v0: hd - t, v1: hd + t }, // frente dir
    // balcão (atendente atrás dele)
    { u0: -counterHalf, u1: counterHalf, v0: -hd + 2.15, v1: -hd + 3.05 },
  ];
  if (!doorOpen) {
    boxes.push({ u0: -1.5, u1: 1.5, v0: hd - t, v1: hd + t, glass: true }); // vidro fechado
  }
  let collided = false;
  for (const b of boxes) {
    const cu = Math.max(b.u0, Math.min(b.u1, u));
    const cv = Math.max(b.v0, Math.min(b.v1, v));
    const du = u - cu;
    const dv = v - cv;
    const distSq = du * du + dv * dv;
    if (distSq >= radius * radius) continue;
    collided = true;
    if (distSq > 1e-9) {
      const dist = Math.sqrt(distSq);
      u = cu + (du / dist) * radius;
      v = cv + (dv / dist) * radius;
    } else if (b.glass) {
      v = b.v1 + radius; // vidro fechado sempre empurra pra fora
    } else {
      // centro dentro da caixa: empurra pelo lado de menor penetração
      const pushL = u - b.u0 + radius;
      const pushR = b.u1 - u + radius;
      const pushB = v - b.v0 + radius;
      const pushF = b.v1 - v + radius;
      const m = Math.min(pushL, pushR, pushB, pushF);
      // empate: prefere sair do prédio (longe do centro), nunca entrar
      if (v >= 0 && pushF <= m + 1e-9) v = b.v1 + radius;
      else if (v < 0 && pushB <= m + 1e-9) v = b.v0 - radius;
      else if (u >= 0 && pushR <= m + 1e-9) u = b.u1 + radius;
      else if (u < 0 && pushL <= m + 1e-9) u = b.u0 - radius;
      else if (m === pushL) u = b.u0 - radius;
      else if (m === pushR) u = b.u1 + radius;
      else if (m === pushB) v = b.v0 - radius;
      else v = b.v1 + radius;
    }
  }
  return {
    x: loc.x + u * latX + v * d.outX,
    z: loc.z + u * latZ + v * d.outZ,
    collided,
  };
}

/** Está dentro de alguma favela (Morro da Esperança ou mini)? */
export function favelaAt(x: number, z: number): string | null {
  if (x >= FAVELA.x0 && x <= FAVELA.x1 && z >= FAVELA.z0 && z <= FAVELA.z1) {
    return 'Morro da Esperança';
  }
  for (const f of MINI_FAVELAS) {
    if (Math.abs(x - f.x) <= MINI_FAVELA_W / 2 + 2 &&
        Math.abs(z - f.z) <= MINI_FAVELA_D / 2 + 2) return f.name;
  }
  return null;
}

/**
 * Altura do chão PRA VEÍCULO: nunca telhado/laje/escadaria de favela.
 * Dentro da favela só a rua da entrada/base é dirigível; beco,
 * terraço e laje retornam null = veículo não entra/sobe (v2.7:
 * "não quero carros de polícia passando em cima dos teto" +
 * "impede de subir na favela também").
 */
export function vehicleGroundHeightAt(x: number, z: number): number | null {
  if (x >= FAVELA.x0 && x <= FAVELA.x1 && z >= FAVELA.z0 && z <= FAVELA.z1) {
    if (z >= -46) return groundHeightAt(x, z); // base/quadra/rua entrada
    return null; // beco/escadaria/terraço/laje: carro não sobe
  }
  for (const f of MINI_FAVELAS) {
    if (Math.abs(x - f.x) <= MINI_FAVELA_W / 2 && Math.abs(z - f.z) <= MINI_FAVELA_D / 2) {
      if (z - f.z > 13.5) return f.baseY; // rua da entrada
      return null;
    }
  }
  return groundHeightAt(x, z);
}

/** Caixas sólidas da favela: casinhas (abaixo da laje) + cerca da quadra. */
export const FAVELA_SOLID_BOXES: { x: number; z: number; w: number; d: number; topY: number }[] = [
  ...FAVELA_HOUSES.map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d, topY: h.baseY + h.h })),
  // Cerca da quadra (portões: leste z -28..-22 e sul x 156..162)
  { x: 159, z: -36, w: 26.4, d: 0.35, topY: 2.7 },
  { x: 149.5, z: -14, w: 7.4, d: 0.35, topY: 2.7 },
  { x: 168.5, z: -14, w: 7.4, d: 0.35, topY: 2.7 },
  { x: 146, z: -25, w: 0.35, d: 22.4, topY: 2.7 },
  { x: 172, z: -32, w: 0.35, d: 8.4, topY: 2.7 },
  { x: 172, z: -18, w: 0.35, d: 8.4, topY: 2.7 },
  // BARRICADA da entrada (v2.7): blocos/manilhas/pneus barrando a rua
  // (x 184,8..195,2, z=-17) com passagem estreita de 1,6 m em
  // x 187,2..188,8 — só pedestre/moto devagar; carro/viatura bate.
  { x: 186.0, z: -9.5, w: 2.4, d: 1.3, topY: 1.3 },
  { x: 192.0, z: -9.5, w: 6.4, d: 1.3, topY: 1.3 },
  // Checkpoint/arco: guarita, barreiras laterais e pilares solidos
  { x: 183.2, z: -17, w: 2.6, d: 2.6, topY: 3.0 },
  { x: 184.6, z: -13, w: 0.5, d: 3.2, topY: 2.5 },
  { x: 195.4, z: -13, w: 0.5, d: 3.2, topY: 2.5 },
  { x: 185.2, z: -12, w: 1.15, d: 1.15, topY: 6.2 },
  { x: 194.8, z: -12, w: 1.15, d: 1.15, topY: 6.2 },
  // Muretas da escadaria entre os becos (vao livre em cada beco)
  ...[[-52.8, 13.6, 1.6], [-70, 11.2, 4.8], [-86, 11.2, 8.0], [-102, 11.2, 11.2]].flatMap(
    ([cz, len, top]) => [
      { x: 185.1, z: cz, w: 0.5, d: len, topY: top },
      { x: 194.9, z: cz, w: 0.5, d: len, topY: top },
    ]
  ),
];

/** Degrau maximo a pe: nao sobe parede/telhado/terraco sem caminho.
 *  Escadaria e beco sobem suave; laje so pulando de verdade ou vindo
 *  de nivel vizinho. Corrige o video (andar por cima de telhado). */
export function canStepTo(fromY: number, x: number, z: number, maxStep = 0.62): boolean {
  return groundHeightAt(x, z) <= fromY + maxStep;
}

export function resolveBuildingCollisions(
  x: number,
  z: number,
  radius: number,
  locations: WorldLocation[] = WORLD_LOCATIONS,
  openDoorIds?: ReadonlySet<string>,
  y = 0
): { x: number; z: number; collided: boolean } {
  let outX = x;
  let outZ = z;
  let collided = false;

  // Aeroporto: pátio/pista/heliponto abertos, mas a TORRE de
  // controle (96,-60, 5x5, h11) é parede sólida — vídeo v2.8.
  if (Math.abs(outX - 96) < 2.5 + radius && Math.abs(outZ + 60) < 2.5 + radius && y < 11) {
    collided = true;
    const overlapX = 2.5 + radius - Math.abs(outX - 96);
    const overlapZ = 2.5 + radius - Math.abs(outZ + 60);
    if (overlapX < overlapZ) outX += outX >= 96 ? overlapX : -overlapX;
    else outZ += outZ >= -60 ? overlapZ : -overlapZ;
  }
  for (const loc of locations) {
    if (loc.id === 'aeroporto' || loc.id === 'morro_esperanca') continue; // bairro aberto
    // Voando por cima do telhado não bate (helicóptero/avião)
    if (y > groundHeightAt(loc.x, loc.z) + loc.height + 1.2) continue;
    // Loja entrávvel: parede com vão de porta (só a pé; veículo vê prédio sólido)
    if (isEnterableLocation(loc) && radius <= 0.65) {
      const near =
        Math.abs(outX - loc.x) < loc.width / 2 + radius + 0.4 &&
        Math.abs(outZ - loc.z) < loc.depth / 2 + radius + 0.4;
      if (!near) continue;
      const res = resolveEnterableWalls(loc, outX, outZ, radius, openDoorIds?.has(loc.id) ?? false);
      outX = res.x;
      outZ = res.z;
      collided = collided || res.collided;
      continue;
    }
    const halfW = loc.width / 2 + radius;
    const halfD = loc.depth / 2 + radius;
    const dx = outX - loc.x;
    const dz = outZ - loc.z;

    if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
      collided = true;
      const overlapX = halfW - Math.abs(dx);
      const overlapZ = halfD - Math.abs(dz);
      if (overlapX < overlapZ) {
        outX += dx >= 0 ? overlapX : -overlapX;
      } else {
        outZ += dz >= 0 ? overlapZ : -overlapZ;
      }
    }
  }

  // Favela: casinhas sólidas abaixo da laje (em cima da laje pode andar),
  // sem fechar beco/escadaria (as caixas são só as casas e a cerca).
  if (outX > FAVELA.x0 - 4 && outX < FAVELA.x1 + 4 && outZ > FAVELA.z0 - 4 && outZ < FAVELA.z1 + 4) {
    for (const b of FAVELA_SOLID_BOXES) {
      if (y >= b.topY - 0.55) continue;
      const halfW = b.w / 2 + radius;
      const halfD = b.d / 2 + radius;
      const dx = outX - b.x;
      const dz = outZ - b.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        collided = true;
        const overlapX = halfW - Math.abs(dx);
        const overlapZ = halfD - Math.abs(dz);
        if (overlapX < overlapZ) outX += dx >= 0 ? overlapX : -overlapX;
        else outZ += dz >= 0 ? overlapZ : -overlapZ;
      }
    }
  }

  // Mini-favelas: casinhas sólidas + barricada da entrada (gap 1,6 m)
  for (const f of MINI_FAVELAS) {
    if (Math.abs(outX - f.x) > MINI_FAVELA_W / 2 + 6 ||
        Math.abs(outZ - f.z) > MINI_FAVELA_D / 2 + 8) continue;
    const boxes = [
      ...MINI_FAVELA_HOUSES.filter((h) => h.favelaId === f.id)
        .map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d, topY: h.baseY + h.h })),
      { x: f.x - 4.4, z: f.z + 23, w: 3.2, d: 1.3, topY: f.baseY + 1.3 },
      { x: f.x + 2.6, z: f.z + 23, w: 6.8, d: 1.3, topY: f.baseY + 1.3 },
    ];
    for (const b of boxes) {
      if (y >= b.topY - 0.55) continue;
      const halfW = b.w / 2 + radius;
      const halfD = b.d / 2 + radius;
      const dx = outX - b.x;
      const dz = outZ - b.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        collided = true;
        const overlapX = halfW - Math.abs(dx);
        const overlapZ = halfD - Math.abs(dz);
        if (overlapX < overlapZ) outX += dx >= 0 ? overlapX : -overlapX;
        else outZ += dz >= 0 ? overlapZ : -overlapZ;
      }
    }
  }

  const clamped = clampToWorldBounds(outX, outZ);
  return { x: clamped.x, z: clamped.z, collided };
}

export function searchLocations(
  query: string,
  categoryFilter: string = 'todos',
  locations: WorldLocation[] = WORLD_LOCATIONS
): WorldLocation[] {
  const q = query.trim().toLowerCase();
  return locations.filter((loc) => {
    const matchesCat = categoryFilter === 'todos' || loc.category === categoryFilter;
    if (!matchesCat) return false;
    if (!q) return true;
    return (
      loc.name.toLowerCase().includes(q) ||
      loc.shortName.toLowerCase().includes(q) ||
      loc.description.toLowerCase().includes(q) ||
      loc.category.toLowerCase().includes(q)
    );
  });
}

export function findNearestLocation(
  x: number,
  z: number,
  maxDistance: number = 8,
  locations: WorldLocation[] = WORLD_LOCATIONS
): WorldLocation | null {
  let best: WorldLocation | null = null;
  let bestDist = maxDistance;
  for (const loc of locations) {
    const d = distance2D(x, z, loc.interactX, loc.interactZ);
    if (d <= bestDist) {
      bestDist = d;
      best = loc;
    }
  }
  return best;
}

export function applyShopPurchase(
  profile: PlayerProfile,
  item: ShopItem
): {
  success: boolean;
  message: string;
  updatedProfile: PlayerProfile;
} {
  const weaponId = weaponIdOfItem(item.id);
  const alreadyOwned =
    (((item.effectType === 'outfit' ||
      item.effectType === 'pants' ||
      item.effectType === 'hair' ||
      item.effectType === 'accessory' ||
      item.effectType === 'tattoo') &&
      profile.ownedItems.includes(item.id)) ||
      (weaponId !== null && (profile.weapons ?? ['pistola']).includes(weaponId)));

  const effectivePrice = alreadyOwned ? 0 : item.price;
  if (profile.cash < effectivePrice) {
    return {
      success: false,
      message: `Dinheiro insuficiente! Faltam R$ ${effectivePrice - profile.cash}.`,
      updatedProfile: profile,
    };
  }

  const next: PlayerProfile = {
    ...profile,
    cash: profile.cash - effectivePrice,
    totalSpent: (profile.totalSpent ?? 0) + effectivePrice,
    ownedItems: [...profile.ownedItems],
    customization: { ...profile.customization },
  };

  if (effectivePrice > 0 && !next.ownedItems.includes(item.id)) {
    if (
      item.effectType === 'outfit' ||
      item.effectType === 'pants' ||
      item.effectType === 'hair' ||
      item.effectType === 'accessory' ||
      item.effectType === 'tattoo'
    ) {
      next.ownedItems.push(item.id);
    }
  }

  let message = `${item.name} equipado/aplicado!`;
  switch (item.effectType) {
    case 'heal':
      next.hp = Math.min(next.maxHp, next.hp + (item.effectValue ?? 30));
      message = `${item.name} consumido! Vida em ${Math.round(next.hp)}%.`;
      break;
    case 'stamina':
      next.stamina = Math.min(100, next.stamina + (item.effectValue ?? 40));
      if (item.id === 'merc_guarana' || item.id === 'agua_galao') {
        next.hp = Math.min(next.maxHp, next.hp + 15);
      }
      if (item.shopType === 'loja_agua') {
        next.waterBottles += 1;
      }
      message = `${item.name}: Fôlego restaurado!`;
      break;
    case 'armor':
      next.armor = Math.min(100, next.armor + (item.effectValue ?? 50));
      message = `Colete atualizado para ${Math.round(next.armor)}%!`;
      break;
    case 'ammo':
      if (weaponId !== null && alreadyOwned) {
        message = `${item.name} equipada!`;
      } else {
        next.ammo += item.effectValue ?? 24;
        message =
          weaponId !== null
            ? `${item.name} comprada e equipada! +${item.effectValue ?? 24} munições.`
            : `+${item.effectValue ?? 24} munições adicionadas!`;
      }
      break;
    case 'gas_canister':
      next.gasCanisters += item.effectValue ?? 1;
      message = `Botijão P13 guardado! Total: ${next.gasCanisters}.`;
      break;
    case 'clear_wanted':
      next.wantedStars = 0;
      next.wantedDecayTimer = 0;
      message = 'Fiança paga! Estrelas de procurado zeradas.';
      break;
    case 'outfit':
      next.customization.outfit = item.styleValue as PlayerProfile['customization']['outfit'];
      break;
    case 'pants':
      next.customization.pants = item.styleValue as PlayerProfile['customization']['pants'];
      break;
    case 'hair':
      next.customization.hairStyle = item.styleValue as PlayerProfile['customization']['hairStyle'];
      if (item.colorValue) next.customization.hairColor = item.colorValue;
      break;
    case 'accessory':
      next.customization.accessory = item.styleValue as PlayerProfile['customization']['accessory'];
      break;
    case 'tattoo':
      next.customization.tattoo = item.styleValue as PlayerProfile['customization']['tattoo'];
      break;
  }

  return { success: true, message, updatedProfile: next };
}

export function performRobbery(
  profile: PlayerProfile,
  location: WorldLocation,
  cooldowns: Record<string, number>,
  nowSec: number,
  rngVal: number = Math.random()
): {
  success: boolean;
  payout: number;
  message: string;
  updatedProfile: PlayerProfile;
  updatedCooldowns: Record<string, number>;
} {
  if (!location.robbable) {
    return {
      success: false,
      payout: 0,
      message: `${location.name} não pode ser assaltado.`,
      updatedProfile: profile,
      updatedCooldowns: cooldowns,
    };
  }

  const readyAt = cooldowns[location.id] ?? 0;
  if (nowSec < readyAt) {
    const wait = Math.ceil(readyAt - nowSec);
    return {
      success: false,
      payout: 0,
      message: `Cofre vazio! Aguarde ${wait}s para tentar novamente.`,
      updatedProfile: profile,
      updatedCooldowns: cooldowns,
    };
  }

  const span = location.robPayoutMax - location.robPayoutMin;
  const payout = Math.round(location.robPayoutMin + span * Math.max(0, Math.min(1, rngVal)));
  const newStars = Math.min(5, Math.max(profile.wantedStars, location.robStars) + (profile.wantedStars >= location.robStars ? 1 : 0));

  const nextProfile: PlayerProfile = {
    ...profile,
    cash: profile.cash + payout,
    totalEarned: (profile.totalEarned ?? 0) + payout,
    wantedStars: newStars,
    wantedDecayTimer: 22 + newStars * 6,
    totalRobberies: profile.totalRobberies + 1,
  };

  return {
    success: true,
    payout,
    message: `Assalto em ${location.shortName}! +R$ ${payout} (${newStars}★ Procurado)`,
    updatedProfile: nextProfile,
    updatedCooldowns: {
      ...cooldowns,
      [location.id]: nowSec + 45,
    },
  };
}

export interface PlayerDamageResult {
  profile: PlayerProfile;
  hpLost: number;
  armorLost: number;
  died: boolean;
}

/** Dano central: colete absorve 70% até acabar; o resto tira vida. */
export function damagePlayerProfile(
  profile: PlayerProfile,
  rawDamage: number,
  ignoreArmor = false
): PlayerDamageResult {
  if (rawDamage <= 0 || profile.hp <= 0) {
    return { profile, hpLost: 0, armorLost: 0, died: profile.hp <= 0 };
  }
  let remaining = rawDamage;
  let armor = Math.max(0, profile.armor);
  const armorBefore = armor;
  if (!ignoreArmor && armor > 0) {
    const absorbed = Math.min(armor, remaining * 0.7);
    armor -= absorbed;
    remaining -= absorbed;
  }
  const hpBefore = Math.max(0, profile.hp);
  const hp = Math.max(0, hpBefore - remaining);
  const next = {
    ...profile,
    armor: Math.round(armor * 10) / 10,
    hp: Math.round(hp * 10) / 10,
  };
  return {
    profile: next,
    hpLost: Math.round((hpBefore - next.hp) * 10) / 10,
    armorLost: Math.round((armorBefore - next.armor) * 10) / 10,
    died: next.hp <= 0,
  };
}

export function applyDamageToPlayer(
  profile: PlayerProfile,
  rawDamage: number
): PlayerProfile {
  return damagePlayerProfile(profile, rawDamage).profile;
}

export interface DeathSettlement {
  profile: PlayerProfile;
  cashLost: number;
  hospitalBill: number;
  billPaid: number;
}

/**
 * Morte estilo GTA: perde 18% do bolso (mínimo R$ 100 se tiver),
 * conta do hospital de R$ 250 sai só do bolso restante. Banco fica
 * intocado. Armas e munição são mantidas.
 */
export function settleDeath(profile: PlayerProfile): DeathSettlement {
  const cash = Math.max(0, Math.floor(profile.cash));
  const cashLost = cash <= 0 ? 0 : Math.min(cash, Math.max(100, Math.round(cash * 0.18)));
  const hospitalBill = 250;
  const billPaid = Math.min(Math.max(0, cash - cashLost), hospitalBill);
  return {
    cashLost,
    hospitalBill,
    billPaid,
    profile: {
      ...profile,
      cash: cash - cashLost - billPaid,
      hp: profile.maxHp,
      armor: Math.max(0, profile.armor),
      stamina: 100,
      wantedStars: 0,
      wantedDecayTimer: 0,
      deaths: (profile.deaths ?? 0) + 1,
      prisonRemaining: 0,
      prisonBail: 0,
      prisonStars: 0,
    },
  };
}

export function prisonSentence(stars: number, arrestsBefore: number): {
  seconds: number;
  bail: number;
} {
  const st = Math.max(1, Math.min(5, Math.round(stars || 1)));
  const repeat = Math.max(0, Math.floor(arrestsBefore || 0));
  return {
    seconds: Math.min(150, 35 + st * 18 + repeat * 8),
    bail: 350 + st * 300 + repeat * 200,
  };
}

/** Fiança sai primeiro do bolso e depois do banco; null = sem saldo. */
export function payBail(profile: PlayerProfile, bail: number): PlayerProfile | null {
  const amount = Math.max(0, Math.round(bail));
  if (profile.cash + profile.bankBalance < amount) return null;
  const fromCash = Math.min(Math.max(0, profile.cash), amount);
  return {
    ...profile,
    cash: profile.cash - fromCash,
    bankBalance: profile.bankBalance - (amount - fromCash),
    prisonRemaining: 0,
    prisonBail: 0,
    prisonStars: 0,
    wantedStars: 0,
    wantedDecayTimer: 0,
  };
}

export const ILLEGAL_WEAPONS = [
  'pistola', 'revolver', 'faca', 'espingarda', 'smg', 'rifle', 'sniper', 'fuzil',
];

/** Ao ser preso, toda arma ilegal é apreendida; sobra só o punho. */
export function confiscateIllegalWeapons(profile: PlayerProfile): {
  profile: PlayerProfile;
  confiscated: string[];
} {
  const owned = profile.weapons ?? ['pistola'];
  const confiscated = owned.filter((w) => ILLEGAL_WEAPONS.includes(w));
  return {
    confiscated,
    profile: {
      ...profile,
      weapons: ['punho'],
      currentWeapon: 'punho',
      ammo: 0,
      armor: 0,
    },
  };
}

export function canSurrenderToPolice(input: {
  wantedStars: number;
  policeDistance: number;
  inVehicle: boolean;
  aiming: boolean;
  speed: number;
}): boolean {
  return input.wantedStars > 0 && !input.inVehicle && !input.aiming &&
    input.policeDistance <= 18 && input.speed <= 1.2;
}

export function crimeStars(current: number, severity: number): number {
  const cur = Math.max(0, Math.min(5, Math.round(current || 0)));
  const sev = Math.max(1, Math.min(5, Math.round(severity || 1)));
  return Math.min(5, Math.max(cur, sev, cur + (sev >= 3 ? 1 : 0)));
}


export function tickWantedDecay(
  profile: PlayerProfile,
  dt: number,
  policeNearby: boolean
): PlayerProfile {
  if (profile.wantedStars <= 0) return profile;
  if (policeNearby) {
    return {
      ...profile,
      wantedDecayTimer: Math.max(profile.wantedDecayTimer, 14),
    };
  }

  const nextTimer = profile.wantedDecayTimer - dt;
  if (nextTimer <= 0) {
    const nextStars = Math.max(0, profile.wantedStars - 1);
    return {
      ...profile,
      wantedStars: nextStars,
      wantedDecayTimer: nextStars > 0 ? 15 : 0,
    };
  }

  return {
    ...profile,
    wantedDecayTimer: nextTimer,
  };
}

export function getShopItemsByType(shopType: string): ShopItem[] {
  return SHOP_CATALOG.filter((item) => item.shopType === shopType);
}

export function generateDynamicMission(
  seedIndex: number,
  locations: WorldLocation[] = WORLD_LOCATIONS
): MissionDef {
  const robbables = locations.filter((l) => l.robbable);
  const shops = locations.filter((l) => l.shopType && l.id !== 'delegacia');
  const pick = Math.abs(seedIndex) % 3;

  if (pick === 0 && robbables.length >= 2) {
    const target = robbables[Math.abs(seedIndex) % robbables.length];
    const escape = locations.find((l) => l.id === 'aeroporto') ?? shops[0];
    return {
      id: `dyn_rob_${seedIndex}`,
      title: `Operação Dinâmica: ${target.shortName}`,
      giver: 'Contato Anônimo (Vila Brasil)',
      description: `Entre em ${target.name}, assalte o caixa [R] e fuja até ${escape.shortName}.`,
      rewardCash: 1400 + (Math.abs(seedIndex) % 4) * 350,
      steps: [
        {
          id: `dyn_step_1_${seedIndex}`,
          label: `Entre em ${target.shortName} e pressione [R] para assaltar`,
          targetX: target.interactX,
          targetZ: target.interactZ,
          radius: 8,
          kind: 'rob',
          requiredLocationId: target.id,
        },
        {
          id: `dyn_step_2_${seedIndex}`,
          label: `Despiste a PM seguindo até ${escape.shortName}`,
          targetX: escape.interactX,
          targetZ: escape.interactZ,
          radius: 10,
          kind: 'deliver',
        },
      ],
    };
  }

  if (pick === 1 && shops.length >= 2) {
    const fromLoc = shops[Math.abs(seedIndex) % shops.length];
    const toLoc = shops[(Math.abs(seedIndex) + 3) % shops.length];
    return {
      id: `dyn_del_${seedIndex}`,
      title: `Frete Rápido: ${fromLoc.shortName} → ${toLoc.shortName}`,
      giver: `Gerente (${fromLoc.shortName})`,
      description: `Retire uma encomenda em ${fromLoc.name} e entregue em ${toLoc.name}.`,
      rewardCash: 850 + (Math.abs(seedIndex) % 3) * 250,
      steps: [
        {
          id: `dyn_del_1_${seedIndex}`,
          label: `Vá até ${fromLoc.shortName} para retirar a encomenda`,
          targetX: fromLoc.interactX,
          targetZ: fromLoc.interactZ,
          radius: 7,
          kind: 'goto',
        },
        {
          id: `dyn_del_2_${seedIndex}`,
          label: `Entregue a encomenda na porta de ${toLoc.shortName}`,
          targetX: toLoc.interactX,
          targetZ: toLoc.interactZ,
          radius: 7,
          kind: 'deliver',
        },
      ],
    };
  }

  return {
    id: `dyn_air_${seedIndex}`,
    title: 'Patrulha de Helicóptero na Orla',
    giver: 'Torre Aérea Vila Brasil',
    description: 'Decole com o Helicóptero Águia e faça um voo baixo sobre a Praia Sul.',
    rewardCash: 1850,
    steps: [
      {
        id: `dyn_air_1_${seedIndex}`,
        label: 'Entre no Helicóptero Águia no Aeroporto [F]',
        targetX: 86,
        targetZ: -28,
        radius: 12,
        kind: 'vehicle',
        requiredVehicleKind: 'helicoptero',
      },
      {
        id: `dyn_air_2_${seedIndex}`,
        label: 'Sobrevoe o Shopping Vila Brasil acima de 10m de altitude',
        targetX: 28,
        targetZ: -26,
        targetY: 10,
        radius: 18,
        kind: 'fly',
      },
    ],
  };
}

export function computeNpcRoutine(
  role:
    | 'cidadao'
    | 'comerciante'
    | 'policial'
    | 'paramedico'
    | 'medico'
    | 'enfermeiro'
    | 'bombeiro'
    | 'paciente'
    | 'trabalhador',
  wantedStars: number,
  distToPlayer: number,
  fleeing: boolean,
  cycleVal: number
): NpcBehaviorState {
  if (role === 'comerciante') return 'comprando';
  if (role === 'policial') {
    if (wantedStars > 0 && distToPlayer < 45) return 'perseguindo';
    return 'patrulhando';
  }
  if (fleeing) return 'assustado';
  if (role === 'paciente') return 'conversando';
  if (role === 'paramedico') return 'patrulhando';
  if (role === 'medico' || role === 'enfermeiro' || role === 'bombeiro' || role === 'trabalhador')
    return 'conversando';
  if (cycleVal > 0.72) return 'comprando';
  if (cycleVal < 0.22) return 'conversando';
  return 'passeando';
}

export interface CharacterPoseResult {
  bodyOffsetY: number;
  bodyPitch: number;
  leftLegX: number;
  rightLegX: number;
  leftArmX: number;
  rightArmX: number;
  leftArmZ?: number;
  rightArmZ?: number;
  leftForeArmX?: number;
  rightForeArmX?: number;
  leftForeArmZ?: number;
  rightForeArmZ?: number;
  bodyRoll?: number;
  showWeapon: boolean;
}

export function computeCharacterPose(
  action: CharacterActionState,
  walkPhase: number,
  actionTimer: number,
  moving: boolean = false
): CharacterPoseResult {
  const s = Math.sin(walkPhase);
  switch (action) {
    case 'agachar': {
      const legWalk = moving ? s * 0.45 : 0;
      return {
        bodyOffsetY: -0.34,
        bodyPitch: 0.32,
        leftLegX: -0.72 + legWalk,
        rightLegX: -0.72 - legWalk,
        leftArmX: -0.42 - legWalk * 0.5,
        rightArmX: -0.42 + legWalk * 0.5,
        showWeapon: false,
      };
    }
    case 'correr':
      return {
        bodyOffsetY: Math.abs(s) * 0.08,
        bodyPitch: 0.2,
        leftLegX: s * 1.05,
        rightLegX: -s * 1.05,
        leftArmX: -s * 0.95,
        rightArmX: s * 0.95,
        showWeapon: false,
      };
    case 'andar':
      return {
        bodyOffsetY: Math.abs(s) * 0.03,
        bodyPitch: 0.04,
        leftLegX: s * 0.62,
        rightLegX: -s * 0.62,
        leftArmX: -s * 0.52,
        rightArmX: s * 0.52,
        showWeapon: false,
      };
    case 'mirar': {
      const legWalk = moving ? s * 0.48 : 0;
      return {
        bodyOffsetY: 0,
        bodyPitch: 0.05,
        leftLegX: legWalk,
        rightLegX: -legWalk,
        leftArmX: -0.95,
        rightArmX: -1.52,
        showWeapon: true,
      };
    }
    case 'atirar': {
      const legWalk = moving ? s * 0.42 : 0;
      return {
        bodyOffsetY: 0,
        bodyPitch: 0.04,
        leftLegX: legWalk,
        rightLegX: -legWalk,
        leftArmX: -0.95,
        rightArmX: -1.88,
        showWeapon: true,
      };
    }
    case 'roubar': {
      const sweep = Math.sin(actionTimer * 18) * 0.35;
      return {
        bodyOffsetY: -0.1,
        bodyPitch: 0.26,
        leftLegX: 0.15,
        rightLegX: -0.15,
        leftArmX: -1.35 + sweep,
        rightArmX: -1.35 - sweep,
        showWeapon: false,
      };
    }
    case 'sair_veiculo': {
      const arc = Math.sin(Math.min(1, Math.max(0, actionTimer)) * Math.PI);
      return {
        bodyOffsetY: arc * 0.22,
        bodyPitch: 0.14,
        leftLegX: 0.72 * arc,
        rightLegX: -0.58 * arc,
        leftArmX: -0.55 * arc,
        rightArmX: 0.45 * arc,
        showWeapon: false,
      };
    }
    case 'pular': {
      const t = Math.min(1, Math.max(0, actionTimer));
      const apex = Math.sin(t * Math.PI);
      return {
        bodyOffsetY: apex * 0.18,
        bodyPitch: 0.16 - t * 0.26,
        leftLegX: -0.92 * apex + 0.15,
        rightLegX: -0.36 * apex - 0.1,
        leftArmX: -2.15 * apex - 0.2,
        rightArmX: -1.85 * apex - 0.2,
        showWeapon: false,
      };
    }
    case 'nadar': {
      const stroke = Math.sin(actionTimer * 5.2);
      return {
        bodyOffsetY: -0.62 + Math.sin(actionTimer * 2.6) * 0.07,
        bodyPitch: 1.05,
        leftLegX: stroke * 0.55,
        rightLegX: -stroke * 0.55,
        leftArmX: -2.4 + stroke * 1.5,
        rightArmX: -2.4 - stroke * 1.5,
        leftArmZ: 0.35,
        rightArmZ: -0.35,
        showWeapon: false,
      };
    }
    case 'sentado': {
      // SÓ em banco/cadeira de verdade: pelve desce até o assento
      // (~0,55 m). Sem assento embaixo, esse offset enterra a pessoa
      // no asfalto (bug do print 104: mulher de verde na avenida).
      return {
        bodyOffsetY: -0.4,
        bodyPitch: 0.08,
        leftLegX: -1.35,
        rightLegX: -1.35,
        leftArmX: -0.35,
        rightArmX: -0.35,
        showWeapon: false,
      };
    }
    case 'celular': {
      // Cabeça baixa no celular, corpo EM PÉ (pitch 0,34 fazia o NPC
      // parecer inclinado de lado andando — print 104, amarelo).
      const tap = Math.sin(actionTimer * 7) * 0.06;
      return {
        bodyOffsetY: 0,
        bodyPitch: 0.16,
        leftLegX: 0,
        rightLegX: 0,
        leftArmX: -0.85,
        rightArmX: -0.85 + tap,
        leftArmZ: 0.28,
        rightArmZ: -0.28,
        showWeapon: false,
      };
    }
    case 'salvar_pessoa': {
      // Ajoelhado ao lado do paciente, compressões ritmadas com os dois braços
      const press = Math.sin(actionTimer * 9);
      return {
        bodyOffsetY: -0.52 + press * 0.045,
        bodyPitch: 0.62 + press * 0.12,
        leftLegX: -1.85,
        rightLegX: -0.55,
        leftArmX: -1.15 + press * 0.28,
        rightArmX: -1.15 + press * 0.28,
        leftArmZ: 0.18,
        rightArmZ: -0.18,
        showWeapon: false,
      };
    }
    case 'apagar_fogo': {
      // Segurando a mangueira com as duas mãos, corpo inclinado contra a pressão
      const sway = Math.sin(actionTimer * 2.6);
      const shake = Math.sin(actionTimer * 31) * 0.03;
      return {
        bodyOffsetY: -0.12,
        bodyPitch: 0.34,
        leftLegX: -0.42,
        rightLegX: 0.38,
        leftArmX: -1.28 + sway * 0.1 + shake,
        rightArmX: -1.05 + sway * 0.1 - shake,
        leftArmZ: 0.32,
        rightArmZ: -0.22,
        bodyRoll: sway * 0.05,
        showWeapon: false,
      };
    }
    case 'carregar_maca': {
      // Empurrando/carregando a maca: braços pra frente e pra baixo, passos curtos
      const step = moving ? s : 0;
      return {
        bodyOffsetY: -0.06 + Math.abs(step) * 0.03,
        bodyPitch: 0.3,
        leftLegX: step * 0.5,
        rightLegX: -step * 0.5,
        leftArmX: -0.85,
        rightArmX: -0.85,
        leftArmZ: 0.12,
        rightArmZ: -0.12,
        showWeapon: false,
      };
    }
    case 'martelar': {
      const hit = Math.sin(actionTimer * 7.5);
      return {
        bodyOffsetY: -0.08 + Math.max(0, hit) * 0.05,
        bodyPitch: 0.42 + hit * 0.14,
        leftLegX: -0.3,
        rightLegX: 0.25,
        leftArmX: -0.7,
        rightArmX: -1.7 + hit * 0.85,
        showWeapon: false,
      };
    }
    case 'mexer_motor': {
      const turn = Math.sin(actionTimer * 6.2);
      return {
        bodyOffsetY: -0.22,
        bodyPitch: 0.72,
        leftLegX: -0.25,
        rightLegX: 0.2,
        leftArmX: -1.05 + turn * 0.3,
        rightArmX: -1.05 - turn * 0.3,
        leftArmZ: 0.2,
        rightArmZ: -0.2,
        showWeapon: false,
      };
    }
    case 'entregar_caixa': {
      const offer = 0.5 + Math.sin(actionTimer * 3.4) * 0.5;
      return {
        bodyOffsetY: -0.04,
        bodyPitch: 0.14 + offer * 0.12,
        leftLegX: -0.12,
        rightLegX: 0.12,
        leftArmX: -0.75 - offer * 0.45,
        rightArmX: -0.75 - offer * 0.45,
        leftArmZ: 0.28,
        rightArmZ: -0.28,
        showWeapon: false,
      };
    }
    case 'varrer': {
      const sweep = Math.sin(actionTimer * 4.6);
      return {
        bodyOffsetY: -0.1,
        bodyPitch: 0.45,
        leftLegX: -0.2,
        rightLegX: 0.18,
        leftArmX: -0.85 + sweep * 0.35,
        rightArmX: -0.6 - sweep * 0.35,
        bodyRoll: sweep * 0.16,
        showWeapon: false,
      };
    }
    case 'ensinar': {
      const gesture = Math.sin(actionTimer * 3.8);
      return {
        bodyOffsetY: Math.abs(Math.sin(actionTimer * 1.9)) * 0.03,
        bodyPitch: 0.05,
        leftLegX: -0.08,
        rightLegX: 0.08,
        leftArmX: -0.55 + gesture * 0.3,
        rightArmX: -1.35 - gesture * 0.45,
        rightArmZ: -0.35,
        showWeapon: false,
      };
    }
    case 'trabalhar': {
      // Atender/servir/abastecer/cortar: mãos trabalhando na frente do corpo
      const work = Math.sin(actionTimer * 8.4);
      return {
        bodyOffsetY: -0.05,
        bodyPitch: 0.24,
        leftLegX: -0.14,
        rightLegX: 0.14,
        leftArmX: -0.95 + work * 0.32,
        rightArmX: -0.95 - work * 0.32,
        leftArmZ: 0.15,
        rightArmZ: -0.15,
        showWeapon: false,
      };
    }
    case 'abordar': {
      return {
        bodyOffsetY: -0.06,
        bodyPitch: 0.1,
        leftLegX: -0.3,
        rightLegX: 0.3,
        leftArmX: -1.45,
        rightArmX: -1.45,
        leftArmZ: 0.22,
        rightArmZ: -0.22,
        showWeapon: false,
      };
    }
    case 'caido': {
      const breathe = Math.sin(actionTimer * 2.2) * 0.04;
      return {
        bodyOffsetY: 0,
        bodyPitch: 0,
        leftLegX: 0.06,
        rightLegX: -0.1,
        leftArmX: breathe,
        rightArmX: -breathe,
        leftArmZ: 0.85,
        rightArmZ: -0.85,
        showWeapon: false,
      };
    }
    case 'levantando': {
      const t = Math.min(1, Math.max(0, actionTimer));
      return {
        bodyOffsetY: -0.45 * (1 - t),
        bodyPitch: 0.55 * (1 - t),
        leftLegX: -1.2 * (1 - t),
        rightLegX: -0.4 * (1 - t),
        leftArmX: -0.9 * (1 - t),
        rightArmX: -0.9 * (1 - t),
        showWeapon: false,
      };
    }

    case 'maos_cabeca': {
      const tremor = Math.sin(actionTimer * 9) * 0.025;
      return {
        bodyOffsetY: -0.025,
        bodyPitch: 0.1,
        leftLegX: -0.12,
        rightLegX: 0.12,
        leftArmX: -2.72 + tremor,
        rightArmX: -2.72 - tremor,
        leftArmZ: 0.58,
        rightArmZ: -0.58,
        leftForeArmX: -0.82,
        rightForeArmX: -0.82,
        leftForeArmZ: -0.38,
        rightForeArmZ: 0.38,
        showWeapon: false,
      };
    }
    case 'algemado': {
      const legWalk = moving ? s * 0.48 : 0;
      return {
        bodyOffsetY: moving ? Math.abs(s) * 0.025 : 0,
        bodyPitch: 0.13,
        bodyRoll: moving ? Math.sin(walkPhase) * 0.035 : 0,
        leftLegX: legWalk,
        rightLegX: -legWalk,
        leftArmX: 0.78,
        rightArmX: 0.78,
        leftArmZ: 0.2,
        rightArmZ: -0.2,
        leftForeArmX: -0.34,
        rightForeArmX: -0.34,
        leftForeArmZ: -0.32,
        rightForeArmZ: 0.32,
        showWeapon: false,
      };
    }
    case 'sentado_preso':
      return {
        bodyOffsetY: -0.4,
        bodyPitch: 0.16,
        leftLegX: -1.32,
        rightLegX: -1.32,
        leftArmX: 0.76,
        rightArmX: 0.76,
        leftArmZ: 0.2,
        rightArmZ: -0.2,
        leftForeArmX: -0.34,
        rightForeArmX: -0.34,
        leftForeArmZ: -0.32,
        rightForeArmZ: 0.32,
        showWeapon: false,
      };
    case 'morto':
      return {
        bodyOffsetY: 0,
        bodyPitch: 0,
        leftLegX: 0.1,
        rightLegX: -0.16,
        leftArmX: 0.08,
        rightArmX: -0.05,
        leftArmZ: 1.05,
        rightArmZ: -1.05,
        leftForeArmX: -0.18,
        rightForeArmX: -0.28,
        showWeapon: false,
      };
    case 'mancando': {
      const limp = Math.sin(walkPhase);
      return {
        bodyOffsetY: moving ? -0.035 + Math.max(0, limp) * 0.055 : -0.025,
        bodyPitch: 0.18,
        bodyRoll: moving ? limp * 0.11 : 0.06,
        leftLegX: moving ? limp * 0.58 : -0.08,
        rightLegX: moving ? -limp * 0.3 : 0.14,
        leftArmX: moving ? -limp * 0.34 - 0.22 : -0.38,
        rightArmX: moving ? limp * 0.18 - 0.5 : -0.58,
        leftArmZ: 0.12,
        rightArmZ: -0.28,
        leftForeArmX: -0.35,
        rightForeArmX: -0.72,
        showWeapon: false,
      };
    }
    case 'idle':
    default:
      return {
        bodyOffsetY: 0,
        bodyPitch: 0,
        leftLegX: 0,
        rightLegX: 0,
        leftArmX: 0,
        rightArmX: 0,
        showWeapon: false,
      };
  }
}

export function cycleRadioStation(
  currentId: string,
  direction: 1 | -1 = 1,
  stations: RadioStationDef[] = RADIO_STATIONS
): RadioStationDef {
  const idx = stations.findIndex((s) => s.id === currentId);
  if (idx === -1) return stations[0];
  const nextIdx = (idx + direction + stations.length) % stations.length;
  return stations[nextIdx];
}

export function shouldPoliceExitVehicle(
  wantedStars: number,
  distToPlayer: number,
  alreadyExited: boolean,
  insideInterior: boolean
): boolean {
  if (alreadyExited || insideInterior) return false;
  return wantedStars > 0 && distToPlayer <= 16;
}


/** Preço da casa: tamanho + cidade (praia/serra mais caro, vilarejo barato). */
export function housePrice(loc: WorldLocation): number {
  const area = loc.width * loc.depth;
  const dOrigin = Math.hypot(loc.x, loc.z);
  let base = 4000 + area * 55;
  if (loc.x > 1200 && loc.z > 1200) base *= 1.9; // Porto das Palmeiras (praia)
  else if (loc.x < -1200 && loc.z > 1200) base *= 1.5; // Serra Verde
  else if (dOrigin > 600) base *= 0.75; // vilarejo
  return Math.round(base / 100) * 100;
}

export interface WeaponDef {
  id: string;
  name: string;
  damage: number;
  magSize: number;
  cooldown: number;
  price: number;
  auto: boolean;
}

// Design pesquisado 17/12 (packs low poly CC0 tipo Quaternius Ultimate
// Gun Pack / Kenney Blaster Kit como REFERÊNCIA de proporção): modelos
// 100% recriados em código em proceduralModels.createWeaponMesh,
// sem asset ripado e sem marca de fabricante.
export const WEAPONS: WeaponDef[] = [
  { id: 'punho', name: 'Punho', damage: 12, magSize: 0, cooldown: 0.42, price: 0, auto: false },
  { id: 'pistola', name: 'Pistola', damage: 18, magSize: 12, cooldown: 0.32, price: 0, auto: false },
  { id: 'revolver', name: 'Revólver', damage: 30, magSize: 6, cooldown: 0.55, price: 900, auto: false },
  { id: 'faca', name: 'Faca', damage: 45, magSize: 0, cooldown: 0.45, price: 250, auto: false },
  { id: 'espingarda', name: 'Espingarda', damage: 42, magSize: 6, cooldown: 0.85, price: 1800, auto: false },
  { id: 'smg', name: 'Submetralhadora', damage: 16, magSize: 32, cooldown: 0.11, price: 2600, auto: true },
  { id: 'rifle', name: 'Rifle', damage: 30, magSize: 24, cooldown: 0.16, price: 3200, auto: true },
  { id: 'sniper', name: 'Rifle de Precisão', damage: 80, magSize: 5, cooldown: 1.4, price: 4500, auto: false },
];

export function weaponDef(id: string): WeaponDef {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

/** Item de loja 'arma_<id>' -> id da arma (null se for munição/colete). */
export function weaponIdOfItem(itemId: string): string | null {
  if (!itemId.startsWith('arma_')) return null;
  const id = itemId.slice(5);
  return WEAPONS.some((w) => w.id === id) ? id : null;
}

/** Arma longa (duas mãos): gangue/polícia miram com ela levantada. */
export function isLongWeapon(id: string | undefined): boolean {
  return id === 'espingarda' || id === 'rifle' || id === 'smg' || id === 'sniper' || id === 'fuzil';
}

/**
 * Empunhadura (pedido do Gilberto 17/12 19:10, igual GTA V):
 * arma longa SEMPRE nas duas mãos — direita no cabo/gatilho e
 * esquerda embaixo do guarda-mão/cano. Pistola, revólver e faca
 * ficam numa mão só (a direita). `foreGrip` é a distância (m) do
 * cabo até onde a mão esquerda segura, ao longo do cano.
 */
export const WEAPON_FORE_GRIP: Record<string, number> = {
  espingarda: 0.34,
  smg: 0.27,
  rifle: 0.29,
  fuzil: 0.29,
  sniper: 0.25,
};

export function weaponHands(id: string | undefined): 1 | 2 {
  return isLongWeapon(id) ? 2 : 1;
}
