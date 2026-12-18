import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isOnAsphalt,
  nearestRoadStop,
  trafficLaneOffset,
  trafficLightAt,
  trafficPoint,
  trafficTurnGeometry,
  turnBezierPoint,
} from './worldLogic';
import { PARKED_VEHICLES, PARKING_PADS, WORLD_LOCATIONS } from './worldData';
import { doorwayFor } from './worldLogic';

test('carro estacionado só em vaga marcada, pista ou água (nunca calçada)', () => {
  const pads = new Map(PARKING_PADS.map((p) => [p.id, p]));
  let land = 0;
  for (const v of PARKED_VEHICLES) {
    if (v.spot === 'pista' || v.spot === 'agua') continue;
    // Bicicleta encostada no bicicletário tem auditoria própria
    // (historia.test.ts): fora de prédio e fora do meio da pista.
    if (v.spot === 'bicicletario') {
      assert.equal(v.kind, 'bicicleta', 'só bicicleta no bicicletário');
      continue;
    }
    land += 1;
    const pad = pads.get(v.spot);
    assert.ok(pad, `${v.id} sem pad de vaga`);
    // Carro inteiro dentro do pad (comprimento ~4,6 / largura ~2)
    const alongX = Math.abs(Math.sin(v.yaw)) > 0.7;
    const halfLen = v.kind === 'bombeiro' ? 3.4 : v.kind === 'moto' ? 1.1 : 2.5;
    const halfWid = v.kind === 'bombeiro' || v.kind === 'van_onibus' ? 1.25 : 1.05;
    const extX = alongX ? halfLen : halfWid;
    const extZ = alongX ? halfWid : halfLen;
    assert.ok(Math.abs(v.x - pad.x) + extX <= pad.w / 2 + 0.01,
      `${v.id} fora da vaga em x`);
    assert.ok(Math.abs(v.z - pad.z) + extZ <= pad.d / 2 + 0.01,
      `${v.id} fora da vaga em z`);
    // Não dentro de estrutura
    for (const loc of WORLD_LOCATIONS) {
      if (loc.id === 'morro_esperanca' || loc.id === 'aeroporto') continue;
      const d = doorwayFor(loc);
      const lat = Math.abs((v.x - loc.x) * d.outZ - (v.z - loc.z) * d.outX);
      const fwd = (v.x - loc.x) * d.outX + (v.z - loc.z) * d.outZ;
      assert.ok(!(lat < d.halfFacade && fwd > -d.frontDist && fwd < d.frontDist),
        `${v.id} dentro de ${loc.id}`);
    }
  }
  // Poucos estacionados: o grosso é trânsito passando
  assert.ok(land <= 15, `estacionados demais: ${land}`);
});

test('mão certa brasileira e centro da faixa', () => {
  // Indo pra +Z: faixa a oeste; indo pra -Z: a leste
  assert.equal(trafficLaneOffset('z', 1, 5.5), -2.75);
  assert.equal(trafficLaneOffset('z', -1, 5.5), 2.75);
  // Indo pra +X: faixa ao sul; indo pra -X: ao norte
  assert.equal(trafficLaneOffset('x', 1, 5.5), 2.75);
  assert.equal(trafficLaneOffset('x', -1, 5.5), -2.75);
  // Carro inteiro dentro do asfalto (meia largura ~1 m)
  for (const axis of ['x', 'z'] as const) {
    for (const dir of [1, -1] as const) {
      const p = trafficPoint(axis, 0, dir, 30, 5.5);
      assert.ok(isOnAsphalt(p.x, p.z));
      const across = axis === 'z' ? p.x : p.z;
      assert.ok(Math.abs(across) + 1.05 <= 5.5, 'pneu fora da pista');
    }
  }
});

test('curva no cruzamento nunca corta calçada/esquina', () => {
  for (const axis of ['x', 'z'] as const) {
    for (const dir of [1, -1] as const) {
      for (const turn of ['direita', 'esquerda'] as const) {
        for (const road of [-60, 0, 60]) {
          for (const cross of [-60, 0, 60]) {
            const g = trafficTurnGeometry(axis, road, dir, cross, turn, 5.5);
            for (let i = 0; i <= 20; i++) {
              const pt = turnBezierPoint(g.p0, g.pc, g.p1, i / 20);
              assert.ok(isOnAsphalt(pt.x, pt.z),
                `curva ${axis}/${dir}/${turn} em ${road}x${cross} saiu do asfalto em ${pt.x},${pt.z}`);
            }
            // Sai na mão certa da nova via
            const lane = trafficLaneOffset(g.newAxis, g.newDir, 5.5);
            const across = g.newAxis === 'z' ? g.p1.x - g.newRoad : g.p1.z - g.newRoad;
            assert.equal(across, lane);
          }
        }
      }
    }
  }
});

test('semáforo alterna avenida e rua sem verde dos dois lados', () => {
  for (let t = 0; t < 24; t += 0.5) {
    const z = trafficLightAt(t, 'z');
    const x = trafficLightAt(t, 'x');
    assert.ok(!(z === 'verde' && x === 'verde'), `verde duplo em ${t}`);
  }
  assert.equal(trafficLightAt(2, 'z'), 'verde');
  assert.equal(trafficLightAt(15, 'z'), 'vermelho');
  assert.equal(trafficLightAt(15, 'x'), 'verde');
});

test('táxi/SAMU param na rua perto do jogador, não na calçada', () => {
  const spots: [number, number][] = [
    [9, 30], [-14, -14], [28, -14], [190, -10], [1828, 1704],
    [500, 8], [8, 500], [-1828, -1736], [908, -14],
  ];
  for (const [px, pz] of spots) {
    const stop = nearestRoadStop(px, pz, 11);
    assert.ok(isOnAsphalt(stop.x, stop.z),
      `parada fora do asfalto perto de ${px},${pz}: ${stop.x},${stop.z}`);
    assert.ok(Math.hypot(stop.x - px, stop.z - pz) < 45,
      `parada longe demais de ${px},${pz}`);
  }
});
