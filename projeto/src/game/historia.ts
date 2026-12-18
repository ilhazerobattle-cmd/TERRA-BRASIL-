import { MissionDef, MissionStep } from './types';

/**
 * HISTÓRIA v3.0 — "Estudante SEJA" (tudo original, inspirado no
 * Ceará de Caucaia/Fortaleza e do sertão: nomes, lugares, pessoas
 * e diálogos criados pro Terra Brasil, sem franquia/marca alheia).
 *
 * O protagonista é estudante do SEJA (educação de jovens e adultos):
 * trabalha de dia, estuda pra terminar os estudos — e hoje resolveu
 * fazer uma "baguncinha" pela cidade. As 3 missões são encadeadas
 * (início → objetivo → recompensa R$ + respeito → próxima), com a
 * escolha da M1 (entrar na aula OU matar aula e fazer entregas).
 * O progresso (missão, etapa e escolha) fica salvo no perfil.
 */

export const PROTAGONISTA = {
  nome: 'Cauã Bezerra',
  apelido: 'Cauã do Lagoa do Mato',
  idade: 24,
  bairro: 'Lagoa do Mato',
  escola: 'Escola Municipal Lagoa do Mato — SEJA',
  intro:
    'Cauã Bezerra, 24 anos, do bairro Lagoa do Mato. Trabalha de dia, ' +
    'estuda no SEJA pra terminar os estudos — e hoje acordou com uma ' +
    'vontade danada de fazer uma baguncinha pela cidade. Aula ou rua? ' +
    'Quem decide é você.',
  casaX: 46,
  casaZ: -46,
  spawnX: 46,
  spawnZ: -36,
};

/** Bairros/distritos cearenses (placa de BAIRRO — favela segue sem placa). */
export interface BairroDef {
  id: string;
  nome: string;
  x: number;
  z: number;
  raio: number;
  placaX: number;
  placaZ: number;
  placaRotY: number;
  descricao: string;
}

export const BAIRROS_CEARA: BairroDef[] = [
  {
    id: 'lagoa_do_mato', nome: 'Lagoa do Mato', x: 34, z: -46, raio: 62,
    placaX: 52, placaZ: -34, placaRotY: Math.PI,
    descricao: 'Bairro do Cauã: casa, escola do SEJA e a lagoa no fim da rua.',
  },
  {
    id: 'centro', nome: 'Centro', x: 0, z: 10, raio: 58,
    placaX: -10, placaZ: -16, placaRotY: Math.PI / 2,
    descricao: 'Centro comercial: banco, shopping, mercadinho e o corre-corre.',
  },
  {
    id: 'feira_do_sol', nome: 'Feira do Sol', x: -62, z: -72, raio: 46,
    placaX: -46, placaZ: -62, placaRotY: -Math.PI / 2,
    descricao: 'Feira livre: barraca de fruta, pastel, caldo de cana e forró no rádio.',
  },
  {
    id: 'rodoviaria', nome: 'Rodoviária', x: 24, z: 104, raio: 48,
    placaX: 10, placaZ: 92, placaRotY: 0,
    descricao: 'Terminal rodoviário: ônibus pro sertão, pra praia e pra capital.',
  },
  {
    id: 'beira_mar', nome: 'Beira-Mar do Farol', x: 1900, z: 1720, raio: 300,
    placaX: 1908, placaZ: 1560, placaRotY: Math.PI / 2,
    descricao: 'Praia do Porto das Palmeiras: calçadão, quiosque e jangada no mar.',
  },
  {
    id: 'sertao_acude', nome: 'Sertão do Açude', x: -1820, z: -1720, raio: 300,
    placaX: -1908, placaZ: -1560, placaRotY: -Math.PI / 2,
    descricao: 'Caatinga de verdade: xique-xique, mandacaru, casa de taipa e açude.',
  },
];

