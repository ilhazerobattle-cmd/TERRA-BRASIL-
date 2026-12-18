// Testes da v3.0 'estudante-seja': história do Cauã, missões
// encadeadas com escolha, bairros cearenses e bicicleta.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAIRROS_CEARA,
  MISSOES_HISTORIA,
  POLICIAIS_NOVOS,
  PROTAGONISTA,
  aplicarEscolha,
  bairroAt,
  bikePedalCadence,
  bikeStepSpeed,
  bikeTargetSpeed,
  proximaMissaoHistoria,
} from './historia';
import { PARKED_VEHICLES, VERSION_MARK, WORLD_LOCATIONS } from './worldData';
import { doorwayFor, isOnAsphalt } from './worldLogic';

test('marca v3.0 estudante-seja', () => {
  assert.equal(VERSION_MARK, 'terra-brasil sertao-de-verdade · 18/12');
});

test('protagonista é estudante do SEJA e nasce perto de casa/escola', () => {
  assert.match(PROTAGONISTA.nome, /Cauã/);
  assert.match(PROTAGONISTA.intro, /SEJA/);
  assert.match(PROTAGONISTA.intro, /baguncinha/);
  const escola = WORLD_LOCATIONS.find((l) => l.id === 'escola')!;
  const casa = WORLD_LOCATIONS.find((l) => l.id === 'casa_caua')!;
  assert.match(escola.name, /SEJA/);
  const dEscola = Math.hypot(PROTAGONISTA.spawnX - escola.x, PROTAGONISTA.spawnZ - escola.z);
  const dCasa = Math.hypot(PROTAGONISTA.spawnX - casa.x, PROTAGONISTA.spawnZ - casa.z);
  assert.ok(dEscola < 30, `spawn longe da escola: ${dEscola}`);
  assert.ok(dCasa < 15, `spawn longe de casa: ${dCasa}`);
});

test('3 missões encadeadas com R$ e respeito', () => {
  assert.equal(MISSOES_HISTORIA.length, 3);
  assert.equal(MISSOES_HISTORIA[0].title, 'Aula ou baguncinha?');
  assert.equal(MISSOES_HISTORIA[0].nextMissionId, MISSOES_HISTORIA[1].id);
  assert.equal(MISSOES_HISTORIA[1].nextMissionId, MISSOES_HISTORIA[2].id);
  for (const m of MISSOES_HISTORIA) {
    assert.ok(m.rewardCash > 0, `${m.id} sem recompensa R$`);
    assert.ok((m.rewardRespect ?? 0) > 0, `${m.id} sem respeito`);
    assert.ok(m.steps.length >= 3, `${m.id} curta demais`);
  }
  assert.equal(proximaMissaoHistoria([])?.id, MISSOES_HISTORIA[0].id);
  assert.equal(
    proximaMissaoHistoria([MISSOES_HISTORIA[0].id])?.id,
    MISSOES_HISTORIA[1].id
  );
  assert.ok(!proximaMissaoHistoria(MISSOES_HISTORIA.map((m) => m.id)));
});

test('M1: escolha aula entra na escola, bagunça vai à feira/rodoviária', () => {
  const m1 = MISSOES_HISTORIA[0];
  assert.ok(m1.branch);
  assert.deepEqual(
    m1.branch!.options.map((o) => o.id).sort(),
    ['aula', 'bagunca']
  );
  const aula = aplicarEscolha(m1, 'aula');
  assert.ok(aula.steps.every((s) => s.kind !== 'escolha'));
  assert.ok(
    aula.steps.some((s) => Math.hypot(s.targetX - 24, s.targetZ + 45) < 6),
    'caminho aula não entra na sala'
  );
  const bagunca = aplicarEscolha(m1, 'bagunca');
  assert.ok(
    bagunca.steps.some((s) => Math.hypot(s.targetX + 62, s.targetZ + 60) < 6),
    'bagunça não passa na feira'
  );
  assert.ok(
    bagunca.steps.some((s) => Math.hypot(s.targetX - 24, s.targetZ - 92) < 6),
    'bagunça não entrega na rodoviária'
  );
  // Definição original não é mutada pela escolha
  assert.ok(m1.steps.some((s) => s.kind === 'escolha'));
});

