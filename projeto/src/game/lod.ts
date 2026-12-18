import * as THREE from 'three';
import {
  createFacadeTexture,
  createGraffitiTexture,
  mergeStaticGroup,
  scaleBoxUv,
} from './proceduralModels';
import { FAVELA_HOUSES, MORRO_BOTTOM, MORRO_SOLID, RegionDef } from './worldData';
import { BEACH_PROPS, SERTAO_ROCKS, SERTAO_TAIPA, STREET_PROPS } from './physics';
import { ACUDE_SERTAO, groundHeightAt } from './worldLogic';
import { WorldLocation } from './types';

/**
 * LOD de 3 níveis (pedido do Gilberto 17/12):
 *  PERTO  = modelo completo (construído pelo engine)
 *  MEIO   = low poly: caixas simples com a cor do prédio/casinha
 *  LONGE  = imagem 2D (billboard/impostor com textura desenhada em
 *           canvas aqui mesmo, sem baixar asset externo)
 * A cor dessaturada "San Andreas" é aplicada no shader de todo
 * material, então os 3 níveis combinam entre si.
 */

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string): THREE.MeshStandardMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    matCache.set(color, m);
  }
  return m;
}

function box(
  g: THREE.Group, x: number, y: number, z: number,
  w: number, h: number, d: number, color: string
): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  g.add(mesh);
}

/** MEIO: prédio low poly (corpo + telhado + faixa da placa). */
export function makeBuildingLow(loc: WorldLocation): THREE.Group {
  const g = new THREE.Group();
  g.position.set(loc.x, 0, loc.z);
  if (loc.id === 'aeroporto') {
    // Pátio aberto: LOD do meio = MESMA silhueta de perto (pad +
    // torre), nunca a caixa genérica amarela/azul que o Gilberto
    // atravessou no vídeo da v2.8 (parede sem colisor).
    box(g, 0, 0.06, 0, loc.width, 0.12, loc.depth, '#1e293b');
    box(g, 8, 5.5, -18, 5, 11, 5, '#cbd5e1');
    box(g, 8, 12.2, -18, 6.4, 2.6, 6.4, '#0ea5e9');
    mergeStaticGroup(g);
    return g;
  }
  const bodyLow = new THREE.Mesh(
    scaleBoxUv(new THREE.BoxGeometry(loc.width, loc.height + 1.4, loc.depth),
      Math.max(loc.width, loc.depth) / 7, loc.height / 7),
    new THREE.MeshStandardMaterial({
      map: createFacadeTexture(loc.primaryColor, 2, Math.round(loc.x + loc.z)), roughness: 0.9,
    })
  );
  // Base enterrada: prédio assentado em qualquer distância/terreno
  bodyLow.position.y = loc.height / 2 - 0.7;
  g.add(bodyLow);
  box(g, 0, loc.height + 0.45, 0, loc.width + 0.6, 0.9, loc.depth + 0.6,
    loc.category === 'moradia' ? '#b45309' : loc.accentColor);
  box(g, 0, Math.min(loc.height - 0.4, 4.6), 0, loc.width + 0.15, 1.1, loc.depth + 0.15, loc.accentColor);
  mergeStaticGroup(g);
  return g;
}

const billboardTexCache = new Map<string, THREE.CanvasTexture>();
function buildingTexture(loc: WorldLocation): THREE.CanvasTexture {
  const key = `${loc.primaryColor}|${loc.accentColor}|${loc.category}`;
  let tex = billboardTexCache.get(key);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d')!;
  // Corpo
  ctx.fillStyle = loc.primaryColor;
  ctx.fillRect(10, 26, 108, 102);
  // Telhado/faixa
  ctx.fillStyle = loc.category === 'moradia' ? '#b45309' : loc.accentColor;
  ctx.fillRect(4, 16, 120, 14);
  ctx.fillRect(10, 44, 108, 10);
  // Manchas de reboco + sujeira na base (mesma cara da fachada de perto)
  ctx.fillStyle = 'rgba(96,82,62,0.28)';
  ctx.fillRect(10, 108, 108, 20);
  ctx.fillStyle = 'rgba(154,95,69,0.55)';
  ctx.fillRect(24, 78, 26, 18);
  ctx.fillRect(84, 34, 20, 14);
  // Janelas (algumas acesas, ar-condicionado)
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (r * 4 + col) % 5 === 0 ? 'rgba(214,164,84,0.95)' : 'rgba(38,44,52,0.85)';
      ctx.fillRect(20 + col * 26, 62 + r * 22, 15, 13);
      if ((r + col) % 3 === 0) {
        ctx.fillStyle = 'rgba(185,188,180,0.95)';
        ctx.fillRect(22 + col * 26, 76 + r * 22, 11, 6);
      }
    }
  }
  // Porta
  ctx.fillStyle = 'rgba(24,26,30,0.9)';
  ctx.fillRect(56, 98, 17, 30);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  billboardTexCache.set(key, tex);
  return tex;
}

