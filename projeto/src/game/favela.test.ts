import test from 'node:test';
import assert from 'node:assert/strict';
import {
  favelaGroundHeightAt,
  groundHeightAt,
  isEnterableLocation,
  regionAt,
  canStepTo,
  resolveBuildingCollisions,
  searchLocations,
} from './worldLogic';
import { bulletBlocked } from './physics';
import { FAVELA, FAVELA_HOUSES, WORLD_LOCATIONS } from './worldData';

test('favela Morro da Esperança: região, GPS e vendinha acháveis', () => {
  assert.equal(regionAt(190, -92)?.name, 'Morro da Esperança');
  assert.equal(regionAt(190, -20)?.name, 'Morro da Esperança');
  assert.equal(searchLocations('favela').some((l) => l.id === 'morro_esperanca'), true);
  assert.equal(searchLocations('Morro').some((l) => l.id === 'vendinha_morro'), true);
  const morro = WORLD_LOCATIONS.find((l) => l.id === 'morro_esperanca')!;
  assert.equal(isEnterableLocation(morro), false);
  assert.ok(FAVELA_HOUSES.length >= 40, `casinhas empilhadas: ${FAVELA_HOUSES.length}`);
});

test('escadaria sobe da base até a laje mirante sem buraco', () => {
  assert.equal(groundHeightAt(190, -46), 0.14); // rua da base
  let prev = -1;
  for (let z = -46; z >= -112; z -= 2) {
    const y = groundHeightAt(190, z);
    assert.ok(y >= prev, `escadaria sobe em z=${z}: ${y} >= ${prev}`);
    assert.ok(y - prev < 1.2, `degrau suave em z=${z}`);
    prev = y;
  }
  assert.ok(Math.abs(groundHeightAt(190, -110) - FAVELA.stairTopY) < 0.01);
  assert.equal(groundHeightAt(190, -114), 12.8);
});

test('becos em cada nível têm piso plano ligando na escadaria', () => {
  for (const beco of FAVELA.becos) {
    assert.equal(groundHeightAt(160, beco.z), beco.y + 0.065); // topo do piso do beco
    assert.equal(groundHeightAt(220, beco.z), beco.y + 0.065);
    assert.ok(Math.abs(groundHeightAt(190, beco.z) - beco.y) < 0.35);
  }
  assert.equal(favelaGroundHeightAt(0, 0), null);
});

test('casinha sólida abaixo da laje, beco e escadaria livres', () => {
  const house = FAVELA_HOUSES[3];
  const inside = resolveBuildingCollisions(house.x, house.z, 0.55, undefined, undefined, house.baseY);
  assert.equal(inside.collided, true);
  // em cima da laje pode andar
  const roof = resolveBuildingCollisions(
    house.x, house.z, 0.55, undefined, undefined, house.baseY + house.h + 0.25
  );
  assert.equal(roof.collided, false);
  assert.equal(groundHeightAt(house.x, house.z), house.baseY + house.h + 0.25);
  // caminho principal livre: entrada -> base -> escadaria -> becos -> topo
  for (const [x, z] of [[190, -14], [190, -42], [190, -62], [170, -62], [190, -78], [215, -94], [190, -110]] as const) {
    const res = resolveBuildingCollisions(x, z, 0.55, undefined, undefined, groundHeightAt(x, z));
    assert.equal(res.collided, false, `passagem livre em ${x},${z}`);
  }
  // cerca da quadra sólida, portão leste livre
  assert.equal(resolveBuildingCollisions(159, -36, 0.55).collided, true);
  assert.equal(resolveBuildingCollisions(172, -25, 0.55).collided, false);
});

test('tiro para na parede da casinha da favela', () => {
  const house = FAVELA_HOUSES.find((h) => h.baseY === 3.2)!;
  const y = house.baseY + 1.3;
  assert.equal(
    bulletBlocked(house.x, house.z + house.d / 2 + 6, house.x, house.z, y),
    true
  );
  // pelo beco (sem casa no caminho) o tiro passa
  assert.equal(bulletBlocked(160, -62, 175, -62, 3.2 + 1.3), false);
});

test('sem caminho nao sobe parede/telhado/terraco (video do Gilberto)', () => {
  const house = FAVELA_HOUSES.find((h) => h.baseY === 0)!;
  // do beco/rua no nivel da base, o telhado da casinha nao e degrau
  assert.equal(canStepTo(0, house.x, house.z), false);
  // escadaria e beco sobem suave
  assert.equal(canStepTo(0, 190, -48), true);
  assert.equal(canStepTo(3.2, 170, -62), true);
  // checkpoint: passagem central livre, guarita solida
  assert.equal(resolveBuildingCollisions(190, -13, 1.45, undefined, undefined, 0).collided, false);
  assert.equal(resolveBuildingCollisions(183.2, -17, 0.55, undefined, undefined, 0).collided, true);
  // mureta fecha o lado da escadaria, vao do beco livre
  assert.equal(resolveBuildingCollisions(185.1, -70, 0.55, undefined, undefined, 3.2).collided, true);
  assert.equal(resolveBuildingCollisions(185.1, -62, 0.55, undefined, undefined, 3.2).collided, false);
});
