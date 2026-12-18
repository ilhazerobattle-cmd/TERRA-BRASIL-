import { FAVELA, HIGHWAYS, REGIONS, RIVER, WORLD_LOCATIONS } from './worldData';
import {
  ACUDE_SERTAO, biomeAt, distance2D, doorwayFor, FAVELA_SOLID_BOXES,
  groundHeightAt, highwayDistance, sertaoDryness,
} from './worldLogic';
import type { WorldLocation } from './types';

/**
 * Física em tudo (pedido do Gilberto): colisores simples e baratos
 * (círculo/caixa) só perto do jogador, água com boiar/nadar, terreno
 * acompanhado em todo o mapa. Sem engine pesada nova.
 */

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  kind: 'arvore' | 'cacto' | 'palmeira' | 'pedra' | 'poste' | 'placa' | 'prop';
  topY: number; // acima disso não bloqueia (copa da árvore, placa alta)
}

export interface VegetationSpot {
  x: number;
  z: number;
  biome: string;
}

/** Mesma geração determinística dos pedaços do mundo (árvores/pedras). */
export function vegetationSpots(cx: number, cz: number): VegetationSpot[] {
  const CH = 300;
  const x0 = cx * CH - 3000;
  const z0 = cz * CH - 3000;
  let seed = (cx * 73856093) ^ (cz * 19349663);
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const spots: VegetationSpot[] = [];
  for (let i = 0; i < 130; i++) {
    const wx = x0 + rand() * CH;
    const wz = z0 + rand() * CH;
    if (Math.hypot(wx, wz) < 210) continue;
    if (wx > FAVELA.x0 - 8 && wx < FAVELA.x1 + 8 && wz > FAVELA.z0 - 8 && wz < FAVELA.z1 + 8) continue;
    if (highwayDistance(wx, wz) < 17) continue;
    if (wz >= RIVER.z0 - 6 && wz <= RIVER.z1 + 6) continue;
    let inCity = false;
    for (const r of REGIONS) {
      if (distance2D(wx, wz, r.x, r.z) < r.radius * 0.62) { inCity = true; break; }
    }
    if (inCity) continue;
    if (groundHeightAt(wx, wz) < -0.45) continue; // nada de árvore dentro do mar/rio
    // Sertão: nada dentro do açude nem em cima das casas de taipa,
    // e caatinga rala (capim seco e pedra mandam, não árvore-bola)
    const aex = (wx - ACUDE_SERTAO.x) / (ACUDE_SERTAO.rx + 6);
    const aez = (wz - ACUDE_SERTAO.z) / (ACUDE_SERTAO.rz + 5);
    if (aex * aex + aez * aez < 1) continue;
    if (SERTAO_TAIPA.some((c) => distance2D(wx, wz, c.x, c.z) < 9)) continue;
    const biome = biomeAt(wx, wz);
    if (biome === 'caatinga' && sertaoDryness(wx, wz) > 0.3 && rand() < 0.5) continue;
    spots.push({ x: wx, z: wz, biome });
  }
  return spots;
}

/** Casas de taipa do sertão (engine desenha, física bloqueia). */
export const SERTAO_TAIPA = [
  { x: -1952, z: -1648, rotY: Math.PI / 2 },
  { x: -1952, z: -1772, rotY: Math.PI / 2 },
  { x: -1748, z: -1908, rotY: Math.PI },
  { x: -1690, z: -1560, rotY: -Math.PI / 2 },
];

/** Pedras do sertão em escala normal (cinza/marrom, nada gigante). */
export interface SertaoRock { x: number; z: number; r: number; rot: number; tom: number }
export const SERTAO_ROCKS: SertaoRock[] = (() => {
  let seed = 777001;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const out: SertaoRock[] = [];
  for (let i = 0; i < 90 && out.length < 44; i++) {
    const x = -2080 + rand() * 560;
    const z = -2020 + rand() * 640;
    if (Math.abs(x + 1900) < 14 || Math.abs(z + 1800) < 14) continue;
    if (Math.abs(x + 1820) < 112 && Math.abs(z + 1720) < 96) continue;
    const ex = (x - ACUDE_SERTAO.x) / (ACUDE_SERTAO.rx + 4);
    const ez = (z - ACUDE_SERTAO.z) / (ACUDE_SERTAO.rz + 4);
    if (ex * ex + ez * ez < 1) continue;
    if (SERTAO_TAIPA.some((c) => distance2D(x, z, c.x, c.z) < 8)) continue;
    out.push({ x, z, r: 0.28 + rand() * 0.62, rot: rand() * Math.PI * 2, tom: rand() });
  }
  return out;
})();

