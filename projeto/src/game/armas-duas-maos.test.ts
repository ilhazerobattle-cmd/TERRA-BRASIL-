import test from 'node:test';
import assert from 'node:assert/strict';
import { isLongWeapon, weaponHands, WEAPON_FORE_GRIP, WEAPONS } from './worldLogic';

test('arma longa fica nas DUAS maos, igual GTA V (pedido 17/12 19:10)', () => {
  for (const id of ['espingarda', 'smg', 'rifle', 'sniper', 'fuzil']) {
    assert.equal(isLongWeapon(id), true, id);
    assert.equal(weaponHands(id), 2, id);
    // mao esquerda tem ponto de apoio no guarda-mao/cano
    assert.ok(WEAPON_FORE_GRIP[id] > 0.2 && WEAPON_FORE_GRIP[id] < 0.45, id);
  }
});

test('pistola, revolver e faca ficam em UMA mao so', () => {
  for (const id of ['pistola', 'revolver', 'faca']) {
    assert.equal(isLongWeapon(id), false, id);
    assert.equal(weaponHands(id), 1, id);
    assert.equal(WEAPON_FORE_GRIP[id], undefined, id);
  }
});

test('toda arma do catalogo tem empunhadura definida', () => {
  for (const w of WEAPONS) {
    assert.ok(weaponHands(w.id) === 1 || weaponHands(w.id) === 2, w.id);
    if (weaponHands(w.id) === 2) assert.ok(WEAPON_FORE_GRIP[w.id] > 0, w.id);
  }
});