/** LONGE: imagem 2D do prédio (sprite sempre de frente pra câmera). */
export function makeBuildingBillboard(loc: WorldLocation): THREE.Sprite {
  if (loc.id === 'aeroporto') {
    // Longe: só a torre de controle (pátio é aberto, sem prédio-caixa)
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: buildingTexture(loc), alphaTest: 0.4, fog: true })
    );
    sp.scale.set(7, 13.5, 1);
    sp.position.set(loc.x + 8, 6.2, loc.z - 18);
    return sp;
  }
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: buildingTexture(loc), alphaTest: 0.4, fog: true })
  );
  const h = loc.height + 1.2;
  sp.scale.set(Math.max(loc.width, loc.depth) * 1.05, h, 1);
  sp.position.set(loc.x, h / 2 - 1, loc.z); // base abaixo do chão
  return sp;
}

/** MEIO: favela low poly (casinhas = caixas coloridas, arco, quadra). */
export function makeFavelaLow(): THREE.Group {
  const g = new THREE.Group();
  // Morro sólido também no meio: antes só as casinhas existiam aqui
  // e flutuavam no ar vistas de lado (print do Gilberto 19:28).
  for (const s of MORRO_SOLID) {
    const h = s.topY - MORRO_BOTTOM;
    box(g, s.x, MORRO_BOTTOM + h / 2, s.z, s.w, h, s.d, s.topY === 0 ? '#b9b0a0' : '#9a8f7c');
  }
  FAVELA_HOUSES.forEach((h, i) => {
    const houseLow = new THREE.Mesh(
      scaleBoxUv(new THREE.BoxGeometry(h.w, h.h, h.d), Math.max(h.w, h.d) / 6, h.h / 6),
      new THREE.MeshStandardMaterial({
        map: createFacadeTexture(h.color, 2, i), roughness: 0.92,
      })
    );
    houseLow.position.set(h.x, h.baseY + h.h / 2, h.z);
    g.add(houseLow);
    box(g, h.x, h.baseY + h.h + 0.18, h.z, h.w + 0.25, 0.36, h.d + 0.25, h.accent);
  });
  const graffitiLow = new THREE.Mesh(
    scaleBoxUv(new THREE.BoxGeometry(168, 3.3, 0.24), 168 / 18, 0.75),
    new THREE.MeshStandardMaterial({ map: createGraffitiTexture(1, 2), roughness: 0.92 })
  );
  graffitiLow.position.set(190, 3.2 - 1.72, -64.4 + 0.32);
  g.add(graffitiLow);
  box(g, 190, 0.09, -10.5, 172, 0.18, 5.5, '#b9b0a0');
  // Arco de entrada simplificado + quadra
  box(g, 185.2, 3.1, -12, 1.15, 6.2, 1.15, '#c98a3d');
  box(g, 194.8, 3.1, -12, 1.15, 6.2, 1.15, '#5b84a3');
  box(g, 190, 6.35, -12, 11.4, 0.5, 1.3, '#2e4a34');
  box(g, 159, 0.12, -25, 26, 0.24, 22, '#5d7d8c');
  mergeStaticGroup(g);
  return g;
}

/** LONGE: imagem 2D do morro inteiro (silhueta com casinhas). */
export function makeFavelaBillboard(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const ctx = c.getContext('2d')!;
  // Morro
  ctx.fillStyle = '#6d7a4a';
  ctx.beginPath();
  ctx.moveTo(0, 160);
  ctx.lineTo(70, 62);
  ctx.lineTo(180, 30);
  ctx.lineTo(340, 22);
  ctx.lineTo(450, 58);
  ctx.lineTo(512, 160);
  ctx.closePath();
  ctx.fill();
  // Casinhas coloridas empilhadas (determinístico)
  let seed = 17122026;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const colors = ['#d98a4b', '#6b9bb5', '#c97b9a', '#7ba05b', '#d9c25b', '#c96a5b', '#8b7bb5', '#5ba08f'];
  for (let row = 0; row < 5; row++) {
    const y = 128 - row * 24;
    const inset = row * 26;
    for (let x = 26 + inset; x < 470 - inset; x += 30 + rand() * 14) {
      const w = 24 + rand() * 12;
      const h = 20 + rand() * 12;
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.fillRect(x, y - h, w, h);
      ctx.fillStyle = 'rgba(60,44,32,0.9)';
      ctx.fillRect(x - 1, y - h - 4, w + 2, 5);
      ctx.fillStyle = 'rgba(30,34,40,0.8)';
      ctx.fillRect(x + w * 0.35, y - h * 0.55, 6, 8);
    }
  }
  // Calçadão xadrez na base do morro (imagem 2D com a mesma cara)
  for (let x = 0; x < 512; x += 16) {
    for (let y = 144; y < 160; y += 8) {
      ctx.fillStyle = ((x / 16 + y / 8) % 2 === 0) ? '#d8d0bc' : '#4a463f';
      ctx.fillRect(x, y, 16, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, alphaTest: 0.4, fog: true })
  );
  // Base da imagem abaixo do chão e topo na altura real do morro
  // (~19 m com as casas do topo): nada de silhueta flutuando.
  sp.scale.set(188, 24, 1);
  sp.position.set(190, 10, -80);
  return sp;
}

/* ---------------- Vegetação impostora (imagem 2D cruzada) ---------------- */