/** Palmeiras fixas das avenidas da Vila Brasil (mesmas do buildWorld). */
export const CITY_PALMS: [number, number][] = [
  [-8, -8], [8, -8], [-8, 8], [8, 8], [-52, -8], [52, -8], [-52, 8], [52, 8],
  [-8, -52], [8, -52], [-8, 52], [8, 52], [-35, 98], [-15, 98], [15, 98],
  [35, 98], [55, 98], [-55, 98],
];

/** Postes de placa de rodovia (2 por placa) + mirante: sólidos. */
function signPoleColliders(): CircleCollider[] {
  const signs: [number, number, number][] = [
    [120, -11, Math.PI], [-120, 11, 0], [-11, 120, -Math.PI / 2],
    [1911, 900, Math.PI / 2], [-1911, -900, -Math.PI / 2],
    [620, -11, Math.PI], [11, 540, Math.PI / 2], [70, -20, -Math.PI / 2],
  ];
  const out: CircleCollider[] = [];
  for (const [x, z, rot] of signs) {
    for (const px of [-2.6, 2.6]) {
      out.push({
        x: x + Math.cos(rot) * px,
        z: z - Math.sin(rot) * px,
        r: 0.22,
        kind: 'placa',
        topY: groundHeightAt(x, z) + 4.6,
      });
    }
  }
  out.push({ x: 0, z: -135, r: 3.2, kind: 'prop', topY: groundHeightAt(0, -135) + 16 });
  return out;
}
const SIGN_POLES = signPoleColliders();


/** Props de rua da Vila Brasil (orelhão, ponto de ônibus, poste, banco,
 *  lixeira, semáforo, bomba de posto): sólidos, engine desenha nos mesmos
 *  pontos. Longe das pistas (calçada), sem bloquear rua. */
export interface StreetProp { x: number; z: number; kind: string; r: number; topY: number }
export const STREET_PROPS: StreetProp[] = [
  { x: 8.5, z: 14, kind: 'orelhao', r: 0.45, topY: 2.4 },
  { x: -8.5, z: -14, kind: 'orelhao', r: 0.45, topY: 2.4 },
  { x: 8.5, z: -34, kind: 'ponto_onibus', r: 1.6, topY: 2.6 },
  { x: -8.5, z: 34, kind: 'ponto_onibus', r: 1.6, topY: 2.6 },
  { x: 14, z: 8.5, kind: 'banco', r: 0.9, topY: 1.0 },
  { x: -14, z: -8.5, kind: 'banco', r: 0.9, topY: 1.0 },
  { x: 34, z: 8.5, kind: 'banco', r: 0.9, topY: 1.0 },
  { x: -34, z: 8.5, kind: 'lixeira', r: 0.4, topY: 1.1 },
  { x: 8.5, z: 54, kind: 'lixeira', r: 0.4, topY: 1.1 },
  { x: 7.5, z: 7.5, kind: 'semaforo', r: 0.3, topY: 4.2 },
  { x: -7.5, z: -7.5, kind: 'semaforo', r: 0.3, topY: 4.2 },
  { x: 7.5, z: -67.5, kind: 'semaforo', r: 0.3, topY: 4.2 },
  { x: -7.5, z: 67.5, kind: 'semaforo', r: 0.3, topY: 4.2 },
  { x: 16, z: 16, kind: 'poste', r: 0.28, topY: 6 },
  { x: -16, z: 16, kind: 'poste', r: 0.28, topY: 6 },
  { x: 16, z: -16, kind: 'poste', r: 0.28, topY: 6 },
  { x: -16, z: -16, kind: 'poste', r: 0.28, topY: 6 },
  { x: 46, z: 16, kind: 'poste', r: 0.28, topY: 6 },
  { x: -46, z: -16, kind: 'poste', r: 0.28, topY: 6 },
  { x: 16, z: 46, kind: 'poste', r: 0.28, topY: 6 },
  { x: -16, z: -46, kind: 'poste', r: 0.28, topY: 6 },
  // Bombas do Posto BR da Vila Brasil (perto do frentista em 39,33)
  { x: 36, z: 30, kind: 'bomba', r: 0.55, topY: 1.6 },
  { x: 42, z: 30, kind: 'bomba', r: 0.55, topY: 1.6 },
  { x: 36, z: 38, kind: 'bomba', r: 0.55, topY: 1.6 },
  { x: 42, z: 38, kind: 'bomba', r: 0.55, topY: 1.6 },
  // Props novos do gráfico estilo GTA (calçada, fora da pista/porta)
  { x: 12, z: -8.5, kind: 'hidrante', r: 0.34, topY: 0.85 },
  { x: -12, z: 8.5, kind: 'correio', r: 0.42, topY: 1.25 },
  { x: 28, z: -8.5, kind: 'banca', r: 1.15, topY: 2.5 },
  { x: -28, z: 8.5, kind: 'hidrante', r: 0.34, topY: 0.85 },
  { x: 58, z: 8.5, kind: 'correio', r: 0.42, topY: 1.25 },
];

