import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamageToPlayer,
  applyShopPurchase,
  computeCharacterPose,
  computeNpcRoutine,
  cycleRadioStation,
  generateDynamicMission,
  doorwayFor,
  groundHeightAt,
  isEnterableLocation,
  isInsideLocation,
  isOnHighway,
  regionAt,
  biomeAt,
  isOnRoad,
  performRobbery,
  resolveBuildingCollisions,
  searchLocations,
  shouldPoliceExitVehicle,
  tickWantedDecay,
} from './worldLogic';
import {
  DEFAULT_PROFILE,
  RADIO_STATIONS,
  SHOP_CATALOG,
  WORLD_LOCATIONS,
} from './worldData';

test('searchLocations finds Brazilian shops, bank, hospital, and style venues', () => {
  const banco = searchLocations('Banco do Brasil');
  assert.equal(banco.length, 1);
  assert.equal(banco[0].id, 'banco');

  const gas = searchLocations('gás');
  assert.equal(gas.some((l) => l.id === 'valegas'), true);

  const estilo = searchLocations('', 'estilo');
  assert.ok(estilo.length >= 4); // roupas, acessorios, barbearias, tatuagens
});

test('groundHeightAt and road checks match city geography', () => {
  assert.equal(groundHeightAt(0, 0), 0.1); // topo do asfalto desenhado (v2.7)
  assert.ok(groundHeightAt(60, -150) > 2); // morro fora da rodovia
  assert.ok(groundHeightAt(30, 125) < 0);
  assert.equal(isOnRoad(0, 10), true);
  assert.equal(isOnRoad(25, 25), false);
});

test('resolveBuildingCollisions pushes player outside solid buildings', () => {
  // parede da casa/loja é sólida (casa agora é entrávvel pela porta do dono)
  const banco = WORLD_LOCATIONS.find((l) => l.id === 'casa_dona_cida')!;
  const res = resolveBuildingCollisions(banco.x, banco.z - banco.depth / 2, 0.6, [banco], new Set());
  assert.equal(res.collided, true);
  assert.ok(Math.abs(res.z - (banco.z - banco.depth / 2)) >= 0.55);
});

test('applyShopPurchase updates cash, customization, armor, and prevents broke purchases', () => {
  const hairItem = SHOP_CATALOG.find((i) => i.id === 'hair_nevou')!;
  const res1 = applyShopPurchase(DEFAULT_PROFILE, hairItem);
  assert.equal(res1.success, true);
  assert.equal(res1.updatedProfile.customization.hairStyle, 'nevou');
  assert.equal(res1.updatedProfile.cash, DEFAULT_PROFILE.cash - hairItem.price);

  // Re-equipping owned item is free
  const resFree = applyShopPurchase(res1.updatedProfile, hairItem);
  assert.equal(resFree.success, true);
  assert.equal(resFree.updatedProfile.cash, res1.updatedProfile.cash);

  // Insufficient funds check
  const broke = { ...DEFAULT_PROFILE, cash: 10 };
  const fail = applyShopPurchase(broke, hairItem);
  assert.equal(fail.success, false);
});

test('performRobbery pays out, escalates wanted stars, and enforces cooldown', () => {
  const banco = WORLD_LOCATIONS.find((l) => l.id === 'banco')!;
  const r1 = performRobbery(DEFAULT_PROFILE, banco, {}, 100, 0.5);
  assert.equal(r1.success, true);
  assert.ok(r1.payout >= banco.robPayoutMin && r1.payout <= banco.robPayoutMax);
  assert.equal(r1.updatedProfile.wantedStars, 3);
  assert.equal(r1.updatedProfile.totalRobberies, 1);

  // Cooldown blocks immediate second robbery
  const r2 = performRobbery(r1.updatedProfile, banco, r1.updatedCooldowns, 110, 0.5);
  assert.equal(r2.success, false);
  assert.equal(r2.payout, 0);
});

test('applyDamageToPlayer absorbs partial damage with armor and reaches 0 HP', () => {
  const p = { ...DEFAULT_PROFILE, hp: 50, armor: 40 };
  const damaged = applyDamageToPlayer(p, 40);
  assert.ok(damaged.armor < 40);
  assert.ok(damaged.hp < 50 && damaged.hp > 0);

  const lethal = applyDamageToPlayer({ ...DEFAULT_PROFILE, hp: 20, armor: 0 }, 30);
  assert.equal(lethal.hp, 0);
});

