// Juega muchas partidas al azar para detectar errores en las reglas.
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { jugadasDeRobots } from '../server/robot.js';

const PARTIDAS = 2000;
let semilla = 1;
const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
let rondas = 0;

for (let n = 0; n < PARTIDAS; n++) {
  let reloj = 0;
  const g = new Game({ azar, ahora: () => (reloj += 100) });
  const cuantos = 2 + (n % 5);
  for (let i = 0; i < cuantos; i++) g.unir(`p${i}`, `J${i}`);
  g.config.cartas = n % 4;
  g.config.uso = n % 2 ? 'una' : 'recarga';
  g.accion('p0', { tipo: 'empezar' });

  for (let paso = 0; g.fase !== 'terminado'; paso++) {
    assert(paso < 20000, `partida ${n} atascada en fase ${g.fase}`);
    const j = g.actual;
    const intentar = (tipo, extra) => {
      try { g.accion(j.id, { tipo, ...extra }); return true; } catch { return false; }
    };
    if ((g.fase === 'tirar' || g.fase === 'fin') && j.cartas.length && azar() < 0.2 && intentar('carta', { indice: 0 })) continue;
    if (g.fase === 'tirar') {
      for (const i of g.suyas(j.id)) if (azar() < 0.5) intentar('construir', { casilla: i });
      if (j.carcel && azar() < 0.5) intentar('fianza');
      assert(intentar('tirar'));
    } else if (g.fase === 'comprar') {
      if (!(azar() < 0.8 && intentar('comprar'))) assert(intentar('rechazar'));
    } else if (g.fase === 'ruleta') {
      assert(intentar('girar'));
    } else if (g.fase === 'girando') {
      g.vencer();
    } else if (g.fase === 'reto') {
      reloj += 4000;
      for (const x of g.vivos()) {
        if (g.reto.clase === 'toques') g.accion(x.id, { tipo: 'toque' });
        else if (g.reto.ganadorCuy === null) g.accion(x.id, { tipo: 'apostar', cuy: Math.floor(azar() * 4) });
      }
      g.vencer();
    } else if (g.fase === 'duelo') {
      g.vencer();
    } else if (g.fase === 'elegir') {
      assert(intentar('elegir', { id: g.vivos().find((x) => x !== j).id }));
    } else if (g.fase === 'subasta') {
      for (const x of g.vivos()) if (azar() < 0.5) try { g.accion(x.id, { tipo: 'pujar', monto: 50 }); } catch { /* sin dinero */ }
      g.cerrarSubasta();
    } else if (g.fase === 'renta') {
      if (!(azar() < 0.2 && intentar('duelo'))) assert(intentar('pagar'));
    } else if (g.fase === 'fin' && azar() < 0.5 && [5, 15, 25, 35, 4, 14, 24, 34, 6, 16, 26, 36].some((c) => intentar('viajar', { casilla: c }))) {
      continue;
    } else if (azar() < 0.05) {
      g.pasarPorTiempo();
    } else {
      const mia = g.suyas(j.id).find((i) => g.props[i].nivel === 0);
      if (mia !== undefined && azar() < 0.1 && intentar('subastar', { casilla: mia })) continue;
      assert(intentar('terminar'));
    }
    for (const x of g.jugadores) assert(x.dinero >= 0, `dinero negativo en partida ${n}`);
    for (const p of Object.values(g.props)) assert(!g.jugador(p.dueno).quebrado, `propiedad de quebrado en partida ${n}`);
    if (g.fase !== 'terminado') assert(!g.actual.quebrado, `turno de un quebrado en partida ${n}`);
  }
  assert(g.ganador);
  rondas += Math.min(g.ronda, g.maxRondas);
}
console.log(`OK: ${PARTIDAS} partidas completas, ${(rondas / PARTIDAS).toFixed(1)} rondas de promedio`);