export type VegKind = 'tree' | 'palm' | 'cactus';
const vegTexCache = new Map<VegKind, THREE.CanvasTexture>();

function vegTexture(kind: VegKind): THREE.CanvasTexture {
  let tex = vegTexCache.get(kind);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d')!;
  if (kind === 'tree') {
    ctx.fillStyle = '#5d4630';
    ctx.fillRect(58, 74, 12, 54);
    ctx.fillStyle = '#5c7a3d';
    for (const [x, y, r] of [[64, 44, 36], [38, 60, 24], [90, 60, 24], [64, 24, 24]] as const) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#6d8a47';
    ctx.beginPath(); ctx.arc(52, 38, 22, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'palm') {
    ctx.strokeStyle = '#7a6248';
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(58, 128); ctx.quadraticCurveTo(62, 80, 74, 44); ctx.stroke();
    ctx.strokeStyle = '#5c7a3d';
    ctx.lineWidth = 7;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(74, 44);
      ctx.quadraticCurveTo(74 + Math.cos(a) * 34, 44 + Math.sin(a) * 16 - 12,
        74 + Math.cos(a) * 52, 44 + Math.sin(a) * 26 + 10);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#5a7a44';
    ctx.fillRect(54, 34, 20, 94);
    ctx.fillRect(30, 58, 14, 40);
    ctx.fillRect(30, 58, 38, 13);
    ctx.fillRect(86, 48, 14, 44);
    ctx.fillRect(64, 79, 36, 13);
  }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  vegTexCache.set(kind, tex);
  return tex;
}

let crossedGeo: THREE.BufferGeometry | null = null;
/** Dois planos cruzados (imagem 2D vista de qualquer lado), base no chão. */
export function vegImpostorGeometry(): THREE.BufferGeometry {
  if (crossedGeo) return crossedGeo;
  const a = new THREE.PlaneGeometry(1, 1);
  a.translate(0, 0.5, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  // Junta manualmente posição/normal/uv/índice dos dois planos
  const geos = [a, b];
  let vCount = 0; let iCount = 0;
  for (const g of geos) { vCount += g.attributes.position.count; iCount += g.index!.count; }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const idx = new Uint32Array(iCount);
  let vo = 0; let io = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array as Float32Array, vo * 3);
    nor.set(g.attributes.normal.array as Float32Array, vo * 3);
    uv.set(g.attributes.uv.array as Float32Array, vo * 2);
    const gi = g.index!.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    vo += g.attributes.position.count;
    io += gi.length;
  }
  crossedGeo = new THREE.BufferGeometry();
  crossedGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  crossedGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  crossedGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  crossedGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  return crossedGeo;
}

const vegMatCache = new Map<VegKind, THREE.MeshStandardMaterial>();
export function vegImpostorMaterial(kind: VegKind): THREE.MeshStandardMaterial {
  let m = vegMatCache.get(kind);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      map: vegTexture(kind),
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.95,
    });
    vegMatCache.set(kind, m);
  }
  return m;
}

/* ================================================================== */
/* LOD COMPLETO (v3.2, pedido do Gilberto: "Bota LOD")                */
/* PERTO completo · MEIO low-poly · LONGE imagem 2D/caixa simples.    */
/* Cobre prédio, favela, sertão, praia, props, veículo e NPC.         */
/* Colisão é SEMPRE a do modelo real (física não muda com o nível) e  */
/* nenhuma caixa genérica atravessável entra no lugar de prédio: o    */
/* nível do meio mantém a silhueta e a cor certas do lugar.           */
/* ================================================================== */

export interface LodDistances { near: number; mid: number; far: number }

/** Distâncias de troca por qualidade: Leve troca cedo, Bonito tarde. */
export function lodDistancesForTier(tier: number): LodDistances {
  if (tier <= 0) return { near: 48, mid: 135, far: 430 };   // Leve
  if (tier >= 2) return { near: 125, mid: 350, far: 980 };  // Bonito
  return { near: 76, mid: 215, far: 660 };                  // Normal
}

/**
 * Nível pela distância COM HISTERESE: pra voltar de nível tem que
 * chegar bem mais perto do que a distância que fez trocar — assim
 * não pisca nem faz pop-in na cara andando na fronteira.
 * 0 perto · 1 meio · 2 longe · 3 some (atrás da névoa).
 */
export function lodLevelForDistance(
  d: number, prev: number, dist: LodDistances, scale = 1
): number {
  const near = dist.near * scale;
  const mid = dist.mid * scale;
  const far = dist.far * scale;
  const hNear = Math.max(6, near * 0.14);
  const hMid = Math.max(10, mid * 0.09);
  const hFar = Math.max(24, far * 0.1);
  if (prev < 0) return d < near ? 0 : d < mid ? 1 : d < far ? 2 : 3;
  if (prev === 0) return d > mid + hMid ? 2 : d > near + hNear ? 1 : 0;
  if (prev === 1) return d < near - hNear ? 0 : d > mid + hMid ? 2 : 1;
  if (prev === 2) return d < near - hNear ? 0 : d < mid - hMid ? 1 : d > far + hFar ? 3 : 2;
  return d < far - hFar ? 2 : 3;
}