test('tickWantedDecay reduces stars when police are not nearby', () => {
  const wanted = { ...DEFAULT_PROFILE, wantedStars: 2, wantedDecayTimer: 1 };
  const held = tickWantedDecay(wanted, 5, true);
  assert.equal(held.wantedStars, 2);

  const cleared = tickWantedDecay(wanted, 2, false);
  assert.equal(cleared.wantedStars, 1);
});

test('economy tracks totalEarned from robberies and totalSpent from shop purchases', () => {
  const banco = WORLD_LOCATIONS.find((l) => l.id === 'banco')!;
  const robbed = performRobbery(DEFAULT_PROFILE, banco, {}, 200, 0.5);
  assert.equal(robbed.updatedProfile.totalEarned, robbed.payout);

  const outfit = SHOP_CATALOG.find((i) => i.id === 'outfit_jaqueta_preta')!;
  const bought = applyShopPurchase(robbed.updatedProfile, outfit);
  assert.equal(bought.updatedProfile.totalSpent, outfit.price);
});

test('generateDynamicMission creates valid multi-step dynamic Brazilian missions', () => {
  const m0 = generateDynamicMission(0);
  const m1 = generateDynamicMission(1);
  const m2 = generateDynamicMission(2);
  assert.ok(m0.steps.length === 2 && m0.rewardCash > 0);
  assert.ok(m1.steps.length === 2 && m1.title.includes('Frete Rápido'));
  assert.ok(m2.steps.some((s) => s.kind === 'fly'));
});

test('computeNpcRoutine transitions pedestrians and police accurately', () => {
  assert.equal(computeNpcRoutine('policial', 0, 20, false, 0.5), 'patrulhando');
  assert.equal(computeNpcRoutine('policial', 2, 20, false, 0.5), 'perseguindo');
  assert.equal(computeNpcRoutine('cidadao', 0, 10, true, 0.5), 'assustado');
  assert.equal(computeNpcRoutine('cidadao', 0, 10, false, 0.8), 'comprando');
  assert.equal(computeNpcRoutine('cidadao', 0, 10, false, 0.1), 'conversando');
  assert.equal(computeNpcRoutine('cidadao', 0, 10, false, 0.5), 'passeando');
});

test('computeCharacterPose drives crouch, run, aim, shoot, rob, and vehicle exit animations', () => {
  const crouch = computeCharacterPose('agachar', 0, 0, false);
  assert.ok(crouch.bodyOffsetY < -0.2);

  const run = computeCharacterPose('correr', 1.2, 0, true);
  const walk = computeCharacterPose('andar', 1.2, 0, true);
  assert.ok(Math.abs(run.leftLegX) > Math.abs(walk.leftLegX));

  const aim = computeCharacterPose('mirar', 0, 0, false);
  assert.equal(aim.showWeapon, true);
  assert.ok(aim.rightArmX < -1.2);

  const shoot = computeCharacterPose('atirar', 0, 0.1, false);
  assert.ok(shoot.rightArmX < aim.rightArmX);

  const rob = computeCharacterPose('roubar', 0, 0.2, false);
  assert.ok(rob.leftArmX < -0.9 && rob.rightArmX < -0.9);

  const exit = computeCharacterPose('sair_veiculo', 0, 0.5, false);
  assert.ok(exit.bodyOffsetY > 0.1);
});

test('cycleRadioStation switches Brazilian FM stations and wraps cleanly', () => {
  const next = cycleRadioStation(RADIO_STATIONS[0].id, 1);
  assert.equal(next.id, RADIO_STATIONS[1].id);
  const prev = cycleRadioStation(RADIO_STATIONS[0].id, -1);
  assert.equal(prev.id, RADIO_STATIONS[RADIO_STATIONS.length - 1].id);
});

test('shouldPoliceExitVehicle triggers when wanted player is close and outside', () => {
  assert.equal(shouldPoliceExitVehicle(2, 12, false, false), true);
  assert.equal(shouldPoliceExitVehicle(0, 12, false, false), false);
  assert.equal(shouldPoliceExitVehicle(2, 28, false, false), false);
  assert.equal(shouldPoliceExitVehicle(2, 12, true, false), false);
  assert.equal(shouldPoliceExitVehicle(2, 12, false, true), false);
});

