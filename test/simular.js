// Juega muchas partidas al azar para detectar errores en las reglas.
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';

const PARTIDAS = 2000;
let semilla = 1;
const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
let rondas = 0;

for (let n = 0; n < PARTIDAS; n++) {
  const g = new Game({ azar });
  const cuantos = 2 + (n % 5);
  for (let i = 0; i < cuantos; i++) g.unir(`p${i}`, `J${i}`);
  g.accion('p0', { tipo: 'empezar' });

  for (let paso = 0; g.fase !== 'terminado'; paso++) {
    assert(paso < 20000, `partida ${n} atascada en fase ${g.fase}`);
    const j = g.actual;
    const intentar = (tipo, extra) => {
      try { g.accion(j.id, { tipo, ...extra }); return true; } catch { return false; }
    };
    if (g.fase === 'tirar') {
      for (const i of g.suyas(j.id)) if (azar() < 0.5) intentar('construir', { casilla: i });
      if (j.carcel && azar() < 0.5) intentar('fianza');
      assert(intentar('tirar'));
    } else if (g.fase === 'comprar') {
      if (!(azar() < 0.8 && intentar('comprar'))) assert(intentar('rechazar'));
    } else if (g.fase === 'subasta') {
      for (const x of g.vivos()) if (azar() < 0.5) try { g.accion(x.id, { tipo: 'pujar', monto: 50 }); } catch { /* sin dinero */ }
      g.cerrarSubasta();
    } else if (g.fase === 'renta') {
      if (!(azar() < 0.2 && intentar('duelo'))) assert(intentar('pagar'));
    } else {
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
