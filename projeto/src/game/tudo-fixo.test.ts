import test from 'node:test';
import assert from 'node:assert/strict';
import { planChunkStreaming, groundHeightAt } from './worldLogic';
import { FAVELA, FAVELA_HOUSES, MORRO_BOTTOM, MORRO_SOLID, VERSION_MARK } from './worldData';

test('marca da v2.7 tudo-com-fisica', () => {
  assert.equal(VERSION_MARK, 'terra-brasil sertao-de-verdade · 18/12');
});

test('morro sólido: toda faixa desce abaixo do terreno e do oceano', () => {
  assert.ok(MORRO_BOTTOM < -0.55, 'fundo abaixo do nível do oceano');
  // Cobertura contínua da base ao topo, sem buraco entre faixas
  const sorted = [...MORRO_SOLID].sort((a, b) => (b.z + b.d / 2) - (a.z + a.d / 2));
  let coveredTo = sorted[0].z + sorted[0].d / 2;
  assert.ok(coveredTo >= FAVELA.z1 - 1, 'base cobre a entrada');
  for (const s of sorted) {
    assert.ok(s.z + s.d / 2 >= coveredTo - 0.6, `vão antes da faixa z=${s.z}`);
    coveredTo = Math.min(coveredTo, s.z - s.d / 2);
    assert.ok(s.w >= 168, 'largura do morro inteira');
  }
  assert.ok(coveredTo <= FAVELA.z0 + 1, 'topo cobre o fundo do morro');
  // Toda casinha apoiada numa faixa sólida com o mesmo topY
  for (const h of FAVELA_HOUSES) {
    const support = MORRO_SOLID.some((s) =>
      Math.abs(h.x - s.x) <= s.w / 2 && Math.abs(h.z - s.z) <= s.d / 2 + 0.6
      && Math.abs(s.topY - h.baseY) < 0.01);
    assert.ok(support, `casinha flutuando em ${h.x},${h.z} baseY=${h.baseY}`);
  }
});

test('streaming sem buraco: cruzar fronteira não apaga terreno visível', () => {
  // Jogador no centro, todos os pedaços montados no anel certo
  const existing = new Map<string, number>();
  const plan0 = planChunkStreaming(-10, 0, existing, 999);
  for (const b of plan0.build) existing.set(b.key, b.ring);
  assert.equal(existing.size, 25);
  // Dirige pra leste cruzando a fronteira do pedaço (x=0 -> x=160)
  const plan = planChunkStreaming(160, 0, existing, 3);
  // Nada que continua no alcance é removido; quem muda de anel fica
  // visível até o substituto montar (keepVisible), fila é o resto.
  for (const key of plan.remove) {
    const [cx] = key.split(',').map(Number);
    assert.ok(cx <= 7, `removeu pedaço perto: ${key}`);
  }
  assert.ok(plan.keepVisible.length > 0, 'pedaços trocando de anel ficam visíveis');
  for (const key of plan.keepVisible) assert.ok(existing.has(key));
  assert.equal(plan.build.length, 3);
  // Todo pedaço querido ou já existe (visível) ou está na fila/build:
  // nenhum buraco no chão em volta do jogador.
  const covered = new Set([...existing.keys(), ...plan.build.map((b) => b.key),
    ...plan.queue.map((q) => q.key)]);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const key = `${Math.floor((160 + 3000) / 300) + dx},${Math.floor(3000 / 300) + dz}`;
      assert.ok(covered.has(key), `buraco no terreno em ${key}`);
    }
  }
});

test('terreno em volta do Morro nunca abaixo do oceano', () => {
  for (let x = 90; x <= 300; x += 10) {
    for (let z = -150; z <= 10; z += 10) {
      const y = groundHeightAt(x, z);
      assert.ok(y >= -0.13, `chão abaixo da malha em ${x},${z}: ${y}`);
    }
  }
});