/** Bairro onde o jogador está (pro HUD/GPS); null fora dos bairros. */
export function bairroAt(x: number, z: number): BairroDef | null {
  let best: BairroDef | null = null;
  let bestD = Infinity;
  for (const b of BAIRROS_CEARA) {
    const d = Math.hypot(x - b.x, z - b.z);
    if (d < b.raio && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** Elenco policial ampliado (nomes brasileiros originais). */
export const POLICIAIS_NOVOS = [
  'Soldada Cleide (PM)',
  'Cabo Josué (PM)',
  'Sargenta Rita (PM)',
  'Soldado Expedito (PM)',
  'Tenente Sales (PM)',
] as const;

/**
 * As 3 missões da história, encadeadas por nextMissionId.
 * Coordenadas reais do mapa: escola (24,-46), casa do Cauã (46,-46),
 * feira (-62,-72), rodoviária (24,104), praça/centro (0,0),
 * praia do Porto (1900,1720) e sertão de Santa Rita (-1820,-1720).
 */
export const MISSOES_HISTORIA: MissionDef[] = [
  {
    id: 'historia_m1_aula_ou_baguncinha',
    title: 'Aula ou baguncinha?',
    giver: 'Professora Marta (SEJA)',
    description:
      'Cauã, a aula do SEJA vai começar na Escola Municipal Lagoa do Mato. ' +
      'Entra pra estudar — ou mata aula e faz umas entregas pela cidade?',
    rewardCash: 180,
    rewardRespect: 2,
    nextMissionId: 'historia_m2_feira_do_sol',
    steps: [
      {
        id: 'm1_ir_escola', label: 'Vá até a porta da Escola Municipal Lagoa do Mato (SEJA)',
        targetX: 24, targetZ: -38, radius: 5, kind: 'goto', requiredLocationId: 'escola',
      },
      {
        id: 'm1_escolha', label: 'Decida: entrar na aula ou matar aula e fazer a baguncinha?',
        targetX: 24, targetZ: -38, radius: 7, kind: 'escolha', requiredLocationId: 'escola',
      },
      {
        id: 'm1_voltar_casa', label: 'Volte pra casa do Cauã no Lagoa do Mato',
        targetX: 46, targetZ: -38, radius: 5, kind: 'deliver', requiredLocationId: 'casa_caua',
      },
    ],
    branch: {
      stepId: 'm1_escolha',
      prompt: 'A sineta tocou! E aí, Cauã: aula ou baguncinha?',
      options: [
        {
          id: 'aula', label: '📚 Entrar na aula do SEJA',
          steps: [
            {
              id: 'm1_aula_sala', label: 'Entre na escola e sente na carteira da sala do SEJA [E]',
              targetX: 24, targetZ: -45, radius: 4.5, kind: 'interagir', requiredLocationId: 'escola',
            },
            {
              id: 'm1_aula_quadro', label: 'Copie a tarefa do quadro e fale com a Professora Marta [E]',
              targetX: 21, targetZ: -49, radius: 4.5, kind: 'interagir', requiredLocationId: 'escola',
            },
          ],
        },
        {
          id: 'bagunca', label: '😎 Matar aula e fazer entrega',
          steps: [
            {
              id: 'm1_bagunca_feira', label: 'Pegue a encomenda na Feira do Sol [E]',
              targetX: -62, targetZ: -60, radius: 6, kind: 'interagir', requiredLocationId: 'feira',
            },
            {
              id: 'm1_bagunca_rodoviaria', label: 'Entregue a encomenda na Rodoviária [E]',
              targetX: 24, targetZ: 92, radius: 6, kind: 'interagir', requiredLocationId: 'rodoviaria',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'historia_m2_feira_do_sol',
    title: 'Entrega na Feira do Sol',
    giver: 'Dona Socorro da Feira',
    description:
      'A Dona Socorro precisa de ajuda: pega as caixas de fruta na feira, ' +
      'leva pra rodoviária e volta pra receber. De bicicleta é mais rápido!',
    rewardCash: 320,
    rewardRespect: 3,
    nextMissionId: 'historia_m3_sertao_e_praia',
    steps: [
      {
        id: 'm2_feira', label: 'Fale com a Dona Socorro na Feira do Sol e pegue as caixas [E]',
        targetX: -62, targetZ: -60, radius: 6, kind: 'interagir', requiredLocationId: 'feira',
      },
      {
        id: 'm2_rodoviaria', label: 'Leve as caixas até a Rodoviária (bicicleta ajuda!) [E]',
        targetX: 24, targetZ: 92, radius: 6, kind: 'interagir', requiredLocationId: 'rodoviaria',
      },
      {
        id: 'm2_voltar_feira', label: 'Volte pra Feira do Sol pra receber da Dona Socorro',
        targetX: -62, targetZ: -60, radius: 6, kind: 'deliver', requiredLocationId: 'feira',
      },
    ],
  },
  {
    id: 'historia_m3_sertao_e_praia',
    title: 'Do sertão pra praia',
    giver: 'Seu Mané do Sertão',
    description:
      'O Seu Mané, lá do Sertão do Açude, pediu uma força: busca o remédio ' +
      'dele na cidade, leva até a casa de taipa e depois descansa na praia.',
    rewardCash: 650,
    rewardRespect: 5,
    steps: [
      {
        id: 'm3_farmacia', label: 'Pegue o remédio do Seu Mané na Farmácia Popular [E]',
        targetX: -14, targetZ: 42, radius: 6, kind: 'interagir', requiredLocationId: 'farmacia',
      },
      {
        id: 'm3_sertao', label: 'Leve o remédio até a Casa de Taipa do Seu Mané, no Sertão do Açude',
        targetX: -1732, targetZ: -1650, radius: 9, kind: 'deliver', requiredLocationId: 'casa_sertao_1',
      },
      {
        id: 'm3_praia', label: 'Missão cumprida: descanse na Beira-Mar do Farol (Porto das Palmeiras)',
        targetX: 1948, targetZ: 1708, radius: 14, kind: 'goto',
      },
    ],
  },
];

export const HISTORIA_IDS = MISSOES_HISTORIA.map((m) => m.id);

/** Próxima missão da história ainda não concluída (encadeada). */
export function proximaMissaoHistoria(completed: string[]): MissionDef | null {
  return MISSOES_HISTORIA.find((m) => !completed.includes(m.id)) ?? null;
}

/**
 * Aplica a escolha da M1: devolve uma CÓPIA da missão com as etapas
 * do caminho escolhido no lugar do passo 'escolha' (a definição
 * original nunca é alterada — save antigo continua válido).
 */
export function aplicarEscolha(mission: MissionDef, choiceId: string): MissionDef {
  const copy: MissionDef = JSON.parse(JSON.stringify(mission)) as MissionDef;
  if (!copy.branch) return copy;
  const option = copy.branch.options.find((o) => o.id === choiceId);
  if (!option) return copy;
  const idx = copy.steps.findIndex((s) => s.id === copy.branch!.stepId);
  if (idx < 0) return copy;
  copy.steps.splice(idx, 1, ...(JSON.parse(JSON.stringify(option.steps)) as MissionStep[]));
  return copy;
}

/**
 * Velocidade da bicicleta pelo esforço: pedalar (acelerar) empurra,
 * sem pedalar ela perde velocidade devagar (embalo), freio/ré segura.
 * Sprint (Shift/botão correr) = pedalar em pé, mais rápido e cansa.
 */
export function bikeTargetSpeed(effort: number, sprinting: boolean): number {
  const e = Math.max(-1, Math.min(1, effort));
  if (e > 0.05) return e * (sprinting ? 11.5 : 7.5); // ~41 / 27 km/h
  if (e < -0.05) return e * 2.2; // ré empurrando com o pé
  return 0;
}

export function bikeStepSpeed(current: number, effort: number, sprinting: boolean, dt: number): number {
  const target = bikeTargetSpeed(effort, sprinting);
  // Acelera pedalando; sem pedalar, embalo cai devagar (atrito baixo)
  const rate = effort > 0.05 ? (sprinting ? 3.4 : 2.6) : effort < -0.05 ? 7 : 0.55;
  const diff = target - current;
  const step = Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
  return current + step;
}

/** Cadência do pedal (rad/s) pela velocidade — perna e pedal juntos. */
export function bikePedalCadence(speed: number): number {
  return Math.abs(speed) * 1.55;
}