// Partidas de robots: ninguna jugada debe ser rechazada ni quedarse atascada.
for (let n = 0; n < 500; n++) {
  let reloj = 0;
  const g = new Game({ azar, ahora: () => (reloj += 100) });
  g.unir('humano', 'Ana');
  for (let i = 0; i < 1 + (n % 5); i++) g.agregarRobot();
  g.jugadores[0].robot = true; // en la prueba también juega solo
  g.aplicarAjustes();
  g.fase = 'tirar';
  for (let paso = 0; g.fase !== 'terminado'; paso++) {
    assert(paso < 40000, `robots atascados en ${g.fase}`);
    const jugadas = jugadasDeRobots(g, 5000, azar);
    for (const [id, a] of jugadas) g.accion(id, a);
    reloj += 500;
    if (g.plazo() !== null && (g.fase === 'girando' || reloj >= g.plazo())) g.vencer();
    else reloj += 500;
  }
}
console.log('OK: 500 partidas de robots');

import { RULETA } from '../server/actividades.js';
for (const op of RULETA) {
  const g = new Game({ azar: () => 0.3 });
  g.unir('a', 'A');
  g.unir('b', 'B');
  g.accion('a', { tipo: 'empezar' });
  g.props[1] = { dueno: 'a', nivel: 2 };
  g.jugadores[1].dinero = 900;
  const foto = () => JSON.stringify([g.fase, g.jugadores, g.props, g.pozo, g.avisos.length]);
  g.rueda = { clase: 'ruleta', opciones: [op], elegido: 0 };
  g.fase = 'girando';
  const antes = foto().replace('girando', 'fin');
  g.resolverGiro();
  assert.notEqual(foto(), antes, `el premio "${op.corto}" no hace nada`);
}
console.log(`OK: los ${RULETA.length} premios de la ruleta hacen algo`);

// Renta de transportes: 25, 50, 100 y 200 según cuántos tenga el dueño.
import { TABLERO, FENOMENOS } from '../server/data.js';
{
  const g = new Game();
  g.unir('a', 'A');
  g.unir('b', 'B');
  const t = TABLERO.map((c, i) => i).filter((i) => TABLERO[i].tipo === 'transporte');
  assert.equal(t.length, 4);
  [25, 50, 100, 200].forEach((renta, k) => {
    g.props[t[k]] = { dueno: 'a', nivel: 0 };
    assert.equal(g.calcularRenta(t[0]), renta);
    assert.equal(TABLERO[t[k]].precio, 200);
  });
}
console.log('OK: rentas de transporte');

// El Niño se lleva 3 propiedades; CR7 sin casas no quita nada.
{
  const g = new Game({ azar: () => 0.3 });
  g.unir('a', 'A');
  g.unir('b', 'B');
  g.accion('a', { tipo: 'empezar' });
  for (const i of [1, 3, 5, 6, 9]) g.props[i] = { dueno: 'a', nivel: 1 };
  g.fenomeno(FENOMENOS[0]);
  assert.equal(Object.keys(g.props).length, 2);
  for (const q of Object.values(g.props)) q.nivel = 0;
  const [j] = g.jugadores;
  const antes = j.dinero;
  g.aplicar(j, { efecto: 'vender2' });
  assert.equal(Object.keys(g.props).length, 2);
  assert.equal(j.dinero, antes);
}
console.log('OK: El Niño y CR7');

// La renta solo pregunta si queda la ruleta rusa; si no, se paga sola.
for (const duelos of [1, 0]) {
  const g = new Game();
  g.unir('a', 'A');
  g.unir('b', 'B');
  g.accion('a', { tipo: 'empezar' });
  const [a, b] = g.jugadores;
  g.props[1] = { dueno: 'b', nivel: 0 };
  a.duelos = duelos;
  a.pos = 1;
  const antes = [a.dinero, b.dinero];
  const monto = g.calcularRenta(1);
  g.caer(a);
  assert.equal(g.fase, duelos ? 'renta' : 'fin');
  assert.deepEqual([a.dinero, b.dinero], duelos ? antes : [antes[0] - monto, antes[1] + monto]);
}
console.log('OK: pago de renta');