/** Grupo vazio = nível longe de prop pequeno (some atrás da névoa). */
export function makeLodEmpty(): THREE.Group {
  return new THREE.Group();
}

function cyl(
  g: THREE.Group, x: number, y: number, z: number,
  r: number, h: number, color: string, seg = 7
): void {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color));
  mesh.position.set(x, y, z);
  g.add(mesh);
}

/* ---------------- Sertão do Açude: meio e longe ---------------- */

/** MEIO: sertão low-poly — taipa, açude, mandacaru/juazeiro impostor, cerca. */
export function makeSertaoLow(): THREE.Group {
  const g = new THREE.Group();
  // Açude: margem + água no mesmo lugar/tamanho do modelo real
  const margem = new THREE.Mesh(new THREE.CircleGeometry(1, 22), mat('#c8a76e'));
  margem.rotation.x = -Math.PI / 2;
  margem.scale.set(ACUDE_SERTAO.rx + 4.5, ACUDE_SERTAO.rz + 3.5, 1);
  margem.position.set(ACUDE_SERTAO.x, ACUDE_SERTAO.waterY - 0.12, ACUDE_SERTAO.z);
  g.add(margem);
  const agua = new THREE.Mesh(new THREE.CircleGeometry(1, 22),
    new THREE.MeshStandardMaterial({
      color: '#2f7d96', roughness: 0.2, polygonOffset: true, polygonOffsetFactor: -2,
    }));
  agua.rotation.x = -Math.PI / 2;
  agua.scale.set(ACUDE_SERTAO.rx, ACUDE_SERTAO.rz, 1);
  agua.position.set(ACUDE_SERTAO.x, ACUDE_SERTAO.waterY, ACUDE_SERTAO.z);
  g.add(agua);
  // Casas de taipa simplificadas (parede de barro + telha), mesma posição
  for (const casa of SERTAO_TAIPA) {
    const gy = groundHeightAt(casa.x, casa.z);
    const casaG = new THREE.Group();
    box(casaG, 0, 1.45, 0, 6.4, 2.9, 5, '#c9a876');
    const telhado = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.9, 4), mat('#a85a38'));
    telhado.position.y = 3.85;
    telhado.rotation.y = Math.PI / 4;
    telhado.scale.set(1, 1, 0.82);
    casaG.add(telhado);
    casaG.position.set(casa.x, gy, casa.z);
    casaG.rotation.y = casa.rotY;
    g.add(casaG);
  }
  // Cerca do curral: só as varas longas (mourão some no meio)
  for (const [z0, z1] of [[-1596, -1684], [-1704, -1788]] as const) {
    for (const hy of [0.7, 1.35]) {
      box(g, -1918, groundHeightAt(-1918, (z0 + z1) / 2) + hy, (z0 + z1) / 2,
        0.1, 0.12, Math.abs(z1 - z0), '#8a6a42');
    }
  }
  // Pedras em escala normal (mesmos pontos da física)
  for (const rock of SERTAO_ROCKS) {
    const pedra = new THREE.Mesh(new THREE.DodecahedronGeometry(rock.r),
      mat(rock.tom < 0.5 ? '#8d8577' : '#96765a'));
    pedra.position.set(rock.x, groundHeightAt(rock.x, rock.z) + rock.r * 0.45, rock.z);
    pedra.scale.y = 0.68;
    g.add(pedra);
  }
  // Vegetação impostora 2D cruzada espalhada (determinística, fora do açude)
  let seed = 3201812;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const cactusSpots: { x: number; z: number }[] = [];
  const treeSpots: { x: number; z: number }[] = [];
  for (let i = 0; i < 130; i++) {
    const x = -2100 + rand() * 600;
    const z = -2050 + rand() * 700;
    if (Math.abs(x + 1900) < 15 || Math.abs(z + 1800) < 15) continue;
    if (Math.abs(x + 1820) < 116 && Math.abs(z + 1720) < 100) continue;
    const ex = (x - ACUDE_SERTAO.x) / (ACUDE_SERTAO.rx + 5);
    const ez = (z - ACUDE_SERTAO.z) / (ACUDE_SERTAO.rz + 5);
    if (ex * ex + ez * ez < 1) continue;
    if (SERTAO_TAIPA.some((c) => Math.hypot(x - c.x, z - c.z) < 9)) continue;
    (rand() < 0.55 ? cactusSpots : treeSpots).push({ x, z });
  }
  const dummy = new THREE.Object3D();
  const impostores = (list: { x: number; z: number }[], kind: VegKind, w: number, h: number) => {
    if (!list.length) return;
    const inst = new THREE.InstancedMesh(vegImpostorGeometry(), vegImpostorMaterial(kind), list.length);
    list.forEach((sp, i) => {
      const sc = 0.85 + rand() * 0.5;
      dummy.position.set(sp.x, groundHeightAt(sp.x, sp.z), sp.z);
      dummy.scale.set(w * sc, h * sc, w * sc);
      dummy.rotation.y = rand() * Math.PI;
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.userData.keep = true; // instanciado não entra na fusão
    g.add(inst);
  };
  impostores(cactusSpots, 'cactus', 3.0, 4.4);
  impostores(treeSpots, 'tree', 6.5, 7.5);
  mergeStaticGroup(g);
  return g;
}

/** LONGE: imagem 2D do sertão (açude, taipa, mandacaru na silhueta). */
export function makeSertaoBillboard(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d')!;
  // Chão seco
  ctx.fillStyle = '#b98a52';
  ctx.fillRect(0, 92, 512, 36);
  // Açude (elipse azul na base)
  ctx.fillStyle = '#2f7d96';
  ctx.beginPath(); ctx.ellipse(150, 104, 110, 16, 0, 0, Math.PI * 2); ctx.fill();
  // Casas de taipa com telha
  for (const x of [310, 392, 452]) {
    ctx.fillStyle = '#c9a876';
    ctx.fillRect(x, 66, 46, 28);
    ctx.fillStyle = '#a85a38';
    ctx.beginPath();
    ctx.moveTo(x - 5, 66); ctx.lineTo(x + 23, 46); ctx.lineTo(x + 51, 66);
    ctx.closePath(); ctx.fill();
  }
  // Mandacarus e juazeiros
  ctx.fillStyle = '#3f6d31';
  for (const x of [36, 262, 492]) {
    ctx.fillRect(x, 40, 9, 56);
    ctx.fillRect(x - 14, 58, 8, 26);
    ctx.fillRect(x + 16, 52, 8, 30);
  }
  ctx.fillStyle = '#33551f';
  for (const x of [86, 340]) {
    ctx.beginPath(); ctx.arc(x, 62, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e5136';
    ctx.fillRect(x - 3, 74, 7, 22);
    ctx.fillStyle = '#33551f';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, alphaTest: 0.4, fog: true })
  );
  sp.scale.set(330, 82, 1);
  sp.position.set(-1900, 24, -1660);
  return sp;
}

