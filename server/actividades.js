// Ruletas (actividades y destinos) y minijuegos para todos. Se agregan a la clase Game.
import { TABLERO, FENOMENOS } from './data.js';

export const TIEMPO_GIRO = 4500;
export const TIEMPO_TOQUES = 9000; // incluye 3 s de cuenta regresiva
export const TIEMPO_CARRERA = 15000;
export const TIEMPO_CORRIENDO = 9000;
export const PREMIO_RETO = 200;
export const CUYES = ['Canela', 'Rayo', 'Panchito', 'Manchas'];

export const RULETA = [
  { id: 'premio', icono: '💵', corto: 'GANA 250', texto: 'Premio de S/250' },
  { id: 'toques', icono: '👆', corto: 'DEDOS', texto: 'Minijuego: Dedos rápidos' },
  { id: 'casa', icono: '🏠', corto: 'CASA GRATIS', texto: 'Casa gratis' },
  { id: 'multa', icono: '💸', corto: 'MULTA 120', texto: 'Multa de S/120' },
  { id: 'inmunidad', icono: '🧿', corto: 'INMUNIDAD', texto: '¡Inmunidad por 2 rondas!' },
  { id: 'carrera', icono: '🐹', corto: 'CUYES', texto: 'Minijuego: Carrera de cuyes' },
  { id: 'magaly', icono: '📸', corto: 'MAGALY', texto: '¡Magaly te ampayó! Pierdes un turno' },
  { id: 'terreno', icono: '🎁', corto: 'CIUDAD GRATIS', texto: 'Ciudad gratis' },
  { id: 'pachamanca', icono: '🍲', corto: 'PACHAMANCA', texto: 'Pachamanca: cada rival te da S/40' },
  { id: 'x2', icono: '✖️', corto: 'RENTA X2', texto: 'Tu próxima renta cobrada vale doble' },
  { id: 'cambiazo', icono: '🔄', corto: 'CAMBIAZO', texto: 'Intercambias tu dinero con un rival' },
  { id: 'charito', icono: '🍻', corto: 'JUERGA', texto: 'Saliste con la fingi de Charito, tomaste: pierdes un turno' },
  { id: 'robin', icono: '🏹', corto: 'ROBIN HOOD', texto: 'El más rico ayuda al más pobre' },
  { id: 'moneda', icono: '🪙', corto: 'CARA O SELLO', texto: 'Cara o sello: ganas o pierdes S/300' },
  { id: 'nino', icono: '🌊', corto: 'EL NIÑO', texto: 'Desataste el Fenómeno del Niño' },
  { id: 'menos', icono: '📉', corto: 'SUBE DÓLAR', texto: 'Pierdes la cuarta parte de tu plata' },
  { id: 'carcel', icono: '👮', corto: 'CÁRCEL', texto: '¡A la cárcel!' },
  { efecto: 'ganar', valor: 1, icono: '🪙', corto: '10 000 INTIS', texto: '¡Ganaste 10 000 intis! Hoy valen un céntimo: toma S/1' },
  { efecto: 'ganar', valor: 740, icono: '💲', corto: 'BONO $200', texto: 'US$200 de bono por trabajar en Innovar: S/740' },
  { efecto: 'ganar', valor: 300, icono: '🎄', corto: 'NAVIDAD', texto: '¡Aguinaldo y canastón navideño! S/300' },
  { efecto: 'cobrar', valor: 50, icono: '🎂', corto: 'CUMPLEAÑOS', texto: '¡Es tu cumpleaños! Cada rival te da S/50' },
  { efecto: 'vender2', icono: '⚽', corto: 'CR7', texto: 'Conociste a CR7: vendes 2 casas para seguirlo (si no tienes, no pierdes nada)' },
  { efecto: 'ganar', valor: 300, icono: '🐐', corto: 'MESSI', texto: 'Messi te firmó la camiseta: la vendes en S/300' },
  { efecto: 'todos', valor: 100, icono: '🇵🇪', corto: 'GANÓ PERÚ', texto: '¡Ganó la selección! Todos reciben S/100' },
  { efecto: 'inicio', icono: '🏁', corto: 'AL INICIO', texto: 'Regresas a la Salida (y cobras)' },
  { efecto: 'remate', icono: '🔨', corto: 'REMATE', texto: '¡Remate! Se subasta una ciudad libre' },
];