test('bairros cearenses com placa (favela não ganha placa)', () => {
  const nomes = BAIRROS_CEARA.map((b) => b.nome);
  for (const esperado of ['Lagoa do Mato', 'Centro', 'Feira do Sol', 'Rodoviária', 'Beira-Mar do Farol', 'Sertão do Açude']) {
    assert.ok(nomes.includes(esperado), `faltou bairro ${esperado}`);
  }
  assert.ok(nomes.every((n) => !/morro|favela/i.test(n)), 'placa de favela proibida');
  assert.equal(bairroAt(34, -46)?.nome, 'Lagoa do Mato');
  assert.equal(bairroAt(-62, -72)?.nome, 'Feira do Sol');
  assert.equal(bairroAt(-1820, -1720)?.nome, 'Sertão do Açude');
  assert.equal(bairroAt(1900, 1720)?.nome, 'Beira-Mar do Farol');
});

test('feira e rodoviária tematizadas existem no mapa', () => {
  const feira = WORLD_LOCATIONS.find((l) => l.id === 'feira')!;
  const rod = WORLD_LOCATIONS.find((l) => l.id === 'rodoviaria')!;
  assert.match(feira.name, /Feira Livre do Sol/);
  assert.match(rod.name, /Rodoviária/);
});

test('bicicleta: velocidade pelo esforço, embalo e ré lenta', () => {
  assert.ok(bikeTargetSpeed(1, false) > 6);
  assert.ok(bikeTargetSpeed(1, true) > bikeTargetSpeed(1, false), 'em pé é mais rápido');
  assert.equal(bikeTargetSpeed(0, false), 0);
  assert.ok(bikeTargetSpeed(-1, false) >= -2.5, 'ré tem que ser lenta');
  // Acelera pedalando
  let v = 0;
  for (let i = 0; i < 90; i++) v = bikeStepSpeed(v, 1, false, 1 / 30);
  assert.ok(v > 6.5, `não embalou pedalando: ${v}`);
  // Soltou o pedal: embalo cai devagar, não para de uma vez
  const embalada = bikeStepSpeed(v, 0, false, 1);
  assert.ok(embalada > v * 0.55 && embalada < v, `embalo errado: ${embalada}`);
  // Freio segura bem mais rápido que o embalo
  const freada = bikeStepSpeed(v, -1, false, 1);
  assert.ok(freada < embalada - 2, 'freio fraco');
  assert.ok(bikePedalCadence(8) > bikePedalCadence(4) && bikePedalCadence(0) === 0);
});

test('bicicletas encostadas fora de prédio e fora do meio da pista', () => {
  const bikes = PARKED_VEHICLES.filter((v) => v.kind === 'bicicleta');
  assert.ok(bikes.length >= 5, 'poucas bicicletas no mapa');
  for (const b of bikes) {
    assert.equal(b.spot, 'bicicletario');
    assert.ok(!isOnAsphalt(b.x, b.z), `${b.id} no meio da pista`);
    for (const loc of WORLD_LOCATIONS) {
      if (loc.id === 'morro_esperanca' || loc.id === 'aeroporto') continue;
      const d = doorwayFor(loc);
      const lat = Math.abs((b.x - loc.x) * d.outZ - (b.z - loc.z) * d.outX);
      const fwd = (b.x - loc.x) * d.outX + (b.z - loc.z) * d.outZ;
      assert.ok(
        !(lat < d.halfFacade && fwd > -d.frontDist && fwd < d.frontDist),
        `${b.id} dentro de ${loc.id}`
      );
    }
  }
});

test('polícia ampliada com nomes brasileiros', () => {
  assert.ok(POLICIAIS_NOVOS.length >= 5);
  for (const nome of POLICIAIS_NOVOS) {
    assert.match(nome, /\(PM\)$/);
    assert.ok(!/Silva|Pereira/.test(nome), 'nome repetido do elenco antigo');
  }
});
