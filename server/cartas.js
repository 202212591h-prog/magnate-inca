// Ajustes de la partida y cartas de poder. Se agregan a la clase Game.
import { TABLERO } from './data.js';

export const OPCIONES = {
  maximo: [2, 3, 4, 5, 6],
  dinero: [1000, 1500, 2500, 5000],
  rondas: [15, 30, 50],
  cartas: [0, 1, 2, 3], // cartas de poder por jugador
  uso: ['una', 'recarga'], // se gastan, o vuelven tras unas rondas
};
export const AJUSTES = { maximo: 6, dinero: 1500, rondas: 30, cartas: 2, uso: 'una' };
export const RECARGA = 4;

export const PODERES = {
  inmunidad: { icono: '🧿', nombre: 'Inmunidad', texto: '2 rondas sin rentas ni castigos' },
  x2: { icono: '✖️', nombre: 'Renta x2', texto: 'Tu próxima renta cobrada vale doble' },
  robo: { icono: '🦝', nombre: 'Choro', texto: 'Le quitas S/150 al rival más rico' },
  demoler: { icono: '🚜', nombre: 'Demoler', texto: 'Tumbas una casa de un rival' },
  casa: { icono: '🏗️', nombre: 'Albañil', texto: 'Construyes una casa gratis' },
  cambio: { icono: '🔄', nombre: 'Cambiazo', texto: 'Eliges un rival e intercambian su dinero (después de tirar)' },
};

export const poderes = {
  configurar(clave, valor) {
    if (this.fase !== 'sala') throw new Error('Los ajustes se cambian antes de empezar');
    if (!OPCIONES[clave]?.includes(valor)) throw new Error('Ajuste inválido');
    if (clave === 'maximo' && valor < this.jugadores.length) throw new Error('Ya hay más jugadores que eso');
    this.config[clave] = valor;
  },

  aplicarAjustes() {
    this.maxRondas = this.config.rondas;
    const ids = Object.keys(PODERES);
    for (const j of this.jugadores) {
      j.dinero = this.config.dinero;
      const bolsa = [...ids];
      j.cartas = Array.from({ length: this.config.cartas }, () => ({
        id: bolsa.splice(Math.floor(this.azar() * bolsa.length), 1)[0],
        desde: 1, // ronda en la que vuelve a estar lista
      }));
    }
  },

  // Devuelve el motivo por el que no se puede usar, o null si se puede.
  trabaCarta(j, carta) {
    if (!carta) return 'No tienes esa carta';
    if (this.fase !== 'tirar' && this.fase !== 'fin') return 'Ahora no puedes usar cartas';
    if (carta.desde > this.ronda) return `Se recarga en la ronda ${carta.desde}`;
    if (carta.id === 'cambio' && this.fase !== 'fin') return 'Úsala después de tirar los dados';
    if (carta.id === 'demoler' && this.casasRivales(j).length === 0) return 'Ningún rival tiene casas';
    return null;
  },

  casasRivales(j) {
    return Object.keys(this.props).map(Number).filter((i) => {
      const p = this.props[i];
      return p.dueno !== j.id && p.nivel > 0 && !this.inmune(this.jugador(p.dueno));
    });
  },

  usarCarta(j, indice) {
    const carta = j.cartas[indice];
    const traba = this.trabaCarta(j, carta);
    if (traba) throw new Error(traba);
    const poder = PODERES[carta.id];
    if (this.config.uso === 'recarga') carta.desde = this.ronda + RECARGA;
    else j.cartas.splice(indice, 1);
    this.anunciar(j, poder.icono, `Usa la carta ${poder.nombre}: ${poder.texto}`, 'poder');
    if (carta.id === 'inmunidad') this.darInmunidad(j);
    else if (carta.id === 'x2') j.x2++;
    else if (carta.id === 'casa') this.casaGratis(j);
    else if (carta.id === 'cambio') this.fase = 'elegir';
    else if (carta.id === 'demoler') {
      const i = this.elegir(this.casasRivales(j));
      this.props[i].nivel--;
      this.avisar({ tipo: 'demoler', casillas: [i] });
      this.log(`🚜 Cae una casa en ${TABLERO[i].nombre}`);
    } else if (carta.id === 'robo') {
      const rico = this.vivos().filter((x) => x !== j).sort((a, b) => b.dinero - a.dinero)[0];
      if (this.inmune(rico)) return this.log(`🧿 ${rico.nombre} tiene inmunidad y no le roban`);
      const monto = Math.min(150, rico.dinero);
      rico.dinero -= monto;
      j.dinero += monto;
    }
  },
};