/** Praia de Porto das Palmeiras: guarda-sol/coqueiro/quiosque/salva-vidas
 *  sólidos; engine desenha nos mesmos pontos. Costa a leste (x alto). */
export const BEACH_PROPS: StreetProp[] = [
  // Guarda-sóis em fileiras ao longo da orla (z 1520..1880)
  ...[1520, 1552, 1584, 1616, 1648, 1680, 1712, 1744, 1776, 1808, 1840, 1872].map(
    (z, i): StreetProp => ({ x: i % 2 ? 1990 : 1982, z, kind: 'guarda_sol', r: 0.3, topY: 2.4 })
  ),
  ...[1536, 1600, 1664, 1728, 1792, 1856].map(
    (z): StreetProp => ({ x: 1973, z, kind: 'guarda_sol', r: 0.3, topY: 2.4 })
  ),
  { x: 1952, z: 1625, kind: 'coqueiro', r: 0.34, topY: 5.5 },
  { x: 1955, z: 1795, kind: 'coqueiro', r: 0.34, topY: 5.5 },
  { x: 1948, z: 1560, kind: 'quiosque_praia', r: 2.2, topY: 3.4 },
  { x: 1948, z: 1708, kind: 'quiosque_praia', r: 2.2, topY: 3.4 },
  { x: 1948, z: 1856, kind: 'quiosque_praia', r: 2.2, topY: 3.4 },
  { x: 1988, z: 1620, kind: 'salva_vidas', r: 1.1, topY: 3.2 },
  { x: 1988, z: 1712, kind: 'salva_vidas', r: 1.1, topY: 3.2 },
  { x: 1988, z: 1824, kind: 'salva_vidas', r: 1.1, topY: 3.2 },
  // Pousadas/casas da orla atrás do calçadão
  ...[1505, 1575, 1645, 1775, 1845, 1915].map(
    (z): StreetProp => ({ x: 1906, z, kind: 'pousada_praia', r: 7.5, topY: 13 })
  ),
];

const colliderCache = new Map<string, CircleCollider[]>();

