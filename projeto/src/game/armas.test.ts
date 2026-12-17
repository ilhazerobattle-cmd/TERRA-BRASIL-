import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShopPurchase, getShopItemsByType, searchLocations } from './worldLogic';
import { DEFAULT_PROFILE, WORLD_LOCATIONS } from './worldData';

test('Casa das Armas: achável no GPS/busca e catálogo próprio', () => {
  const loc = WORLD_LOCATIONS.find((l) => l.id === 'loja_armas')!;
  assert.equal(loc.shopType, 'armas');
  assert.equal(searchLocations('armas').some((l) => l.id === 'loja_armas'), true);
  assert.equal(searchLocations('Casa das Armas').some((l) => l.id === 'loja_armas'), true);
  const items = getShopItemsByType('armas');
  assert.deepEqual(
    items.map((i) => i.id).sort(),
    [
      'arma_colete', 'arma_colete_total', 'arma_espingarda', 'arma_faca',
      'arma_municao_espingarda', 'arma_municao_pistola', 'arma_municao_rifle',
      'arma_revolver', 'arma_rifle', 'arma_smg', 'arma_sniper',
    ]
  );
});

test('comprar espingarda/munição/colete desconta e sem dinheiro recusa', () => {
  const items = getShopItemsByType('armas');
  const espingarda = items.find((i) => i.id === 'arma_espingarda')!;
  const municao = items.find((i) => i.id === 'arma_municao_rifle')!;
  const colete = items.find((i) => i.id === 'arma_colete')!;

  let profile = { ...DEFAULT_PROFILE, cash: 5000, weapons: ['pistola'], ammo: 10, armor: 0 };
  let res = applyShopPurchase(profile, espingarda);
  assert.equal(res.success, true);
  assert.equal(res.updatedProfile.cash, 5000 - 1800);
  assert.equal(res.updatedProfile.ammo, 10 + 12);
  profile = { ...res.updatedProfile, weapons: ['pistola', 'espingarda'] };

  // Já tendo a arma, "equipar" não cobra de novo nem dá munição grátis
  res = applyShopPurchase(profile, espingarda);
  assert.equal(res.success, true);
  assert.equal(res.updatedProfile.cash, profile.cash);
  assert.equal(res.updatedProfile.ammo, profile.ammo);

  res = applyShopPurchase(profile, municao);
  assert.equal(res.updatedProfile.ammo, profile.ammo + 48);
  profile = res.updatedProfile;
  res = applyShopPurchase(profile, colete);
  assert.equal(res.updatedProfile.armor, 50);

  const broke = { ...profile, cash: 10 };
  const fail = applyShopPurchase(broke, items.find((i) => i.id === 'arma_rifle')!);
  assert.equal(fail.success, false);
  assert.equal(fail.updatedProfile.cash, 10);
});

test('armas novas: revolver/faca/smg/sniper compram e sem dinheiro recusa', () => {
  const items = getShopItemsByType('armas');
  let profile = { ...DEFAULT_PROFILE, cash: 10000, weapons: ['pistola'], ammo: 0, armor: 0 };
  for (const [id, price] of [['arma_revolver', 900], ['arma_faca', 250], ['arma_smg', 2600], ['arma_sniper', 4500]] as const) {
    const before = profile.cash;
    const res = applyShopPurchase(profile, items.find((i) => i.id === id)!);
    assert.equal(res.success, true, id);
    assert.equal(res.updatedProfile.cash, before - price, id);
    profile = res.updatedProfile;
  }
  const broke = { ...profile, cash: 10, weapons: ['pistola'] };
  const fail = applyShopPurchase(broke, items.find((i) => i.id === 'arma_sniper')!);
  assert.equal(fail.success, false);
  assert.equal(fail.updatedProfile.cash, 10);
});
