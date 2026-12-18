import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CharacterCustomization,
  NPCEntityState,
  VehicleKind,
  WorldLocation,
} from './types';
import {
  cloneRealModel,
  createRigAnimator,
  RigAnimator,
} from './realModels';
import { isLongWeapon, WEAPON_FORE_GRIP } from './worldLogic';

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Designs de rua pesquisados (referência visual, arte 100% original   */
/* procedural em canvas — nada de textura ripada/foto protegida):      */
/*  - asfalto brasileiro gasto: remendo retangular de recorte,         */
/*    rachadura, mancha de óleo, faixa amarela gasta, tachão;         */
/*  - calçadão português: pedrinhas preto/branco em onda e xadrez;    */
/*  - calçada de concreto com juntas, piso tátil amarelo, rampa;       */
/*  - fachada de reboco manchado/descascado com tijolo aparecendo,     */
/*    telha de barro/zinco, muro grafitado, parede de favela.         */
/* Tudo determinístico (seed fixa) e com desenho "embrulhado" nas      */
/* bordas pra repetir sem emenda óbvia. Cores já dessaturadas/quentes  */
/* (clima San Andreas da v1.6 — design novo não ressatura o jogo).     */
/* ------------------------------------------------------------------ */

function seededRand(seed: number): () => number {
  let s = seed & 0x7fffffff;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** Desenha `fn` 9x deslocado pra textura repetir sem emenda. */
function wrapped(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  fn: (dx: number, dy: number) => void
): void {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(dx, dy);
}

function speckle(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  rand: () => number, count: number, shades: string[], size = 2
): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1 + rand() * size;
    ctx.fillStyle = shades[Math.floor(rand() * shades.length)];
    wrapped(ctx, w, h, (dx, dy) => ctx.fillRect(x + dx, y + dy, s, s));
  }
}

function crackLine(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  rand: () => number, color: string, len = 90
): void {
  let x = rand() * w;
  let y = rand() * h;
  const pts: [number, number][] = [[x, y]];
  const steps = 5 + Math.floor(rand() * 5);
  for (let i = 0; i < steps; i++) {
    x += (rand() - 0.5) * (len / 3);
    y += (rand() - 0.35) * (len / 3);
    pts.push([x, y]);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  wrapped(ctx, w, h, (dx, dy) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px + dx, py + dy) : ctx.lineTo(px + dx, py + dy)));
    ctx.stroke();
  });
}

function stain(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  rand: () => number, rgba: string, rMin: number, rMax: number
): void {
  const x = rand() * w;
  const y = rand() * h;
  const r = rMin + rand() * (rMax - rMin);
  wrapped(ctx, w, h, (dx, dy) => {
    const grad = ctx.createRadialGradient(x + dx, y + dy, 1, x + dx, y + dy, r);
    grad.addColorStop(0, rgba);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Escala o UV de uma caixa pra textura ter tamanho realista (metros). */
export function scaleBoxUv(geo: THREE.BufferGeometry, sx: number, sy: number): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  }
  return geo;
}

/** UV girado pra rua deitada no eixo X (comprimento no X da caixa). */
export function scaleBoxUvRotated(geo: THREE.BufferGeometry, lenTiles: number, widthTiles: number): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      uv.setXY(i, v * widthTiles, u * lenTiles);
    }
  }
  return geo;
}

export type RoadKind = 'avenida' | 'bairro' | 'rodovia' | 'estacionamento';

/**
 * Asfalto por tipo de via. Tile = largura da pista x ~14 m de comprimento
 * (x = atravessado na pista, y = sentido do tráfego).
 */