function chunkColliders(cx: number, cz: number): CircleCollider[] {
  const key = `${cx},${cz}`;
  const hit = colliderCache.get(key);
  if (hit) return hit;
  const spots = vegetationSpots(cx, cz);
  const out: CircleCollider[] = [];
  spots.forEach((s, i) => {
    const gy = groundHeightAt(s.x, s.z);
    if (s.biome === 'caatinga') out.push({ x: s.x, z: s.z, r: 0.42, kind: 'cacto', topY: gy + 3.2 });
    else if (s.biome === 'praia') out.push({ x: s.x, z: s.z, r: 0.3, kind: 'palmeira', topY: gy + 5.5 });
    else out.push({ x: s.x, z: s.z, r: 0.42, kind: 'arvore', topY: gy + 3.4 });
    if (i < 14) out.push({ x: s.x, z: s.z, r: 0.95, kind: 'pedra', topY: gy + 1.4 });
  });
  if (colliderCache.size > 60) colliderCache.clear();
  colliderCache.set(key, out);
  return out;
}

/** Colisores redondos perto de um ponto (árvore, pedra, poste, placa). */
export function collidersNear(x: number, z: number, range = 26): CircleCollider[] {
  const CH = 300;
  const pcx = Math.floor((x + 3000) / CH);
  const pcz = Math.floor((z + 3000) / CH);
  const out: CircleCollider[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const cx = pcx + dx;
      const cz = pcz + dz;
      if (cx < 0 || cz < 0 || cx > 19 || cz > 19) continue;
      for (const c of chunkColliders(cx, cz)) {
        if (Math.abs(c.x - x) <= range && Math.abs(c.z - z) <= range) out.push(c);
      }
    }
  }
  if (Math.hypot(x, z) < 240) {
    for (const [px, pz] of CITY_PALMS) {
      if (Math.abs(px - x) <= range && Math.abs(pz - z) <= range) {
        out.push({ x: px, z: pz, r: 0.34, kind: 'palmeira', topY: groundHeightAt(px, pz) + 5.5 });
      }
    }
  }
  for (const c of SIGN_POLES) {
    if (Math.abs(c.x - x) <= range && Math.abs(c.z - z) <= range) out.push(c);
  }
  for (const pr of [...STREET_PROPS, ...BEACH_PROPS]) {
    if (Math.abs(pr.x - x) <= range && Math.abs(pr.z - z) <= range) {
      out.push({ x: pr.x, z: pr.z, r: pr.r, kind: 'prop', topY: groundHeightAt(pr.x, pr.z) + pr.topY });
    }
  }
  // Favela: pilares do arco, bolardos da escadaria (carro não sobe), postes, traves
  if (x > FAVELA.x0 - 30 && x < FAVELA.x1 + 30 && z > FAVELA.z0 - 30 && z < FAVELA.z1 + 30) {
    const favelaProps: [number, number, number, number][] = [
      [185.2, -12, 0.55, 6.2], [194.8, -12, 0.55, 6.2], // arco de entrada
      [188.2, -44.6, 0.34, 1.0], [191.8, -44.6, 0.34, 1.0], // bolardos escadaria
      [150, -40, 0.28, 6], [176, -40, 0.28, 6], [206, -40, 0.28, 6], [232, -40, 0.28, 6],
      [152, -62, 0.28, 9.4], [228, -62, 0.28, 9.4],
      [152, -94, 0.28, 15.8], [228, -94, 0.28, 15.8],
      [148.5, -25, 0.22, 2.4], [169.5, -25, 0.22, 2.4], // traves da quadra
    ];
    for (const [px, pz, r, topY] of favelaProps) {
      if (Math.abs(px - x) <= range && Math.abs(pz - z) <= range) {
        out.push({ x: px, z: pz, r, kind: 'prop', topY });
      }
    }
  }
  // Sertão de verdade: pedra, casa de taipa e cerca do curral
  // sólidos (porteira continua aberta pra passar a pé/moto)
  if (Math.abs(x + 1850) < range + 320 && Math.abs(z + 1700) < range + 320) {
    for (const rock of SERTAO_ROCKS) {
      if (Math.abs(rock.x - x) <= range && Math.abs(rock.z - z) <= range) {
        out.push({ x: rock.x, z: rock.z, r: rock.r * 0.95, kind: 'pedra', topY: groundHeightAt(rock.x, rock.z) + rock.r * 1.15 });
      }
    }
    for (const casa of SERTAO_TAIPA) {
      if (Math.abs(casa.x - x) > range + 10 || Math.abs(casa.z - z) > range + 10) continue;
      const cos = Math.cos(casa.rotY);
      const sin = Math.sin(casa.rotY);
      for (const u of [-2.6, -1.3, 0, 1.3, 2.6]) {
        for (const v of [-1.9, 1.9]) {
          out.push({
            x: casa.x + u * cos + v * sin, z: casa.z - u * sin + v * cos,
            r: 0.95, kind: 'prop', topY: groundHeightAt(casa.x, casa.z) + 3.1,
          });
        }
      }
    }
    if (Math.abs(x + 1918) <= range + 4) {
      for (let fz = -1596; fz >= -1788; fz -= 2.4) {
        if (fz < -1684 && fz > -1704) continue; // porteira aberta
        if (Math.abs(fz - z) <= range) {
          out.push({ x: -1918, z: fz, r: 0.42, kind: 'prop', topY: groundHeightAt(-1918, fz) + 1.55 });
        }
      }
    }
  }
  // Muro das casas (frente com vão do portão + laterais): sólido
  for (const loc of WORLD_LOCATIONS) {
    if (loc.category !== 'moradia') continue;
    if (Math.abs(loc.x - x) > range + 16 || Math.abs(loc.z - z) > range + 16) continue;
    const d = doorwayFor(loc);
    const latX = d.outZ;
    const latZ = -d.outX;
    const front = d.frontDist + 3.2;
    const half = d.halfFacade + 1.6;
    const topY = groundHeightAt(loc.x, loc.z) + 1.25;
    for (let u = -half; u <= half; u += 1.1) {
      if (Math.abs(u) < 1.9) continue; // vão do portão
      out.push({ x: loc.x + d.outX * front + latX * u, z: loc.z + d.outZ * front + latZ * u, r: 0.62, kind: 'prop', topY });
    }
    for (const side of [-half, half]) {
      for (let v = -d.frontDist; v <= front; v += 1.1) {
        out.push({ x: loc.x + d.outX * v + latX * side, z: loc.z + d.outZ * v + latZ * side, r: 0.62, kind: 'prop', topY });
      }
    }
  }
  // Interior entrávvel: balcão, camas/macas e prateleiras SÓLIDOS
  // (antes atravessava móvel dentro do hospital/loja)
  for (const loc of WORLD_LOCATIONS) {
    if (Math.abs(loc.x - x) > range + 18 || Math.abs(loc.z - z) > range + 18) continue;
    if (!loc.shopType && loc.category !== 'moradia') continue;
    const d = doorwayFor(loc);
    const hf = d.halfFacade;
    const hd = d.frontDist;
    const latX = d.outZ;
    const latZ = -d.outX;
    const put = (u: number, v: number, r: number, topY = 1.35) => {
      const wx = loc.x + d.outX * v + latX * u;
      const wz = loc.z + d.outZ * v + latZ * u;
      if (Math.abs(wx - x) <= range && Math.abs(wz - z) <= range) {
        out.push({ x: wx, z: wz, r, kind: 'prop', topY: 0.14 + topY });
      }
    };
    if (loc.category !== 'moradia') {
      const counterHalf = Math.min(3, hf - 1.2);
      for (let u = -counterHalf; u <= counterHalf; u += 0.9) put(u, -hd + 2.6, 0.62, 1.25);
    }
    if (loc.id === 'hospital' || loc.category === 'moradia') {
      const sideX = hf - 1.15;
      const beds: [number, number][] = loc.id === 'hospital'
        ? [[-sideX, 0.4], [sideX, 0.4], [-sideX, -hd + 4.6]]
        : [[-sideX, -hd + 2.2]];
      for (const [bu, bv] of beds) {
        for (const off of [-0.85, 0, 0.85]) put(bu, bv + off, 0.58, 0.95);
      }
    }
  }
  // Guarda-corpo das pontes: caixa fina vira fileira de círculos
  for (const bx of RIVER.bridgesX) {
    if (Math.abs(bx - x) > range + 10 || z < RIVER.z0 - 60 || z > RIVER.z1 + 60) continue;
    for (const side of [-7.2, 7.2]) {
      const step = 4;
      const startZ = Math.max(RIVER.z0 - 35, Math.floor((z - range) / step) * step);
      for (let gz = startZ; gz <= Math.min(RIVER.z1 + 35, z + range); gz += step) {
        out.push({ x: bx + side, z: gz, r: 0.55, kind: 'prop', topY: 1.6 });
      }
    }
  }
  return out;
}

