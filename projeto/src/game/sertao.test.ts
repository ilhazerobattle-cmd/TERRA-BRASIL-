// Testes v3.1 'sertao-de-verdade': caatinga no Sertão do Açude,
// sem árvore-bola, açude no nível do chão e colisão do sertão.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACUDE_SERTAO, biomeAt, groundHeightAt, sertaoDryness } from './worldLogic';
import { SERTAO_ROCKS, SERTAO_TAIPA, collidersNear, vegetationSpots, waterAt } from './physics';
import { VERSION_MARK } from './worldData';

test('marca v3.1 sertao-de-verdade', () => {
  assert.equal(VERSION_MARK, 'terra-brasil sertao-de-verdade · 18/12');
});

test('sertão é caatinga com transição gradual', () => {
  assert.equal(biomeAt(-1820, -1720), 'caatinga');
  assert.equal(biomeAt(ACUDE_SERTAO.x, ACUDE_SERTAO.z), 'caatinga');
  assert.ok(sertaoDryness(-1820, -1720) > 0.95);
  const meio = sertaoDryness(-1200, -1200);
  assert.ok(meio > 0 && meio < 1, `transição gradual: ${meio}`);
  assert.equal(sertaoDryness(0, 0), 0);
});

test('nenhuma vegetação de árvore/pedra gigante no sertão', () => {
  // Pedaços que cobrem o sertão (300 m cada)
  for (let cx = 2; cx <= 5; cx++) {
    for (let cz = 2; cz <= 5; cz++) {
      for (const spot of vegetationSpots(cx, cz)) {
        if (sertaoDryness(spot.x, spot.z) > 0.45) {
          assert.equal(spot.biome, 'caatinga', `blob em ${spot.x},${spot.z}`);
        }
        const ex = (spot.x - ACUDE_SERTAO.x) / ACUDE_SERTAO.rx;
        const ez = (spot.z - ACUDE_SERTAO.z) / ACUDE_SERTAO.rz;
        assert.ok(ex * ex + ez * ez >= 1, 'nada plantado dentro do açude');
      }
    }
  }
  for (const rock of SERTAO_ROCKS) assert.ok(rock.r <= 0.95, 'pedra em escala normal');
});

test('açude no nível do chão, com água nadável e fundo abaixo', () => {
  const centro = waterAt(ACUDE_SERTAO.x, ACUDE_SERTAO.z);
  assert.equal(centro.surfaceY, ACUDE_SERTAO.waterY);
  assert.ok(centro.depth > 0.5, `profundidade ${centro.depth}`);
  assert.ok(groundHeightAt(ACUDE_SERTAO.x, ACUDE_SERTAO.z) < ACUDE_SERTAO.waterY);
  // Margem: fora da elipse não é água e o chão é pisável
  const margem = waterAt(ACUDE_SERTAO.x + ACUDE_SERTAO.rx + 8, ACUDE_SERTAO.z);
  assert.equal(margem.surfaceY, null);
});

test('pedra, taipa e cerca do sertão são sólidos; porteira aberta', () => {
  const rock = SERTAO_ROCKS[0];
  assert.ok(collidersNear(rock.x, rock.z, 4).some((c) => c.kind === 'pedra'));
  const casa = SERTAO_TAIPA[0];
  assert.ok(collidersNear(casa.x, casa.z, 8).length >= 4, 'taipa sólida');
  assert.ok(collidersNear(-1918, -1650, 6).some((c) => Math.abs(c.x + 1918) < 0.5), 'cerca sólida');
  const porteira = collidersNear(-1918, -1694, 3)
    .filter((c) => Math.abs(c.x + 1918) < 0.5 && Math.abs(c.z + 1694) < 3);
  assert.equal(porteira.length, 0, 'porteira continua aberta');
});