export function createRoadTexture(kind: RoadKind, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const seed = kind === 'avenida' ? 171201 : kind === 'bairro' ? 171202
    : kind === 'rodovia' ? 171203 : 171204;
  const map = makeCanvasTexture(
    512, 512,
    (ctx, w, h) => {
      const rand = seededRand(seed);
      ctx.fillStyle = kind === 'bairro' ? '#5c564c' : kind === 'rodovia' ? '#51545a' : '#585349';
      ctx.fillRect(0, 0, w, h);
      // Variação grande de tom (asfalto velho x novo, poeira quente)
      for (let i = 0; i < 26; i++) {
        stain(ctx, w, h, rand, rand() > 0.5 ? 'rgba(140,122,94,0.18)' : 'rgba(38,36,34,0.16)', 60, 170);
      }
      // Faixas de rodagem polidas pelo pneu (dois trilhos por sentido)
      for (const cx of [0.24, 0.38, 0.62, 0.76]) {
        const grad = ctx.createLinearGradient(w * (cx - 0.07), 0, w * (cx + 0.07), 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, 'rgba(30,28,26,0.18)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(w * (cx - 0.07), 0, w * 0.14, h);
      }
      // Agregado: pedrinhas claras/escuras
      speckle(ctx, w, h, rand, 3000,
        ['rgba(150,142,126,0.22)', 'rgba(110,102,90,0.24)', 'rgba(72,68,62,0.3)', 'rgba(170,160,140,0.16)'], 1.5);
      speckle(ctx, w, h, rand, 180, ['rgba(190,180,160,0.2)', 'rgba(52,50,48,0.32)'], 2.4);
      // Remendos de recorte (retângulo escuro com junta de piche)
      const patches = kind === 'bairro' ? 9 : 6;
      for (let i = 0; i < patches; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const pw = 60 + rand() * 130;
        const ph = 44 + rand() * 110;
        wrapped(ctx, w, h, (dx, dy) => {
          ctx.fillStyle = rand() > 0.4 ? 'rgba(40,38,36,0.42)' : 'rgba(96,86,70,0.4)';
          ctx.fillRect(px + dx, py + dy, pw, ph);
          ctx.strokeStyle = 'rgba(28,26,24,0.65)';
          ctx.lineWidth = 3;
          ctx.strokeRect(px + dx, py + dy, pw, ph);
          ctx.strokeStyle = 'rgba(150,138,114,0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + dx + 3, py + dy + 3, pw - 6, ph - 6);
        });
      }
      // Buraco tampado / desgaste circular
      for (let i = 0; i < 4; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 16 + rand() * 30;
        wrapped(ctx, w, h, (dx, dy) => {
          ctx.fillStyle = 'rgba(52,48,42,0.6)';
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy, r, r * 0.72, rand() * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(140,128,104,0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
      }
      // Manchas de óleo no meio das faixas
      for (let i = 0; i < 8; i++) stain(ctx, w, h, rand, 'rgba(24,22,20,0.34)', 18, 52);
      // Rachaduras + "jacaré" (malha de trincas)
      for (let i = 0; i < 12; i++) crackLine(ctx, w, h, rand, 'rgba(34,32,30,0.55)', 120);
      for (let i = 0; i < 3; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        ctx.strokeStyle = 'rgba(16,15,14,0.55)';
        ctx.lineWidth = 1.2;
        wrapped(ctx, w, h, (dx, dy) => {
          for (let k = 0; k < 7; k++) {
            ctx.beginPath();
            ctx.moveTo(cx + dx - 42, cy + dy - 30 + k * 10);
            ctx.lineTo(cx + dx + 42, cy + dy - 36 + k * 11);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx + dx - 36 + k * 12, cy + dy - 34);
            ctx.lineTo(cx + dx - 30 + k * 11, cy + dy + 34);
            ctx.stroke();
          }
        });
      }
      // Sinalização horizontal em escala real e gasta (correção 17/12:
      // "a lista amarela está feia"). Tile = largura da pista (11 m na
      // cidade, 13 m na rodovia) x 14 m: 512 px ≈ 40 px/m, então linha
      // de 0,12 m ≈ 5 px. Amarelo ocre apagado, branco sujo, desgaste
      // de asfalto por cima — nada de listra grossa neon brilhando.
      const worn = (x: number, y: number, ww: number, hh: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, ww, hh);
        // Desgaste: asfalto aparecendo na pintura (picote + risco)
        ctx.fillStyle = 'rgba(86,80,70,0.9)';
        for (let i = 0; i < hh / 1.6; i++) {
          ctx.fillRect(x + rand() * Math.max(1, ww - 2), y + rand() * hh, 2, 1 + rand() * 5);
        }
        ctx.fillStyle = 'rgba(60,56,50,0.55)';
        for (let i = 0; i < hh / 14; i++) {
          ctx.fillRect(x, y + rand() * hh, ww, 1 + rand() * 2);
        }
        // Poeira quente por cima da tinta
        ctx.fillStyle = 'rgba(140,122,94,0.16)';
        ctx.fillRect(x, y, ww, hh);
      };
      const yellow = 'rgba(172,134,54,0.74)'; // ocre gasto, não neon
      const white = 'rgba(214,208,192,0.66)';
      const faintWhite = 'rgba(214,208,192,0.4)';
      if (kind === 'avenida') {
        // Avenida de verdade: dupla amarela FINA no eixo
        worn(w / 2 - 8, 0, 5, h, yellow);
        worn(w / 2 + 3, 0, 5, h, yellow);
        // Borda branca fina, recuada do meio-fio
        worn(16, 0, 5, h, white);
        worn(w - 21, 0, 5, h, white);
      } else if (kind === 'rodovia') {
        worn(18, 0, 5, h, white);
        worn(w - 23, 0, 5, h, white);
        // Mão dupla: tracejado amarelo central (2 m pintado / 2 m vão
        // no tile de 14 m ≈ 73 px cada; aqui 2 traços por tile)
        worn(w / 2 - 2.5, 18, 5, 92, yellow);
        worn(w / 2 - 2.5, 274, 5, 92, yellow);
        // Tachões refletivos discretos
        ctx.fillStyle = 'rgba(196,158,64,0.8)';
        for (const ty of [146, 402]) {
          ctx.beginPath();
          ctx.arc(w / 2, ty, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'bairro') {
        // Rua de bairro: tracejado amarelo fino + borda bem apagada
        worn(w / 2 - 2.5, 24, 5, 88, yellow);
        worn(w / 2 - 2.5, 280, 5, 88, yellow);
        worn(12, 0, 4, h, faintWhite);
        worn(w - 16, 0, 4, h, faintWhite);
      }
      // 'estacionamento': asfalto limpo, sem faixa (vaga é linha própria)
    },
    1, 1, anisotropy, true
  );
  const bumpMap = makeCanvasTexture(
    256, 256,
    (ctx, w, h) => {
      const rand = seededRand(seed + 7);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, rand, 2600, ['#6a6a6a', '#969696', '#787878', '#a8a8a8'], 2);
      for (let i = 0; i < 8; i++) crackLine(ctx, w, h, rand, 'rgba(40,40,40,0.8)', 90);
    },
    2, 2, anisotropy, false
  );
  return { map, bumpMap };
}

export function createAsphaltTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const t = createRoadTexture('avenida', anisotropy);
  t.map.repeat.set(1, 14);
  t.bumpMap.repeat.set(2, 28);
  return t;
}

/**
 * ASFALTO LISO LEVE (pedido do Gilberto 17/12 19:40: "pesquisa asfalto
 * liso bem leve" + "só asfalto, sem piscar/trocar").
 * Técnica pesquisada (texturas PBR seamless/procedurais pra Three.js):
 * UMA textura tileável sem emenda, RepeatWrapping, asfalto puro SEM
 * faixa desenhada (faixa vai como decalque separado), roughness alto
 * (fosco), sem normal/bump pesado. Recriado original em canvas 256:
 * base lisa + agregado fininho desenhado com wrap (sem emenda) +
 * variação de tom bem suave. Nada de remendo/rachadura/óleo — liso.
 * UM material compartilhado pra TODAS as ruas (cidade, Morro, rodovia,
 * estacionamento): sobreposição de rua com rua fica invisível e nunca
 * troca de tipo por distância/LOD.
 */
let smoothAsphaltMatCache: THREE.MeshStandardMaterial | null = null;
export function smoothAsphaltMaterial(anisotropy = 4): THREE.MeshStandardMaterial {
  if (smoothAsphaltMatCache) return smoothAsphaltMatCache;
  const map = makeCanvasTexture(
    256, 256,
    (ctx, w, h) => {
      const rand = seededRand(171240);
      ctx.fillStyle = '#45484d';
      ctx.fillRect(0, 0, w, h);
      // Variação de tom bem suave (sem mancha forte), com wrap
      for (let i = 0; i < 14; i++) {
        stain(ctx, w, h, rand, rand() > 0.5 ? 'rgba(255,250,238,0.045)' : 'rgba(10,12,16,0.05)', 50, 130);
      }
      // Agregado fininho: pedrinha clara/escura de 1px, tudo com wrap
      // pra tile repetir sem emenda visível
      speckle(ctx, w, h, rand, 5200,
        ['rgba(196,198,202,0.16)', 'rgba(150,152,158,0.14)', 'rgba(28,30,34,0.18)', 'rgba(120,122,128,0.12)'], 1.1);
      speckle(ctx, w, h, rand, 700,
        ['rgba(214,216,220,0.13)', 'rgba(18,20,24,0.16)'], 1.7);
    },
    1, 1, Math.min(anisotropy, 4), true
  );
  smoothAsphaltMatCache = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.94,
    metalness: 0,
    // Ganha do plano de baixo sem precisar de altura grande:
    // rua nunca cintila com calçada/terreno embaixo
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return smoothAsphaltMatCache;
}

/** Concreto de calçada/beco: placas com juntas, sujeira e trinca. */
const concreteTexCache = new Map<number, THREE.CanvasTexture>();
export function createConcreteTexture(anisotropy: number, seed = 171210): THREE.CanvasTexture {
  const cached = concreteTexCache.get(seed);
  if (cached) return cached;
  const tex = makeCanvasTexture(
    512, 512,
    (ctx, w, h) => {
      const rand = seededRand(seed);
      ctx.fillStyle = '#b3a893';
      ctx.fillRect(0, 0, w, h);
      // Cada placa com tom próprio
      const cell = 128;
      for (let cy = 0; cy < 4; cy++) {
        for (let cx = 0; cx < 4; cx++) {
          const tone = 168 + Math.floor(rand() * 26) - 13;
          ctx.fillStyle = `rgb(${tone},${tone - 12},${tone - 34})`;
          ctx.fillRect(cx * cell, cy * cell, cell, cell);
        }
      }
      for (let i = 0; i < 18; i++) stain(ctx, w, h, rand, 'rgba(104,90,66,0.20)', 40, 130);
      speckle(ctx, w, h, rand, 4200,
        ['rgba(210,200,178,0.5)', 'rgba(120,108,88,0.55)', 'rgba(84,76,62,0.5)'], 2);
      // Juntas entre placas
      ctx.strokeStyle = 'rgba(70,62,50,0.85)';
      ctx.lineWidth = 4;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(w, i * cell); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(226,218,196,0.5)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(i * cell + 3, 0); ctx.lineTo(i * cell + 3, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * cell + 3); ctx.lineTo(w, i * cell + 3); ctx.stroke();
      }
      for (let i = 0; i < 7; i++) crackLine(ctx, w, h, rand, 'rgba(72,64,52,0.65)', 110);
    },
    1, 1, anisotropy, true
  );
  concreteTexCache.set(seed, tex);
  return tex;
}

export function createSidewalkTexture(anisotropy: number): THREE.CanvasTexture {
  const tex = createConcreteTexture(anisotropy, 171211);
  // Praça da Vila Brasil (230x198 m): tile ~5,8 m, placa ~1,45 m
  tex.repeat.set(40, 34);
  return tex;
}

/** Calçadão português: pedrinhas preto/branco em onda (Copacabana). */
let calcadaoTexCache: THREE.CanvasTexture | null = null;
export function createCalcadaoTexture(anisotropy: number): THREE.CanvasTexture {
  if (calcadaoTexCache) return calcadaoTexCache;
  calcadaoTexCache = makeCanvasTexture(
    512, 256,
    (ctx, w, h) => {
      const rand = seededRand(171212);
      const stone = 16;
      for (let y = 0; y < h; y += stone) {
        for (let x = 0; x < w; x += stone) {
          const wave = Math.sin((x / w) * Math.PI * 4 + (y / h) * Math.PI * 1.2);
          const dark = wave > 0.12;
          const jitter = Math.floor(rand() * 22) - 11;
          ctx.fillStyle = dark
            ? `rgb(${62 + jitter},${60 + jitter},${58 + jitter})`
            : `rgb(${214 + jitter},${206 + jitter},${190 + jitter})`;
          ctx.fillRect(x + 1, y + 1, stone - 2, stone - 2);
        }
      }
      for (let i = 0; i < 10; i++) stain(ctx, w, h, rand, 'rgba(104,90,66,0.16)', 30, 90);
      speckle(ctx, w, h, rand, 700, ['rgba(90,82,68,0.4)', 'rgba(230,222,202,0.4)'], 2);
    },
    1, 1, anisotropy, true
  );
  return calcadaoTexCache;
}

/**
 * Areia de praia viva (17/12, defeito do print de Porto das Palmeiras:
 * faixa bege chapada sem textura). Grão, ondinhas do vento, pegadas,
 * conchinhas e manchas — tile ~7 m, repete sem emenda. `wet` = faixa
 * molhada perto da água (mais escura e brilhante).
 */
let sandTexCache: THREE.CanvasTexture | null = null;
let wetSandTexCache: THREE.CanvasTexture | null = null;
export function createSandTexture(anisotropy: number, wet = false): THREE.CanvasTexture {
  const cached = wet ? wetSandTexCache : sandTexCache;
  if (cached) return cached;
  const tex = makeCanvasTexture(
    512, 512,
    (ctx, w, h) => {
      const rand = seededRand(wet ? 171231 : 171230);
      ctx.fillStyle = wet ? '#c2924f' : '#eec97e';
      ctx.fillRect(0, 0, w, h);
      // Manchas grandes de tom (areia seca x úmida x sombra de duna)
      for (let i = 0; i < 30; i++) {
        stain(ctx, w, h, rand, rand() > 0.5
          ? (wet ? 'rgba(150,110,64,0.20)' : 'rgba(216,186,120,0.20)')
          : (wet ? 'rgba(232,200,150,0.16)' : 'rgba(252,240,200,0.20)'), 50, 160);
      }
      // Ondinhas do vento (linhas suaves onduladas)
      ctx.lineWidth = 5;
      for (let i = 0; i < 22; i++) {
        const y0 = rand() * h;
        const amp = 4 + rand() * 7;
        const phase = rand() * Math.PI * 2;
        ctx.strokeStyle = wet ? 'rgba(130,94,50,0.30)' : 'rgba(196,156,88,0.42)';
        wrapped(ctx, w, h, (dx, dy) => {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 16) {
            const y = y0 + Math.sin((x / w) * Math.PI * 4 + phase) * amp;
            if (x === 0) ctx.moveTo(x + dx, y + dy); else ctx.lineTo(x + dx, y + dy);
          }
          ctx.stroke();
        });
      }
      // Grão de areia
      speckle(ctx, w, h, rand, 5200,
        wet
          ? ['rgba(120,88,48,0.5)', 'rgba(240,214,164,0.5)', 'rgba(96,70,40,0.45)']
          : ['rgba(196,164,100,0.55)', 'rgba(255,246,214,0.6)', 'rgba(170,138,84,0.45)'], 1.6);
      // Pegadas (pares alternados atravessando o tile)
      ctx.fillStyle = wet ? 'rgba(110,78,42,0.62)' : 'rgba(176,138,78,0.62)';
      for (let i = 0; i < 7; i++) {
        const bx = rand() * w;
        const by = rand() * h;
        const ang = rand() * Math.PI * 2;
        for (let s = 0; s < 5; s++) {
          const px = bx + Math.cos(ang) * s * 26 + (s % 2 ? 7 : -7) * Math.cos(ang + Math.PI / 2);
          const py = by + Math.sin(ang) * s * 26 + (s % 2 ? 7 : -7) * Math.sin(ang + Math.PI / 2);
          wrapped(ctx, w, h, (dx, dy) => {
            ctx.beginPath();
            ctx.ellipse(px + dx, py + dy, 4.6, 8.5, ang + Math.PI / 2, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }
      // Conchinhas e pedrinhas coloridas
      const shellColors = ['#f6e3ce', '#e8a7a0', '#d9c8a8', '#b8c4c2', '#e5cf9e'];
      for (let i = 0; i < 90; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 1.6 + rand() * 3.2;
        ctx.fillStyle = shellColors[Math.floor(rand() * shellColors.length)];
        wrapped(ctx, w, h, (dx, dy) => {
          ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill();
        });
      }
    },
    1, 1, anisotropy, true
  );
  if (wet) wetSandTexCache = tex; else sandTexCache = tex;
  return tex;
}

/**
 * Chão vivo: grão de grama/terra em tom neutro claro, tingido pela
 * cor do vértice do bioma (verde vivo na cidade/campo, dourado na
 * caatinga). Tile ~6 m. Sem isso o terreno era cor chapada.
 */
let groundTexCache: THREE.CanvasTexture | null = null;
export function createGroundTexture(anisotropy: number): THREE.CanvasTexture {
  if (groundTexCache) return groundTexCache;
  groundTexCache = makeCanvasTexture(
    512, 512,
    (ctx, w, h) => {
      const rand = seededRand(171250);
      ctx.fillStyle = '#e9ead9';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 34; i++) {
        stain(ctx, w, h, rand, rand() > 0.5 ? 'rgba(150,160,110,0.20)' : 'rgba(210,205,170,0.20)', 40, 140);
      }
      // Fiapos de grama
      for (let i = 0; i < 2600; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const len = 3 + rand() * 6;
        const lean = (rand() - 0.5) * 4;
        ctx.strokeStyle = ['rgba(90,130,70,0.5)', 'rgba(120,155,85,0.5)', 'rgba(70,105,55,0.45)', 'rgba(175,180,130,0.5)'][Math.floor(rand() * 4)];
        ctx.lineWidth = 1.3;
        wrapped(ctx, w, h, (dx, dy) => {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(x + dx + lean, y + dy - len);
          ctx.stroke();
        });
      }
      speckle(ctx, w, h, rand, 1600, ['rgba(120,110,80,0.35)', 'rgba(240,242,220,0.4)'], 1.6);
    },
    1, 1, anisotropy, true
  );
  return groundTexCache;
}

/** Piso tátil amarelo (bolinhas em relevo) das rampas de esquina. */
let tactileTexCache: THREE.CanvasTexture | null = null;
export function createTactileTexture(anisotropy: number): THREE.CanvasTexture {
  if (tactileTexCache) return tactileTexCache;
  tactileTexCache = makeCanvasTexture(
    128, 128,
    (ctx, w, h) => {
      ctx.fillStyle = '#c9a227';
      ctx.fillRect(0, 0, w, h);
      for (let y = 16; y < h; y += 32) {
        for (let x = 16; x < w; x += 32) {
          ctx.fillStyle = 'rgba(90,70,16,0.55)';
          ctx.beginPath(); ctx.arc(x + 2, y + 3, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e3bc3e';
          ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,240,190,0.8)';
          ctx.beginPath(); ctx.arc(x - 3, y - 3, 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    },
    1, 1, anisotropy, true
  );
  return tactileTexCache;
}

/** Faixa de pedestre gasta (transparente, vai por cima do asfalto). */
let crosswalkTexCache: THREE.CanvasTexture | null = null;
export function createCrosswalkTexture(anisotropy: number): THREE.CanvasTexture {
  if (crosswalkTexCache) return crosswalkTexCache;
  crosswalkTexCache = makeCanvasTexture(
    256, 128,
    (ctx, w, h) => {
      const rand = seededRand(171213);
      ctx.clearRect(0, 0, w, h);
      // Zebra em escala real: listra ~0,55 m, vão ~0,65 m, tinta gasta
      for (let i = 0; i < 8; i++) {
        const x = 6 + i * 32;
        ctx.fillStyle = 'rgba(216,210,194,0.8)';
        ctx.fillRect(x, 5, 15, h - 10);
        ctx.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < 110; k++) {
          ctx.fillRect(x + rand() * 13, rand() * h, 2 + rand() * 4, 2 + rand() * 6);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(140,122,94,0.18)';
        ctx.fillRect(x, 5, 15, h - 10);
      }
    },
    1, 1, anisotropy, true
  );
  return crosswalkTexCache;
}

/** Seta de conversão/reto no asfalto, tinta branca gasta (transparente). */
let arrowTexCache: THREE.CanvasTexture | null = null;
export function createRoadArrowTexture(anisotropy: number): THREE.CanvasTexture {
  if (arrowTexCache) return arrowTexCache;
  arrowTexCache = makeCanvasTexture(
    128, 256,
    (ctx, w, h) => {
      const rand = seededRand(171214);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(216,210,194,0.78)';
      // Haste + cabeça da seta apontando pra cima (-Y = sentido da via)
      ctx.fillRect(w / 2 - 11, 96, 22, h - 104);
      ctx.beginPath();
      ctx.moveTo(w / 2, 14);
      ctx.lineTo(w / 2 + 42, 104);
      ctx.lineTo(w / 2 + 16, 104);
      ctx.lineTo(w / 2 + 16, 128);
      ctx.lineTo(w / 2 - 16, 128);
      ctx.lineTo(w / 2 - 16, 104);
      ctx.lineTo(w / 2 - 42, 104);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 420; k++) {
        ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 4, 2 + rand() * 5);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    1, 1, anisotropy, true
  );
  return arrowTexCache;
}

/** Tampa de bueiro/esgoto (transparente em volta). */
let manholeTexCache: THREE.CanvasTexture | null = null;
export function createManholeTexture(anisotropy: number): THREE.CanvasTexture {
  if (manholeTexCache) return manholeTexCache;
  manholeTexCache = makeCanvasTexture(
    128, 128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#3c3a36';
      ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6e675a';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(64, 64, 34, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#2c2a27';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * 43, 64 + Math.sin(a) * 43, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#57534a';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ESGOTO', 64, 70);
    },
    1, 1, anisotropy, true
  );
  return manholeTexCache;
}

const facadeTexCache = new Map<string, THREE.CanvasTexture>();
/**
 * Parede de reboco pintado com a cor do prédio/casa: mancha de chuva,
 * descascado mostrando tijolo, sujeira na base, trinca. Cache por cor.
 */
export function createFacadeTexture(baseColor: string, anisotropy: number, seed = 0): THREE.CanvasTexture {
  const key = `${baseColor}|${seed % 3}`;
  const cached = facadeTexCache.get(key);
  if (cached) return cached;
  const tex = makeCanvasTexture(
    256, 256,
    (ctx, w, h) => {
      const rand = seededRand(171220 + (seed % 3) * 131 + baseColor.length * 17);
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) stain(ctx, w, h, rand, 'rgba(96,82,62,0.13)', 18, 60);
      for (let i = 0; i < 8; i++) stain(ctx, w, h, rand, 'rgba(255,250,238,0.14)', 26, 90);
      speckle(ctx, w, h, rand, 2400,
        ['rgba(255,252,244,0.20)', 'rgba(70,60,48,0.22)', 'rgba(120,104,82,0.25)'], 2);
      // Descascado: mancha irregular de tijolo aparente
      for (let i = 0; i < 3; i++) {
        const px = rand() * (w - 70);
        const py = rand() * (h - 60);
        const pw = 20 + rand() * 30;
        const ph = 16 + rand() * 26;
        wrapped(ctx, w, h, (dx, dy) => {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(px + dx + pw / 2, py + dy + ph / 2, pw / 2, ph / 2, rand() * 0.6, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = '#9a5f45';
          ctx.fillRect(px + dx, py + dy, pw, ph);
          ctx.strokeStyle = 'rgba(214,198,172,0.85)';
          ctx.lineWidth = 2;
          for (let by = py + dy; by < py + dy + ph; by += 9) {
            ctx.beginPath(); ctx.moveTo(px + dx, by); ctx.lineTo(px + dx + pw, by); ctx.stroke();
          }
          for (let row = 0; row < ph / 9; row++) {
            for (let bx = px + dx + (row % 2) * 11; bx < px + dx + pw; bx += 22) {
              ctx.beginPath();
              ctx.moveTo(bx, py + dy + row * 9);
              ctx.lineTo(bx, py + dy + row * 9 + 9);
              ctx.stroke();
            }
          }
          ctx.restore();
          ctx.strokeStyle = 'rgba(80,66,50,0.5)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(px + dx + pw / 2, py + dy + ph / 2, pw / 2, ph / 2, 0, 0, Math.PI * 2);
          ctx.stroke();
        });
      }
      // Escorrido de chuva + sujeira na base + linha de laje
      for (let i = 0; i < 9; i++) {
        const x = rand() * w;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(74,64,50,0.30)');
        grad.addColorStop(1, 'rgba(74,64,50,0)');
        ctx.fillStyle = grad;
        wrapped(ctx, w, h, (dx, dy) => ctx.fillRect(x + dx, dy, 3 + rand() * 5, h));
      }
      const baseGrad = ctx.createLinearGradient(0, h - 42, 0, h);
      baseGrad.addColorStop(0, 'rgba(66,56,44,0)');
      baseGrad.addColorStop(1, 'rgba(66,56,44,0.42)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, h - 42, w, 42);
      ctx.fillStyle = 'rgba(70,60,48,0.35)';
      ctx.fillRect(0, 0, w, 3);
      for (let i = 0; i < 4; i++) crackLine(ctx, w, h, rand, 'rgba(74,64,52,0.55)', 80);
    },
    1, 1, anisotropy, true
  );
  facadeTexCache.set(key, tex);
  return tex;
}

const favelaWallCache = new Map<string, THREE.CanvasTexture>();
/**
 * Parede de favela no estilo da foto do Gilberto (arte original):
 * 'tijolo' = tijolo aparente vermelho/marrom com argamassa;
 * 'bloco' = bloco de concreto cinza sem reboco (juntas marcadas);
 * 'reboco' = reboco bege/cinza manchado. Cache por estilo+tom.
 */
export function createFavelaWallTexture(
  style: 'tijolo' | 'bloco' | 'reboco', anisotropy: number, seed = 0
): THREE.CanvasTexture {
  const key = `${style}|${seed % 4}`;
  const cached = favelaWallCache.get(key);
  if (cached) return cached;
  const tex = makeCanvasTexture(
    256, 256,
    (ctx, w, h) => {
      const rand = seededRand(171240 + (seed % 4) * 97 + style.length * 31);
      if (style === 'tijolo') {
        ctx.fillStyle = '#b8a58c'; // argamassa
        ctx.fillRect(0, 0, w, h);
        const bh = 16; const bw = 52;
        for (let row = 0; row * bh < h; row++) {
          const off = (row % 2) * (bw / 2);
          for (let x = -bw; x < w + bw; x += bw) {
            const tone = 0.82 + rand() * 0.38;
            const r = Math.round(152 * tone);
            const g = Math.round(88 * tone);
            const b = Math.round(62 * tone);
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
            ctx.fillStyle = 'rgba(255,220,190,0.13)';
            ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, 3);
            if (rand() < 0.16) { // tijolo queimado/escuro
              ctx.fillStyle = 'rgba(70,42,32,0.45)';
              ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
            }
          }
        }
      } else if (style === 'bloco') {
        ctx.fillStyle = '#8f8b82';
        ctx.fillRect(0, 0, w, h);
        const bh = 32; const bw = 64;
        for (let row = 0; row * bh < h; row++) {
          const off = (row % 2) * (bw / 2);
          for (let x = -bw; x < w + bw; x += bw) {
            const tone = 0.88 + rand() * 0.24;
            const v = Math.round(143 * tone);
            ctx.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
            ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
          }
        }
        ctx.strokeStyle = 'rgba(70,66,58,0.8)';
        ctx.lineWidth = 3;
        for (let y = 0; y <= h; y += bh) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
      } else {
        const bases = ['#b3a284', '#a89a80', '#9d968a', '#b09a7d'];
        ctx.fillStyle = bases[seed % 4];
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 14; i++) stain(ctx, w, h, rand, 'rgba(96,82,62,0.16)', 20, 70);
        // remendo de tijolo/bloco aparecendo no reboco
        for (let i = 0; i < 2; i++) {
          const px = rand() * (w - 80); const py = rand() * (h - 70);
          ctx.fillStyle = i ? '#8d8578' : '#9a5f45';
          ctx.fillRect(px, py, 46 + rand() * 30, 34 + rand() * 26);
        }
      }
      speckle(ctx, w, h, rand, 2200,
        ['rgba(255,252,244,0.16)', 'rgba(60,50,40,0.20)'], 2);
      for (let i = 0; i < 8; i++) { // escorrido de chuva
        const x = rand() * w;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(64,56,46,0.32)');
        grad.addColorStop(1, 'rgba(64,56,46,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, 3 + rand() * 6, h);
      }
      const baseGrad = ctx.createLinearGradient(0, h - 46, 0, h);
      baseGrad.addColorStop(0, 'rgba(56,48,40,0)');
      baseGrad.addColorStop(1, 'rgba(56,48,40,0.45)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, h - 46, w, 46);
    },
    1, 1, anisotropy, true
  );
  favelaWallCache.set(key, tex);
  return tex;
}

const roofTexCache = new Map<string, THREE.CanvasTexture>();
/** Telhado: telha de barro (fileiras) ou zinco ondulado enferrujado. */
export function createRoofTexture(kind: 'telha' | 'zinco', anisotropy: number): THREE.CanvasTexture {
  const cached = roofTexCache.get(kind);
  if (cached) return cached;
  const tex = makeCanvasTexture(
    256, 256,
    (ctx, w, h) => {
      const rand = seededRand(kind === 'telha' ? 171230 : 171231);
      if (kind === 'telha') {
        ctx.fillStyle = '#8a4f34';
        ctx.fillRect(0, 0, w, h);
        const rowH = 32;
        const colW = 32;
        for (let y = 0; y < h + rowH; y += rowH) {
          for (let x = -colW; x < w + colW; x += colW) {
            const off = (Math.floor(y / rowH) % 2) * (colW / 2);
            const tone = 128 + Math.floor(rand() * 36) - 18;
            ctx.fillStyle = `rgb(${tone},${Math.floor(tone * 0.58)},${Math.floor(tone * 0.4)})`;
            ctx.beginPath();
            ctx.arc(x + off + colW / 2, y + rowH, colW / 2, Math.PI, 0);
            ctx.fill();
            ctx.strokeStyle = 'rgba(60,34,22,0.65)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,226,196,0.20)';
            ctx.fillRect(x + off + colW / 2 - 3, y + 4, 5, rowH - 6);
          }
          ctx.fillStyle = 'rgba(52,30,20,0.55)';
          ctx.fillRect(0, y + rowH - 3, w, 3);
        }
        for (let i = 0; i < 8; i++) stain(ctx, w, h, rand, 'rgba(70,74,52,0.22)', 24, 80);
      } else {
        ctx.fillStyle = '#8d9296';
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 16) {
          const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
          grad.addColorStop(0, 'rgba(52,56,60,0.55)');
          grad.addColorStop(0.45, 'rgba(226,230,232,0.5)');
          grad.addColorStop(1, 'rgba(52,56,60,0.55)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, 0, 16, h);
        }
        for (let i = 0; i < 12; i++) stain(ctx, w, h, rand, 'rgba(138,84,48,0.34)', 16, 64);
        ctx.fillStyle = 'rgba(60,64,68,0.6)';
        ctx.fillRect(0, 0, w, 3);
        ctx.fillRect(0, h / 2, w, 3);
        speckle(ctx, w, h, rand, 900, ['rgba(70,74,78,0.5)', 'rgba(210,214,216,0.45)'], 2);
      }
    },
    1, 1, anisotropy, true
  );
  roofTexCache.set(kind, tex);
  return tex;
}

const graffitiTexCache = new Map<number, THREE.CanvasTexture>();
/** Muro grafitado original: fundo de concreto + formas/letras bolha. */
export function createGraffitiTexture(seed: number, anisotropy: number): THREE.CanvasTexture {
  const variant = Math.abs(seed) % 4;
  const cached = graffitiTexCache.get(variant);
  if (cached) return cached;
  const tex = makeCanvasTexture(
    512, 256,
    (ctx, w, h) => {
      const rand = seededRand(171240 + variant * 977);
      ctx.fillStyle = '#a89c88';
      ctx.fillRect(0, 0, w, h);
      // Blocos de concreto do muro
      ctx.strokeStyle = 'rgba(84,74,60,0.6)';
      ctx.lineWidth = 3;
      for (let y = 0; y <= h; y += 42) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      for (let row = 0; row < h / 42; row++) {
        for (let x = (row % 2) * 42; x <= w; x += 84) {
          ctx.beginPath(); ctx.moveTo(x, row * 42); ctx.lineTo(x, row * 42 + 42); ctx.stroke();
        }
      }
      speckle(ctx, w, h, rand, 1600, ['rgba(210,200,178,0.4)', 'rgba(96,86,70,0.45)'], 2);
      for (let i = 0; i < 8; i++) stain(ctx, w, h, rand, 'rgba(96,82,62,0.2)', 30, 100);
      // Grafite: fundo colorido, letras bolha abstratas, estrela, seta
      const palettes = [
        ['#b8543f', '#d9a441', '#4a7a8c', '#e3dac6'],
        ['#4a7a5c', '#d9c25b', '#8c4a6b', '#e3dac6'],
        ['#54677d', '#c96a3b', '#7ba05b', '#efe6d0'],
        ['#8c4a3f', '#5b84a3', '#c9a227', '#e3dac6'],
      ];
      const pal = palettes[variant];
      ctx.fillStyle = pal[2];
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w * 0.44, h * 0.4, -0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 6; i++) {
        const lx = 52 + i * 72;
        const ly = h / 2 + Math.sin(i * 1.4) * 16;
        ctx.fillStyle = pal[i % 2];
        ctx.strokeStyle = '#2c2620';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 34, 52 - (i % 3) * 7, (rand() - 0.5) * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal[3];
        ctx.beginPath();
        ctx.ellipse(lx - 9, ly - 18, 11, 16, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Estrela + seta + rabisco de assinatura
      ctx.fillStyle = pal[1];
      ctx.strokeStyle = '#2c2620';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 13 : 30;
        const px = w - 52 + Math.cos(a) * r;
        const py = 48 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = pal[0];
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(34, h - 42);
      ctx.quadraticCurveTo(w / 2, h - 78, w - 70, h - 40);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w - 96, h - 58);
      ctx.lineTo(w - 62, h - 38);
      ctx.lineTo(w - 100, h - 22);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(44,38,32,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      let sx = 36;
      ctx.moveTo(sx, 40);
      for (let i = 0; i < 6; i++) {
        sx += 16;
        ctx.quadraticCurveTo(sx - 8, 18 + rand() * 26, sx, 38 + rand() * 12);
      }
      ctx.stroke();
    },
    1, 1, anisotropy, true
  );
  graffitiTexCache.set(variant, tex);
  return tex;
}

const signTextureCache = new Map<string, THREE.CanvasTexture>();
export function createSignTexture(
  title: string,
  bgHex: string,
  accentHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const cacheKey = `${title}|${bgHex}|${accentHex}`;
  const cached = signTextureCache.get(cacheKey);
  if (cached) return cached;
  const tex = makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, w, 14);
      ctx.fillRect(0, h - 14, w, 14);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#090d12';
      ctx.lineWidth = 6;
      ctx.strokeText(title.toUpperCase(), w / 2, h / 2 + 2);
      ctx.fillText(title.toUpperCase(), w / 2, h / 2 + 2);
    },
    1,
    1,
    anisotropy,
    true
  );
  signTextureCache.set(cacheKey, tex);
  return tex;
}

let contactShadowTex: THREE.CanvasTexture | null = null;
const contactShadowGeoCache = new Map<number, THREE.CircleGeometry>();
let contactShadowMat: THREE.MeshBasicMaterial | null = null;
export function createContactShadowDisc(radius: number): THREE.Mesh {
  if (!contactShadowTex) {
    contactShadowTex = makeCanvasTexture(
      128,
      128,
      (ctx, w, h) => {
        const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
        grad.addColorStop(0, 'rgba(0,0,0,0.55)');
        grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      },
      1,
      1,
      1,
      true
    );
    contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
  }
  let geo = contactShadowGeoCache.get(radius);
  if (!geo) {
    geo = new THREE.CircleGeometry(radius, 20);
    contactShadowGeoCache.set(radius, geo);
  }
  const mesh = new THREE.Mesh(geo, contactShadowMat as THREE.MeshBasicMaterial);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}


// ---- Lojas entrávveis: porta automática de vidro + interior simples ----
// Referencial da fachada (doorPivot): x = lateral, z = pra fora;
// fachada em z=+frontDist, fundo em z=-frontDist.
const _matCache = new Map<string, THREE.MeshStandardMaterial>();
function shopMat(color: string, emissive = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${emissive}`;
  let m = _matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.7,
      emissive: color,
      emissiveIntensity: emissive,
    });
    _matCache.set(key, m);
  }
  return m;
}

export interface ShopDoor {
  left: THREE.Object3D;
  right: THREE.Object3D;
}

function buildShopInterior(
  loc: WorldLocation,
  anisotropy: number,
  frontDist: number,
  halfFacade: number
): { group: THREE.Group; door: ShopDoor; cellGate?: THREE.Group } {
  const g = new THREE.Group();
  const hf = halfFacade;
  const hd = frontDist;
  const wallH = 3.6;
  const wallMat = shopMat(loc.primaryColor);
  const innerMat = shopMat('#f8fafc', 0.32);
  const accentMat = shopMat(loc.accentColor, 0.12);

  const box = (
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };

  // Piso e teto claro (luminária embutida)
  box(0, 0.07, 0, hf * 2, 0.14, hd * 2, shopMat('#e2e8f0', 0.22));
  box(0, wallH + 0.05, 0, hf * 2, 0.1, hd * 2, shopMat('#fffbeb', 0.55));
  // Paredes: fundo, laterais e frente com vão da porta (3m no meio)
  box(0, wallH / 2, -hd, hf * 2, wallH, 0.38, wallMat);
  box(-hf, wallH / 2, 0, 0.38, wallH, hd * 2, wallMat);
  box(hf, wallH / 2, 0, 0.38, wallH, hd * 2, wallMat);
  const segW = hf - 1.5;
  box(-1.5 - segW / 2, wallH / 2, hd, segW, wallH, 0.38, wallMat);
  box(1.5 + segW / 2, wallH / 2, hd, segW, wallH, 0.38, wallMat);
  box(0, 3.3, hd, 3.4, 0.6, 0.38, wallMat); // verga sobre a porta
  // Revestimento interno claro + faixa da cor da loja
  box(0, 1.8, -hd + 0.22, hf * 2 - 0.4, 3.6, 0.06, innerMat);
  box(0, 2.95, -hd + 0.31, hf * 2 - 0.4, 0.35, 0.06, accentMat);
  box(-hf + 0.22, 1.8, 0, 0.06, 3.6, hd * 2 - 0.4, innerMat);
  box(hf - 0.22, 1.8, 0, 0.06, 3.6, hd * 2 - 0.4, innerMat);
  // Vitrines de vidro na frente (dá pra ver dentro)
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd', transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.3,
  });
  const vitW = Math.max(0.8, segW - 1.2);
  box(-1.5 - segW / 2, 1.7, hd + 0.27, vitW, 2.0, 0.06, glassMat);
  box(1.5 + segW / 2, 1.7, hd + 0.27, vitW, 2.0, 0.06, glassMat);

  // Porta automática: duas folhas de vidro que deslizam + sensor em cima
  const frameMat = shopMat('#334155');
  box(-1.58, 1.5, hd, 0.16, 3.0, 0.3, frameMat);
  box(1.58, 1.5, hd, 0.16, 3.0, 0.3, frameMat);
  box(0, 3.08, hd + 0.1, 0.7, 0.22, 0.3, frameMat); // sensor
  box(0, 3.08, hd + 0.27, 0.16, 0.1, 0.04, shopMat('#ef4444', 0.9)); // luz do sensor
  const makePanel = (closedX: number): THREE.Group => {
    const panel = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.46, 2.86, 0.07), glassMat);
    glass.position.y = 1.5;
    panel.add(glass);
    const railT = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.12), frameMat);
    railT.position.y = 2.95;
    const railB = railT.clone();
    railB.position.y = 0.08;
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.9, 0.12), frameMat);
    stile.position.set(closedX < 0 ? 0.7 : -0.7, 1.5, 0);
    panel.add(railT, railB, stile);
    panel.position.set(closedX, 0, hd);
    panel.userData.keep = true; // porta desliza: não juntar
    g.add(panel);
    return panel;
  };
  const door: ShopDoor = { left: makePanel(-0.75), right: makePanel(0.75) };
  let cellGate: THREE.Group | undefined;

  // Placa dentro, no fundo
  const signTex = createSignTexture(loc.name, loc.accentColor, loc.primaryColor, anisotropy);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(hf * 1.5, 7), 1.15),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.25, emissiveMap: signTex })
  );
  sign.position.set(0, 2.35, -hd + 0.38);
  g.add(sign);

  // Balcão + atendente atrás
  const counterHalf = Math.min(3, hf - 1.2);
  const counterZ = -hd + 2.6;
  box(0, 0.55, counterZ, counterHalf * 2, 1.1, 0.9, shopMat('#92400e', 0.08));
  box(0, 1.14, counterZ, counterHalf * 2 + 0.15, 0.09, 1.05, accentMat);
  box(counterHalf - 0.7, 1.4, counterZ, 0.55, 0.42, 0.45, shopMat('#0f172a')); // caixa
  const outfit =
    loc.id === 'hospital' || loc.id === 'farmacia'
      ? 'regata_branca'
      : loc.id === 'bombeiros'
      ? 'jaqueta_preta'
      : loc.id === 'delegacia' || loc.id === 'banco' || loc.id === 'loja_armas'
      ? 'jaqueta_preta'
      : 'camisa_floral';
  const attendant = createCharacterMesh({
    skinTone: '#b87a52',
    hairStyle: 'curto',
    hairColor: '#1b1817',
    outfit: outfit as never,
    pants: 'calca_preta',
    accessory: loc.id === 'banco' ? 'juliete' : loc.id === 'loja_armas' ? 'bone_aba' : 'none',
    tattoo: 'none',
  }, undefined, { articulatedArms: loc.id === 'loja_armas' || loc.id === 'delegacia' });
  attendant.group.position.set(
    loc.id === 'hospital' ? 1.8 : -counterHalf + 1.1, 0.14,
    loc.id === 'hospital' ? -hd + 6.2 : -hd + 1.35);
  // Capitão da Casa das Armas e PM da delegacia com pistola numa mão só
  if (loc.id === 'loja_armas' || loc.id === 'delegacia') {
    poseWeaponGrip(attendant, 'carregar');
    attendant.weaponMesh.visible = true;
  }
  attendant.group.userData.keep = true; // personagem animado: não juntar
  if (loc.category !== 'moradia') g.add(attendant.group);

  // Móveis/produtos conforme o tipo de loja ou serviço
  const shelf = (x: number, z: number, rotY: number) => {
    const s = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 0.55), shopMat('#64748b'));
    frame.position.y = 1.05;
    s.add(frame);
    const colors = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f97316', '#a855f7'];
    for (let i = 0; i < 6; i++) {
      const prod = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.42, 0.34),
        shopMat(colors[i % colors.length], 0.15)
      );
      prod.position.set(-1 + (i % 3) * 1.0, 0.75 + Math.floor(i / 3) * 0.85, 0.42);
      s.add(prod);
    }
    s.position.set(x, 0.14, z);
    s.rotation.y = rotY;
    g.add(s);
  };
  const table = (x: number, z: number, color = '#b45309') => {
    box(x, 0.78, z, 1.5, 0.09, 0.95, shopMat(color, 0.06));
    box(x - 0.6, 0.4, z, 0.12, 0.8, 0.8, shopMat('#475569'));
    box(x + 0.6, 0.4, z, 0.12, 0.8, 0.8, shopMat('#475569'));
    box(x, 0.5, z + 0.85, 0.55, 0.55, 0.5, shopMat('#0ea5e9', 0.1)); // cadeira
  };
  const bed = (x: number, z: number) => {
    box(x, 0.55, z, 1.05, 0.32, 2.5, shopMat('#f8fafc', 0.3));
    box(x, 0.78, z - 0.35, 1.0, 0.16, 1.6, shopMat('#38bdf8', 0.18));
    box(x, 0.82, z - 1.0, 0.7, 0.16, 0.45, shopMat('#ffffff', 0.35));
    box(x, 0.28, z, 0.95, 0.3, 2.3, shopMat('#94a3b8'));
  };
  const sideX = hf - 1.15;
  const midZ = 0.4;
  if (loc.category === 'moradia') {
    // Casa brasileira: cama, sofá, TV, cozinha (balcão vira pia/fogão)
    bed(-sideX, -hd + 2.2);
    box(sideX, 0.55, -hd + 2.0, 1.0, 0.7, 2.6, shopMat('#0ea5e9', 0.15)); // sofá
    box(sideX, 1.05, -hd + 2.0, 0.35, 1.5, 2.6, shopMat('#0284c7', 0.15));
    box(-hf + 0.35, 1.7, 0.6, 0.12, 1.15, 2.0, shopMat('#0f172a', 0.4)); // TV
    box(-hf + 0.43, 1.7, 0.6, 0.05, 0.95, 1.8, shopMat('#38bdf8', 0.55));
    table(0.6, 1.6);
    box(counterHalf - 0.7, 1.32, counterZ, 0.6, 0.25, 0.6, shopMat('#334155')); // fogão
    box(-counterHalf + 0.6, 1.05, counterZ, 0.85, 2.1, 0.8, shopMat('#f8fafc', 0.25)); // geladeira
    shelf(sideX, 1.8, -Math.PI / 2);
  }
  switch (loc.id) {
    case 'hospital': {
      bed(-sideX, midZ); bed(sideX, midZ); bed(-sideX, -hd + 4.6);
      box(0, 2.0, -hd + 0.4, 0.35, 1.1, 0.12, shopMat('#dc2626', 0.5));
      box(0, 2.0, -hd + 0.4, 1.1, 0.35, 0.12, shopMat('#dc2626', 0.5));
      // MÉDICO DE VERDADE (v2.7): jaleco branco comprido, estetoscópio
      // e placa com nome no balcão; enfermeira ao lado das macas.
      const coat = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.85, 0.4), shopMat('#ffffff', 0.35));
      coat.position.set(1.8, 0.72, -hd + 6.2);
      coat.userData.keep = true;
      g.add(coat);
      const steth = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.025, 6, 18), shopMat('#1f2937'));
      steth.position.set(1.8, 1.32, -hd + 6.43);
      steth.userData.keep = true;
      g.add(steth);
      const docSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.55),
        new THREE.MeshStandardMaterial({
          map: createSignTexture('Dra. Camila — Médica do SAMU', '#ffffff', '#b91c1c', 4),
          roughness: 0.5,
        }));
      docSign.position.set(1.8, 2.2, -hd + 6.2);
      g.add(docSign);
      const nurse = createCharacterMesh({
        skinTone: '#d9a077', hairStyle: 'curto', hairColor: '#3b2314',
        outfit: 'regata_branca' as never, pants: 'calca_preta',
        accessory: 'none', tattoo: 'none',
      });
      nurse.group.position.set(sideX - 1.2, 0.14, midZ + 1.6);
      nurse.group.rotation.y = Math.PI;
      nurse.group.userData.keep = true;
      g.add(nurse.group);
      const nurseSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 0.5),
        new THREE.MeshStandardMaterial({
          map: createSignTexture('Enfermeira Paula', '#e0f2fe', '#0369a1', 4),
          roughness: 0.5,
        }));
      nurseSign.position.set(sideX - 1.2, 2.15, midZ + 1.6);
      nurseSign.rotation.y = Math.PI;
      g.add(nurseSign);
      break;
    }
    case 'bombeiros':
      for (let i = 0; i < 3; i++) box(-sideX, 1.15, -1.6 + i * 1.7, 0.8, 2.3, 1.3, shopMat('#dc2626', 0.12));
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.85, 10), shopMat('#f97316', 0.2));
        cone.position.set(sideX, 0.56, -1.4 + i * 1.6);
        g.add(cone);
      }
      break;
    case 'escola': {
      // Escola SEJA (v3.0): quadro verde com a tarefa, fileiras de
      // carteiras com cadeira, mesa da professora, bandeira e relógio.
      const quadroTex = createSignTexture('SEJA · AULA DE HOJE: LEITURA E CONTA', '#14532d', '#f8fafc', anisotropy);
      const quadro = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(hf * 1.5, 7), 1.6),
        new THREE.MeshStandardMaterial({ map: quadroTex, emissive: '#ffffff', emissiveIntensity: 0.22, emissiveMap: quadroTex }));
      quadro.position.set(0, 1.95, -hd + 0.48);
      g.add(quadro);
      box(0, 1.95, -hd + 0.4, Math.min(hf * 1.5, 7) + 0.25, 1.8, 0.09, shopMat('#6b4a2b', 0.1)); // moldura
      // (o balcão genérico vira a mesa da Professora Marta, na frente do quadro)
      // Carteiras em 3 fileiras x 3 (tampo + cadeira), corredor no meio
      for (const cx of [-4.2, -1.5, 1.5, 4.2]) {
        for (const cz of [-0.6, 1.3, 3.2]) {
          if (Math.abs(cx) > hf - 1.4) continue;
          box(cx, 0.74, cz, 0.95, 0.07, 0.62, shopMat('#c9a86a', 0.12)); // tampo
          box(cx - 0.4, 0.37, cz, 0.07, 0.74, 0.55, shopMat('#475569'));
          box(cx + 0.4, 0.37, cz, 0.07, 0.74, 0.55, shopMat('#475569'));
          box(cx, 0.46, cz + 0.62, 0.55, 0.06, 0.5, shopMat('#2c5d8a', 0.12)); // assento
          box(cx, 0.82, cz + 0.86, 0.55, 0.62, 0.06, shopMat('#2c5d8a', 0.12)); // encosto
          box(cx + 0.18, 0.8, cz, 0.34, 0.045, 0.44, shopMat('#f8fafc', 0.3)); // caderno
        }
      }
      // Bandeira no canto + relógio de parede + cartaz do SEJA
      box(-hf + 0.8, 1.6, -hd + 0.9, 0.06, 3.2, 0.06, shopMat('#94a3b8'));
      box(-hf + 1.45, 2.75, -hd + 0.9, 1.25, 0.85, 0.04, shopMat('#16a34a', 0.25));
      box(-hf + 1.45, 2.75, -hd + 0.93, 0.62, 0.42, 0.04, shopMat('#facc15', 0.3));
      const relogio = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 18), shopMat('#f8fafc', 0.35));
      relogio.rotation.x = Math.PI / 2;
      relogio.position.set(hf - 1.1, 2.7, -hd + 0.45);
      g.add(relogio);
      const cartazTex = createSignTexture('SEJA — NUNCA É TARDE PRA ESTUDAR', '#b45309', '#ffffff', anisotropy);
      const cartaz = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.7),
        new THREE.MeshStandardMaterial({ map: cartazTex, emissive: '#ffffff', emissiveIntensity: 0.25, emissiveMap: cartazTex }));
      cartaz.position.set(hf - 0.42, 2.0, 0.6);
      cartaz.rotation.y = -Math.PI / 2;
      g.add(cartaz);
      break;
    }
    case 'feira': {
      // Feira Livre do Sol (v3.0): barracas listradas, caixas de fruta,
      // banca do pastel e placa — dentro do galpão da feira.
      const feiraTex = createSignTexture('FEIRA LIVRE DO SOL', '#b45309', '#ffffff', anisotropy);
      const feiraSign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.9),
        new THREE.MeshStandardMaterial({ map: feiraTex, emissive: '#ffffff', emissiveIntensity: 0.3, emissiveMap: feiraTex }));
      feiraSign.position.set(0, 2.75, -hd + 0.48);
      g.add(feiraSign);
      const cores = ['#b91c1c', '#16a34a', '#d97706', '#1d4ed8'];
      const frutas = ['#f97316', '#84cc16', '#eab308', '#dc2626'];
      for (let i = 0; i < 4; i++) {
        const bx2 = -4.5 + i * 3;
        if (Math.abs(bx2) > hf - 1.3) continue;
        box(bx2, 0.55, -hd + 2.2, 2.5, 1.1, 1.1, shopMat('#8a6a42', 0.1)); // banca
        for (let f = 0; f < 5; f++) {
          const fruta = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), shopMat(frutas[(i + f) % 4], 0.2));
          fruta.position.set(bx2 - 0.85 + f * 0.43, 1.24, -hd + 2.05 + (f % 2) * 0.3);
          g.add(fruta);
        }
        // Toldo listrado (duas cores alternadas, topo separado = sem piscar)
        for (let t = 0; t < 5; t++) {
          box(bx2 - 1.15 + t * 0.58, 2.32, -hd + 2.2, 0.56, 0.07, 1.7,
            shopMat(t % 2 ? '#f8fafc' : cores[i], 0.2));
        }
        box(bx2 - 1.2, 1.15, -hd + 1.55, 0.07, 2.3, 0.07, shopMat('#6b4a2b'));
        box(bx2 + 1.2, 1.15, -hd + 1.55, 0.07, 2.3, 0.07, shopMat('#6b4a2b'));
      }
      // Caixas de fruta empilhadas no corredor
      for (let i = 0; i < 6; i++) {
        box(-3.6 + (i % 3) * 1.15, 0.3 + Math.floor(i / 3) * 0.58, 2.4, 1.0, 0.55, 0.8,
          shopMat(i % 2 ? '#a8763e' : '#8a6a42', 0.1));
      }
      table(3.4, 2.4, '#b45309'); // banca do pastel / caldo de cana
      break;
    }
    case 'rodoviaria': {
      // Rodoviária (v3.0): guichê, bancos de espera, placa de
      // plataformas e painel de horários.
      const rodTex = createSignTexture('RODOVIÁRIA · PLATAFORMAS 1-4', '#1d4ed8', '#ffffff', anisotropy);
      const rodSign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.95),
        new THREE.MeshStandardMaterial({ map: rodTex, emissive: '#ffffff', emissiveIntensity: 0.3, emissiveMap: rodTex }));
      rodSign.position.set(0, 2.85, -hd + 0.48);
      g.add(rodSign);
      const horTex = createSignTexture('SERTÃO 07:30 · PRAIA 08:15 · CAPITAL 09:00', '#111827', '#facc15', anisotropy);
      const horarios = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.62),
        new THREE.MeshStandardMaterial({ map: horTex, emissive: '#ffffff', emissiveIntensity: 0.35, emissiveMap: horTex }));
      horarios.position.set(0, 1.95, -hd + 0.48);
      g.add(horarios);
      for (const bx2 of [-3.8, 0, 3.8]) {
        if (Math.abs(bx2) > hf - 1.6) continue;
        box(bx2, 0.5, 0.8, 3.0, 0.12, 0.62, shopMat('#2c5d8a', 0.12)); // banco de espera
        box(bx2, 0.95, 1.12, 3.0, 0.7, 0.09, shopMat('#2c5d8a', 0.12));
        box(bx2 - 1.3, 0.25, 0.8, 0.12, 0.5, 0.55, shopMat('#475569'));
        box(bx2 + 1.3, 0.25, 0.8, 0.12, 0.5, 0.55, shopMat('#475569'));
      }
      box(sideX, 1.0, -hd + 2.4, 1.6, 2.0, 1.2, shopMat('#d97706', 0.12)); // guichê de passagem
      box(sideX, 1.55, -hd + 1.78, 1.2, 0.7, 0.06, shopMat('#bae6fd', 0.45)); // vidro do guichê
      break;
    }
    case 'oficina':
      box(-sideX, 0.9, midZ, 0.9, 1.5, 3.2, shopMat('#dc2626', 0.1));
      for (let i = 0; i < 3; i++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.18, 8, 16), shopMat('#18181b'));
        tire.rotation.x = Math.PI / 2;
        tire.position.set(sideX, 0.32 + i * 0.36, 1.2);
        g.add(tire);
      }
      table(sideX, -1.8, '#475569');
      break;
    case 'banco':
      box(-sideX, 1.0, midZ, 0.85, 2.0, 0.8, shopMat('#1d4ed8', 0.15));
      box(sideX, 1.0, midZ, 0.85, 2.0, 0.8, shopMat('#1d4ed8', 0.15));
      table(-2.6, 2.2); table(2.6, 2.2);
      break;
    case 'loja_armas': {
      // Casa das Armas: painel com os modelos NOVOS na parede do fundo,
      // cada um com plaquinha de preço (design pesquisado 17/12)
      const woodMat = shopMat('#6b4a2b', 0.1);
      const oliveMat = shopMat('#4b5320', 0.12);
      box(0, 1.9, -hd + 0.42, Math.min(hf * 1.7, 8.4), 2.7, 0.14, shopMat('#3a3f2e', 0.08));
      const priceTag = (x: number, y: number, z: number, text: string) => {
        const tex = createSignTexture(text, '#14532d', '#facc15', anisotropy);
        const tag = new THREE.Mesh(
          new THREE.PlaneGeometry(1.35, 0.3),
          new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveIntensity: 0.35, emissiveMap: tex })
        );
        tag.position.set(x, y, z);
        g.add(tag);
      };
      const wallGun = (kind: string, x: number, y: number, label: string) => {
        const disp = createWeaponDisplay(kind, 1.4);
        disp.position.set(x, y, -hd + 0.62);
        g.add(disp);
        priceTag(x, y - 0.38, -hd + 0.56, label);
      };
      wallGun('sniper', -2.35, 2.85, 'PRECISAO R$ 4.500');
      wallGun('rifle', 0.15, 2.85, 'RIFLE R$ 3.200');
      wallGun('espingarda', 2.55, 2.85, 'ESPINGARDA R$ 1.800');
      wallGun('smg', -2.35, 2.08, 'SUBMETRALHADORA R$ 2.600');
      wallGun('revolver', 0.15, 2.08, 'REVOLVER R$ 900');
      wallGun('faca', 2.55, 2.08, 'FACA R$ 250');
      // Vitrine do balcão: pistola, revólver e faca deitados no vidro
      const counterKinds: [string, string][] = [
        ['pistola', 'PISTOLA'], ['revolver', 'REVOLVER R$ 900'], ['faca', 'FACA R$ 250'],
      ];
      counterKinds.forEach(([kind, label], i) => {
        const px = -1.7 + i * 1.7;
        const disp = createWeaponDisplay(kind, 1.25);
        disp.position.set(px, 1.42, counterZ + 0.22);
        g.add(disp);
        priceTag(px, 1.16, counterZ + 0.62, label);
      });
      // Prateleiras laterais: caixas de munição verde-oliva + coletes no cabide
      for (const sx of [-sideX, sideX]) {
        for (let lvl = 0; lvl < 3; lvl++) {
          box(sx, 0.65 + lvl * 0.72, midZ, 0.75, 0.08, 3.4, woodMat);
          for (let i = 0; i < 4; i++) {
            box(sx, 0.86 + lvl * 0.72, midZ - 1.25 + i * 0.85, 0.55, 0.34, 0.62,
              i % 2 ? oliveMat : shopMat('#7a6a3f', 0.1));
          }
        }
      }
      for (let i = 0; i < 3; i++) {
        const vx = -2.6 + i * 2.6;
        box(vx, 1.02, -hd + 1.55, 0.85, 0.85, 0.34, oliveMat); // colete exposto
        box(vx, 1.52, -hd + 1.55, 0.5, 0.16, 0.36, shopMat('#333a1e', 0.1));
      }
      // Alvo de papel na parede lateral
      box(-hf + 0.3, 2.0, 2.6, 0.06, 1.1, 1.1, shopMat('#e8e0c8', 0.4));
      box(-hf + 0.34, 2.0, 2.6, 0.05, 0.62, 0.62, shopMat('#8a3324', 0.3));
      box(-hf + 0.38, 2.0, 2.6, 0.05, 0.24, 0.24, shopMat('#e8e0c8', 0.4));
      break;
    }
    case 'delegacia': {
      // Cela de verdade (v2.6): grade nos dois lados, portão que abre,
      // cama de concreto, privada, pia e placa. Local: x 3,1..7,65,
      // z 0,8..7,8 (perto da porta, sem bloquear a entrada).
      const barMat = shopMat('#263241');
      const cellMat = shopMat('#cbd5e1', 0.12);
      box(5.38, 0.16, 4.3, 4.55, 0.05, 7.0, shopMat('#94a3b8', 0.08)); // piso da cela
      // Grade lateral x=3,1
      for (let z = 0.95; z <= 7.7; z += 0.42) box(3.1, 1.55, z, 0.07, 2.85, 0.07, barMat);
      box(3.1, 2.98, 4.3, 0.1, 0.12, 7.0, barMat);
      box(3.1, 0.22, 4.3, 0.1, 0.12, 7.0, barMat);
      box(3.1, 1.55, 4.3, 0.08, 0.09, 7.0, barMat);
      // Grade do fundo da cela z=0,8 (trecho fixo depois do portão)
      for (let x = 4.75; x <= 7.6; x += 0.42) box(x, 1.55, 0.8, 0.07, 2.85, 0.07, barMat);
      box(6.15, 2.98, 0.8, 3.0, 0.12, 0.1, barMat);
      box(6.15, 0.22, 0.8, 3.0, 0.12, 0.1, barMat);
      box(6.15, 1.55, 0.8, 3.0, 0.09, 0.08, barMat);
      // Portão articulado (abre na soltura/fiança)
      cellGate = new THREE.Group();
      cellGate.position.set(3.1, 0, 0.8);
      cellGate.name = 'cela-portao';
      cellGate.userData.keep = true;
      for (let x = 0.18; x <= 1.45; x += 0.32) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.85, 0.07), barMat);
        bar.position.set(x, 1.55, 0);
        cellGate.add(bar);
      }
      for (const y of [0.22, 1.55, 2.98]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.11, 0.09), barMat);
        rail.position.set(0.78, y, 0);
        cellGate.add(rail);
      }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.16), shopMat('#facc15', 0.35));
      lock.position.set(1.42, 1.35, 0.08);
      cellGate.add(lock);
      g.add(cellGate);
      // Cama de concreto + colchão fino + travesseiro
      box(6.85, 0.42, 5.9, 1.25, 0.55, 2.7, cellMat);
      box(6.85, 0.76, 5.9, 1.12, 0.16, 2.55, shopMat('#64748b', 0.08));
      box(6.85, 0.9, 4.95, 0.72, 0.14, 0.5, shopMat('#e2e8f0', 0.25));
      // Privada + caixa + pia
      box(6.95, 0.32, 1.65, 0.72, 0.5, 0.9, shopMat('#f8fafc', 0.3));
      box(6.95, 0.82, 1.28, 0.78, 0.62, 0.28, shopMat('#e2e8f0', 0.25));
      box(6.95, 0.62, 1.78, 0.58, 0.12, 0.62, shopMat('#bae6fd', 0.35));
      box(5.15, 0.82, 1.25, 0.95, 0.18, 0.62, shopMat('#f8fafc', 0.3));
      box(5.15, 0.4, 1.25, 0.18, 0.8, 0.18, shopMat('#94a3b8'));
      // Banco e placa da cela
      box(4.0, 0.48, 6.9, 1.5, 0.16, 0.55, shopMat('#78716c'));
      const cellTex = createSignTexture('CELA 01', '#1e3a5f', '#facc15', anisotropy);
      const cellSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 0.42),
        new THREE.MeshStandardMaterial({ map: cellTex, emissive: '#ffffff', emissiveIntensity: 0.35, emissiveMap: cellTex })
      );
      cellSign.position.set(3.02, 2.62, 4.3);
      cellSign.rotation.y = -Math.PI / 2;
      g.add(cellSign);
      table(-2.6, 1.6); table(-2.6, 3.4);
      table(-5.8, 2.2);
      break;
    }
    case 'barbearia':
    case 'tatuagens':
      box(-sideX, 0.65, midZ, 1.05, 1.0, 1.05, shopMat(loc.id === 'tatuagens' ? '#be123c' : '#0284c7', 0.12));
      box(-hf + 0.32, 1.85, midZ, 0.08, 2.2, 2.6, shopMat('#bae6fd', 0.45));
      shelf(sideX, midZ, -Math.PI / 2);
      break;
    case 'roupas':
    case 'acessorios':
      shelf(-sideX, midZ, Math.PI / 2); shelf(sideX, midZ, -Math.PI / 2);
      table(0, 1.8);
      break;
    case 'correios':
    case 'sine':
      shelf(-sideX, midZ, Math.PI / 2);
      table(2.4, 0.8); table(2.4, 2.8);
      box(sideX, 0.45, -1.9, 1.1, 0.9, 1.1, shopMat('#d97706', 0.1));
      box(sideX, 1.3, -1.9, 0.85, 0.8, 0.85, shopMat('#f59e0b', 0.1));
      break;
    case 'valegas':
    case 'loja_agua':
      for (let i = 0; i < 6; i++) {
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.34, 0.92, 12),
          shopMat(loc.id === 'valegas' ? '#0284c7' : '#38bdf8', 0.15)
        );
        tank.position.set(-sideX + (i % 2) * 0.85, 0.6, -1.2 + Math.floor(i / 2) * 1.15);
        g.add(tank);
      }
      shelf(sideX, midZ, -Math.PI / 2);
      break;
    case 'shopping': {
      // Terreo do shopping: vitrines nomeadas + praca de alimentacao
      const lojas: [string, string][] = [['MODA BRASIL','#b91c1c'],['ELETRO VILA','#1d4ed8'],['CINEMA LUZ','#7c3aed'],['LANCHES DO ZE','#b45309']];
      lojas.forEach(([nome, cor], i) => {
        const lx = -hf + 2.6 + i * ((hf * 2 - 5.2) / 3);
        const tex = createSignTexture(nome, cor, '#ffffff', anisotropy);
        const placa = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85),
          new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveIntensity: 0.3, emissiveMap: tex }));
        placa.position.set(lx, 2.7, -hd + 0.45); g.add(placa);
        box(lx, 1.0, -hd + 0.9, 3.2, 2.0, 0.7, shopMat(cor, 0.15));
      });
      for (let i = 0; i < 4; i++) {
        const tx = -4.5 + i * 3;
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 14), shopMat('#f8fafc', 0.25));
        mesa.position.set(tx, 0.85, 1.6); g.add(mesa);
        box(tx, 0.42, 1.6, 0.12, 0.84, 0.12, shopMat('#475569'));
        box(tx - 1.05, 0.45, 1.6, 0.45, 0.9, 0.45, shopMat('#0f766e', 0.1));
        box(tx + 1.05, 0.45, 1.6, 0.45, 0.9, 0.45, shopMat('#b45309', 0.1));
      }
      break;
    }
    case 'prefeitura':
    case 'prefeitura_praia': {
      // Saguo: cadeiras de espera, bandeiras, quadro oficial, mesa do gabinete
      for (let i = 0; i < 5; i++) box(-sideX + 0.4, 0.5, -2 + i * 1.15, 0.55, 1.0, 0.55, shopMat('#166534', 0.1));
      for (let i = 0; i < 5; i++) box(sideX - 0.4, 0.5, -2 + i * 1.15, 0.55, 1.0, 0.55, shopMat('#b45309', 0.1));
      box(0, 2.1, -hd + 0.45, 1.7, 2.1, 0.1, shopMat('#6b4a2b', 0.1));
      box(0, 2.15, -hd + 0.52, 1.35, 1.75, 0.06, shopMat('#d9c9a3', 0.35));
      box(-2.6, 1.7, -hd + 0.6, 0.08, 3.2, 0.08, shopMat('#94a3b8'));
      box(-2.05, 2.9, -hd + 0.62, 1.05, 0.68, 0.04, shopMat('#16a34a', 0.25));
      box(2.6, 1.7, -hd + 0.6, 0.08, 3.2, 0.08, shopMat('#94a3b8'));
      box(2.05, 2.9, -hd + 0.62, 1.05, 0.68, 0.04, shopMat('#1d4ed8', 0.25));
      table(0, -hd + 3.4, '#6b4a2b');
      break;
    }
    case 'vendinha_morro': {
      // Vendinha do Morro: mercadinho + vitrine de munição/colete e
      // pistola/revólver expostos com preço (segundo ponto de armas)
      shelf(-sideX, midZ, Math.PI / 2);
      shelf(sideX, midZ, -Math.PI / 2);
      const tex = createSignTexture('MUNICAO + COLETE AQUI', '#14532d', '#f8fafc', anisotropy);
      const placa = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.55),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveIntensity: 0.35, emissiveMap: tex })
      );
      placa.position.set(1.6, 2.12, -hd + 0.5);
      g.add(placa);
      const dispP = createWeaponDisplay('pistola', 1.3);
      dispP.position.set(0.9, 1.68, -hd + 0.62);
      g.add(dispP);
      const dispR = createWeaponDisplay('revolver', 1.3);
      dispR.position.set(2.5, 1.68, -hd + 0.62);
      g.add(dispR);
      for (let i = 0; i < 3; i++) {
        box(0.7 + i * 0.95, 1.32, counterZ + 0.15, 0.62, 0.3, 0.42,
          shopMat(i % 2 ? '#4b5320' : '#7a6a3f', 0.12)); // caixa de munição
      }
      box(-1.9, 1.55, -hd + 0.7, 0.8, 0.95, 0.3, shopMat('#4b5320', 0.12)); // colete
      break;
    }
    default:
      if (loc.category === 'moradia') break;
      // mercadinho, farmácia, shopping, posto (loja de conveniência)
      shelf(-sideX, midZ, Math.PI / 2);
      shelf(sideX, midZ, -Math.PI / 2);
      if (hf > 6.5) { shelf(-sideX, -hd + 4.4, Math.PI / 2); shelf(sideX, -hd + 4.4, -Math.PI / 2); }
      table(0, 2.0);
      break;
  }
  return { group: g, door, cellGate };
}



/**
 * OTIMIZAÇÃO: junta meshes estáticos de um grupo num desenho só por material
 * (prédio de 60 caixinhas vira ~8 desenhos). Pula quem tem userData.keep
 * (porta que desliza, atendente animado, roda, giroflex...).
 */
export function mergeStaticGroup(root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const toRemove: THREE.Object3D[] = [];
  const walk = (obj: THREE.Object3D, kept: boolean) => {
    const keep = kept || Boolean(obj.userData.keep);
    if (!keep && (obj as THREE.Mesh).isMesh && !(obj as THREE.InstancedMesh).isInstancedMesh) {
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (Array.isArray(mesh.material)) return;
      const key = [
        mat.type,
        mat.color?.getHexString() ?? '',
        mat.emissive?.getHexString() ?? '',
        mat.emissiveIntensity ?? 0,
        mat.roughness ?? 0,
        mat.metalness ?? 0,
        mat.opacity,
        mat.transparent ? 1 : 0,
        mat.side,
        mat.map?.uuid ?? '',
        mat.emissiveMap?.uuid ?? '',
        mat.bumpMap?.uuid ?? '',
        mat.vertexColors ? 1 : 0,
      ].join('|');
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { mat, geos: [], cast: false, receive: false };
        buckets.set(key, bucket);
      }
      const geo = mesh.geometry.clone();
      const m = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
      geo.applyMatrix4(m);
      // mergeGeometries exige mesmos atributos: garante uv/normal
      if (!geo.attributes.uv) {
        const count = geo.attributes.position.count;
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      for (const name of Object.keys(geo.attributes)) {
        if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
      }
      bucket.geos.push(geo);
      bucket.cast = bucket.cast || mesh.castShadow;
      bucket.receive = bucket.receive || mesh.receiveShadow;
      toRemove.push(mesh);
      return;
    }
    for (const child of [...obj.children]) walk(child, keep);
  };
  for (const child of [...root.children]) walk(child, false);
  for (const obj of toRemove) obj.parent?.remove(obj);
  for (const bucket of buckets.values()) {
    if (!bucket.geos.length) continue;
    const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, bucket.mat);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    root.add(mesh);
  }
}


/**
 * OTIMIZAÇÃO (17/12): funde tudo que é cor chapada (sem textura) num
 * desenho só com cor por vértice. Prédio/favela/veículo tinham dezenas
 * de meshes, um por cor; aqui vira 1. Textura, transparência, emissivo
 * forte e userData.keep ficam fora (porta, roda, farol, vidro, placa).
 */
const vertexColorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
export function mergeVertexColorGroup(root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const geos: THREE.BufferGeometry[] = [];
  const toRemove: THREE.Object3D[] = [];
  let cast = false;
  let receive = false;
  const walk = (obj: THREE.Object3D, kept: boolean) => {
    const keep = kept || Boolean(obj.userData.keep);
    const mesh = obj as THREE.Mesh;
    if (!keep && mesh.isMesh && !(obj as THREE.InstancedMesh).isInstancedMesh
      && !Array.isArray(mesh.material)) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const plain = mat.isMeshStandardMaterial && !mat.map && !mat.emissiveMap
        && !mat.bumpMap && !mat.transparent && (mat.emissiveIntensity ?? 0) <= 0.25
        && mat.opacity >= 1;
      if (plain) {
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld));
        const count = geo.attributes.position.count;
        if (!geo.attributes.uv) {
          geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        }
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const existing = geo.attributes.color as THREE.BufferAttribute | undefined;
        const colors = new Float32Array(count * 3);
        const c = mat.color ?? new THREE.Color('#ffffff');
        const e = mat.emissive ?? new THREE.Color('#000000');
        const ei = mat.emissiveIntensity ?? 0;
        for (let i = 0; i < count; i++) {
          const vx = existing ? existing.getX(i) : 1;
          const vy = existing ? existing.getY(i) : 1;
          const vz = existing ? existing.getZ(i) : 1;
          colors[i * 3] = c.r * vx + e.r * ei;
          colors[i * 3 + 1] = c.g * vy + e.g * ei;
          colors[i * 3 + 2] = c.b * vz + e.b * ei;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        for (const name of Object.keys(geo.attributes)) {
          if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
        }
        geos.push(geo);
        cast = cast || mesh.castShadow;
        receive = receive || mesh.receiveShadow;
        toRemove.push(mesh);
        return;
      }
    }
    for (const child of [...obj.children]) walk(child, keep);
  };
  for (const child of [...root.children]) walk(child, false);
  if (geos.length < 2) return;
  const merged = mergeGeometries(geos, false);
  if (!merged) return;
  for (const obj of toRemove) obj.parent?.remove(obj);
  const mesh = new THREE.Mesh(merged, vertexColorMat);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  root.add(mesh);
}

/**
 * Fachada viva estilo rua de cidade quente (arte original): janelas em
 * grade com vidro azul-acinzentado de dia e luz quente acesa à noite,
 * aparelhos de ar-condicionado e toldos. Materiais compartilhados =
 * mergeStaticGroup funde tudo, custo de desenho ~zero, e o LOD de
 * prédio (meio low poly / longe 2D) continua valendo por cima.
 */
const facadeWindowMat = new THREE.MeshStandardMaterial({
  color: '#5d707c', roughness: 0.18, metalness: 0.55,
  emissive: '#ffb45e', emissiveIntensity: 0,
});
const facadeFrameMat = new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.8 });
const facadeAcMat = new THREE.MeshStandardMaterial({ color: '#b9bcb4', roughness: 0.6, metalness: 0.35 });
const facadeAwningMats = ['#9a4a38', '#3f6b5a', '#8a6d3b', '#54677d'].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })
);
/** night 0..1: janelas acendem quente à noite. */
export function setFacadeNight(night: number): void {
  facadeWindowMat.emissiveIntensity = night * 0.85;
  facadeWindowMat.color.set(night > 0.45 ? '#8a6a44' : '#5d707c');
}

export function createBuildingGroup(
  loc: WorldLocation,
  anisotropy: number
): { group: THREE.Group; door?: ShopDoor; cellGate?: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(loc.x, 0, loc.z);

  if (loc.id === 'aeroporto') {
    // Tarmac & Helipad
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(loc.width, 0.12, loc.depth),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
    );
    pad.position.y = 0.06;
    pad.receiveShadow = true;
    group.add(pad);

    // Helipad Circle H
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.9, 28),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-2, 0.14, 14);
    group.add(ring);

    const hBar1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.04, 3.6),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    hBar1.position.set(-3.1, 0.14, 14);
    const hBar2 = hBar1.clone();
    hBar2.position.set(-0.9, 0.14, 14);
    const hMid = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.04, 0.7),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    hMid.position.set(-2, 0.14, 14);
    group.add(hBar1, hBar2, hMid);

    // Control Tower
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(5, 11, 5),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 })
    );
    tower.position.set(8, 5.5, -18);
    tower.castShadow = true;
    group.add(tower);

    const towerCab = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 2.8, 2.6, 8),
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        roughness: 0.15,
        metalness: 0.4,
      })
    );
    towerCab.position.set(8, 12.2, -18);
    group.add(towerCab);

    mergeStaticGroup(group);
    return { group };
  }

  const enterable = true; // casa também entra (porta só pro dono)

  // 1. Plinth / Sidewalk Base
  const base = new THREE.Mesh(
    scaleBoxUv(new THREE.BoxGeometry(loc.width + 1.2, enterable ? 0.14 : 0.35, loc.depth + 1.2),
      (loc.width + 1.2) / 5.8, (loc.depth + 1.2) / 5.8),
    new THREE.MeshStandardMaterial({ map: createConcreteTexture(anisotropy), roughness: 0.9 })
  );
  base.position.y = enterable ? 0.02 : 0.175; // topo 0,09 < piso interno 0,14 (sem z-fight)
  base.receiveShadow = true;
  group.add(base);

  // 2. Main Architectural Mass
  const bodyMat = new THREE.MeshStandardMaterial({
    map: createFacadeTexture(loc.primaryColor, anisotropy, Math.round(loc.x + loc.z)),
    roughness: 0.82,
    metalness: 0.02,
  });
  const bodyH = enterable ? Math.max(0.8, loc.height - 3.25) : loc.height;
  const body = new THREE.Mesh(
    scaleBoxUv(new THREE.BoxGeometry(loc.width, bodyH, loc.depth),
      Math.max(loc.width, loc.depth) / 7, bodyH / 7),
    bodyMat
  );
  body.position.y = enterable ? 3.6 + bodyH / 2 : loc.height / 2 + 0.35;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Accent Roof Cornice / Trim
  const roof = new THREE.Mesh(
    scaleBoxUv(new THREE.BoxGeometry(loc.width + 0.6, 0.8, loc.depth + 0.6),
      (loc.width + 0.6) / 4.5, (loc.depth + 0.6) / 4.5),
    new THREE.MeshStandardMaterial({
      map: createRoofTexture(loc.category === 'moradia' ? 'telha' : 'zinco', anisotropy),
      color: loc.category === 'moradia' ? '#ffffff' : loc.accentColor,
      roughness: 0.72,
      metalness: 0.12,
    })
  );
  roof.position.y = loc.height + 0.6;
  roof.castShadow = true;
  group.add(roof);

  // 4. Janelas em grade nas 4 fachadas + ar-condicionado + toldo:
  // detalhe de rua quente sem custo (tudo fundido no merge, LOD cobre).
  {
    const seedBase = Math.abs(Math.round(loc.x * 7 + loc.z * 13));
    const rows = Math.max(1, Math.min(4, Math.floor((loc.height - 3.4) / 2.9)));
    const addWindow = (x: number, y: number, z: number, rotY: number, withAc: boolean) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.14, 1.44, 0.1), facadeFrameMat);
      frame.position.set(x, y, z);
      frame.rotation.y = rotY;
      group.add(frame);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.24, 0.22), facadeWindowMat);
      glass.position.set(x, y, z);
      glass.rotation.y = rotY;
      group.add(glass);
      if (withAc) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.34), facadeAcMat);
        const out = 0.24;
        ac.position.set(
          x + Math.sin(rotY) * out, y - 1.02, z + Math.cos(rotY) * out
        );
        ac.rotation.y = rotY;
        group.add(ac);
      }
    };
    for (let r = 0; r < rows; r++) {
      const wy = 4.9 + r * 2.9;
      if (wy > loc.height - 0.4) break;
      const colsX = Math.max(2, Math.min(6, Math.floor(loc.width / 2.6)));
      const colsZ = Math.max(2, Math.min(6, Math.floor(loc.depth / 2.6)));
      for (let c = 0; c < colsX; c++) {
        const wx = colsX === 1 ? 0 : -loc.width / 2 + (c + 0.5) * (loc.width / colsX);
        const ac = (seedBase + r * 3 + c) % 3 === 0;
        addWindow(wx, wy, loc.depth / 2 + 0.03, 0, ac);
        addWindow(wx, wy, -loc.depth / 2 - 0.03, Math.PI, (seedBase + c) % 4 === 0);
      }
      for (let c = 0; c < colsZ; c++) {
        const wz = colsZ === 1 ? 0 : -loc.depth / 2 + (c + 0.5) * (loc.depth / colsZ);
        addWindow(loc.width / 2 + 0.03, wy, wz, Math.PI / 2, (seedBase + r + c) % 4 === 1);
        addWindow(-loc.width / 2 - 0.03, wy, wz, -Math.PI / 2, false);
      }
    }
  }

  // 5. Entrance Doorway & Awning snapped to the closest cardinal facade facing interact point
  const dx = loc.interactX - loc.x;
  const dz = loc.interactZ - loc.z;
  let faceAngle = 0;
  let frontDist = loc.depth / 2;
  if (Math.abs(dx) > Math.abs(dz)) {
    faceAngle = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
    frontDist = loc.width / 2;
  } else {
    faceAngle = dz >= 0 ? 0 : Math.PI;
    frontDist = loc.depth / 2;
  }

  const doorPivot = new THREE.Group();
  doorPivot.rotation.y = faceAngle;

  let shopDoor: ShopDoor | undefined;
  let cellGate: THREE.Group | undefined;
  if (enterable) {
    const halfFacade = Math.abs(dx) > Math.abs(dz) ? loc.depth / 2 : loc.width / 2;
    const built = buildShopInterior(loc, anisotropy, frontDist, halfFacade);
    doorPivot.add(built.group);
    shopDoor = built.door;
    cellGate = built.cellGate;
  }
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.8, 0.32),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.5 })
  );
  doorFrame.position.set(0, 1.75, frontDist + 0.14);
  if (!enterable) doorPivot.add(doorFrame);

  // Toldo de lona inclinado e desbotado sobre a porta (clima de rua quente)
  const awningMat = facadeAwningMats[Math.abs(Math.round(loc.x + loc.z)) % facadeAwningMats.length];
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.9), awningMat);
  canopy.position.set(0, 3.42, frontDist + 0.95);
  canopy.rotation.x = 0.42;
  canopy.castShadow = true;
  doorPivot.add(canopy);
  const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.34, 0.08), facadeFrameMat);
  canopyStripe.position.set(0, 3.06, frontDist + 1.82);
  doorPivot.add(canopyStripe);

  // 6. Storefront Signage Banner (proud of facade above doorway)
  const signTex = createSignTexture(loc.shortName, loc.accentColor, loc.primaryColor, anisotropy);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(loc.width * 0.82, 8.6), 1.85),
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.35,
      emissive: new THREE.Color('#111827'),
      emissiveIntensity: 0.3,
    })
  );
  sign.position.set(0, Math.min(loc.height - 0.35, 4.95), frontDist + 0.22);
  doorPivot.add(sign);

  if (loc.category === 'moradia') {
    const halfFacade2 = Math.abs(dx) > Math.abs(dz) ? loc.depth / 2 : loc.width / 2;
    const muroMat = new THREE.MeshStandardMaterial({
      map: createGraffitiTexture(Math.round(loc.x * 3 + loc.z), anisotropy), roughness: 0.92,
    });
    const frontZ = frontDist + 3.2;
    const half2 = halfFacade2 + 1.6;
    for (const seg of [[-half2, -1.9], [1.9, half2]] as const) {
      const len = seg[1] - seg[0];
      const muro = new THREE.Mesh(scaleBoxUv(new THREE.BoxGeometry(len, 1.25, 0.28), len / 9, 0.55), muroMat);
      muro.position.set((seg[0] + seg[1]) / 2, 0.62, frontZ);
      muro.castShadow = true;
      doorPivot.add(muro);
    }
    for (const side of [-half2, half2]) {
      const len = frontZ + frontDist;
      const muro = new THREE.Mesh(scaleBoxUv(new THREE.BoxGeometry(0.28, 1.25, len), len / 9, 0.55), muroMat);
      muro.position.set(side, 0.62, (frontZ - frontDist) / 2);
      doorPivot.add(muro);
    }
    const portao = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.05, 0.1),
      new THREE.MeshStandardMaterial({ color: loc.accentColor, roughness: 0.5, metalness: 0.4 })
    );
    portao.position.set(2.6, 0.55, frontZ - 0.9);
    portao.rotation.y = 0.7; // portão aberto
    doorPivot.add(portao);
  }
  // Special Landmark Details
  if (loc.id === 'hospital') {
    const crossV = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 2.8, 0.3),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.5 })
    );
    crossV.position.set(0, loc.height + 2.2, frontDist * 0.5);
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.9, 0.3),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.5 })
    );
    crossH.position.set(0, loc.height + 2.2, frontDist * 0.5);
    doorPivot.add(crossV, crossH);
  }

  if (loc.id === 'bombeiros') {
    // Portão grande do quartel + torre de treinamento
    const gate = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 3.6, 0.3),
      new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.5, metalness: 0.4 })
    );
    gate.position.set(-(loc.depth / 2 - 3.4), 2.1, frontDist + 0.16);
    doorPivot.add(gate);
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.12, 0.06),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 })
      );
      slat.position.set(-(loc.depth / 2 - 3.4), 2.1 + i * 0.66, frontDist + 0.34);
      doorPivot.add(slat);
    }
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(3, loc.height + 5, 3),
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 })
    );
    tower.position.set(loc.width / 2 - 1.5, (loc.height + 5) / 2, -loc.depth / 2 + 2);
    tower.castShadow = true;
    group.add(tower);
  }

  if (loc.id.startsWith('posto')) {
    // Cobertura do posto + bombas de combustível
    const canopyPosto = new THREE.Mesh(
      new THREE.BoxGeometry(9, 0.35, 5),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.4 })
    );
    canopyPosto.position.set(0, 3.9, frontDist + 3.4);
    canopyPosto.castShadow = true;
    doorPivot.add(canopyPosto);
    [-3.6, 3.6].forEach((px) => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 3.9, 8),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 })
      );
      pillar.position.set(px, 1.95, frontDist + 5.4);
      doorPivot.add(pillar);
    });
    [-1.8, 0, 1.8].forEach((px, i) => {
      const pump = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 1.35, 0.55),
        new THREE.MeshStandardMaterial({
          color: ['#16a34a', '#facc15', '#dc2626'][i],
          roughness: 0.35,
        })
      );
      pump.position.set(px, 0.68, frontDist + 3.4);
      doorPivot.add(pump);
    });
  }

  if (loc.id === 'oficina') {
    const gate = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 3.0, 0.28),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.5 })
    );
    gate.position.set(-3.9, 1.85, frontDist + 0.16);
    doorPivot.add(gate);
    const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.17, 8, 16), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(-3.4, 0.2 + i * 0.34, frontDist + 1.1);
      doorPivot.add(tire);
    }
  }

  if (loc.id === 'escola' || loc.id === 'sine' || loc.id === 'correios') {
    // Bandeira do Brasil no mastro em frente
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 6.4, 8),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.3 })
    );
    pole.position.set(-3.4, 3.2, frontDist + 2.2);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.05, 0.05),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7 })
    );
    flag.position.set(-2.5, 5.7, frontDist + 2.2);
    const flagDiamond = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.6, 0.07),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.7 })
    );
    flagDiamond.rotation.z = Math.PI / 4;
    flagDiamond.position.set(-2.5, 5.7, frontDist + 2.2);
    doorPivot.add(pole, flag, flagDiamond);
  }

  if (loc.category === 'moradia') {
    // Telhado de casa + janelinha
    const roofHouse = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(loc.width, loc.depth) * 0.72, 2.2, 4),
      new THREE.MeshStandardMaterial({ map: createRoofTexture('telha', anisotropy), roughness: 0.85 })
    );
    roofHouse.rotation.y = Math.PI / 4;
    roofHouse.scale.set(loc.width / Math.max(loc.width, loc.depth), 1, loc.depth / Math.max(loc.width, loc.depth));
    roofHouse.position.y = loc.height + 1.6;
    roofHouse.castShadow = true;
    group.add(roofHouse);
  }

  if (loc.id === 'valegas') {
    // Gas canister stack props outside
    const gasMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35, metalness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.72, 10), gasMat);
      tank.position.set(-2.5 + i * 0.68, 0.7, frontDist + 0.9);
      doorPivot.add(tank);
    }
  }

  group.add(doorPivot);

  // 7. Interactive Glowing Ground Ring Marker at interactX, interactZ
  const ringMarker = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.45, 24),
    new THREE.MeshBasicMaterial({
      color: loc.robbable ? '#facc15' : '#38bdf8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  ringMarker.rotation.x = -Math.PI / 2;
  ringMarker.position.set(loc.interactX - loc.x, 0.06, loc.interactZ - loc.z);
  group.add(ringMarker);

  mergeStaticGroup(group);
  return { group, door: shopDoor, cellGate };
}

export function createVehicleMesh(kind: VehicleKind, color: string, variant?: string): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  propeller?: THREE.Object3D;
  sirenLeft?: THREE.Mesh;
  sirenRight?: THREE.Mesh;
  /** Pedivela da bicicleta (gira com a pedalada do jogador). */
  pedals?: THREE.Object3D;
} {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  if (kind === 'helicoptero') {
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#a8c8d2', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.5 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.8 });

    // Skids
    const skidGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.8, 8);
    skidGeo.rotateX(Math.PI / 2);
    const skidL = new THREE.Mesh(skidGeo, metalMat);
    skidL.position.set(-0.95, 0.15, 0);
    const skidR = new THREE.Mesh(skidGeo, metalMat);
    skidR.position.set(0.95, 0.15, 0);
    group.add(skidL, skidR);

    // Cabin Hull
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.4, 3.1), bodyMat);
    hull.position.set(0, 1.25, 0.2);
    hull.castShadow = true;
    group.add(hull);

    // Bubble Nose
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), glassMat);
    canopy.scale.set(0.92, 0.75, 1.15);
    canopy.position.set(0, 1.35, 1.35);
    group.add(canopy);

    // Tail Boom
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 3.4), bodyMat);
    tail.position.set(0, 1.45, -2.8);
    group.add(tail);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.6), bodyMat);
    tailFin.position.set(0, 1.9, -4.3);
    group.add(tailFin);

    // Main Rotor Mast & Blades
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.25, 0.1);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.4, 8), metalMat);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.05, 0.28), metalMat);
    blade1.position.y = 0.2;
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 6.8), metalMat);
    blade2.position.y = 0.2;
    mainRotor.add(mast, blade1, blade2);
    group.add(mainRotor);

    // Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.24, 1.9, -4.3);
    const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 0.14), metalMat);
    tailRotor.add(tBlade);
    group.add(tailRotor);

    for (const sx of [-0.4, 0.4]) {
      const hseat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.5),
        new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.9 }));
      hseat.position.set(sx, 1.05, 0.55);
      group.add(hseat);
      for (const sz of [-0.7, 0.9]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 6), metalMat);
        strut.position.set(sx * 2.1, 0.45, sz); strut.rotation.z = sx > 0 ? 0.5 : -0.5;
        group.add(strut);
      }
    }
    const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 3.4),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 }));
    tailStripe.position.set(0, 1.45, -2.8);
    group.add(tailStripe);
    mainRotor.userData.keep = true; tailRotor.userData.keep = true;
    mergeStaticGroup(group);
    group.add(createContactShadowDisc(2.2));
    return { group, wheels, mainRotor, tailRotor };
  }

  if (kind === 'aviao') {
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.4 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35, metalness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#a8c8d2', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.55 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.42, 5.4, 12), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.position.set(0, 1.2, 0);
    fuselage.castShadow = true;
    group.add(fuselage);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 1.45), accentMat);
    wings.position.set(0, 1.35, 0.45);
    wings.castShadow = true;
    group.add(wings);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 1.6), glassMat);
    canopy.position.set(0, 1.8, 0.2);
    group.add(canopy);

    const tailWing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.7), accentMat);
    tailWing.position.set(0, 1.4, -2.35);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.85), bodyMat);
    tailFin.position.set(0, 1.9, -2.35);
    group.add(tailWing, tailFin);

    // Propeller
    const propeller = new THREE.Group();
    propeller.position.set(0, 1.2, 2.8);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.45, 10), accentMat);
    spinner.rotation.x = Math.PI / 2;
    const propBlade = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.06), wheelMat);
    propeller.add(spinner, propBlade);
    group.add(propeller);

    // Landing gear wheels
    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    [
      [-1.1, 0.28, 0.8],
      [1.1, 0.28, 0.8],
      [0, 0.22, -2.0],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      wheels.push(w);
      group.add(w);
    });

    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glassMat);
      win.position.set(side * 0.58, 1.42, 1.5 - i * 0.62);
      win.scale.set(0.35, 0.8, 1);
      group.add(win);
    }
    const stripeP = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.5, 5.0, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: '#1d7a4f', roughness: 0.4, side: THREE.DoubleSide }));
    stripeP.rotation.x = Math.PI / 2; stripeP.position.set(0, 1.08, 0); stripeP.scale.set(1, 1, 0.32);
    group.add(stripeP);
    propeller.userData.keep = true;
    for (const w of wheels) w.userData.keep = true;
    mergeStaticGroup(group);
    group.add(createContactShadowDisc(2.5));
    return { group, wheels, propeller };
  }

  if (kind === 'lancha') {
    const hullMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.15 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 5.2, 8), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1, 1, 0.62);
    hull.position.y = 0.35;
    hull.castShadow = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 4.4), whiteMat);
    deck.position.y = 0.78;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 1.7), whiteMat);
    cabin.position.set(0, 1.25, -0.4);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.45, 1.2),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.1, metalness: 0.5 })
    );
    glass.position.set(0, 1.42, -0.25);
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.4),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.5 }));
    motor.position.set(0, 0.75, -2.75);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 4.6),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 }));
    stripe.position.y = 0.62;
    glass.material = new THREE.MeshStandardMaterial({ color: '#a8c8d2', roughness: 0.1, transparent: true, opacity: 0.45 });
    const seatMatB = new THREE.MeshStandardMaterial({ color: '#e8e2d4', roughness: 0.8 });
    for (const sx of [-0.42, 0.42]) {
      const bseat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.55), seatMatB);
      bseat.position.set(sx, 0.95, 0.7);
      group.add(bseat);
    }
    const consoleB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.4),
      new THREE.MeshStandardMaterial({ color: '#2c3138', roughness: 0.7 }));
    consoleB.position.set(-0.4, 1.05, 1.35);
    const wheelB = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14),
      new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.6 }));
    wheelB.position.set(-0.4, 1.3, 1.15); wheelB.rotation.x = -0.5;
    const bowRail = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 6, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.8, roughness: 0.3 }));
    bowRail.position.set(0, 0.95, 1.9); bowRail.rotation.x = Math.PI / 2.4;
    group.add(consoleB, wheelB, bowRail);
    group.add(hull, deck, cabin, glass, motor, stripe);
    mergeStaticGroup(group);
    group.add(createContactShadowDisc(2.4));
    return { group, wheels };
  }

  if (kind === 'moto') {
    // Motos brasileiras (recriadas originais, sem logo): CG de
    // trabalho com baú, entregador (mochila vai no piloto), biz/
    // scooter de assoalho, esportiva carenada e trail alta.
    const motoVar = variant ?? 'cg';
    const isBiz = motoVar === 'biz';
    const isSportMoto = motoVar === 'esportiva';
    const isTrail = motoVar === 'trail';
    const wheelR = isBiz ? 0.27 : isTrail ? 0.38 : 0.34;
    const seatY = isTrail ? 0.98 : isBiz ? 0.8 : 0.88;
    const paintMat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.7 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 });
    const wheelGeoM = new THREE.CylinderGeometry(wheelR, wheelR, 0.14, 14);
    wheelGeoM.rotateZ(Math.PI / 2);
    [0.78, -0.78].forEach((wz) => {
      const w = new THREE.Group();
      w.position.set(0, wheelR, wz);
      w.add(new THREE.Mesh(wheelGeoM, darkMat));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 10), chromeMat);
      hub.rotation.z = Math.PI / 2;
      w.add(hub);
      wheels.push(w);
      group.add(w);
    });
    const tank = new THREE.Mesh(
      new THREE.BoxGeometry(isBiz ? 0.36 : 0.42, isBiz ? 0.22 : 0.34, isBiz ? 0.5 : 0.85), paintMat);
    tank.position.set(0, isBiz ? 0.62 : 0.82, isBiz ? 0.42 : 0.18);
    tank.castShadow = true;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, isBiz ? 1.0 : 0.85), darkMat);
    seat.position.set(0, seatY, -0.42);
    if (isBiz) {
      // Assoalho da biz/scooter + frente carenada
      const floor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.62), darkMat);
      floor.position.set(0, 0.34, 0.18);
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.14), paintMat);
      shield.position.set(0, 0.78, 0.58);
      shield.rotation.x = 0.28;
      group.add(floor, shield);
    }
    if (isSportMoto) {
      // Carenagem esportiva + rabeta empinada + bolha
      const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 1.05), paintMat);
      fairing.position.set(0, 0.72, 0.42);
      fairing.rotation.x = 0.22;
      const tailUp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.7), paintMat);
      tailUp.position.set(0, 1.0, -0.72);
      tailUp.rotation.x = -0.28;
      const bubble = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.05),
        new THREE.MeshStandardMaterial({ color: '#22303c', roughness: 0.15, transparent: true, opacity: 0.75 }));
      bubble.position.set(0, 1.12, 0.66);
      bubble.rotation.x = 0.5;
      group.add(fairing, tailUp, bubble);
    }
    if (isTrail) {
      // Para-lama dianteiro alto + protetor de motor (trail brasileira)
      const highFender = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.85), paintMat);
      highFender.position.set(0, 0.92, 0.85);
      highFender.rotation.x = 0.18;
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.5), chromeMat);
      skid.position.set(0, 0.32, 0.05);
      group.add(highFender, skid);
    }
    const frontFork = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.1), chromeMat);
    frontFork.position.set(0, 0.72, 0.72);
    frontFork.rotation.x = 0.32;
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 0.07), darkMat);
    handlebar.position.set(0, 1.18, 0.58);
    const headlight = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.2, 0.1),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 0.9 })
    );
    headlight.position.set(0, 1.0, 0.78);
    // Baú atrás só na CG de trabalho/mototáxi e na biz; entregador
    // leva a mochila quadrada nas costas, esportiva/trail vão limpas
    // (garupa senta atrás sem baú atravessando).
    const deliveryBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.55),
      motoVar === 'cg' ? new THREE.MeshStandardMaterial({ color: '#23262c', roughness: 0.6 }) : paintMat);
    deliveryBox.position.set(0, seatY + 0.34, -0.95);
    deliveryBox.castShadow = true;
    const hasBox = motoVar === 'cg' || isBiz;
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.24, 0.42, -0.45);
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.4, 0.55), darkMat);
    engine.position.set(0, 0.45, 0.05);
    const fenderF = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 6, 12, Math.PI), paintMat);
    fenderF.position.set(0, 0.36, 0.78); fenderF.rotation.y = Math.PI / 2;
    const fenderR = fenderF.clone(); fenderR.position.z = -0.78;
    const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.06),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#b91c1c', emissiveIntensity: 0.7 }));
    tailLight.position.set(0, 0.92, -1.02);
    const plateM = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.03),
      new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.4 }));
    plateM.position.set(0, 0.72, -1.04);
    group.add(engine, fenderF, fenderR, tailLight, plateM);
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), chromeMat);
      stalk.position.set(side * 0.36, 1.32, 0.58); stalk.rotation.z = side * 0.5;
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.04), darkMat);
      mir.position.set(side * 0.44, 1.46, 0.58);
      group.add(stalk, mir);
    }
    group.add(tank, seat, frontFork, handlebar, headlight, exhaust);
    if (hasBox) group.add(deliveryBox);
    for (const w of wheels) w.userData.keep = true;
    mergeStaticGroup(group);
    group.add(createContactShadowDisc(1.15));
    return { group, wheels };
  }

  if (kind === 'bicicleta') {
    // BICICLETA pedalável (v3.0, original): quadro de barra circular
    // brasileira, rodas com raios, pedivela que gira, selim, guidão,
    // garupa e cestinho. Frente = +Z, rodas nomeadas pra girar.
    const frameMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1c1e22', roughness: 0.8 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.85, roughness: 0.3 });
    const tube = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, r = 0.028, m: THREE.Material = frameMat) => {
      const a = new THREE.Vector3(x1, y1, z1);
      const b = new THREE.Vector3(x2, y2, z2);
      const len = a.distanceTo(b);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 7), m);
      mesh.position.copy(a).lerp(b, 0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
      group.add(mesh);
      return mesh;
    };
    // Rodas: aro + pneu + raios (grupo gira no eixo X)
    const makeWheel = (z: number, name: string) => {
      const w = new THREE.Group();
      w.name = name;
      w.position.set(0, 0.34, z);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.032, 8, 22), darkMat);
      tire.rotation.y = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.014, 6, 22), chromeMat);
      rim.rotation.y = Math.PI / 2;
      w.add(tire, rim);
      for (let i = 0; i < 6; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.58, 0.012), chromeMat);
        spoke.rotation.x = (i / 6) * Math.PI;
        w.add(spoke);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 8), chromeMat);
      hub.rotation.z = Math.PI / 2;
      w.add(hub);
      w.userData.keep = true;
      wheels.push(w);
      group.add(w);
      return w;
    };
    makeWheel(0.56, 'front_wheel');
    makeWheel(-0.56, 'rear_wheel');
    // Quadro: tubo superior, diagonal, selim, garfo e traseira
    tube(0, 0.9, -0.26, 0, 0.98, 0.42); // tubo superior
    tube(0, 0.34, -0.02, 0, 0.94, 0.44); // tubo diagonal
    tube(0, 0.34, -0.02, 0, 0.92, -0.27); // tubo do selim
    tube(0, 0.98, 0.42, 0, 0.34, 0.56, 0.024, chromeMat); // garfo
    for (const sx of [-0.045, 0.045]) {
      tube(sx, 0.88, -0.27, sx, 0.34, -0.56, 0.018);
      tube(sx, 0.34, -0.02, sx, 0.34, -0.56, 0.018);
    }
    // Selim + canote, guidão curvo brasileiro + manoplas
    tube(0, 0.9, -0.27, 0, 0.99, -0.29, 0.022, chromeMat);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.3), darkMat);
    seat.position.set(0, 1.02, -0.3);
    group.add(seat);
    tube(0, 0.96, 0.43, 0, 1.08, 0.4, 0.022, chromeMat);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 7), chromeMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 1.1, 0.39);
    group.add(handle);
    for (const sx of [-0.26, 0.26]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 8), darkMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(sx, 1.1, 0.39);
      group.add(grip);
    }
    // Pedivela: coroa + braços + pedais (gira com a perna do jogador)
    const pedals = new THREE.Group();
    pedals.name = 'pedivela';
    pedals.position.set(0, 0.34, -0.02);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16), chromeMat);
    crown.rotation.z = Math.PI / 2;
    crown.position.x = 0.045;
    pedals.add(crown);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.045), chromeMat);
      arm.position.set(side * 0.09, side > 0 ? 0.1 : -0.1, 0);
      arm.rotation.x = side > 0 ? 0.5 : 0.5 + Math.PI;
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.16), darkMat);
      pedal.position.set(side * 0.13, side > 0 ? 0.17 : -0.17, side > 0 ? -0.085 : 0.085);
      pedals.add(arm, pedal);
    }
    pedals.userData.keep = true;
    group.add(pedals);
    // Corrente (linha fina coroa→roda traseira), garupa e cestinho
    tube(0.05, 0.4, -0.05, 0.05, 0.38, -0.54, 0.011, darkMat);
    tube(0.05, 0.28, -0.05, 0.05, 0.3, -0.54, 0.011, darkMat);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.42), chromeMat);
    rack.position.set(0, 0.82, -0.58);
    group.add(rack);
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.26, 0.28),
      new THREE.MeshStandardMaterial({ color: '#a8763e', roughness: 0.9 }));
    basket.position.set(0, 0.88, 0.62);
    group.add(basket);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.8, roughness: 0.3 }));
    bell.position.set(0.14, 1.14, 0.39);
    group.add(bell);
    mergeStaticGroup(group);
    group.add(createContactShadowDisc(0.75));
    return { group, wheels, pedals };
  }

  // Ground Vehicles (Gol, Uno, Esportivo, Policia, SAMU)
  const isAmbulance = kind === 'ambulancia';
  const isPolice = kind === 'policia';
  const isSports = kind === 'carro_esportivo';
  const isUno = kind === 'carro_uno';
  const isFireTruck = kind === 'bombeiro';
  const isTaxi = kind === 'taxi';
  const isSuv = kind === 'carro_suv';
  const isPickup = kind === 'picape';
  const isVan = kind === 'van_onibus';
  const isGarbage = kind === 'caminhao_lixo';
  const isTruck = isFireTruck || isGarbage;
  // Variantes brasileiras do trânsito (originais, sem logo):
  const isSedan = variant === 'sedan';
  const isKombi = variant === 'kombi';
  const isOnibus = variant === 'onibus';
  const isBau = variant === 'bau';

  const chassisW = isTruck ? 2.45 : isVan ? 2.25 : isAmbulance ? 2.15 : isSuv || isPickup ? 2.1 : 1.95;
  const chassisL = isTruck ? 6.6 : isOnibus ? 6.6 : isKombi ? 4.5 : isVan ? 5.6 : isAmbulance ? 4.8 : isPickup ? 5.0 : isSports ? 4.5 : isSedan ? 4.65 : isUno ? 3.7 : 4.25;
  const chassisH = isTruck ? 1.35 : isVan ? 1.25 : isAmbulance ? 1.1 : isSuv ? 0.95 : isSports ? 0.52 : 0.72;

  const paintColor = isPolice
    ? '#1e293b'
    : isAmbulance
    ? '#f8fafc'
    : isFireTruck
    ? '#dc2626'
    : isTaxi
    ? '#facc15'
    : isGarbage
    ? '#16a34a'
    : color;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.2,
    metalness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.75,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#a8c8d2', roughness: 0.08, metalness: 0.35,
    transparent: true, opacity: 0.42,
  });

  // Lower Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(chassisW, chassisH, chassisL), bodyMat);
  chassis.position.y = 0.35 + chassisH / 2;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Police white doors or SAMU red stripe
  if (isPolice) {
    const whiteBand = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW + 0.04, chassisH * 0.75, 1.85),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })
    );
    whiteBand.position.set(0, 0.35 + chassisH / 2, 0.1);
    group.add(whiteBand);
  } else if (isAmbulance || isFireTruck) {
    const redStripe = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW + 0.04, 0.24, chassisL - 0.1),
      new THREE.MeshStandardMaterial({
        color: isFireTruck ? '#f8fafc' : '#ef4444',
        roughness: 0.3,
      })
    );
    redStripe.position.set(0, 0.95, 0);
    group.add(redStripe);
  } else if (isTaxi) {
    const checker = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW + 0.04, 0.18, chassisL - 0.2),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 })
    );
    checker.position.set(0, 0.72, 0);
    group.add(checker);
  }

  // Cabin / Upper Greenhouse
  const cabinW = chassisW * 0.88;
  const cabinL = isTruck ? 2.1 : isOnibus ? 5.6 : isKombi ? 3.9 : isVan ? 4.4 : isAmbulance ? 3.5 : isPickup ? 2.1 : isSuv ? 2.7 : isSedan ? 2.0 : 2.15;
  const cabinH = isTruck ? 1.05 : isKombi ? 1.05 : isVan ? 1.0 : isAmbulance ? 0.95 : isSuv ? 0.85 : isSports ? 0.5 : 0.68;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW, cabinH, cabinL),
    isAmbulance || isTruck || isVan ? bodyMat : glassMat
  );
  cabin.position.set(
    0,
    0.35 + chassisH + cabinH / 2 - 0.04,
    isTruck ? 2.05 : isKombi ? -0.1 : isVan ? -0.25 : isAmbulance ? -0.35 : isPickup ? 0.85 : isSuv ? -0.25 : isSedan ? 0.12 : -0.15
  );
  cabin.castShadow = true;
  group.add(cabin);

  // ---- Design pesquisado (hatch/seda/SUV/picape brasileiro low poly):
  // teto na cor, pilares, interior com banco/painel/volante, porta com
  // macaneta, retrovisor, placa brasileira, farol/lanterna, escapamento.
  {
    const roofY = 0.35 + chassisH + cabinH - 0.02;
    const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.94, 0.09, cabinL * 0.92), bodyMat);
    roofPanel.position.set(0, roofY, cabin.position.z);
    roofPanel.castShadow = true;
    group.add(roofPanel);
    const seatMat = new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.9 });
    const dashMat = new THREE.MeshStandardMaterial({ color: '#23262c', roughness: 0.8 });
    if (!isTruck) {
      for (const sx of [-0.42, 0.42]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.55), seatMat);
        seat.position.set(sx, 0.35 + chassisH + 0.12, cabin.position.z + cabinL * 0.08);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.13), seatMat);
        back.position.set(sx, 0.35 + chassisH + 0.42, cabin.position.z + cabinL * 0.08 - 0.3);
        back.rotation.x = 0.16;
        group.add(seat, back);
      }
      const bench = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.82, 0.5, 0.16), seatMat);
      bench.position.set(0, 0.35 + chassisH + 0.34, cabin.position.z - cabinL * 0.36);
      group.add(bench);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.9, 0.2, 0.34), dashMat);
    dash.position.set(0, 0.35 + chassisH + cabinH * 0.42, cabin.position.z + cabinL / 2 - 0.24);
    group.add(dash);
    const steering = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 6, 16), dashMat);
    steering.position.set(-0.42, 0.35 + chassisH + cabinH * 0.52, cabin.position.z + cabinL / 2 - 0.48);
    steering.rotation.x = -0.5;
    group.add(steering);
    // Pilares da cabine
    for (const px of [-1, 1]) for (const pz of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, cabinH, 0.09), bodyMat);
      pillar.position.set(px * (cabinW / 2 - 0.03), 0.35 + chassisH + cabinH / 2 - 0.04,
        cabin.position.z + pz * (cabinL / 2 - 0.05));
      group.add(pillar);
    }
    // Portas: contorno + macaneta + retrovisor dos dois lados
    const doorLineMat = new THREE.MeshStandardMaterial({ color: '#1c1e22', roughness: 0.7 });
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.03, chassisH * 0.82, cabinL * 0.78), doorLineMat);
      door.position.set(side * (chassisW / 2 + 0.012), 0.35 + chassisH / 2, cabin.position.z);
      door.scale.set(1, 1, 1);
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.025, chassisH * 0.74, cabinL * 0.7), bodyMat);
      doorPanel.position.set(side * (chassisW / 2 + 0.02), 0.35 + chassisH / 2, cabin.position.z);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.24), trimMat);
      handle.position.set(side * (chassisW / 2 + 0.05), 0.35 + chassisH * 0.82, cabin.position.z - cabinL * 0.18);
      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), trimMat);
      mirrorArm.position.set(side * (chassisW / 2 + 0.08), 0.35 + chassisH + cabinH * 0.62, cabin.position.z + cabinL / 2 - 0.18);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.3), bodyMat);
      mirror.position.set(side * (chassisW / 2 + 0.18), 0.35 + chassisH + cabinH * 0.62, cabin.position.z + cabinL / 2 - 0.18);
      group.add(door, doorPanel, handle, mirrorArm, mirror);
    }
    // Placa brasileira (branca, faixa azul) frente e tras
    const plateTex = makeCanvasTexture(256, 80, (ctx, w, h) => {
      ctx.fillStyle = '#f4f6f8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, w, 18);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('BRASIL', w / 2, 14);
      ctx.fillStyle = '#14181d'; ctx.font = 'bold 40px monospace';
      ctx.fillText('BRA2E19', w / 2, 62);
    }, 1, 1, 4, true);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 });
    for (const pz of [1, -1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), plateMat);
      plate.position.set(0, 0.46, pz * (chassisL / 2 + 0.14));
      if (pz < 0) plate.rotation.y = Math.PI;
      group.add(plate);
    }
    // Escapamento + saias laterais
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8),
      new THREE.MeshStandardMaterial({ color: '#9aa1a8', metalness: 0.8, roughness: 0.35 }));
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(chassisW * 0.32, 0.3, -chassisL / 2 - 0.08);
    group.add(exhaust);
    if (isVan) {
      // Onibus/van: fileira de janelas + porta lateral + letreiro
      for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 0.72), glassMat);
        win.position.set(side * (cabinW / 2 + 0.02), 0.35 + chassisH + cabinH * 0.55, 1.5 - i * 0.88);
        group.add(win);
      }
      const busSign = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.06),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#facc15', emissiveIntensity: 0.35 }));
      busSign.position.set(0, 0.35 + chassisH + cabinH * 0.78, chassisL / 2 + 0.02);
      group.add(busSign);
    }
  }

  // Design low-poly arredondado (recriação fiel aos packs escolhidos:
  // Quaternius/Antxxn/Agent On Air — sedã, hatch, SUV, picape, táxi, van)
  if (!isTruck && !isVan && !isAmbulance) {
    const roof = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), bodyMat);
    roof.scale.set(cabinW * 0.46, 0.24, cabinL * 0.44);
    roof.position.set(0, 0.35 + chassisH + cabinH - 0.06, cabin.position.z);
    roof.castShadow = true;
    group.add(roof);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.92, 0.16, 1.05), bodyMat);
    hood.position.set(0, 0.35 + chassisH - 0.05, chassisL / 2 - 0.55);
    hood.rotation.x = 0.16;
    group.add(hood);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.55, 0.22, 0.07), trimMat);
    grille.position.set(0, 0.58, chassisL / 2 + 0.03);
    group.add(grille);
    for (const mx of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.24), bodyMat);
      mirror.position.set(mx * (chassisW / 2 + 0.08), 0.35 + chassisH + cabinH * 0.55, cabin.position.z + cabinL / 2 - 0.25);
      group.add(mirror);
    }
  }
  if (isSuv) {
    for (const rx of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, cabinL * 0.85), trimMat);
      rail.position.set(rx, 0.35 + chassisH + cabinH + 0.16, cabin.position.z);
      group.add(rail);
    }
  }
  if (isPickup) {
    // Caçamba aberta atrás
    const bedMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.8 });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.86, 0.1, 1.9), bedMat);
    bed.position.set(0, 0.35 + chassisH + 0.02, -1.45);
    group.add(bed);
    for (const bx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 1.95), bodyMat);
      wall.position.set(bx * (chassisW / 2 - 0.05), 0.35 + chassisH + 0.25, -1.45);
      group.add(wall);
    }
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(chassisW, 0.5, 0.1), bodyMat);
    tailgate.position.set(0, 0.35 + chassisH + 0.25, -2.42);
    group.add(tailgate);
  }
  // Pintura de referência real: viatura PM e ambulância SAMU 192
  if (isPolice || isAmbulance) {
    const liveryTex = makeCanvasTexture(512, 128, (ctx, w, h) => {
      ctx.fillStyle = isPolice ? '#f8fafc' : '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = isPolice ? '#1d4ed8' : '#dc2626';
      ctx.fillRect(0, h - 34, w, 34);
      ctx.fillRect(0, 0, w, 16);
      ctx.fillStyle = isPolice ? '#1e3a8a' : '#b91c1c';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isPolice ? 'POLÍCIA MILITAR' : 'SAMU 192', w / 2, h / 2 - 6);
      if (isAmbulance) {
        // Estrela da Vida (desenho genérico de 6 pontas)
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 9;
        const cx = 52; const cy = h / 2 - 6; const r = 30;
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
          ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          ctx.stroke();
        }
      }
    }, 1, 1, 4, true);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(chassisL * 0.72, 0.72),
        new THREE.MeshStandardMaterial({ map: liveryTex, roughness: 0.35 })
      );
      panel.position.set(side * (chassisW / 2 + 0.03), 0.82, -0.1);
      panel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(panel);
    }
  }

  if (isTruck || isVan) {
    // Faixa de vidros da cabine/van
    const glassBand = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW + 0.04, 0.5, cabinL * 0.92),
      glassMat
    );
    glassBand.position.set(0, 0.35 + chassisH + cabinH - 0.38, cabin.position.z);
    group.add(glassBand);
  }
  if (isFireTruck) {
    // Escada grande no teto + tanque de água + mangueiras enroladas
    const ladderMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.3 });
    const railGeo = new THREE.BoxGeometry(0.09, 0.09, 4.6);
    [-0.34, 0.34].forEach((lx) => {
      const rail = new THREE.Mesh(railGeo, ladderMat);
      rail.position.set(lx, 0.35 + chassisH + cabinH + 0.32, -0.7);
      group.add(rail);
    });
    for (let r = -2.8; r <= 1.4; r += 0.42) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.07), ladderMat);
      rung.position.set(0, 0.35 + chassisH + cabinH + 0.32, r);
      group.add(rung);
    }
    const hoseMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.6 });
    [-0.8, 0, 0.8].forEach((hz) => {
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 16), hoseMat);
      hose.rotation.y = Math.PI / 2;
      hose.position.set(chassisW / 2 + 0.05, 1.15, hz - 0.6);
      group.add(hose);
    });
  }
  if (isGarbage) {
    // Caminhão baú de mudança/entrega (branco) ou compactador de lixo
    const compactor = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW * 0.96, isBau ? 1.9 : 1.5, isBau ? 4.0 : 3.6),
      new THREE.MeshStandardMaterial({ color: isBau ? '#eef0ea' : '#15803d', roughness: 0.55 })
    );
    compactor.position.set(0, 0.35 + chassisH + 0.7, -1.25);
    compactor.castShadow = true;
    group.add(compactor);
  }
  if (isTaxi) {
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.26, 0.3),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#facc15', emissiveIntensity: 0.55 })
    );
    taxiSign.position.set(0, 0.35 + chassisH + cabinH + 0.12, -0.15);
    group.add(taxiSign);
  }

  if (isSports) {
    // Esportiva baixa tipo Ferrari (original, sem logo): aerofólio,
    // entradas de ar laterais e frente afiada
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.42), trimMat);
    wing.position.set(0, 1.12, -chassisL / 2 + 0.18);
    group.add(wing);
    for (const sx of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.1), trimMat);
      post.position.set(sx, 0.95, -chassisL / 2 + 0.18);
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.9), trimMat);
      intake.position.set(sx > 0 ? chassisW / 2 + 0.02 : -chassisW / 2 - 0.02, 0.62, -0.55);
      group.add(post, intake);
    }
    const nose = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.94, 0.18, 0.9), bodyMat);
    nose.position.set(0, 0.52, chassisL / 2 - 0.3);
    nose.rotation.x = 0.34;
    group.add(nose);
  }
  if (isKombi) {
    // Kombi: teto branco, frente reta com farol redondo
    const kombiRoof = new THREE.Mesh(new THREE.BoxGeometry(cabinW + 0.06, 0.34, cabinL * 0.96),
      new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 0.4 }));
    kombiRoof.position.set(0, 0.35 + chassisH + cabinH - 0.2, cabin.position.z);
    group.add(kombiRoof);
    for (const sx of [-0.62, 0.62]) {
      const round = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 14),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#facc15', emissiveIntensity: 0.5 }));
      round.rotation.x = Math.PI / 2;
      round.position.set(sx, 0.95, chassisL / 2 + 0.03);
      group.add(round);
    }
  }
  if (isSedan) {
    // Porta-malas do sedã atrás da cabine
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.94, 0.34, 0.95), bodyMat);
    trunk.position.set(0, 0.35 + chassisH + 0.1, -chassisL / 2 + 0.52);
    group.add(trunk);
  }

  // Uno com Escada no Teto (Classic Brazilian meme icon!)
  if (isUno) {
    const ladderMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.3 });
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.5), ladderMat);
    rail1.position.set(-0.32, 0.35 + chassisH + cabinH + 0.06, -0.1);
    const rail2 = rail1.clone();
    rail2.position.x = 0.32;
    group.add(rail1, rail2);
    for (let r = -1.0; r <= 1.0; r += 0.4) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.06), ladderMat);
      rung.position.set(0, 0.35 + chassisH + cabinH + 0.06, -0.1 + r);
      group.add(rung);
    }
  }

  // Headlights & Taillights
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 0.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.7,
  });
  [-0.65, 0.65].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
    hl.position.set(lx, 0.68, chassisL / 2 + 0.02);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), tailMat);
    tl.position.set(lx, 0.68, -chassisL / 2 - 0.02);
    group.add(hl, tl);
  });

  // Front & Rear Bumpers
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.08, 0.2, 0.18), trimMat);
  fBump.position.set(0, 0.42, chassisL / 2 + 0.04);
  const rBump = fBump.clone();
  rBump.position.z = -chassisL / 2 - 0.04;
  group.add(fBump, rBump);

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 });
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const zOff = chassisL * (isTruck ? 0.36 : 0.32);
  const xOff = chassisW / 2 - 0.05;
  [
    [-xOff, 0.36, zOff],
    [xOff, 0.36, zOff],
    [-xOff, 0.36, -zOff],
    [xOff, 0.36, -zOff],
  ].forEach(([wx, wy, wz]) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    wGroup.add(new THREE.Mesh(wheelGeo, wheelMat), new THREE.Mesh(rimGeo, rimMat));
    for (let sp = 0; sp < 5; sp++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.07, 0.3), rimMat);
      spoke.rotation.x = (sp / 5) * Math.PI * 2;
      wGroup.add(spoke);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.07, 6, 12, Math.PI), trimMat);
    arch.position.set(wx, wy + 0.02, wz);
    arch.rotation.y = Math.PI / 2;
    group.add(arch);
    wheels.push(wGroup);
    group.add(wGroup);
  });

  let sirenLeft: THREE.Mesh | undefined;
  let sirenRight: THREE.Mesh | undefined;
  if (isPolice || isAmbulance || isFireTruck) {
    const barY = 0.35 + chassisH + cabinH + 0.08;
    sirenLeft = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.16, 0.28),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 0.9,
      })
    );
    sirenLeft.position.set(-0.28, barY, isFireTruck ? 2.05 : isAmbulance ? 0.6 : -0.1);
    sirenRight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.16, 0.28),
      new THREE.MeshStandardMaterial({
        color: isPolice ? '#3b82f6' : '#f59e0b',
        emissive: isPolice ? '#3b82f6' : '#f59e0b',
        emissiveIntensity: 0.9,
      })
    );
    sirenRight.position.set(0.28, barY, isFireTruck ? 2.05 : isAmbulance ? 0.6 : -0.1);
    group.add(sirenLeft, sirenRight);
  }

  for (const w of wheels) w.userData.keep = true;
  if (sirenLeft) sirenLeft.userData.keep = true;
  if (sirenRight) sirenRight.userData.keep = true;
  mergeStaticGroup(group);
  group.add(createContactShadowDisc(2.1));
  return { group, wheels, sirenLeft, sirenRight };
}

function getOutfitColors(outfit: CharacterCustomization['outfit']): {
  primary: string;
  secondary: string;
} {
  switch (outfit) {
    case 'selecao':
      return { primary: '#facc15', secondary: '#16a34a' };
    case 'regata_branca':
      return { primary: '#f8fafc', secondary: '#cbd5e1' };
    case 'flamengo_street':
      return { primary: '#dc2626', secondary: '#18181b' };
    case 'jaqueta_preta':
      return { primary: '#1e293b', secondary: '#38bdf8' };
    case 'camisa_floral':
      return { primary: '#06b6d4', secondary: '#fde047' };
    case 'camisa_preta':
      return { primary: '#18181b', secondary: '#3f3f46' };
    case 'moletom_vermelho':
      return { primary: '#b91c1c', secondary: '#7f1d1d' };
  }
}

function getPantsColor(pants: CharacterCustomization['pants']): string {
  switch (pants) {
    case 'bermuda_cargo':
      return '#57534e';
    case 'jeans_azul':
      return '#1d4ed8';
    case 'calca_preta':
      return '#18181b';
    case 'shorts_praia':
      return '#f97316';
    case 'calca_cargo_verde':
      return '#3f6212';
    case 'bermuda_jeans':
      return '#2563eb';
  }
}

function createSkinTattooTexture(skinTone: string, tattoo: CharacterCustomization['tattoo']): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = skinTone;
      ctx.fillRect(0, 0, w, h);
      if (tattoo === 'none') return;

      ctx.strokeStyle = '#111827';
      ctx.fillStyle = '#111827';
      ctx.lineWidth = 4;

      if (tattoo === 'tribal') {
        for (let y = 20; y < 108; y += 22) {
          ctx.beginPath();
          ctx.moveTo(18, y);
          ctx.quadraticCurveTo(64, y - 14, 110, y);
          ctx.stroke();
        }
      } else if (tattoo === 'dragao') {
        ctx.strokeStyle = '#991b1b';
        ctx.beginPath();
        ctx.arc(64, 64, 28, 0, Math.PI * 1.5);
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.fillRect(54, 34, 20, 60);
      } else if (tattoo === 'coroa') {
        ctx.fillStyle = '#ca8a04';
        ctx.beginPath();
        ctx.moveTo(32, 84);
        ctx.lineTo(40, 44);
        ctx.lineTo(64, 64);
        ctx.lineTo(88, 44);
        ctx.lineTo(96, 84);
        ctx.closePath();
        ctx.fill();
      } else if (tattoo === 'rosa') {
        ctx.fillStyle = '#be123c';
        ctx.beginPath();
        ctx.arc(64, 58, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#15803d';
        ctx.beginPath();
        ctx.moveTo(64, 80);
        ctx.lineTo(64, 114);
        ctx.stroke();
      }
    },
    1,
    1,
    1,
    true
  );
}

export interface CharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  torso: THREE.Mesh;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  /** Cotovelo (antebraço articulado) — quem segura arma tem; resto é o próprio braço. */
  leftForeArm: THREE.Object3D;
  rightForeArm: THREE.Object3D;
  /** Âncora no centro da mão (auditoria da empunhadura). */
  leftHand: THREE.Object3D;
  rightHand: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponMesh: THREE.Group;
  muzzleFlash: THREE.Mesh;
  weaponKind: string;
  animator: RigAnimator;
}

export interface UniformOverride {
  shirt: string;
  pants: string;
  hat?: string;
}

const CHAR_VARIANTS = [
  'character-male-a', 'character-male-b', 'character-male-c', 'character-male-d',
  'character-female-a', 'character-female-b', 'character-female-c',
];

/**
 * Personagem 3D REAL: Kenney Mini Characters (CC0, baixado da internet),
 * animado com os clipes do pack (andar/correr/dirigir/agachar/...).
 * O rig antigo continua existindo (bodyGroup/arma) pras poses do jogo;
 * braço/perna são os ossos do modelo quando ele carrega.
 */
/**
 * Personagem HUMANO original (referência pesquisada: packs low poly
 * CC0 tipo Quaternius Universal Base — adulto ~1,75 m, cabeça ~1/7,5
 * do corpo; arte 100% recriada em código, nenhum modelo copiado).
 * Substitui o Kenney Mini de cabeça gigante do vídeo do Gilberto.
 * Geometria fundida com cor por vértice: tronco/cabeça 1 desenho,
 * cada braço/perna 1 = 5 desenhos por pessoa (leve no Moto G9),
 * animado pelas poses procedurais do jogo (andar/correr/mirar/...).
 */
const humanMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });

type Part = { geo: THREE.BufferGeometry; color: string; x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number };

function mergeParts(parts: Part[]): THREE.Mesh {
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)),
      new THREE.Vector3(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1)
    );
    g.applyMatrix4(m);
    const c = new THREE.Color(p.color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos, false) ?? geos[0], humanMat);
  mesh.castShadow = true;
  return mesh;
}

const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 3, 8);
const sph = (r: number) => new THREE.SphereGeometry(r, 12, 9);
const bx = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylG = (r1: number, r2: number, h: number, seg = 10) => new THREE.CylinderGeometry(r1, r2, h, seg);

function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

// ---- ARMAS low poly (design pesquisado 17/12) ----
// Referência: packs CC0 tipo Quaternius Ultimate Gun Pack / Kenney
// Blaster Kit (proporção e detalhe). Modelos 100% recriados aqui em
// código, sem asset ripado de GTA/Free Fire e sem marca de fabricante.
// Eixos locais: cano aponta pra -Y (mão do personagem), +Z é pra cima
// quando mira, X é a espessura. Geometria fundida e reusada por tipo
// (1 desenho por arma), cor por vértice: metal/madeira/olive natural.
const weaponMat = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.5, metalness: 0.35,
});
const weaponGeoCache = new Map<string, THREE.BufferGeometry>();
export const WEAPON_MUZZLE_Y: Record<string, number> = {
  punho: -0.18, pistola: -0.26, revolver: -0.27, faca: -0.3, espingarda: -0.78,
  smg: -0.5, rifle: -0.78, sniper: -0.95, fuzil: -0.78,
};

function weaponParts(kind: string): Part[] {
  const metal = '#26292e', metal2 = '#3a3f46', gripC = '#17181c';
  const wood = '#7a5230', woodD = '#5d3d22', olive = '#4b5320';
  const steel = '#8b939c', brass = '#c2a95c';
  const P = (geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0,
    rx = 0, ry = 0, rz = 0): Part => ({ geo, color, x, y, z, rx, ry, rz });
  const trigger = (y: number, z: number): Part[] => [
    P(bx(0.012, 0.075, 0.012), metal, 0, y, z),
    P(bx(0.012, 0.012, 0.055), metal, 0, y - 0.035, z + 0.02),
    P(bx(0.01, 0.015, 0.05), metal2, 0, y + 0.005, z + 0.015, 0.3),
  ];
  switch (kind) {
    case 'punho':
      return [P(bx(0.001, 0.001, 0.001), gripC, 0, 0, -10)];
    case 'revolver':
      return [
        P(cylG(0.02, 0.02, 0.19, 10), metal, 0, -0.15, 0.05),
        P(bx(0.02, 0.19, 0.02), metal2, 0, -0.15, 0.078),
        P(bx(0.008, 0.02, 0.032), metal, 0, -0.235, 0.095),
        P(cylG(0.046, 0.046, 0.075, 12), steel, 0, -0.025, 0.035),
        P(cylG(0.047, 0.047, 0.02, 12), metal2, 0, -0.025, 0.035),
        P(bx(0.04, 0.09, 0.075), metal, 0, 0.035, 0.02),
        P(bx(0.02, 0.03, 0.035), metal2, 0, 0.075, 0.07, -0.45),
        P(bx(0.045, 0.085, 0.16), wood, 0, 0.075, -0.075, 0.35),
        P(bx(0.047, 0.09, 0.03), woodD, 0, 0.105, -0.145, 0.35),
        ...trigger(0.01, -0.045),
      ];
    case 'faca':
      return [
        P(bx(0.014, 0.22, 0.048), '#c7ccd1', 0, -0.16, 0.005),
        P(bx(0.014, 0.22, 0.012), steel, 0, -0.16, -0.022),
        { geo: new THREE.ConeGeometry(0.03, 0.1, 4), color: '#c7ccd1',
          y: -0.315, z: 0.005, rx: Math.PI, sx: 0.28, sz: 0.85 },
        P(bx(0.075, 0.02, 0.032), brass, 0, -0.04, 0),
        P(cylG(0.023, 0.025, 0.13, 10), woodD, 0, 0.035, 0),
        P(cylG(0.027, 0.027, 0.025, 10), brass, 0, 0.105, 0),
      ];
    case 'espingarda':
      return [
        P(cylG(0.021, 0.021, 0.62, 10), metal, 0, -0.43, 0.055),
        P(cylG(0.017, 0.017, 0.56, 10), metal2, 0, -0.41, 0.012),
        P(sph(0.013), brass, 0, -0.72, 0.088),
        P(bx(0.058, 0.21, 0.062), wood, 0, -0.4, 0.022),
        P(bx(0.062, 0.03, 0.066), woodD, 0, -0.47, 0.022),
        P(bx(0.062, 0.03, 0.066), woodD, 0, -0.4, 0.022),
        P(bx(0.062, 0.03, 0.066), woodD, 0, -0.33, 0.022),
        P(bx(0.052, 0.22, 0.095), metal, 0, -0.03, 0.03),
        P(bx(0.02, 0.09, 0.05), '#b03a30', 0.037, -0.05, 0.0),
        P(bx(0.047, 0.32, 0.115), wood, 0, 0.2, -0.012, -0.16),
        P(bx(0.052, 0.055, 0.17), gripC, 0, 0.355, -0.045, -0.16),
        ...trigger(0.03, -0.045),
      ];
    case 'smg':
      return [
        P(cylG(0.03, 0.03, 0.19, 10), metal2, 0, -0.35, 0.045),
        P(cylG(0.015, 0.015, 0.08, 8), metal, 0, -0.47, 0.045),
        P(bx(0.052, 0.36, 0.095), metal, 0, -0.1, 0.03),
        P(bx(0.056, 0.2, 0.04), olive, 0, -0.16, -0.005),
        P(bx(0.04, 0.065, 0.26), metal2, 0, -0.13, -0.14, 0.08),
        P(bx(0.042, 0.07, 0.03), gripC, 0, -0.15, -0.27, 0.08),
        P(bx(0.04, 0.06, 0.14), gripC, 0, 0.03, -0.08, 0.28),
        P(bx(0.035, 0.05, 0.12), gripC, 0, -0.3, -0.055, 0.15),
        P(bx(0.032, 0.26, 0.045), metal2, 0, 0.18, 0.055),
        P(bx(0.04, 0.05, 0.14), gripC, 0, 0.3, 0.01),
        P(bx(0.034, 0.06, 0.065), metal, 0, -0.14, 0.11),
        P(cylG(0.02, 0.02, 0.015, 10), '#7f1d1d', 0, -0.175, 0.11),
        ...trigger(-0.01, -0.045),
      ];
    case 'sniper':
      return [
        P(cylG(0.017, 0.017, 0.72, 10), metal, 0, -0.56, 0.055),
        P(cylG(0.026, 0.026, 0.09, 10), metal2, 0, -0.9, 0.055),
        P(bx(0.05, 0.26, 0.095), metal, 0, -0.05, 0.03),
        P(bx(0.052, 0.44, 0.125), olive, 0, 0.19, -0.005, -0.07),
        P(bx(0.054, 0.2, 0.05), '#3c4420', 0, 0.24, 0.075, -0.07),
        P(bx(0.055, 0.05, 0.17), gripC, 0, 0.4, -0.03, -0.07),
        P(bx(0.04, 0.09, 0.13), metal2, 0, -0.1, -0.075, 0.12),
        P(cylG(0.029, 0.029, 0.21, 12), gripC, 0, -0.07, 0.135),
        P(cylG(0.034, 0.034, 0.03, 12), metal, 0, -0.175, 0.135),
        P(cylG(0.026, 0.026, 0.02, 12), '#1d4e5f', 0, -0.192, 0.135),
        P(cylG(0.03, 0.03, 0.025, 12), metal, 0, 0.04, 0.135),
        P(bx(0.02, 0.03, 0.055), metal2, 0, -0.14, 0.095),
        P(bx(0.02, 0.03, 0.055), metal2, 0, 0.0, 0.095),
        P(cylG(0.011, 0.011, 0.09, 8), steel, 0.055, 0.02, 0.045, 0, 0, Math.PI / 2.4),
        P(sph(0.02), gripC, 0.095, 0.02, 0.02),
        P(cylG(0.009, 0.009, 0.3, 6), metal2, -0.07, -0.62, -0.13, 0.25, 0, 0.42),
        P(cylG(0.009, 0.009, 0.3, 6), metal2, 0.07, -0.62, -0.13, 0.25, 0, -0.42),
        ...trigger(0.03, -0.045),
      ];
    case 'rifle':
    case 'fuzil':
      return [
        P(cylG(0.016, 0.016, 0.42, 10), metal, 0, -0.52, 0.05),
        P(cylG(0.025, 0.025, 0.08, 10), metal2, 0, -0.73, 0.05),
        P(bx(0.058, 0.34, 0.075), olive, 0, -0.32, 0.028),
        P(bx(0.062, 0.05, 0.08), '#3c4420', 0, -0.42, 0.028),
        P(bx(0.062, 0.05, 0.08), '#3c4420', 0, -0.24, 0.028),
        P(bx(0.052, 0.26, 0.095), metal, 0, -0.03, 0.03),
        P(bx(0.04, 0.075, 0.19), metal2, 0, -0.09, -0.12, 0.28),
        P(bx(0.04, 0.07, 0.16), metal2, 0, -0.135, -0.225, 0.5),
        P(bx(0.04, 0.06, 0.14), gripC, 0, 0.07, -0.08, 0.3),
        P(bx(0.047, 0.28, 0.1), olive, 0, 0.23, 0.005, -0.1),
        P(bx(0.052, 0.05, 0.16), gripC, 0, 0.365, -0.02, -0.1),
        P(bx(0.02, 0.2, 0.045), metal2, 0, -0.06, 0.1),
        P(bx(0.012, 0.03, 0.075), metal, 0, -0.63, 0.095),
        P(sph(0.011), brass, 0, -0.63, 0.135),
        ...trigger(0.015, -0.045),
      ];
    default: // pistola
      return [
        P(bx(0.046, 0.21, 0.056), metal, 0, -0.1, 0.048),
        P(bx(0.048, 0.05, 0.02), metal2, 0, -0.19, 0.048),
        P(cylG(0.015, 0.015, 0.045, 8), metal2, 0, -0.22, 0.048),
        P(bx(0.04, 0.17, 0.042), metal2, 0, -0.07, 0.002),
        P(bx(0.008, 0.02, 0.03), metal, 0, -0.195, 0.088),
        P(bx(0.036, 0.025, 0.028), metal, 0, -0.012, 0.088),
        P(bx(0.02, 0.03, 0.035), metal2, 0, 0.018, 0.062, -0.4),
        P(bx(0.042, 0.075, 0.145), gripC, 0, 0.018, -0.075, 0.18),
        P(bx(0.047, 0.085, 0.022), metal2, 0, 0.038, -0.15, 0.18),
        ...trigger(-0.045, -0.045),
      ];
  }
}

export function createWeaponMesh(kind: string): THREE.Mesh {
  const key = kind === 'fuzil' ? 'rifle' : kind;
  let geo = weaponGeoCache.get(key);
  if (!geo) {
    geo = mergeParts(weaponParts(key)).geometry;
    weaponGeoCache.set(key, geo);
  }
  const mesh = new THREE.Mesh(geo, weaponMat);
  mesh.castShadow = false;
  return mesh;
}

/** Arma exposta na parede/vitrine: cano pra direita, empunhadura pra baixo. */
export function createWeaponDisplay(kind: string, scale = 1): THREE.Group {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.x = -Math.PI / 2;
  inner.add(createWeaponMesh(kind));
  outer.add(inner);
  outer.rotation.y = Math.PI / 2;
  outer.scale.setScalar(scale);
  return outer;
}

function buildWeaponGroup(kind: string): { group: THREE.Group; flash: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(createWeaponMesh(kind));
  const flash = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.24, 8),
    new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 })
  );
  flash.rotation.x = Math.PI / 2; // ponta do cone pro cano (-Y)
  flash.position.set(0, (WEAPON_MUZZLE_Y[kind] ?? -0.3) - 0.1, 0.05);
  flash.visible = false;
  group.add(flash);
  group.visible = false;
  // Posição/rotação quem manda é poseWeaponGrip (arma presa ao corpo,
  // mãos resolvidas por IK nos pontos de empunhadura — duas mãos).
  return { group, flash };
}

/** Troca o modelo da arma na mão do rig (jogador troca de arma de verdade). */
export function setRigWeapon(rig: CharacterRig, kind: string): void {
  const wasVisible = rig.weaponMesh.visible;
  const built = buildWeaponGroup(kind);
  built.group.visible = wasVisible;
  const parent = rig.weaponMesh.parent;
  if (parent) {
    parent.remove(rig.weaponMesh);
    parent.add(built.group);
  }
  rig.weaponMesh = built.group;
  rig.muzzleFlash = built.flash;
  rig.weaponKind = kind;
}

// ---- Empunhadura igual GTA V (pedido do Gilberto 17/12 19:10) ----
// Arma longa nas DUAS mãos: direita no cabo/gatilho, esquerda embaixo
// do guarda-mão/cano, cotovelos dobrados naturais. Pistola/revólver/
// faca numa mão só (direita), esquerda livre. A arma é posicionada no
// corpo e as mãos são resolvidas por IK de dois ossos (ombro+cotovelo)
// exatamente nos pontos de empunhadura — nada de mão flutuando longe
// da arma nem braço atravessando o corpo.
export type WeaponGripMode = 'mirar' | 'atirar' | 'carregar' | 'recarregar';

const SHOULDER_Y = 1.43;
const SHOULDER_X = 0.26;
const UPPER_ARM = 0.31;
const FORE_ARM = 0.32;
const ARM_DOWN = new THREE.Vector3(0, -1, 0);

function solveArmIk(
  arm: THREE.Object3D,
  foreArm: THREE.Object3D,
  side: -1 | 1,
  target: THREE.Vector3
): void {
  const shoulder = new THREE.Vector3(side * SHOULDER_X, SHOULDER_Y, 0);
  const toTarget = target.clone().sub(shoulder);
  const dist = THREE.MathUtils.clamp(toTarget.length(), 0.14, UPPER_ARM + FORE_ARM - 0.005);
  const dir = toTarget.normalize();
  const a = (UPPER_ARM * UPPER_ARM - FORE_ARM * FORE_ARM + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, UPPER_ARM * UPPER_ARM - a * a));
  // Cotovelo aponta pra baixo e pra fora (nunca atravessa o tronco)
  const pole = new THREE.Vector3(side * 0.8, -1, -0.3);
  const polePerp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const elbow = shoulder.clone().add(dir.clone().multiplyScalar(a)).add(polePerp.multiplyScalar(h));
  const upperDir = elbow.sub(shoulder).normalize();
  const foreDir = target.clone().sub(shoulder.clone().add(upperDir.clone().multiplyScalar(UPPER_ARM))).normalize();
  const qArm = new THREE.Quaternion().setFromUnitVectors(ARM_DOWN, upperDir);
  const qForeBody = new THREE.Quaternion().setFromUnitVectors(ARM_DOWN, foreDir);
  arm.quaternion.copy(qArm);
  foreArm.quaternion.copy(qArm.clone().invert().multiply(qForeBody));
}

function handLocalPos(rig: CharacterRig, side: -1 | 1): THREE.Vector3 {
  const arm = side < 0 ? rig.leftArm : rig.rightArm;
  const fore = side < 0 ? rig.leftForeArm : rig.rightForeArm;
  const hand = side < 0 ? rig.leftHand : rig.rightHand;
  const p = hand.position.clone().applyQuaternion(fore.quaternion).add(fore.position);
  return p.applyQuaternion(arm.quaternion).add(arm.position);
}

/**
 * Posiciona a arma no corpo e fecha as mãos nela.
 * `phase`: recarregar = progresso 0..1; carregar = fase do balanço
 * do andar/correr (rad). Não mexe na visibilidade (quem chama decide).
 */
export function poseWeaponGrip(rig: CharacterRig, mode: WeaponGripMode, phase = 0): void {
  const kind = rig.weaponKind;
  const long = isLongWeapon(kind);
  const foreDist = WEAPON_FORE_GRIP[kind] ?? 0.29;
  const bob = mode === 'carregar' ? Math.sin(phase) * 0.022 : 0;
  const sway = mode === 'carregar' ? Math.cos(phase) * 0.012 : 0;

  let grip: THREE.Vector3; // onde a mão direita segura (local do corpo)
  let barrel: THREE.Vector3; // pra onde o cano aponta (local do corpo)
  if (long && mode === 'mirar') {
    grip = new THREE.Vector3(0.17, 1.34, 0.46 - foreDist);
    barrel = new THREE.Vector3(-0.05, 0.01, 1);
  } else if (long && mode === 'atirar') {
    grip = new THREE.Vector3(0.17, 1.355, 0.425 - foreDist);
    barrel = new THREE.Vector3(-0.05, 0.07, 1);
  } else if (long && mode === 'recarregar') {
    grip = new THREE.Vector3(0.18, 1.27, 0.15);
    barrel = new THREE.Vector3(-0.08, -0.22, 0.97);
  } else if (long) {
    // Carregando andando/correndo/parado: diagonal no peito, duas mãos
    grip = new THREE.Vector3(0.22 + sway, 1.13 + bob, 0.17);
    barrel = new THREE.Vector3(-0.58, -0.38, 0.72);
  } else if (mode === 'mirar') {
    grip = new THREE.Vector3(0.24, 1.42, 0.52);
    barrel = new THREE.Vector3(0, 0.01, 1);
  } else if (mode === 'atirar') {
    grip = kind === 'faca'
      ? new THREE.Vector3(0.27, 1.34, 0.46)
      : new THREE.Vector3(0.24, 1.44, 0.49);
    barrel = new THREE.Vector3(0, kind === 'faca' ? 0.18 : 0.08, 1);
  } else if (mode === 'recarregar') {
    grip = new THREE.Vector3(0.25, 1.22, 0.34);
    barrel = new THREE.Vector3(-0.05, -0.35, 0.94);
  } else {
    // Pistola/revólver/faca abaixada numa mão só, andando
    grip = new THREE.Vector3(0.31 + sway, 0.97 + bob, 0.15);
    barrel = kind === 'faca'
      ? new THREE.Vector3(0.04, -0.5, 0.86)
      : new THREE.Vector3(0.08, -0.8, 0.59);
  }

  // Base da arma: cano local é -Y, topo local é +Z
  const f = barrel.normalize();
  const yAxis = f.clone().negate();
  const upHint = new THREE.Vector3(0, 1, 0);
  const zAxis = upHint.sub(yAxis.clone().multiplyScalar(upHint.dot(yAxis))).normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
  const q = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis)
  );
  const gripLocal = new THREE.Vector3(0, 0.02, kind === 'faca' ? 0 : -0.06);
  rig.weaponMesh.quaternion.copy(q);
  rig.weaponMesh.position.copy(grip).sub(gripLocal.clone().applyQuaternion(q));

  solveArmIk(rig.rightArm, rig.rightForeArm, 1, grip);

  let foreTarget: THREE.Vector3 | null = null;
  if (long) {
    const foreLocal = new THREE.Vector3(0, -foreDist, kind === 'smg' ? -0.05 : -0.03);
    foreTarget = foreLocal.applyQuaternion(q).add(rig.weaponMesh.position);
    if (mode === 'recarregar') {
      // Mão esquerda solta o guarda-mão, vai no carregador e volta
      const magLocal = new THREE.Vector3(0, -0.09, -0.2);
      const magTarget = magLocal.applyQuaternion(q).add(rig.weaponMesh.position);
      foreTarget = foreTarget.lerp(magTarget, Math.sin(THREE.MathUtils.clamp(phase, 0, 1) * Math.PI));
    }
    solveArmIk(rig.leftArm, rig.leftForeArm, -1, foreTarget);
  } else if (mode !== 'carregar') {
    // Uma mão só: esquerda livre/abaixada (não encosta na pistola)
    rig.leftArm.rotation.set(-0.18, 0, 0.08);
    rig.leftForeArm.rotation.set(-0.12, 0, 0);
  }
  rig.weaponMesh.userData.gripMode = mode;
  rig.weaponMesh.userData.gripTarget = grip;
  rig.weaponMesh.userData.foreTarget = foreTarget;
}

/** Auditoria da empunhadura: distância da mão até o ponto da arma. */
export function auditWeaponGrip(rig: CharacterRig): {
  kind: string; long: boolean; mode: string | null; visible: boolean;
  rightHandDist: number; leftHandDist: number | null;
} {
  const visible = rig.weaponMesh.visible;
  const grip = visible ? rig.weaponMesh.userData.gripTarget as THREE.Vector3 | undefined : undefined;
  const fore = visible ? rig.weaponMesh.userData.foreTarget as THREE.Vector3 | undefined : undefined;
  return {
    kind: rig.weaponKind,
    long: isLongWeapon(rig.weaponKind),
    mode: visible ? (rig.weaponMesh.userData.gripMode as string) ?? null : null,
    visible,
    rightHandDist: grip ? Math.round(handLocalPos(rig, 1).distanceTo(grip) * 1000) / 1000 : -1,
    leftHandDist: fore ? Math.round(handLocalPos(rig, -1).distanceTo(fore) * 1000) / 1000 : null,
  };
}

/**
 * Piloto/garupa de moto VISÍVEL (pedido do Gilberto 17/12 19:29:
 * "deixa os NPCs nas motos visíveis"). Corpo inteiro sentado no
 * banco, mãos no guidão resolvidas por IK, pernas abraçando a moto
 * com o pé na pedaleira. `garupa` senta atrás, mãos na cintura do
 * piloto/na alça. Requer rig com braços articulados.
 */
export function poseMotoRider(rig: CharacterRig, garupa = false): void {
  rig.weaponMesh.visible = false;
  rig.bodyGroup.position.y = -0.4; // pelve no banco (~0,95 m com o grupo)
  rig.bodyGroup.rotation.set(garupa ? 0.04 : 0.1, 0, 0);
  rig.group.position.set(0, 0.42, garupa ? -0.62 : -0.04);
  // Pernas: coxa pra frente, joelho aberto abraçando o tanque
  rig.leftLeg.rotation.set(-0.92, 0, 0.24);
  rig.rightLeg.rotation.set(-0.92, 0, -0.24);
  if (garupa) {
    // Mãos na cintura do piloto
    solveArmIk(rig.leftArm, rig.leftForeArm, -1, new THREE.Vector3(-0.24, 1.02, 0.34));
    solveArmIk(rig.rightArm, rig.rightForeArm, 1, new THREE.Vector3(0.24, 1.02, 0.34));
  } else {
    // Mãos nas manoplas do guidão (guidão em y~1,18 z~0,58 da moto)
    solveArmIk(rig.leftArm, rig.leftForeArm, -1, new THREE.Vector3(-0.32, 1.14, 0.6));
    solveArmIk(rig.rightArm, rig.rightForeArm, 1, new THREE.Vector3(0.32, 1.14, 0.6));
  }
}


/**
 * Pose de PEDALAR (v3.0): jogador visível no selim, mãos no guidão
 * e pernas girando no ritmo do pedivela (fase = ângulo do pedal).
 * O grupo do rig é posicionado pela engine sobre a bicicleta.
 */
export function posePedalar(rig: CharacterRig, pedalPhase: number, standing = false): void {
  rig.weaponMesh.visible = false;
  rig.muzzleFlash.visible = false;
  rig.bodyGroup.position.y = standing ? -0.3 : -0.42; // pelve no selim (~1,0 m)
  rig.bodyGroup.rotation.set(standing ? 0.22 : 0.14, 0, Math.sin(pedalPhase) * 0.045);
  // Mãos nas manoplas (local do corpo: guidão à frente e abaixo do ombro;
  // a engine põe o grupo a +0,50 m do chão e -0,05 m do centro da bike)
  solveArmIk(rig.leftArm, rig.leftForeArm, -1, new THREE.Vector3(-0.27, 1.02, 0.44));
  solveArmIk(rig.rightArm, rig.rightForeArm, 1, new THREE.Vector3(0.27, 1.02, 0.44));
  // Pernas acompanhando o pedal: coxa sobe/desce em oposição
  const swing = 0.55;
  rig.leftLeg.rotation.set(-0.95 + Math.sin(pedalPhase) * swing, 0, 0.14);
  rig.rightLeg.rotation.set(-0.95 + Math.sin(pedalPhase + Math.PI) * swing, 0, -0.14);
}

export function createCharacterMesh(
  style: CharacterCustomization,
  uniform?: UniformOverride,
  opts: { variant?: string; tint?: string; scale?: number; weaponKind?: string; bandana?: string; tintStrength?: number; playerStyle?: boolean; articulatedArms?: boolean; helmet?: string; deliveryBackpack?: string } = {}
): CharacterRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const animator = createRigAnimator(group);

  const outfitColors = getOutfitColors(style.outfit);
  const variant = opts.variant ?? 'character-male-a';
  const female = variant.includes('female');
  const hash = Math.abs([...(variant + (opts.tint ?? '') + style.skinTone)].reduce((a, c) => a + c.charCodeAt(0) * 7, 0));
  const skin = style.skinTone || '#b87a52';
  const shirt = uniform?.shirt ?? opts.tint ?? outfitColors.primary;
  const shirtDark = shade(shirt, 0.78);
  const pants = uniform?.pants ?? getPantsColor(style.pants);
  const shorts = !uniform && (style.pants === 'bermuda_cargo' || style.pants === 'shorts_praia' || style.pants === 'bermuda_jeans');
  const hairColor = style.hairStyle === 'nevou' ? '#e8e4da' : (style.hairColor || '#1b1817');
  // NPC: cabelo variado de verdade (curto/cacheado/careca/rabo/longo/boné)
  const npcHair = ['curto', 'cacheado', 'curto', 'careca', 'cacheado', 'bone'][hash % 6];
  const hairStyle = opts.playerStyle || uniform ? style.hairStyle : female ? (hash % 2 ? 'longo' : 'rabo') : npcHair;
  const dress = female && !uniform && !opts.playerStyle && hash % 3 === 0;

  // ---- Tronco + cabeça (1 desenho fundido) ----
  const parts: Part[] = [];
  // Pelve/quadril e tronco com forma humana (ombro largo, cintura menor)
  parts.push({ geo: cap(0.17, 0.1), color: dress ? shirtDark : pants, y: 0.95, sx: 1.12, sz: 0.78 });
  parts.push({ geo: cap(0.205, 0.3), color: shirt, y: 1.22, sx: female ? 1.02 : 1.18, sz: 0.74 });
  parts.push({ geo: sph(0.13), color: shirt, x: -0.24, y: 1.42, sx: 1, sy: 0.8, sz: 0.9 }); // ombro E
  parts.push({ geo: sph(0.13), color: shirt, x: 0.24, y: 1.42, sx: 1, sy: 0.8, sz: 0.9 }); // ombro D
  if (dress) parts.push({ geo: cylG(0.19, 0.3, 0.42, 12), color: shirt, y: 0.86, sz: 0.8 });
  // Detalhe da roupa: faixa/peito e gola (sem neon)
  parts.push({ geo: bx(0.3, 0.07, 0.02), color: shirtDark, y: 1.3, z: 0.155 });
  parts.push({ geo: cylG(0.085, 0.1, 0.06), color: shirtDark, y: 1.475, sz: 0.85 });
  if (uniform) parts.push({ geo: bx(0.34, 0.4, 0.03), color: shade(shirt, 1.12), y: 1.2, z: 0.15 }); // colete/uniforme
  // Pescoço + cabeça proporcional (altura total ~1,76 m)
  parts.push({ geo: cylG(0.055, 0.065, 0.14), color: shade(skin, 0.92), y: 1.52 });
  parts.push({ geo: sph(0.125), color: skin, y: 1.665, sx: 0.92, sy: 1.08, sz: 0.98 });
  parts.push({ geo: sph(0.085), color: skin, y: 1.585, z: 0.035, sx: 0.85, sy: 0.75, sz: 0.85 }); // queixo/maxilar
  // Rosto: olhos, sobrancelha, nariz, boca, orelhas
  for (const s of [-1, 1]) {
    parts.push({ geo: sph(0.02), color: '#ffffff', x: s * 0.045, y: 1.685, z: 0.112, sz: 0.45 });
    parts.push({ geo: sph(0.011), color: '#241a14', x: s * 0.045, y: 1.685, z: 0.128, sz: 0.4 });
    parts.push({ geo: bx(0.045, 0.01, 0.012), color: shade(hairColor, 0.9), x: s * 0.046, y: 1.725, z: 0.115, rz: s * -0.12 });
    parts.push({ geo: sph(0.028), color: shade(skin, 0.95), x: s * 0.117, y: 1.66, sx: 0.45, sy: 0.8, sz: 0.6 });
  }
  parts.push({ geo: bx(0.028, 0.05, 0.035), color: shade(skin, 0.9), y: 1.645, z: 0.122 }); // nariz
  parts.push({ geo: bx(0.05, 0.012, 0.012), color: '#8a4a3a', y: 1.588, z: 0.108 }); // boca
  // Capacete de moto (Brasil!): casco fechado com viseira, rosto aparece
  if (opts.helmet) {
    parts.push({ geo: new THREE.SphereGeometry(0.158, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.78),
      color: opts.helmet, y: 1.685, z: -0.018, sx: 0.96, sy: 1.02, sz: 1.04, rx: -0.32 });
    parts.push({ geo: bx(0.21, 0.075, 0.03), color: '#1c2733', y: 1.705, z: 0.128, rx: -0.18 }); // viseira
    parts.push({ geo: bx(0.24, 0.035, 0.2), color: shade(opts.helmet, 0.72), y: 1.565, z: 0.01 }); // queixeira/cinta
    parts.push({ geo: bx(0.05, 0.02, 0.24), color: '#e8e4da', y: 1.825, z: -0.02 }); // faixa do casco
  }
  // Mochila quadrada de entregador nas costas
  if (opts.deliveryBackpack) {
    parts.push({ geo: bx(0.48, 0.58, 0.36), color: opts.deliveryBackpack, y: 1.26, z: -0.36 });
    parts.push({ geo: bx(0.5, 0.1, 0.38), color: shade(opts.deliveryBackpack, 0.75), y: 1.58, z: -0.36 });
    parts.push({ geo: bx(0.4, 0.07, 0.02), color: '#e8e4da', y: 1.18, z: -0.55 }); // faixa refletiva
  }
  // Cabelo variado (capacete cobre: sem cabelo vazando)
  const hairCap = (r: number, y: number, sy: number, z = -0.012) =>
    parts.push({ geo: new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      color: hairColor, y, z, sx: 0.96, sy, sz: 1.0, rx: -0.18 });
  if (opts.helmet) { /* capacete no lugar do cabelo */ }
  else if (hairStyle === 'curto' || hairStyle === 'degrade') hairCap(0.132, 1.685, hairStyle === 'degrade' ? 0.72 : 0.95);
  else if (hairStyle === 'cacheado' || hairStyle === 'blackpower') {
    const R = hairStyle === 'blackpower' ? 0.165 : 0.145;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      parts.push({ geo: sph(R * 0.52), color: hairColor,
        x: Math.cos(a) * R * 0.62, y: 1.72 + (i % 3) * 0.028, z: Math.sin(a) * R * 0.62 - 0.01 });
    }
    parts.push({ geo: sph(R * 0.72), color: hairColor, y: 1.775, z: -0.01 });
  } else if (hairStyle === 'moicano') {
    hairCap(0.13, 1.685, 0.7);
    parts.push({ geo: bx(0.045, 0.13, 0.24), color: hairColor, y: 1.83, z: -0.01 });
  } else if (hairStyle === 'trancas') {
    hairCap(0.134, 1.69, 0.95);
    for (let i = -2; i <= 2; i++)
      parts.push({ geo: cylG(0.02, 0.016, 0.34, 6), color: hairColor, x: i * 0.05, y: 1.55, z: -0.115, rx: 0.12 });
  } else if (hairStyle === 'rabo' || hairStyle === 'longo') {
    hairCap(0.135, 1.69, 1.0);
    if (hairStyle === 'rabo') parts.push({ geo: cap(0.045, 0.3), color: hairColor, y: 1.52, z: -0.16, rx: 0.22 });
    else parts.push({ geo: cap(0.13, 0.34), color: hairColor, y: 1.48, z: -0.1, sx: 1.05, sz: 0.55 });
  }
  // Boné (NPC ou acessório) / capacete de uniforme / bandana da gangue
  const hatColor = uniform?.hat ?? (hairStyle === 'bone' ? ['#1e3a8a', '#b91c1c', '#14532d', '#111827'][hash % 4]
    : style.accessory === 'bone_aba' ? '#1e3a8a' : style.accessory === 'bone_vermelho' ? '#b91c1c' : null);
  if (hatColor && (uniform || hairStyle === 'bone' || opts.playerStyle)) {
    parts.push({ geo: new THREE.SphereGeometry(0.138, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      color: hatColor, y: 1.7, sx: 0.97, sy: 0.85, sz: 1.0 });
    parts.push({ geo: bx(0.17, 0.018, 0.15), color: shade(hatColor, 0.85), y: 1.715, z: 0.16 });
  }
  if (opts.bandana) {
    parts.push({ geo: cylG(0.132, 0.132, 0.07, 14), color: opts.bandana, y: 1.745, sx: 0.95, sz: 0.98 });
    parts.push({ geo: bx(0.07, 0.2, 0.025), color: shade(opts.bandana, 0.85), x: 0.1, y: 1.63, z: -0.1, rz: 0.15 });
  }
  if (opts.playerStyle && style.accessory === 'juliete') {
    parts.push({ geo: bx(0.2, 0.055, 0.03), color: '#111827', y: 1.685, z: 0.12 });
  }
  if (opts.playerStyle && style.accessory === 'corrente_ouro') {
    parts.push({ geo: new THREE.TorusGeometry(0.1, 0.016, 6, 16), color: '#d9a441', y: 1.44, z: 0.07, rx: 0.5 });
  }
  if (opts.playerStyle && style.accessory === 'mochila') {
    parts.push({ geo: bx(0.34, 0.44, 0.17), color: '#334155', y: 1.22, z: -0.24 });
    parts.push({ geo: bx(0.26, 0.2, 0.05), color: '#b45309', y: 1.12, z: -0.34 });
  }
  const torso = mergeParts(parts);
  bodyGroup.add(torso);

  // ---- Braços no ombro; quem segura arma ganha COTOVELO articulado
  // (antebraço separado) pra empunhadura de duas mãos igual GTA V.
  // Morador comum continua 1 desenho por braço (leve no Moto G9).
  const articulated = Boolean(opts.articulatedArms || opts.playerStyle);
  const makeArm = (side: -1 | 1, tattoo: boolean, watch: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
    const hand = new THREE.Object3D();
    if (!articulated) {
      const ap: Part[] = [
        { geo: cap(0.062, 0.16), color: shirt, x: side * 0.02, y: -0.14, rz: side * 0.1 },
        { geo: cap(0.05, 0.17), color: skin, x: side * 0.045, y: -0.42, rz: side * 0.08 },
        { geo: sph(0.052), color: skin, x: side * 0.055, y: -0.62, sy: 1.25, sz: 0.7 }, // mão
      ];
      if (tattoo) for (let i = 0; i < 3; i++)
        ap.push({ geo: cylG(0.054, 0.054, 0.035, 10), color: '#26303a', x: side * 0.04, y: -0.36 - i * 0.09 });
      if (watch) ap.push({ geo: cylG(0.056, 0.056, 0.04, 10), color: '#d9a441', x: side * 0.05, y: -0.55 });
      arm.add(mergeParts(ap));
      hand.position.set(side * 0.055, -0.62, 0);
      arm.add(hand);
      bodyGroup.add(arm);
      return { arm, foreArm: arm, hand };
    }
    // Braço (manga) + antebraço articulado no cotovelo + mão
    arm.add(mergeParts([
      { geo: cap(0.062, 0.16), color: shirt, x: side * 0.012, y: -0.145, rz: side * 0.06 },
      { geo: sph(0.055), color: shirt, y: -UPPER_ARM },
    ]));
    const foreArm = new THREE.Group();
    foreArm.position.set(0, -UPPER_ARM, 0);
    const fp: Part[] = [
      { geo: cap(0.05, 0.17), color: skin, x: side * 0.012, y: -0.15, rz: side * 0.05 },
      { geo: sph(0.052), color: skin, y: -FORE_ARM, sy: 1.25, sz: 0.72 }, // mão
    ];
    if (tattoo) for (let i = 0; i < 3; i++)
      fp.push({ geo: cylG(0.054, 0.054, 0.035, 10), color: '#26303a', x: side * 0.01, y: -0.08 - i * 0.09 });
    if (watch) fp.push({ geo: cylG(0.056, 0.056, 0.04, 10), color: '#d9a441', x: side * 0.012, y: -0.25 });
    foreArm.add(mergeParts(fp));
    hand.position.set(0, -FORE_ARM, 0);
    foreArm.add(hand);
    arm.add(foreArm);
    bodyGroup.add(arm);
    return { arm, foreArm, hand };
  };
  const left = makeArm(-1, false, Boolean(opts.playerStyle && style.accessory === 'relogio_ouro'));
  const right = makeArm(1, Boolean(opts.playerStyle && style.tattoo !== 'none'), false);
  const leftArm = left.arm;
  const rightArm = right.arm;

  // ---- Pernas articuladas no quadril (coxa + canela + tênis/chinelo) ----
  const shoeColors = ['#e8e4da', '#26303a', '#b03a30', '#2c5d8a'];
  const shoe = shoeColors[hash % shoeColors.length];
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.11, 0.94, 0);
    const legColor = dress ? skin : pants;
    const lp: Part[] = [
      { geo: cap(0.082, 0.26), color: legColor, y: -0.22 },
      { geo: cap(0.06, 0.26), color: shorts || dress ? skin : pants, y: -0.62 },
      { geo: bx(0.11, 0.07, 0.26), color: shoe, y: -0.885, z: 0.045 }, // tênis
      { geo: bx(0.115, 0.03, 0.27), color: '#f2efe8', y: -0.925, z: 0.045 }, // sola: fundo em y=0 do grupo, pé EXATO no chão
    ];
    leg.add(mergeParts(lp));
    bodyGroup.add(leg);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Arma presa ao corpo (poseWeaponGrip posiciona e fecha as mãos nela)
  const weaponKind = opts.weaponKind ?? 'pistola';
  const builtWeapon = buildWeaponGroup(weaponKind);
  const weaponMesh = builtWeapon.group;
  const muzzleFlash = builtWeapon.flash;
  bodyGroup.add(weaponMesh);

  group.add(createContactShadowDisc(0.5));
  const heightVar = opts.playerStyle ? 1 : 0.965 + (hash % 7) * 0.011; // 1,70–1,82 m
  group.scale.setScalar((opts.scale ?? 1) * heightVar);

  const rig: CharacterRig = {
    group, bodyGroup, torso, leftArm, rightArm,
    leftForeArm: left.foreArm, rightForeArm: right.foreArm,
    leftHand: left.hand, rightHand: right.hand,
    leftLeg, rightLeg, weaponMesh, muzzleFlash, weaponKind, animator,
  };
  if (articulated) poseWeaponGrip(rig, 'carregar');
  return rig;
}


const NPC_UNIFORMS: Partial<
  Record<NPCEntityState['role'], UniformOverride>
> = {
  medico: { shirt: '#f8fafc', pants: '#0f766e' },
  enfermeiro: { shirt: '#a5f3fc', pants: '#155e75', hat: '#f8fafc' },
  paramedico: { shirt: '#f8fafc', pants: '#0f766e', hat: '#dc2626' },
  bombeiro: { shirt: '#b91c1c', pants: '#7f1d1d', hat: '#facc15' },
  policial: { shirt: '#1e293b', pants: '#0f172a', hat: '#1e3a8a' },
  trabalhador: { shirt: '#f97316', pants: '#334155', hat: '#facc15' },
};

export function createNpcMesh(npc: NPCEntityState): CharacterRig {
  // Gangue: camisa + bandana da cor do grupo (vermelho no Morro, azul na Feira)
  const uniform = npc.gang ? undefined : NPC_UNIFORMS[npc.role];
  const hash = Math.abs([...npc.id].reduce((a, c) => a + c.charCodeAt(0), 0));
  const variant =
    npc.role === 'trabalhador'
      ? 'character-worker'
      : CHAR_VARIANTS[hash % CHAR_VARIANTS.length];
  const isCitizen =
    npc.role === 'cidadao' || npc.role === 'comerciante' || npc.role === 'paciente';
  return createCharacterMesh(
    {
      skinTone: npc.skinTone,
      hairStyle: 'curto',
      hairColor: ['#171413', '#2c1c10', '#4a2f1a', '#0d0d0d', '#6b4a2b'][hash % 5],
      outfit: 'camisa_floral',
      pants: (['bermuda_cargo', 'jeans_azul', 'calca_preta', 'shorts_praia', 'bermuda_jeans'] as const)[hash % 5],
      accessory: 'none',
      tattoo: 'none',
    },
    uniform,
    {
      variant,
      tint: npc.gang ? npc.shirtColor : isCitizen ? npc.shirtColor : undefined,
      weaponKind: npc.weaponKind ?? (npc.role === 'policial' ? 'pistola' : undefined),
      articulatedArms: Boolean(npc.gang || npc.role === 'policial'),
      bandana: npc.gang ? npc.shirtColor : undefined,
      tintStrength: npc.gang ? 0.18 : undefined,
    }
  );
}

export function createPalmTreeGroup(): THREE.Group {
  // Palmeira REAL: Kenney Nature Kit tree-palm (CC0), clonada barata.
  const g = new THREE.Group();
  void cloneRealModel('tree-palm').then((model) => {
    if (!model) return;
    model.scale.setScalar(4.4);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    g.add(model);
  });
  return g;
}

export function createMiranteLandmark(): THREE.Group {
  // Iconic Brazilian hillside monument overlooking the city
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.65 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 5, 8), stoneMat);
  base.position.y = 2.5;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 9.5, 8), stoneMat);
  torso.position.y = 9.5;
  const arms = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.35, 1.35), stoneMat);
  arms.position.y = 12.6;
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 10), stoneMat);
  head.position.y = 15.0;
  g.add(base, torso, arms, head);
  return g;
}
