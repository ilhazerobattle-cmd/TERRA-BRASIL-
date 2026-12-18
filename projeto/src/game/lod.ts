import * as THREE from 'three';
import {
  createFacadeTexture,
  createGraffitiTexture,
  mergeStaticGroup,
  scaleBoxUv,
} from './proceduralModels';
import { FAVELA_HOUSES, MORRO_BOTTOM, MORRO_SOLID } from './worldData';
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