test('computeCharacterPose drives the normal jump animation', () => {
  const jumpApex = computeCharacterPose('pular', 0, 0.5, true);
  assert.ok(jumpApex.bodyOffsetY > 0.1);
  assert.ok(jumpApex.leftArmX < -1.5 && jumpApex.rightArmX < -1.5);
  // Pulo normal: sem giro completo do corpo
  assert.ok(Math.abs(jumpApex.bodyPitch) < 0.5);
});




test('lojas, serviços e casas são entrávveis; aeroporto não', () => {
  const byId = (id: string) => WORLD_LOCATIONS.find((l) => l.id === id)!;
  for (const id of ['mercadinho', 'hospital', 'bombeiros', 'oficina', 'posto', 'correios', 'escola', 'sine', 'banco', 'delegacia']) {
    assert.equal(isEnterableLocation(byId(id)), true, id);
  }
  assert.equal(isEnterableLocation(byId('casa_dona_cida')), true); // porta só pro dono (engine)
  assert.equal(isEnterableLocation(byId('aeroporto')), false);
});

test('porta automática: fechada bloqueia, aberta deixa entrar, parede bloqueia', () => {
  const loc = WORLD_LOCATIONS.find((l) => l.id === 'mercadinho')!;
  const d = doorwayFor(loc);
  const outside = { x: d.doorX + d.outX * 1.2, z: d.doorZ + d.outZ * 1.2 };
  // tentando atravessar o vão com a porta fechada: continua fora
  const closed = resolveBuildingCollisions(d.doorX, d.doorZ, 0.55, [loc], new Set());
  assert.equal(isInsideLocation(loc, closed.x, closed.z), false);
  // porta aberta: passa pro dentro
  const open = resolveBuildingCollisions(
    d.doorX - d.outX * 1.2, d.doorZ - d.outZ * 1.2, 0.55, [loc], new Set([loc.id])
  );
  assert.equal(isInsideLocation(loc, open.x, open.z), true);
  // parede lateral da frente bloqueia mesmo com porta aberta
  const wallX = d.doorX + d.outZ * 4;
  const wallZ = d.doorZ - d.outX * 4;
  const wall = resolveBuildingCollisions(wallX, wallZ, 0.55, [loc], new Set([loc.id]));
  assert.equal(isInsideLocation(loc, wall.x, wall.z), false);
  // veículo (raio grande) não entra nem com porta aberta
  const car = resolveBuildingCollisions(loc.x, loc.z, 1.45, [loc], new Set([loc.id]));
  assert.equal(isInsideLocation(loc, car.x, car.z), false);
  void outside;
});

test('mapa grande 6.000x6.000: cidades brasileiras, rodovias, rio e biomas', () => {
  assert.equal(regionAt(0, 0)?.name, 'Vila Brasil');
  assert.equal(regionAt(1820, 1720)?.name, 'Porto das Palmeiras');
  assert.equal(regionAt(-1820, -1720)?.name, 'Santa Rita do Sertão');
  assert.equal(regionAt(-1720, 1620)?.name, 'Serra Verde');
  assert.equal(regionAt(900, -30)?.name, 'Vila Esperança');
  assert.equal(isOnHighway(1000, 0), true);
  assert.equal(isOnHighway(1900, 900), true);
  assert.equal(isOnHighway(1000, 500), false);
  assert.equal(biomeAt(1500, -1500), 'caatinga');
  assert.equal(biomeAt(-900, -1500), 'serra');
  assert.equal(biomeAt(-1820, -1720), 'caatinga'); // Sertão do Açude
  assert.equal(biomeAt(-1500, 1200), 'floresta');
  assert.equal(biomeAt(500, 620), 'rio');
  // rodovia plana, rio fundo, ponte plana
  assert.ok(Math.abs(groundHeightAt(1000, 0)) < 0.5);
  assert.ok(groundHeightAt(500, 620) < -1);
  assert.ok(Math.abs(groundHeightAt(0, 620)) < 0.5);
  // lojas das cidades novas existem e são entrávveis
  for (const id of ['mercadinho_praia', 'mercadinho_sertao', 'mercadinho_serra', 'posto_esperanca']) {
    const loc = WORLD_LOCATIONS.find((l) => l.id === id)!;
    assert.equal(isEnterableLocation(loc), true, id);
  }
});
