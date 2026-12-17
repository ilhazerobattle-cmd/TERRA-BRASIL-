import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JOB_DEFS,
  applyJobCompletion,
  fireSpots,
  jobLevelFromXp,
  jobPayForLevel,
  pickFireSpot,
  pickJobSpot,
} from './jobs';
import { WORLD_LOCATIONS } from './worldData';
import { computeCharacterPose, isOnRoad } from './worldLogic';

test('existem pelo menos 12 trabalhos do Brasil, com médico e bombeiro', () => {
  assert.ok(JOB_DEFS.length >= 12);
  const ids = JOB_DEFS.map((j) => j.id);
  for (const required of [
    'medico',
    'bombeiro',
    'policial',
    'entregador',
    'mototaxi',
    'taxista',
    'motorista_onibus',
    'mecanico',
    'frentista',
    'carteiro',
    'gari',
    'ambulante',
    'pedreiro',
    'eletricista',
    'encanador',
    'professor',
    'garcom',
    'barbeiro',
  ]) {
    assert.ok(ids.includes(required as never), `faltou ${required}`);
  }
  // Toda base existe no mapa e todo trabalho paga e dá XP
  for (const job of JOB_DEFS) {
    assert.ok(
      WORLD_LOCATIONS.some((l) => l.id === job.baseLocationId),
      `base inexistente: ${job.id}`
    );
    assert.ok(job.payBase > 0 && job.xpPerCall > 0);
    assert.ok(job.uniform.shirt && job.uniform.pants);
  }
});

test('locais novos de trabalho existem e não ficam no meio da pista', () => {
  for (const id of ['bombeiros', 'oficina', 'posto', 'correios', 'escola', 'sine']) {
    const loc = WORLD_LOCATIONS.find((l) => l.id === id)!;
    assert.ok(loc, `faltou ${id}`);
    assert.equal(isOnRoad(loc.x, loc.z), false, `${id} no meio da pista`);
  }
  const hospital = WORLD_LOCATIONS.find((l) => l.id === 'hospital')!;
  assert.equal(hospital.shopType, 'hospital');
});

test('XP, nível e pagamento dos trabalhos sobem com o progresso', () => {
  assert.equal(jobLevelFromXp(0), 1);
  assert.equal(jobLevelFromXp(99), 1);
  assert.equal(jobLevelFromXp(100), 2);
  assert.ok(jobPayForLevel(200, 3) > jobPayForLevel(200, 1));

  let jobs = applyJobCompletion(undefined, 'medico', 34).jobs;
  assert.equal(jobs.medico.done, 1);
  assert.equal(jobs.medico.level, 1);
  const up = applyJobCompletion(jobs, 'medico', 80);
  assert.equal(up.entry.level, 2);
  assert.equal(up.leveledUp, true);
  jobs = up.jobs;
  // Outro trabalho não apaga o progresso do médico
  jobs = applyJobCompletion(jobs, 'bombeiro', 36).jobs;
  assert.equal(jobs.medico.xp, 114);
  assert.equal(jobs.bombeiro.done, 1);
});

test('alvos de chamado e incêndio são válidos e variam com a seed', () => {
  const spots = new Set<string>();
  for (let seed = 1; seed <= 24; seed++) {
    const s = pickJobSpot(seed * 7 + 3, 'hospital');
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z));
    spots.add(`${s.x},${s.z}`);
  }
  assert.ok(spots.size >= 5, 'alvos repetidos demais');

  assert.ok(fireSpots().length >= 8);
  const fires = new Set<string>();
  for (let seed = 1; seed <= 24; seed++) {
    fires.add(pickFireSpot(seed * 7 + 3).name);
  }
  assert.ok(fires.size >= 4, 'incêndios repetidos demais');
});

test('animações novas: salvar, apagar fogo, maca, trabalhar e caído', () => {
  const salvar = computeCharacterPose('salvar_pessoa', 0, 0.2, false);
  assert.ok(salvar.bodyOffsetY < -0.4, 'médico ajoelhado');
  assert.ok(salvar.leftArmX < -0.8 && salvar.rightArmX < -0.8);
  const salvar2 = computeCharacterPose('salvar_pessoa', 0, 0.45, false);
  assert.notEqual(salvar.leftArmX, salvar2.leftArmX, 'compressões ritmadas');

  const fogo = computeCharacterPose('apagar_fogo', 0, 0.3, false);
  assert.ok(fogo.bodyPitch > 0.2, 'corpo inclinado segurando a mangueira');
  assert.ok(fogo.leftArmX < -1 && fogo.rightArmX < -0.8);

  const maca = computeCharacterPose('carregar_maca', 1, 0, true);
  assert.ok(maca.leftArmX < -0.6 && maca.rightArmX < -0.6);

  for (const action of ['martelar', 'mexer_motor', 'entregar_caixa', 'varrer', 'ensinar', 'trabalhar'] as const) {
    const a = computeCharacterPose(action, 0, 0.15, false);
    const b = computeCharacterPose(action, 0, 0.5, false);
    assert.ok(
      a.leftArmX !== b.leftArmX || a.rightArmX !== b.rightArmX,
      `${action} precisa se mexer`
    );
  }

  const caido = computeCharacterPose('caido', 0, 0, false);
  assert.ok((caido.leftArmZ ?? 0) > 0.5 && (caido.rightArmZ ?? 0) < -0.5);
  const levantando = computeCharacterPose('levantando', 0, 1, false);
  assert.ok(levantando.bodyOffsetY === 0);
});