export interface ResolveResult {
  x: number;
  z: number;
  collided: boolean;
  /** Normal do impacto (pra deslizar/perder velocidade). */
  nx: number;
  nz: number;
  kind: string | null;
}

/** Empurra um círculo pra fora dos colisores redondos (desliza na tangente). */
export function resolveCircleColliders(
  x: number,
  z: number,
  radius: number,
  y: number,
  colliders: CircleCollider[]
): ResolveResult {
  let outX = x;
  let outZ = z;
  let collided = false;
  let nx = 0;
  let nz = 0;
  let kind: string | null = null;
  for (const c of colliders) {
    if (y > c.topY) continue; // voando por cima da copa/placa não bate
    const dx = outX - c.x;
    const dz = outZ - c.z;
    const minDist = radius + c.r;
    const dSq = dx * dx + dz * dz;
    if (dSq >= minDist * minDist) continue;
    const d = Math.sqrt(dSq) || 0.001;
    const ux = dSq > 1e-9 ? dx / d : 1;
    const uz = dSq > 1e-9 ? dz / d : 0;
    outX = c.x + ux * minDist;
    outZ = c.z + uz * minDist;
    collided = true;
    nx = ux;
    nz = uz;
    kind = c.kind;
  }
  return { x: outX, z: outZ, collided, nx, nz, kind };
}

