// Testes v3.2 'lod-3-niveis': LOD completo perto/meio/longe com
// histerese, distância por qualidade e objetos low-poly/billboard.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lodDistancesForTier,
  lodLevelForDistance,
  makeNpcLow,
  makeStreetPropsLow,
  makeVehicleLow,
} from './lod';
import { VERSION_MARK } from './worldData';

test('marca v3.2 lod-3-niveis', () => {
  assert.equal(VERSION_MARK, 'terra-brasil lod-3-niveis · 18/12');
});

test('qualidade muda a distância do LOD (Leve cedo, Bonito tarde)', () => {
  const leve = lodDistancesForTier(0);
  const normal = lodDistancesForTier(1);
  const bonito = lodDistancesForTier(2);
  assert.ok(leve.near < normal.near && normal.near < bonito.near);
  assert.ok(leve.mid < normal.mid && normal.mid < bonito.mid);
  assert.ok(leve.far < normal.far && normal.far < bonito.far);
});

test('níveis por distância: perto, meio, longe, some', () => {
  const d = lodDistancesForTier(1);
  assert.equal(lodLevelForDistance(10, -1, d), 0);
  assert.equal(lodLevelForDistance(d.near + 30, -1, d), 1);
  assert.equal(lodLevelForDistance(d.mid + 60, -1, d), 2);
  assert.equal(lodLevelForDistance(d.far + 200, -1, d), 3);
});

test('histerese: não pisca na fronteira andando pra frente e pra trás', () => {
  const d = lodDistancesForTier(1);
  // Saiu do perto um pouco além da fronteira: continua perto
  assert.equal(lodLevelForDistance(d.near + 4, 0, d), 0);
  // Afastou de verdade: vira meio
  assert.equal(lodLevelForDistance(d.near + 40, 0, d), 1);
  // Voltou só até a fronteira: continua meio (não alterna)
  assert.equal(lodLevelForDistance(d.near + 4, 1, d), 1);
  assert.equal(lodLevelForDistance(d.near - 4, 1, d), 1);
  // Chegou perto de verdade: volta pro completo
  assert.equal(lodLevelForDistance(d.near - 40, 1, d), 0);
  // Meio/longe também têm folga dos dois lados
  assert.equal(lodLevelForDistance(d.mid + 8, 1, d), 1);
  assert.equal(lodLevelForDistance(d.mid - 8, 2, d), 2);
});

test('escala do lugar: shopping/sertão trocam mais longe que casinha', () => {
  const d = lodDistancesForTier(1);
  const dist = d.near + 60;
  assert.equal(lodLevelForDistance(dist, -1, d, 0.8), 1); // casinha: meio
  assert.equal(lodLevelForDistance(dist, -1, d, 2.1), 0); // shopping: perto
});

function meshCount(obj: { traverse: (cb: (o: unknown) => void) => void }): number {
  let n = 0;
  obj.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) n++; });
  return n;
}

test('objetos do meio são low-poly de verdade (poucos desenhos)', () => {
  assert.ok(meshCount(makeVehicleLow('carro_gol', '#c8ccd2')) <= 8);
  assert.ok(meshCount(makeVehicleLow('moto', '#b03a30')) <= 8);
  assert.ok(meshCount(makeNpcLow('#a84a3e')) <= 4);
  assert.ok(meshCount(makeStreetPropsLow()) <= 14);
  // (sertão/praia do meio usam textura de canvas: validados no jogo rodando)
});
