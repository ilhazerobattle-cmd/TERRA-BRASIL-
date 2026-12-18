import test from 'node:test';
import assert from 'node:assert/strict';
import { groundHeightAt, resolveBuildingCollisions, doorwayFor } from './worldLogic';
import { bulletBlocked } from './physics';
import { WORLD_LOCATIONS, VERSION_MARK } from './worldData';

test('marca v3.0 estudante-seja (auditorias parede-solida seguem)', () => {
  assert.equal(VERSION_MARK, 'terra-brasil sertao-de-verdade · 18/12');
});

test('aeroporto: torre solida, patio/heliponto abertos (video v2.8)', () => {
  // Torre de controle (96,-60) barra a pe e de carro
  assert.equal(resolveBuildingCollisions(96, -60, 0.55, undefined, undefined, 0.12).collided, true);
  assert.equal(resolveBuildingCollisions(93.8, -60, 1.45, undefined, undefined, 0.12).collided, true);
  // Patio, heliponto e pista: entrada livre (sem parede invisivel)
  assert.equal(resolveBuildingCollisions(86, -28, 0.55, undefined, undefined, 0.12).collided, false);
  assert.equal(resolveBuildingCollisions(88, -42, 0.55, undefined, undefined, 0.12).collided, false);
  assert.equal(resolveBuildingCollisions(80, -20, 1.45, undefined, undefined, 0.12).collided, false);
  // Chao do pad = topo desenhado
  assert.equal(groundHeightAt(88, -42), 0.12);
  assert.equal(groundHeightAt(86, -28), 0.12);
  // Tiro nao atravessa a torre, atravessa o patio aberto
  assert.equal(bulletBlocked(90, -60, 102, -60, 1.5), true);
  assert.equal(bulletBlocked(80, -28, 92, -28, 1.5), false);
});

test('auditoria: parede de todo predio grande barra (porta fechada)', () => {
  for (const loc of WORLD_LOCATIONS) {
    if (loc.id === 'aeroporto' || loc.id === 'morro_esperanca') continue;
    const d = doorwayFor(loc);
    // Ponto na parede da fachada, longe do vao da porta
    const u = Math.min(d.halfFacade - 0.6, 3.2);
    const wx = loc.x + d.outX * d.frontDist + d.outZ * u;
    const wz = loc.z + d.outZ * d.frontDist - d.outX * u;
    const res = resolveBuildingCollisions(wx, wz, 0.55, [loc], new Set(), 0.14);
    assert.equal(res.collided, true, `${loc.id} fachada atravessavel`);
    // Carro nunca entra (predio solido pra veiculo)
    const car = resolveBuildingCollisions(loc.x, loc.z, 1.45, [loc], new Set([loc.id]), 0.1);
    assert.equal(car.collided, true, `${loc.id} carro atravessa`);
  }
});
