import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bulletBlocked,
  collidersNear,
  fallDamage,
  isSwimmingDepth,
  resolveCircleColliders,
  waterAt,
} from './physics';
import { groundHeightAt, housePrice, resolveBuildingCollisions } from './worldLogic';
import { WORLD_LOCATIONS } from './worldData';

test('árvore/palmeira sólida: personagem não atravessa o tronco', () => {
  const cols = collidersNear(8, 8); // palmeira da avenida em (8,8)
  const palm = cols.find((c) => Math.abs(c.x - 8) < 0.1 && Math.abs(c.z - 8) < 0.1);
  assert.ok(palm, 'palmeira tem colisor');
  const res = resolveCircleColliders(8.2, 8, 0.55, 0, cols);
  assert.equal(res.collided, true);
  assert.ok(Math.hypot(res.x - 8, res.z - 8) >= 0.55 + palm.r - 0.01);
  // voando por cima da copa não bate
  const over = resolveCircleColliders(8, 8, 0.55, palm.topY + 2, cols);
  assert.equal(over.collided, false);
});

test('parede de prédio sólida e porta fechada bloqueia', () => {
  const loc = WORLD_LOCATIONS.find((l) => l.id === 'mercadinho')!;
  // na parede do fundo: empurrado pra fora dela
  const wall = resolveBuildingCollisions(loc.x, loc.z - loc.depth / 2, 0.55, [loc], new Set());
  assert.equal(wall.collided, true);
  assert.ok(Math.abs(wall.z - (loc.z - loc.depth / 2)) >= 0.5);
});

test('água do rio e do mar com profundidade pra nadar', () => {
  const river = waterAt(300, 620);
  assert.equal(river.kind, 'rio');
  assert.ok(isSwimmingDepth(river.depth));
  assert.ok(river.currentX > 0, 'correnteza leve');
  const sea = waterAt(2150, 1720); // oceano de Porto das Palmeiras
  assert.equal(sea.kind, 'mar');
  assert.ok(isSwimmingDepth(sea.depth));
  const dry = waterAt(0, 0);
  assert.equal(dry.surfaceY, null);
  const bridge = waterAt(0, 620); // em cima da ponte não nada
  assert.equal(bridge.kind, null);
});

test('tiro bate na parede e na árvore, não atravessa', () => {
  const loc = WORLD_LOCATIONS.find((l) => Math.abs(l.x) < 100 && Math.abs(l.z) < 100 && l.id !== 'aeroporto')!;
  const y = groundHeightAt(loc.x, loc.z) + 1.4;
  assert.equal(
    bulletBlocked(loc.x - loc.width / 2 - 6, loc.z, loc.x + loc.width / 2 + 6, loc.z, y),
    true
  );
  // tiro alto por cima do telhado passa
  assert.equal(
    bulletBlocked(loc.x - loc.width / 2 - 6, loc.z, loc.x + loc.width / 2 + 6, loc.z, y + loc.height + 5),
    false
  );
  assert.equal(bulletBlocked(5, 8, 11, 8, 1.4), true); // palmeira em (8,8)
});

test('dano de queda proporcional', () => {
  assert.equal(fallDamage(-5), 0);
  assert.ok(fallDamage(-16) > 0);
  assert.ok(fallDamage(-24) > fallDamage(-16));
});

test('preço de casa varia por cidade (praia mais cara que vilarejo)', () => {
  const praia = WORLD_LOCATIONS.find((l) => l.id === 'casa_praia_1')!;
  const vila = WORLD_LOCATIONS.find((l) => l.category === 'moradia' && Math.hypot(l.x, l.z) < 300)!;
  assert.ok(housePrice(praia) > housePrice(vila));
  assert.ok(housePrice(vila) > 0);
});

test('terreno da praia desce pro mar e serra sobe', () => {
  assert.ok(groundHeightAt(2150, 1720) < -1.5, 'fundo do oceano');
  assert.ok(groundHeightAt(1965, 1720) > -0.6, 'areia seca');
  assert.ok(groundHeightAt(60, -150) > 2, 'morro do mirante (fora da rodovia)');
});