// ---------------- Água ----------------

export const RIVER_WATER_Y = -0.35;
export const OCEAN_WATER_Y = -0.55;

export interface WaterInfo {
  /** Altura da superfície da água aqui, ou null se não tem água. */
  surfaceY: number | null;
  /** Profundidade (superfície - fundo). */
  depth: number;
  kind: 'rio' | 'mar' | null;
  /** Correnteza do rio (empurra pro leste devagar). */
  currentX: number;
}

export function isOnBridgeDeck(x: number, z: number): boolean {
  return (
    z >= RIVER.z0 - 35 &&
    z <= RIVER.z1 + 35 &&
    RIVER.bridgesX.some((bx) => Math.abs(x - bx) <= 8)
  );
}

export function waterAt(x: number, z: number): WaterInfo {
  const ground = groundHeightAt(x, z);
  // Açude do sertão: água parada no nível do chão (dá pra nadar)
  {
    const ex = (x - ACUDE_SERTAO.x) / ACUDE_SERTAO.rx;
    const ez = (z - ACUDE_SERTAO.z) / ACUDE_SERTAO.rz;
    if (ex * ex + ez * ez < 1) {
      return {
        surfaceY: ACUDE_SERTAO.waterY,
        depth: Math.max(0, ACUDE_SERTAO.waterY - ground),
        kind: 'rio',
        currentX: 0,
      };
    }
  }
  if (z >= RIVER.z0 && z <= RIVER.z1 && !isOnBridgeDeck(x, z)) {
    return {
      surfaceY: RIVER_WATER_Y,
      depth: Math.max(0, RIVER_WATER_Y - ground),
      kind: 'rio',
      currentX: 1.1,
    };
  }
  // Mar: onde o terreno desce abaixo do nível do oceano (praia/bordas)
  if (ground < OCEAN_WATER_Y - 0.05 && !isOnBridgeDeck(x, z)) {
    const nearCoast = z > 100 || Math.max(Math.abs(x), Math.abs(z)) > 2400;
    if (nearCoast) {
      return {
        surfaceY: OCEAN_WATER_Y,
        depth: Math.max(0, OCEAN_WATER_Y - ground),
        kind: 'mar',
        currentX: 0,
      };
    }
  }
  return { surfaceY: null, depth: 0, kind: null, currentX: 0 };
}

/** Personagem está nadando (água funda o bastante pra boiar)? */
export function isSwimmingDepth(depth: number): boolean {
  return depth > 0.55;
}

