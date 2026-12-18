import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groundHeightAt, vehicleGroundHeightAt, isSidewalkAt, favelaAt,
  resolveBuildingCollisions, terrainMeshHeightAt, highwayDistance,
} from './worldLogic';
import { MINI_FAVELAS, MINI_FAVELA_HOUSES, WORLD_LOCATIONS, VERSION_MARK } from './worldData';

test('marca v2.9 parede-solida', () => {
  assert.equal(VERSION_MARK, 'terra-brasil sertao-de-verdade · 18/12');
});

test('altura unica = topo desenhado (carro/pe nao afunda)', () => {
  assert.equal(groundHeightAt(0, 30), 0.1); // asfalto Vila Brasil
  assert.equal(groundHeightAt(6.75, 30), 0.16); // calcada elevada
  assert.equal(isSidewalkAt(6.75, 30), true);
  assert.equal(isSidewalkAt(0, 30), false);
  assert.equal(groundHeightAt(-68.3, 24), 0.11); // vaga hospital
  assert.equal(groundHeightAt(500, 0), 0.055); // rodovia
  assert.equal(groundHeightAt(190, -10.5), 0.18); // calcadao do Morro
  assert.equal(groundHeightAt(159, -25), 0.145); // quadra
  // grama/terra: fisica = malha desenhada (bilinear nos vertices)
  for (const [x, z] of [[320, 240], [-260, 180], [700, -500], [-900, 700]] as const) {
    assert.ok(Math.abs(groundHeightAt(x, z) - terrainMeshHeightAt(x, z)) < 0.6 ||
      favelaAt(x, z) !== null, `terreno coerente em ${x},${z}`);
  }
});

test('veiculo nunca sobe teto/laje/beco de favela', () => {
  assert.equal(vehicleGroundHeightAt(190, -62), null); // beco Morro
  assert.equal(vehicleGroundHeightAt(190, -110), null); // topo/laje
  assert.notEqual(vehicleGroundHeightAt(190, -20), null); // base
  for (const f of MINI_FAVELAS) {
    assert.equal(vehicleGroundHeightAt(f.x, f.z - 5), null, f.name);
    assert.equal(vehicleGroundHeightAt(f.x, f.z + 18), f.baseY, f.name);
  }
});

test('20 favelas: nomes unicos, fora de rua/agua/predio', () => {
  assert.equal(MINI_FAVELAS.length + 1, 20);
  const names = new Set(['Morro da Esperança', ...MINI_FAVELAS.map((f) => f.name)]);
  assert.equal(names.size, 20);
  for (const f of MINI_FAVELAS) {
    assert.ok(highwayDistance(f.x, f.z) > 55, `${f.name} longe da rodovia`);
    assert.ok(!(f.z > 560 && f.z < 680), `${f.name} fora do rio`);
    for (const loc of WORLD_LOCATIONS) {
      const d = Math.hypot(loc.x - f.x, loc.z - f.z);
      assert.ok(d > 60, `${f.name} longe de ${loc.id} (${Math.round(d)}m)`);
    }
    const houses = MINI_FAVELA_HOUSES.filter((h) => h.favelaId === f.id);
    assert.ok(houses.length >= 18, `${f.name} casinhas: ${houses.length}`);
    assert.equal(favelaAt(f.x, f.z), f.name);
  }
});

test('barricada barra carro, deixa pedestre/moto no gap', () => {
  // Morro da Esperanca z=-17, gap x 187,2..188,8
  assert.equal(resolveBuildingCollisions(192, -9.5, 1.45, undefined, undefined, 0.14).collided, true);
  assert.equal(resolveBuildingCollisions(188, -9.5, 0.45, undefined, undefined, 0.14).collided, false);
  for (const f of MINI_FAVELAS.slice(0, 5)) {
    assert.equal(
      resolveBuildingCollisions(f.x + 2.6, f.z + 23, 1.45, undefined, undefined, f.baseY).collided,
      true, `barricada ${f.name}`);
    assert.equal(
      resolveBuildingCollisions(f.x - 1.8, f.z + 23, 0.45, undefined, undefined, f.baseY).collided,
      false, `gap ${f.name}`);
  }
});

test('parede de casinha mini-favela solida abaixo da laje', () => {
  const h = MINI_FAVELA_HOUSES[0];
  assert.equal(
    resolveBuildingCollisions(h.x, h.z, 0.5, undefined, undefined, h.baseY).collided, true);
  assert.equal(
    resolveBuildingCollisions(h.x, h.z, 0.5, undefined, undefined, h.baseY + h.h + 0.25).collided,
    false);
});