/* ---------------- Praia: meio e longe ---------------- */

/** MEIO: praia low-poly — calçadão, areia, pousadas, quiosques, coqueiros 2D. */
export function makeBeachLow(): THREE.Group {
  const g = new THREE.Group();
  box(g, 1938, 0.05, 1700, 7, 0.12, 460, '#d8d0bc'); // calçadão
  box(g, 1978, -0.28, 1700, 74, 0.1, 470, '#f0d896'); // faixa de areia
  const pousadaColors = ['#f8fafc', '#fde68a', '#bae6fd', '#fecaca'];
  let idx = 0;
  for (const pr of BEACH_PROPS) {
    const y = groundHeightAt(pr.x, pr.z);
    if (pr.kind === 'pousada_praia') {
      const hgt = 9 + (idx % 3) * 2.6;
      box(g, pr.x, hgt / 2, pr.z, 15, hgt, 20, pousadaColors[idx % pousadaColors.length]);
      box(g, pr.x, hgt + 0.8, pr.z, 16, 1.6, 21, '#c2410c');
      idx++;
    } else if (pr.kind === 'quiosque_praia') {
      cyl(g, pr.x, y + 1.3, pr.z, 2.3, 2.6, '#fef3c7', 8);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.7, 8), mat('#c2691e'));
      roof.position.set(pr.x, y + 3.6, pr.z);
      g.add(roof);
    } else if (pr.kind === 'salva_vidas') {
      box(g, pr.x, y + 3.6, pr.z, 2.4, 1.6, 2.4, '#f8fafc');
      box(g, pr.x, y + 4.7, pr.z, 2.8, 0.6, 2.8, '#dc2626');
    } else if (pr.kind === 'guarda_sol') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.7, 7),
        mat(['#ef4444', '#f59e0b', '#0ea5e9', '#22c55e'][Math.abs(Math.round(pr.z)) % 4]));
      cone.position.set(pr.x, y + 2.1, pr.z);
      g.add(cone);
    }
  }
  // Coqueiros impostores 2D cruzados ao longo da orla
  const palms = BEACH_PROPS.filter((p) => p.kind === 'coqueiro');
  const spots: { x: number; z: number }[] = [...palms];
  for (let z = 1500; z <= 1900; z += 34) spots.push({ x: 1946, z });
  const inst = new THREE.InstancedMesh(vegImpostorGeometry(), vegImpostorMaterial('palm'), spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach((sp, i) => {
    dummy.position.set(sp.x, groundHeightAt(sp.x, sp.z), sp.z);
    dummy.scale.set(7.5, 9.5, 7.5);
    dummy.rotation.y = (i % 5) * 0.6;
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.userData.keep = true;
  g.add(inst);
  mergeStaticGroup(g);
  return g;
}

/** LONGE: imagem 2D da orla (pousadas, coqueiros, areia). */
export function makeBeachBillboard(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f0d896';
  ctx.fillRect(0, 96, 512, 32);
  const colors = ['#f8fafc', '#fde68a', '#bae6fd', '#fecaca'];
  for (let i = 0; i < 6; i++) {
    const x = 30 + i * 80;
    const h = 52 + (i % 3) * 14;
    ctx.fillStyle = colors[i % 4];
    ctx.fillRect(x, 96 - h, 52, h);
    ctx.fillStyle = '#c2410c';
    ctx.beginPath();
    ctx.moveTo(x - 4, 96 - h); ctx.lineTo(x + 26, 78 - h); ctx.lineTo(x + 56, 96 - h);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#5c7a3d';
  ctx.lineWidth = 6;
  for (const x of [70, 190, 310, 430]) {
    ctx.beginPath(); ctx.moveTo(x, 100); ctx.quadraticCurveTo(x + 6, 66, x + 16, 44); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI - 0.2;
      ctx.beginPath();
      ctx.moveTo(x + 16, 44);
      ctx.quadraticCurveTo(x + 16 + Math.cos(a) * 26, 44 - Math.sin(a) * 14,
        x + 16 + Math.cos(a) * 40, 52 - Math.sin(a) * 8);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, alphaTest: 0.4, fog: true })
  );
  sp.scale.set(430, 107, 1);
  sp.position.set(1952, 30, 1700);
  return sp;
}

/* ---------------- Props da rua / centro cearense ---------------- */

/** MEIO: props da rua simplificados (poste, semáforo, ponto, banca...). */
export function makeStreetPropsLow(): THREE.Group {
  const g = new THREE.Group();
  for (const pr of STREET_PROPS) {
    const y = groundHeightAt(pr.x, pr.z);
    if (pr.kind === 'poste') {
      cyl(g, pr.x, y + 3, pr.z, 0.14, 6, '#78716c', 5);
      box(g, pr.x + 0.7, y + 5.45, pr.z, 0.4, 0.4, 0.4, '#fef9c3');
    } else if (pr.kind === 'semaforo') {
      cyl(g, pr.x, y + 2.1, pr.z, 0.09, 4.2, '#334155', 5);
      box(g, pr.x, y + 3.9, pr.z, 0.42, 1.15, 0.42, '#111827');
    } else if (pr.kind === 'ponto_onibus') {
      box(g, pr.x, y + 2.5, pr.z, 3.6, 0.12, 1.5, '#16a34a');
      box(g, pr.x, y + 1.1, pr.z, 0.18, 2.2, 0.18, '#334155');
    } else if (pr.kind === 'banca') {
      box(g, pr.x, y + 1.05, pr.z, 2.2, 2.1, 1.5, '#7a6a52');
      box(g, pr.x, y + 2.32, pr.z, 2.6, 0.14, 1.9, '#3f6b5a');
    } else if (pr.kind === 'orelhao') {
      cyl(g, pr.x, y + 1.1, pr.z, 0.09, 2.2, '#475569', 5);
      box(g, pr.x, y + 1.95, pr.z, 0.8, 1.0, 0.6, '#f97316');
    } else if (pr.kind === 'bomba') {
      box(g, pr.x, y + 0.8, pr.z, 0.8, 1.6, 0.55, '#f8fafc');
    } else if (pr.kind === 'banco') {
      box(g, pr.x, y + 0.55, pr.z, 1.9, 0.5, 0.55, '#92400e');
    }
    // lixeira/hidrante/correio somem já no meio (pequenos demais)
  }
  // Estacionamento do shopping + praça da prefeitura (chão continua)
  box(g, 28, 0.07, -8, 30, 0.08, 7, '#3f444b');
  box(g, -64, 0.05, 72, 16, 0.1, 26, '#d8d0bc');
  mergeStaticGroup(g);
  return g;
}

/** MEIO: escola/feira/rodoviária (props do centro) simplificados. */
export function makeCentroPropsLow(): THREE.Group {
  const g = new THREE.Group();
  // Muro da escola + bandeira
  box(g, 17.5, 0.55, -37.8, 5, 1.1, 0.22, '#e7ddc8');
  box(g, 30.5, 0.55, -37.8, 5, 1.1, 0.22, '#e7ddc8');
  cyl(g, 14.5, 3.4, -37.5, 0.06, 6.8, '#94a3b8', 5);
  box(g, 15.7, 6.15, -37.5, 2.3, 1.45, 0.05, '#16a34a');
  // Barracas da feira: balcão + toldo listrado vira toldo de uma cor
  const cores = ['#b91c1c', '#16a34a', '#d97706', '#1d4ed8'];
  [-76.5, -47.5].forEach((sx, side) => {
    for (let i = 0; i < 3; i++) {
      const sz = -80 + i * 7.5;
      box(g, sx, 0.6, sz, 3.4, 1.2, 2.2, '#8a6a42');
      box(g, sx, 2.55, sz, 4.0, 0.1, 3.0, cores[(side * 3 + i) % 4]);
    }
  });
  // Plataforma da rodoviária: piso + cobertura
  box(g, 24, 0.1, 90.5, 20, 0.12, 5.5, '#9aa0a6');
  box(g, 24, 3.55, 90.2, 20.5, 0.16, 4.6, '#1d4ed8');
  mergeStaticGroup(g);
  return g;
}

/** MEIO: laje/ruas de cidade das regiões (sem calçada detalhada). */
export function makeRegionPadLow(r: RegionDef): THREE.Group {
  const g = new THREE.Group();
  const size = r.kind === 'cidade' ? 210 : 150;
  box(g, r.x, -0.56, r.z, size, 1.2, size * 0.9, '#b9b0a0');
  box(g, r.x, 0.07, r.z, size, 0.06, 11, '#3f444b');
  box(g, r.x, 0.075, r.z, 11, 0.06, size * 0.9, '#3f444b');
  mergeStaticGroup(g);
  return g;
}

/** MEIO: placa simplificada (postes + quadro sem texto). */
export function makeSignLow(x: number, z: number, rotY: number, w = 7.4, h = 1.7, cor = '#166534'): THREE.Group {
  const g = new THREE.Group();
  const gy = groundHeightAt(x, z);
  for (const px of [-w / 2 + 1.1, w / 2 - 1.1]) {
    cyl(g, px, 2.3, 0, 0.09, 4.6, '#64748b', 5);
  }
  box(g, 0, 4.4, 0, w, h, 0.14, cor);
  g.position.set(x, gy, z);
  g.rotation.y = rotY;
  mergeStaticGroup(g);
  return g;
}

/** MEIO: pista do aeroporto + heliponto simplificados. */
export function makeRunwayLow(): THREE.Group {
  const g = new THREE.Group();
  box(g, 88, 0.03, -42, 16, 0.06, 120, '#3f444b');
  cyl(g, 86, 0.09, -28, 5, 0.08, '#8f96a0', 14);
  mergeStaticGroup(g);
  return g;
}

/** MEIO: mirante simplificado (torre + silhueta). */
export function makeMiranteLow(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const gy = groundHeightAt(x, z);
  box(g, x, gy + 4, z, 3.2, 8, 3.2, '#d8cfb8');
  box(g, x, gy + 10.5, z, 1.1, 5, 0.7, '#f8fafc');
  box(g, x, gy + 13.6, z, 3.4, 0.5, 0.5, '#f8fafc');
  mergeStaticGroup(g);
  return g;
}

/* ---------------- Veículo: meio e longe ---------------- */

const VEHICLE_DIMS: Record<string, { w: number; h: number; l: number; cabin: number }> = {
  carro_gol: { w: 1.8, h: 1.45, l: 4.3, cabin: 0.55 },
  carro_uno: { w: 1.7, h: 1.5, l: 3.8, cabin: 0.6 },
  carro_esportivo: { w: 1.9, h: 1.15, l: 4.5, cabin: 0.42 },
  carro_suv: { w: 1.95, h: 1.75, l: 4.4, cabin: 0.62 },
  picape: { w: 2.0, h: 1.8, l: 5.1, cabin: 0.6 },
  taxi: { w: 1.8, h: 1.5, l: 4.3, cabin: 0.55 },
  policia: { w: 1.85, h: 1.55, l: 4.4, cabin: 0.55 },
  ambulancia: { w: 2.0, h: 2.2, l: 4.9, cabin: 0.75 },
  van_onibus: { w: 2.1, h: 2.5, l: 5.2, cabin: 0.85 },
  caminhao_lixo: { w: 2.3, h: 2.9, l: 6.6, cabin: 0.8 },
  moto: { w: 0.7, h: 1.15, l: 2.1, cabin: 0.5 },
  bicicleta: { w: 0.55, h: 1.1, l: 1.8, cabin: 0.5 },
  lancha: { w: 2.4, h: 1.3, l: 6.5, cabin: 0.5 },
  helicoptero: { w: 2.6, h: 3.2, l: 8.5, cabin: 0.7 },
  aviao: { w: 9, h: 3.4, l: 11, cabin: 0.6 },
};

/** MEIO: veículo low-poly (corpo + cabine + rodas), cor certa. */
export function makeVehicleLow(kind: string, color: string): THREE.Group {
  const d = VEHICLE_DIMS[kind] ?? VEHICLE_DIMS.carro_gol;
  const g = new THREE.Group();
  if (kind === 'moto' || kind === 'bicicleta') {
    box(g, 0, 0.62, 0, 0.34, 0.42, d.l * 0.72, color);
    box(g, 0, 0.95, d.l * 0.28, 0.5, 0.08, 0.08, '#334155'); // guidão
    for (const wz of [-d.l * 0.38, d.l * 0.38]) {
      const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.09, 9), mat('#1f2937'));
      roda.rotation.z = Math.PI / 2;
      roda.position.set(0, 0.33, wz);
      g.add(roda);
    }
    // Piloto simplificado continua visível no meio (humano, não some)
    box(g, 0, 1.28, -0.08, 0.46, 0.72, 0.34, '#a84a3e');
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 7), mat('#d9a077'));
    cabeca.position.set(0, 1.82, -0.02);
    g.add(cabeca);
  } else if (kind === 'helicoptero') {
    box(g, 0, 1.7, 0.6, 2.2, 2.2, 4.6, color);
    box(g, 0, 2.1, -3.4, 0.5, 0.7, 4.4, color);
    box(g, 0, 3.35, 0.4, 8.2, 0.07, 0.34, '#1f2937'); // rotor
    box(g, 0, 3.35, 0.4, 0.34, 0.07, 8.2, '#1f2937');
  } else if (kind === 'aviao') {
    box(g, 0, 1.8, 0, 1.9, 1.9, 10.5, color);
    box(g, 0, 2.1, 0.4, 10.5, 0.16, 1.9, color); // asa
    box(g, 0, 3.1, -4.9, 0.16, 1.9, 1.3, '#c8102e'); // leme
  } else if (kind === 'lancha') {
    box(g, 0, 0.55, 0, d.w, 0.9, d.l, color);
    box(g, 0, 1.25, -0.4, d.w * 0.72, 0.7, d.l * 0.34, '#f8fafc');
  } else {
    box(g, 0, d.h * 0.34, 0, d.w, d.h * 0.62, d.l, color);
    box(g, 0, d.h * 0.34 + d.h * d.cabin * 0.5, -d.l * 0.04,
      d.w * 0.86, d.h * d.cabin, d.l * 0.52, '#2b3a46'); // vidros/cabine
    if (kind === 'policia') box(g, 0, d.h + 0.12, 0, 1.1, 0.18, 0.4, '#dc2626');
    if (kind === 'ambulancia') box(g, 0, d.h * 0.62, -d.l * 0.28, d.w + 0.04, 0.5, d.l * 0.4, '#dc2626');
    if (kind === 'taxi') box(g, 0, d.h + 0.1, 0, 0.7, 0.16, 0.34, '#1f2937');
    for (const wx of [-d.w / 2, d.w / 2]) {
      for (const wz of [-d.l * 0.34, d.l * 0.34]) {
        const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 9), mat('#1f2937'));
        roda.rotation.z = Math.PI / 2;
        roda.position.set(wx, 0.36, wz);
        g.add(roda);
      }
    }
    // Motorista simplificado atrás do vidro (continua humano no meio)
    box(g, -0.42, d.h * 0.78, d.l * 0.08, 0.44, 0.55, 0.3, '#5d7d4a');
  }
  mergeStaticGroup(g);
  return g;
}

