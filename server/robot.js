// Jugadores controlados por la computadora. Usan las mismas acciones y reglas que las personas.
import { TABLERO, FIANZA } from './data.js';

const RESERVA = 150; // dinero que un robot intenta no gastar
const PAUSA = 2600; // ms de espera para que se vea lo que hace

// Devuelve las acciones [idRobot, accion] que corresponden ahora.
// quieto: ms transcurridos desde la última jugada.
export function jugadasDeRobots(juego, quieto, azar = Math.random) {
  const robots = juego.vivos().filter((j) => j.robot);
  if (robots.length === 0) return [];

  if (juego.fase === 'reto') {
    if (juego.reto.clase === 'toques') {
      // Entre 3 y 4 toques por segundo: una persona atenta les gana.
      return robots.filter(() => azar() < 0.7).map((r) => [r.id, { tipo: 'toque' }]);
    }
    if (juego.reto.ganadorCuy !== null) return [];
    return robots
      .filter((r) => !(r.id in juego.reto.apuestas) && azar() < 0.15)
      .map((r) => [r.id, { tipo: 'apostar', cuy: Math.floor(azar() * 4) }]);
  }
  if (quieto < PAUSA) return [];

  if (juego.fase === 'duelo') {
    const tirador = robots.find((r) => r.id === juego.ruso.turno);
    return tirador && !juego.ruso.perdedor ? [[tirador.id, { tipo: 'jalar' }]] : [];
  }

  if (juego.fase === 'subasta') {
    const { casilla, monto, lider } = juego.subasta;
    const limite = TABLERO[casilla].precio * 0.9;
    const minima = juego.siguientePuja(10);
    const postor = robots.find((r) => r.id !== lider && r.id !== juego.subasta.vendedor && minima <= limite && (!lider || minima > monto) && r.dinero - minima >= RESERVA);
    if (!postor) return [];
    const alta = juego.siguientePuja(50);
    const extra = alta <= limite && postor.dinero - alta >= RESERVA ? 50 : 10;
    return [[postor.id, { tipo: 'pujar', monto: extra }]];
  }

  const j = juego.actual;
  if (!j?.robot) return [];
  const hacer = (tipo, extra) => [[j.id, { tipo, ...extra }]];
  const obra = juego.suyas(j.id).find((i) => {
    return !juego.trabaObra(j, i) && j.dinero - juego.costoCasa(i) >= RESERVA;
  });

  // De vez en cuando usan sus cartas de poder.
  const poder = j.cartas.findIndex((c) => c.id !== 'viaje' && !juego.trabaCarta(j, c));
  if (poder >= 0 && azar() < 0.25) return hacer('carta', { indice: poder });

  switch (juego.fase) {
    case 'tirar':
      if (j.carcel && (j.pases || j.dinero >= FIANZA + 300)) return hacer('fianza');
      return hacer('tirar');
    case 'comprar':
      return hacer(j.dinero - TABLERO[j.pos].precio >= RESERVA ? 'comprar' : 'rechazar');
    case 'ruleta': return hacer('girar');
    case 'elegir': return hacer('elegir', { id: juego.vivos().filter((x) => x !== j).sort((a, b) => b.dinero - a.dinero)[0].id });
    case 'renta': return hacer(j.duelos > 0 && juego.renta.monto > 150 ? 'duelo' : 'pagar');
    case 'fin': return obra !== undefined ? hacer('construir', { casilla: obra }) : hacer('terminar');
    default: return [];
  }
}