export const PORCIONES = 18;

export const actividades = {
  abrirRuleta() {
    const bolsa = [...RULETA];
    const opciones = [];
    while (opciones.length < PORCIONES) opciones.push(...bolsa.splice(Math.floor(this.azar() * bolsa.length), 1));
    this.rueda = { clase: 'ruleta', titulo: 'Ruleta de actividades', opciones, elegido: null };
    this.fase = 'ruleta';
  },

  girar(j) {
    if (this.fase !== 'ruleta') throw new Error('No hay ruleta para girar');
    this.rueda.elegido = Math.floor(this.azar() * this.rueda.opciones.length);
    this.rueda.num = ++this.contador;
    this.rueda.jugador = j.nombre;
    this.cierra = this.ahora() + TIEMPO_GIRO;
    this.fase = 'girando';
  },

  resolverGiro() {
    const j = this.actual;
    const { opciones, elegido } = this.rueda;
    const op = opciones[elegido];
    this.fase = 'fin';
    this.log(`🎡 ${j.nombre}: ${op.texto}`);
    const rivales = this.vivos().filter((x) => x !== j);
    if (op.efecto) return this.aplicar(j, op);
    switch (op.id) {
      case 'premio': j.dinero += 250; break;
      case 'multa':
        if (!this.inmune(j) && this.cobrar(j, 120, null)) this.pozo += 120;
        break;
      case 'casa': this.casaGratis(j); break;
      case 'terreno': {
        const libres = TABLERO.map((c, i) => i).filter((i) => TABLERO[i].precio && TABLERO[i].tipo !== 'unica' && !this.props[i]);
        if (libres.length) {
          const i = this.elegir(libres);
          this.props[i] = { dueno: j.id, nivel: 0 };
          this.log(`${j.nombre} recibe ${TABLERO[i].nombre} gratis`);
        } else {
          j.dinero += 150;
          this.log(`Ya no quedan ciudades libres: ${j.nombre} recibe S/150`);
        }
        break;
      }
      case 'pachamanca':
        for (const r of rivales) {
          if (this.fase === 'terminado') break;
          this.cobrar(r, 40, j);
        }
        break;
      case 'robin': {
        const orden = this.vivos().sort((a, b) => b.dinero - a.dinero);
        const rico = orden[0];
        const pobre = orden[orden.length - 1];
        const monto = Math.min(150, rico.dinero);
        rico.dinero -= monto;
        pobre.dinero += monto;
        this.log(`${rico.nombre} le da S/${monto} a ${pobre.nombre}`);
        break;
      }
      case 'duelo': j.duelos++; break;
      case 'carcel': this.arrestar(j); break;
      case 'x2': j.x2++; break;
      case 'escudo': j.escudo++; break;
      case 'magaly':
      case 'charito':
        if (this.inmune(j)) this.log(`🧿 La inmunidad salva a ${j.nombre}`);
        else { j.pierde = 1; this.dobles = 0; }
        break;
      case 'inmunidad': this.darInmunidad(j); break;
      case 'nino': this.fenomeno(FENOMENOS[0]); break;
      case 'menos': {
        const monto = Math.floor(j.dinero / 4);
        j.dinero -= monto;
        this.pozo += monto;
        break;
      }
      case 'moneda':
        if (this.azar() < 0.5) {
          j.dinero += 300;
          this.log(`🪙 ¡Cara! ${j.nombre} gana S/300`);
        } else {
          this.log(`🪙 Sello… ${j.nombre} pierde S/300`);
          if (this.cobrar(j, 300, null)) this.pozo += 300;
        }
        break;
      case 'cambiazo': this.fase = 'elegir'; break;
      case 'duelo': j.duelos++; break;
      case 'toques':
      case 'carrera': this.abrirReto(op.id); break;
    }
  },

  elegirCambio(j, id) {
    if (this.fase !== 'elegir') throw new Error('No hay cambio pendiente');
    const otro = this.vivos().find((x) => x.id === id && x !== j);
    if (!otro) throw new Error('Elige a un rival');
    this.avisar({ tipo: 'cambio', a: j.id, b: otro.id, antesA: j.dinero, antesB: otro.dinero });
    [j.dinero, otro.dinero] = [otro.dinero, j.dinero];
    this.log(`🔄 ${j.nombre} y ${otro.nombre} intercambian su dinero`);
    this.fase = 'fin';
  },

  abrirReto(clase) {
    const ahora = this.ahora();
    this.reto = {
      clase,
      num: ++this.contador,
      puntos: {}, // toques de cada jugador
      apuestas: {}, // cuy elegido por cada jugador
      ganadorCuy: null,
    };
    this.cierra = ahora + (clase === 'toques' ? TIEMPO_TOQUES : TIEMPO_CARRERA);
    this.inicioReto = ahora + (clase === 'toques' ? 3000 : 0);
    this.ultimoToque = {};
    this.fase = 'reto';
  },

  toque(j) {
    if (this.fase !== 'reto' || this.reto.clase !== 'toques' || j.quebrado) return;
    const ahora = this.ahora();
    if (ahora < this.inicioReto || ahora - (this.ultimoToque[j.id] ?? 0) < 60) return;
    this.ultimoToque[j.id] = ahora;
    this.reto.puntos[j.id] = (this.reto.puntos[j.id] ?? 0) + 1;
  },

  apostar(j, cuy) {
    if (this.fase !== 'reto' || this.reto.clase !== 'carrera') throw new Error('No hay carrera');
    if (j.quebrado) throw new Error('Estás fuera del juego');
    if (this.reto.ganadorCuy !== null) throw new Error('La carrera ya empezó');
    if (!CUYES[cuy]) throw new Error('Ese cuy no existe');
    this.reto.apuestas[j.id] = cuy;
    // Cuando todos apostaron la carrera empieza antes.
    if (this.vivos().every((x) => x.id in this.reto.apuestas)) this.cierra = Math.min(this.cierra, this.ahora() + 2000);
  },

  resolverReto() {
    const r = this.reto;
    // Cerradas las apuestas, primero corren los cuyes y después se paga.
    if (r.clase === 'carrera' && r.ganadorCuy === null) {
      r.ganadorCuy = Math.floor(this.azar() * CUYES.length);
      this.cierra = this.ahora() + TIEMPO_CORRIENDO;
      return;
    }
    let ganadores;
    if (r.clase === 'toques') {
      const max = Math.max(0, ...Object.values(r.puntos));
      ganadores = max ? this.vivos().filter((j) => r.puntos[j.id] === max) : [];
    } else {
      const cuy = r.ganadorCuy;
      this.log(`🐹 ¡Gana el cuy ${CUYES[cuy]}!`);
      ganadores = this.vivos().filter((j) => r.apuestas[j.id] === cuy);
    }
    for (const g of ganadores) g.dinero += PREMIO_RETO;
    this.log(ganadores.length
      ? `🏅 ${ganadores.map((g) => g.nombre).join(' y ')} ${ganadores.length > 1 ? 'ganan' : 'gana'} S/${PREMIO_RETO}`
      : 'Nadie ganó esta vez');
    this.reto = null;
    this.fase = 'fin';
  },

  // Lo llama el servidor cuando se cumple el tiempo de la fase actual.
  vencer() {
    if (this.fase === 'subasta') this.cerrarSubasta();
    else if (this.fase === 'girando') this.resolverGiro();
    else if (this.fase === 'reto') this.resolverReto();
    else if (this.fase === 'duelo') this.resolverDuelo();
  },

  plazo() {
    if (this.fase === 'subasta') return this.subasta.cierra;
    return ['girando', 'reto', 'duelo'].includes(this.fase) ? this.cierra : null;
  },
};