const vehicleTexCache = new Map<string, THREE.CanvasTexture>();
/** LONGE: imagem 2D do veículo (vista de lado, cor certa). */
export function makeVehicleBillboard(kind: string, color: string): THREE.Sprite {
  const key = `${kind}|${color}`;
  let tex = vehicleTexCache.get(key);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 80;
    const ctx = c.getContext('2d')!;
    const d = VEHICLE_DIMS[kind] ?? VEHICLE_DIMS.carro_gol;
    ctx.fillStyle = '#1f2937';
    for (const x of [34, 122]) {
      ctx.beginPath(); ctx.arc(x, 64, 13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = color;
    if (kind === 'moto' || kind === 'bicicleta') {
      ctx.fillRect(48, 38, 64, 16);
      ctx.fillRect(96, 24, 8, 22);
      ctx.fillStyle = '#a84a3e';
      ctx.fillRect(66, 14, 20, 30);
      ctx.fillStyle = '#d9a077';
      ctx.beginPath(); ctx.arc(80, 10, 9, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(12, 40, 136, 24);
      ctx.fillStyle = '#2b3a46';
      const cabH = Math.round(26 * d.cabin) + 8;
      ctx.fillRect(44, 40 - cabH, 72, cabH);
      if (kind === 'policia' || kind === 'ambulancia') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(66, 40 - cabH - 7, 28, 7);
      }
    }
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    vehicleTexCache.set(key, tex);
  }
  const d = VEHICLE_DIMS[kind] ?? VEHICLE_DIMS.carro_gol;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, alphaTest: 0.4, fog: true })
  );
  sp.scale.set(d.l * 1.05, d.l * 0.52, 1);
  sp.center.set(0.5, 0.12);
  return sp;
}

