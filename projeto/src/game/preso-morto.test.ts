import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE, VERSION_MARK } from './worldData';
import {
  canSurrenderToPolice,
  confiscateIllegalWeapons,
  crimeStars,
  damagePlayerProfile,
  payBail,
  prisonSentence,
  settleDeath,
  computeCharacterPose,
} from './worldLogic';

test('marca v2.7 tudo-com-fisica', () => {
  assert.equal(VERSION_MARK, 'terra-brasil tudo-com-fisica · 17/12');
});

test('colete absorve antes da vida e dano pode matar', () => {
  const profile = { ...DEFAULT_PROFILE, hp: 100, armor: 50 };
  const hit = damagePlayerProfile(profile, 40);
  assert.equal(hit.armorLost, 28);
  assert.equal(hit.hpLost, 12);
  assert.equal(hit.profile.hp, 88);
  assert.equal(hit.died, false);
  const lethal = damagePlayerProfile({ ...profile, hp: 20, armor: 0 }, 30);
  assert.equal(lethal.profile.hp, 0);
  assert.equal(lethal.died, true);
  const explosion = damagePlayerProfile(profile, 40, true);
  assert.equal(explosion.armorLost, 0);
  assert.equal(explosion.hpLost, 40);
});

test('morte perde bolso e conta hospital, banco e armas ficam', () => {
  const profile = {
    ...DEFAULT_PROFILE, cash: 1000, bankBalance: 3200, hp: 0,
    weapons: ['pistola', 'rifle'], currentWeapon: 'rifle', ammo: 44,
  };
  const settled = settleDeath(profile);
  assert.equal(settled.cashLost, 180);
  assert.equal(settled.hospitalBill, 250);
  assert.equal(settled.billPaid, 250);
  assert.equal(settled.profile.cash, 570);
  assert.equal(settled.profile.bankBalance, 3200);
  assert.deepEqual(settled.profile.weapons, ['pistola', 'rifle']);
  assert.equal(settled.profile.ammo, 44);
  assert.equal(settled.profile.hp, settled.profile.maxHp);
  assert.equal(settled.profile.deaths, 1);
});

test('prisão: tempo/fiança sobem com estrela e reincidência', () => {
  assert.deepEqual(prisonSentence(1, 0), { seconds: 53, bail: 650 });
  assert.ok(prisonSentence(3, 2).seconds > prisonSentence(1, 0).seconds);
  assert.ok(prisonSentence(3, 2).bail > prisonSentence(1, 0).bail);
});

test('fiança usa bolso depois banco e recusa sem saldo', () => {
  const profile = { ...DEFAULT_PROFILE, cash: 200, bankBalance: 1000, prisonRemaining: 50, prisonBail: 650 };
  const paid = payBail(profile, 650);
  assert.ok(paid);
  assert.equal(paid.cash, 0);
  assert.equal(paid.bankBalance, 550);
  assert.equal(paid.prisonRemaining, 0);
  assert.equal(payBail({ ...profile, cash: 10, bankBalance: 20 }, 650), null);
});

test('preso perde armas ilegais e colete, sobra punho', () => {
  const result = confiscateIllegalWeapons({
    ...DEFAULT_PROFILE, weapons: ['pistola', 'faca', 'rifle'], currentWeapon: 'rifle', ammo: 80, armor: 70,
  });
  assert.deepEqual(result.confiscated, ['pistola', 'faca', 'rifle']);
  assert.deepEqual(result.profile.weapons, ['punho']);
  assert.equal(result.profile.currentWeapon, 'punho');
  assert.equal(result.profile.ammo, 0);
  assert.equal(result.profile.armor, 0);
});

test('rendição exige parar, desarmar e policial perto', () => {
  assert.equal(canSurrenderToPolice({ wantedStars: 2, policeDistance: 10, inVehicle: false, aiming: false, speed: 0 }), true);
  assert.equal(canSurrenderToPolice({ wantedStars: 2, policeDistance: 10, inVehicle: false, aiming: true, speed: 0 }), false);
  assert.equal(canSurrenderToPolice({ wantedStars: 2, policeDistance: 10, inVehicle: false, aiming: false, speed: 8 }), false);
  assert.equal(canSurrenderToPolice({ wantedStars: 0, policeDistance: 10, inVehicle: false, aiming: false, speed: 0 }), false);
});

test('crime grave sobe estrela sem passar de cinco', () => {
  assert.equal(crimeStars(0, 1), 1);
  assert.equal(crimeStars(1, 3), 3);
  assert.equal(crimeStars(4, 4), 5);
  assert.equal(crimeStars(5, 5), 5);
});

test('poses de mãos na cabeça, algemado, morto e mancando existem', () => {
  for (const action of ['maos_cabeca', 'algemado', 'morto', 'mancando', 'sentado_preso'] as const) {
    const pose = computeCharacterPose(action, 1.2, 0.5, true);
    assert.equal(pose.showWeapon, false);
    assert.ok(Number.isFinite(pose.leftArmX));
    assert.ok(Number.isFinite(pose.rightArmX));
  }
  assert.ok(computeCharacterPose('maos_cabeca', 0, 0).leftArmX < -2.4);
  assert.ok(computeCharacterPose('algemado', 0, 0).leftArmX > 0.6);
});