// ---------------- Tiro / segmento ----------------

function segmentHitsBox(
  x0: number, z0: number, x1: number, z1: number,
  minX: number, maxX: number, minZ: number, maxZ: number
): boolean {
  // Slab method 2D
  const dx = x1 - x0;
  const dz = z1 - z0;
  let tMin = 0;
  let tMax = 1;
  if (Math.abs(dx) < 1e-9) {
    if (x0 < minX || x0 > maxX) return false;
  } else {
    let t1 = (minX - x0) / dx;
    let t2 = (maxX - x0) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  if (Math.abs(dz) < 1e-9) {
    if (z0 < minZ || z0 > maxZ) return false;
  } else {
    let t1 = (minZ - z0) / dz;
    let t2 = (maxZ - z0) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return true;
}

function segmentHitsCircle(
  x0: number, z0: number, x1: number, z1: number,
  cx: number, cz: number, r: number
): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cz - z0) * dz) / lenSq));
  const px = x0 + t * dx - cx;
  const pz = z0 + t * dz - cz;
  return px * px + pz * pz <= r * r;
}

/**
 * O tiro bateu em parede/árvore/prédio neste passo? (não atravessa)
 * y = altura do projétil; prédio só bloqueia abaixo do telhado.
 */
export function bulletBlocked(
  x0: number, z0: number, x1: number, z1: number, y: number,
  locations: WorldLocation[] = WORLD_LOCATIONS
): boolean {
  // Torre do aeroporto para tiro (pátio aberto não)
  if (y < 11 && segmentHitsBox(x0, z0, x1, z1, 93.5, 98.5, -62.5, -57.5)) return true;
  for (const loc of locations) {
    if (loc.id === 'aeroporto' || loc.id === 'morro_esperanca') continue;
    const midX = (x0 + x1) / 2;
    const midZ = (z0 + z1) / 2;
    if (Math.abs(loc.x - midX) > loc.width / 2 + 30 || Math.abs(loc.z - midZ) > loc.depth / 2 + 30) continue;
    const roofY = groundHeightAt(loc.x, loc.z) + loc.height;
    if (y > roofY) continue;
    if (
      segmentHitsBox(
        x0, z0, x1, z1,
        loc.x - loc.width / 2, loc.x + loc.width / 2,
        loc.z - loc.depth / 2, loc.z + loc.depth / 2
      )
    ) {
      return true;
    }
  }
  // Casinhas da favela param tiro (parede de verdade no beco)
  if (x1 > FAVELA.x0 - 6 && x1 < FAVELA.x1 + 6 && z1 > FAVELA.z0 - 6 && z1 < FAVELA.z1 + 6) {
    for (const b of FAVELA_SOLID_BOXES) {
      if (y > b.topY) continue;
      if (Math.abs(b.x - x1) > b.w / 2 + 8 || Math.abs(b.z - z1) > b.d / 2 + 8) continue;
      if (
        segmentHitsBox(x0, z0, x1, z1, b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2)
      ) {
        return true;
      }
    }
  }
  for (const c of collidersNear(x1, z1, 8)) {
    if (y > c.topY) continue;
    if (segmentHitsCircle(x0, z0, x1, z1, c.x, c.z, c.r + 0.08)) return true;
  }
  return false;
}

/** Dano de queda pela velocidade vertical ao pousar (0 = pouso macio). */
export function fallDamage(vy: number): number {
  const impact = -vy;
  if (impact <= 11) return 0;
  return Math.min(60, Math.round((impact - 11) * 3.2));
}

/** Inclinação do terreno (pra acompanhar morro sem flutuar). */
export function terrainSlope(x: number, z: number): { pitch: number; roll: number } {
  const e = 2.2;
  const hx = groundHeightAt(x + e, z) - groundHeightAt(x - e, z);
  const hz = groundHeightAt(x, z + e) - groundHeightAt(x, z - e);
  return {
    pitch: Math.atan2(hz, e * 2),
    roll: Math.atan2(hx, e * 2),
  };
}
