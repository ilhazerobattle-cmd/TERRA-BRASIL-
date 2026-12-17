import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCharacterPose, weaponIdOfItem, WEAPONS } from './worldLogic';

test('pose sentado desce so ate o assento do banco (nao enterra)', () => {
  const pose = computeCharacterPose('sentado', 0, 0, false);
  // pelve em ~0,95 - 0,40 = 0,55 = altura do assento do banco
  assert.ok(pose.bodyOffsetY >= -0.45 && pose.bodyOffsetY <= -0.35);
});

test('pose celular: corpo em pe, sem inclinacao de lado', () => {
  const pose = computeCharacterPose('celular', 0, 0, false);
  assert.equal(pose.bodyOffsetY, 0);
  assert.ok(pose.bodyPitch <= 0.2);
  assert.equal(pose.bodyRoll ?? 0, 0);
});

test('andar/correr/idle: pe no chao, sem roll', () => {
  for (const action of ['andar', 'correr', 'idle'] as const) {
    const pose = computeCharacterPose(action, 1.2, 0, true);
    assert.ok(pose.bodyOffsetY >= 0, action);
    assert.equal(pose.bodyRoll ?? 0, 0, action);
  }
});

test('weaponIdOfItem reconhece arma e ignora municao/colete', () => {
  for (const w of WEAPONS) {
    if (w.id === 'pistola') continue;
    assert.equal(weaponIdOfItem(`arma_${w.id}`), w.id);
  }
  assert.equal(weaponIdOfItem('arma_municao_rifle'), null);
  assert.equal(weaponIdOfItem('arma_colete'), null);
  assert.equal(weaponIdOfItem('merc_guarana'), null);
});