/* ---------------- NPC: meio e longe ---------------- */

/** MEIO: pessoa low-poly (tronco, cabeça, pernas) — 1 desenho fundido. */
export function makeNpcLow(shirt: string, pants = '#334155', skin = '#d9a077'): THREE.Group {
  const g = new THREE.Group();
  box(g, -0.13, 0.42, 0, 0.17, 0.84, 0.2, pants);
  box(g, 0.13, 0.42, 0, 0.17, 0.84, 0.2, pants);
  box(g, 0, 1.16, 0, 0.5, 0.66, 0.3, shirt);
  box(g, -0.34, 1.12, 0, 0.13, 0.6, 0.16, shirt);
  box(g, 0.34, 1.12, 0, 0.13, 0.6, 0.16, shirt);
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 7), mat(skin));
  cabeca.position.y = 1.72;
  g.add(cabeca);
  mergeStaticGroup(g);
  return g;
}

const npcTexCache = new Map<string, THREE.CanvasTexture>();
/** LONGE: imagem 2D da pessoa (silhueta com a cor da camisa). */
export function makeNpcBillboard(shirt: string): THREE.Sprite {
  let tex = npcTexCache.get(shirt);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 48; c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#d9a077';
    ctx.beginPath(); ctx.arc(24, 13, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shirt;
    ctx.fillRect(11, 24, 26, 34);
    ctx.fillRect(4, 26, 8, 30);
    ctx.fillRect(36, 26, 8, 30);
    ctx.fillStyle = '#334155';
    ctx.fillRect(13, 58, 9, 36);
    ctx.fillRect(26, 58, 9, 36);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    npcTexCache.set(shirt, tex);
  }
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, alphaTest: 0.4, fog: true })
  );
  sp.scale.set(0.95, 1.9, 1);
  sp.center.set(0.5, 0.04);
  return sp;
}
