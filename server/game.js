// Reglas del juego. El servidor es el único que decide; los navegadores solo piden acciones.
import { TABLERO, PERSONAJES, COLORES, CARTAS, EVENTOS, MAZOS, FENOMENOS, INICIAL, SUELDO, FIANZA, MAX_NIVEL } from './data.js';

import { actividades } from './actividades.js';
import { poderes, AJUSTES } from './cartas.js';

export const MAX_JUGADORES = 6;
export const TIEMPO_SUBASTA = 12000;
export const TIEMPO_DISPARO = 9000;

export class Game {
  constructor({ azar = Math.random, maxRondas = 30, ahora = Date.now } = {}) {
    this.azar = azar;
    this.ahora = ahora;
    this.rueda = null;
    this.reto = null;
    this.ruso = null;
    this.avisos = []; // cosas que los navegadores deben animar
    this.contador = 0; // numera cada giro y minijuego
    this.maxRondas = maxRondas;
    this.config = { ...AJUSTES, rondas: maxRondas };
    this.anfitrionId = null;
    this.jugadores = [];
    this.fase = 'sala'; // sala, tirar, comprar, subasta, renta, fin, terminado
    this.turno = 0;
    this.ronda = 1;
    this.props = {}; // casilla -> { dueno, nivel }
    this.pozo = 0;
    this.dados = [1, 1];
    this.tirada = 0; // cambia en cada lanzamiento para animar
    this.registro = [];
    this.evento = null;
    this.carta = null;
    this.subasta = null;
    this.renta = null;
    this.dobles = 0;
    this.ganador = null;
  }

  log(texto) {
    this.registro.push(texto);
    if (this.registro.length > 40) this.registro.shift();
  }

  avisar(aviso) {
    this.avisos.push({ num: ++this.contador, ...aviso });
    if (this.avisos.length > 15) this.avisos.shift();
  }

  jugador(id) { return this.jugadores.find((j) => j.id === id); }
  get actual() { return this.jugadores[this.turno]; }
  vivos() { return this.jugadores.filter((j) => !j.quebrado); }
  dado() { return 1 + Math.floor(this.azar() * 6); }
  elegir(lista) { return lista[Math.floor(this.azar() * lista.length)]; }

  // El anfitrión es quien se eligió o, si no, la primera persona (nunca un robot).
  get anfitrion() {
    return this.jugadores.find((j) => j.id === this.anfitrionId && !j.robot) ?? this.jugadores.find((j) => !j.robot);
  }

  unir(id, nombre, robot = false) {
    if (this.fase !== 'sala') throw new Error('La partida ya empezó');
    // Si la sala está llena, una persona puede ocupar el sitio de un robot.
    const sobra = !robot && this.jugadores.length >= this.config.maximo && this.jugadores.findLast((j) => j.robot);
    if (sobra) this.quitar(sobra.id);
    if (this.jugadores.length >= this.config.maximo) throw new Error('La sala está llena');
    const usados = new Set(this.jugadores.map((j) => j.personaje));
    const personaje = PERSONAJES.find((p) => !usados.has(p.id)).id;
    const colorUsado = new Set(this.jugadores.map((j) => j.color));
    this.jugadores.push({
      id,
      robot,
      cartas: [],
      nombre: String(nombre || 'Jugador').trim().slice(0, 16) || 'Jugador',
      personaje,
      color: COLORES.find((c) => !colorUsado.has(c)),
      dinero: INICIAL,
      pos: 0,
      carcel: 0, // turnos que le quedan preso
      pases: 0,
      duelos: 1, // una sola ruleta rusa en toda la partida
      inmuneHasta: 0, // ronda hasta la que no le pasa nada malo
      pierde: 0, // turnos que debe saltarse
      x2: 0, // próximas rentas que cobra al doble
      escudo: 0, // próximas rentas que no paga
      viajo: false,
      vuelos: 0, // cambia al viajar para animar el salto
      quebrado: false,
    });
  }

  agregarRobot() {
    const nombres = ['Robo Pepe', 'Robo Lucha', 'Robo Tito', 'Robo Nina', 'Robo Beto', 'Robo Rosa'];
    const libre = nombres.find((n) => !this.jugadores.some((j) => j.nombre === n));
    this.unir(`robot-${++this.contador}`, libre, true);
  }

  quitar(id) {
    const j = this.jugador(id);
    if (!j) return;
    if (this.fase === 'sala') {
      this.jugadores = this.jugadores.filter((x) => x !== j);
    } else if (!j.quebrado && this.fase !== 'terminado') {
      this.log(`${j.nombre} abandonó la partida`);
      this.quebrar(j, null);
    }
  }

  accion(id, a) {
    const j = this.jugador(id);
    if (!j) throw new Error('No estás en la partida');

    if (a.tipo === 'personaje') {
      if (this.fase !== 'sala') throw new Error('Ya no se puede cambiar');
      if (!PERSONAJES.some((p) => p.id === a.valor)) throw new Error('Personaje inválido');
      if (this.jugadores.some((x) => x !== j && x.personaje === a.valor)) throw new Error('Ese personaje ya está elegido');
      j.personaje = a.valor;
      return;
    }
    if (a.tipo === 'empezar') {
      if (this.fase !== 'sala') throw new Error('Ya empezó');
      if (this.anfitrion !== j) throw new Error('Solo el anfitrión puede empezar');
      if (this.jugadores.length < 2) throw new Error('Faltan jugadores (mínimo 2)');
      this.aplicarAjustes();
      this.fase = 'tirar';
      this.log(`¡Empieza la partida! Turno de ${this.actual.nombre}`);
      return;
    }
    if (a.tipo === 'pujar') return this.pujar(j, a.monto);
    if (a.tipo === 'toque') return this.toque(j);
    if (a.tipo === 'jalar') return this.jalar(j);
    if (a.tipo === 'apostar') return this.apostar(j, a.cuy);

    if (this.fase === 'sala' || this.fase === 'terminado') throw new Error('No hay partida en curso');
    if (j !== this.actual) throw new Error('No es tu turno');

    switch (a.tipo) {
      case 'tirar': return this.tirar(j);
      case 'girar': return this.girar(j);
      case 'fianza': return this.pagarFianza(j);
      case 'comprar': return this.comprar(j);
      case 'rechazar': return this.abrirSubasta();
      case 'pagar': return this.pagarRenta(j);
      case 'duelo': return this.duelo(j);
      case 'elegir': return this.elegirCambio(j, a.id);
      case 'viajar': return this.viajar(j, a.casilla);
      case 'construir': return this.construir(j, a.casilla);
      case 'vender': return this.vender(j, a.casilla);
      case 'subastar': return this.subastarPropia(j, a.casilla);
      case 'carta': return this.usarCarta(j, a.indice);
      case 'terminar':
        if (this.fase !== 'fin') throw new Error('Aún no puedes terminar');
        return this.siguiente();
      default: throw new Error('Acción desconocida');
    }
  }

  // Desde un transporte puedes ir a otro, una vez por tirada.
  viajar(j, destino) {
    if (this.fase !== 'fin' || TABLERO[j.pos].tipo !== 'transporte') throw new Error('Solo se viaja desde un transporte');
    if (j.viajo) throw new Error('Ya viajaste en este turno');
    if (TABLERO[destino]?.tipo !== 'transporte' || destino === j.pos) throw new Error('Elige otro transporte');
    j.viajo = true;
    if (destino < j.pos) this.sueldo(j);
    j.pos = destino;
    j.vuelos++;
    this.log(`🚌 ${j.nombre} viaja a ${TABLERO[destino].nombre}`);
    // El pasaje ya se pagó al llegar: aquí no se cobra renta, y si está libre se puede comprar.
    if (!this.props[destino]) this.fase = 'comprar';
  }

  tirar(j) {
    if (this.fase !== 'tirar') throw new Error('No puedes tirar ahora');
    j.viajo = false;
    this.carta = null;
    const d = [this.dado(), this.dado()];
    this.dados = d;
    this.tirada++;
    const doble = d[0] === d[1];
    const total = d[0] + d[1];
    this.log(`${j.nombre} sacó ${d[0]} + ${d[1]}`);

    if (j.carcel > 0) {
      if (doble) {
        j.carcel = 0;
        this.avisar({ tipo: 'libre', de: j.id });
        this.log(`${j.nombre} sale de la cárcel con dobles`);
      } else if (--j.carcel > 0) {
        this.fase = 'fin';
        return;
      } else {
        this.log(`${j.nombre} paga la fianza obligatoria`);
        if (!this.cobrar(j, FIANZA, null)) return;
        this.avisar({ tipo: 'libre', de: j.id });
      }
      this.dobles = 0;
    } else if (doble) {
      if (++this.dobles === 3) {
        this.arrestar(j);
        this.fase = 'fin';
        return;
      }
    } else {
      this.dobles = 0;
    }
    this.avanzar(j, total);
  }

  avanzar(j, pasos) {
    const destino = j.pos + pasos;
    if (destino >= TABLERO.length) this.sueldo(j);
    j.pos = destino % TABLERO.length;
    this.caer(j);
  }

  sueldo(j) {
    const monto = SUELDO;
    j.dinero += monto;
    this.avisar({ tipo: 'sueldo', de: j.id, monto });
    this.log(`${j.nombre} pasa por la Salida y cobra S/${monto}`);
  }

  caer(j) {
    const i = j.pos;
    const c = TABLERO[i];
    this.fase = 'fin';
    if (c.precio) {
      const p = this.props[i];
      if (!p && c.tipo === 'unica') {
        this.iniciarSubasta(i);
      } else if (!p) {
        this.fase = 'comprar';
      } else if (p.dueno !== j.id) {
        const monto = this.calcularRenta(i);
        if (monto > 0 && this.inmune(j)) {
          this.log(`🧿 ${j.nombre} tiene inmunidad y no paga renta`);
        } else if (monto > 0) {
          this.renta = { casilla: i, dueno: p.dueno, monto };
          this.fase = 'renta';
          // Solo se pregunta si aún puede jugarse la ruleta rusa; si no, paga de frente.
          if (j.duelos <= 0) this.pagarRenta(j);
        }
      }
    } else if (c.tipo === 'impuesto') {
      if (this.inmune(j)) return this.log(`🧿 ${j.nombre} tiene inmunidad y no paga impuestos`);
      this.log(`${j.nombre} paga S/${c.monto} a la SUNAT`);
      if (this.cobrar(j, c.monto, null)) this.pozo += c.monto;
    } else if (c.tipo === 'feria') {
      if (this.pozo > 0) {
        j.dinero += this.pozo;
        this.log(`¡${j.nombre} se lleva el pozo de la Feria: S/${this.pozo}!`);
        this.pozo = 0;
      }
      this.abrirRuleta();
    } else if (c.tipo === 'ruleta') {
      this.abrirRuleta();
    } else if (c.tipo === 'arresto') {
      this.arrestar(j);
    } else if (c.efecto) {
      this.casillaPeru(j, c);
    } else if (c.tipo === 'suerte') {
      this.sacarCarta(j);
    }
  }

  // Muestra un aviso grande a todos.
  anunciar(j, icono, texto, clase = 'suerte', lugar = '') {
    this.avisar({ tipo: 'carta', clase, icono, texto, jugador: j.nombre, de: j.id, lugar });
    this.log(`${icono} ${j.nombre}: ${texto}`);
  }

  inmune(j) { return j.inmuneHasta >= this.ronda; }

  darInmunidad(j) { j.inmuneHasta = this.ronda + 2; }

  casillaPeru(j, casilla) {
    const c = casilla.efecto === 'mazo' ? this.elegir(MAZOS[casilla.tipo]) : casilla;
    this.anunciar(j, c.icono, c.texto, casilla.tipo, casilla.nombre);
    this.aplicar(j, c);
  }

  aplicar(j, c) {
    if (this.inmune(j) && ['turno', 'pagar', 'retroceder', 'vender2'].includes(c.efecto)) {
      this.log(`🧿 La inmunidad salva a ${j.nombre}`);
    } else if (c.efecto === 'inicio') {
      j.pos = 0;
      j.vuelos++;
      this.sueldo(j);
    } else if (c.efecto === 'todos') {
      for (const x of this.vivos()) x.dinero += c.valor;
    } else if (c.efecto === 'vender2') {
      // Solo vende casas: si no tienes, no pierdes nada.
      const vendidas = [];
      for (const i of this.suyas(j.id)) {
        while (vendidas.length < 2 && this.props[i].nivel > 0) {
          this.liquidar(j, i);
          vendidas.push(i);
        }
      }
      if (vendidas.length) this.avisar({ tipo: 'demoler', casillas: vendidas, titulo: '⚽ Vendiste casas por CR7' });
      else this.log(`⚽ ${j.nombre} no tiene casas: no pierde nada`);
    } else if (c.efecto === 'remate') {
      this.rematar();
    } else if (c.efecto === 'inmunidad') {
      this.darInmunidad(j);
    } else if (c.efecto === 'x2') {
      j.x2++;
    } else if (c.efecto === 'escudo') {
      j.escudo++;
    } else if (c.efecto === 'pase') {
      j.pases++;
    } else if (c.efecto === 'duelo') {
      j.duelos++;
    } else if (c.efecto === 'casa') {
      this.casaGratis(j);
    } else if (c.efecto === 'turno') {
      j.pierde = c.valor || 1;
      this.dobles = 0;
    } else if (c.efecto === 'ganar') {
      j.dinero += c.valor;
    } else if (c.efecto === 'pagar') {
      if (this.cobrar(j, c.valor, null)) this.pozo += c.valor;
    } else if (c.efecto === 'cobrar') {
      for (const r of this.vivos().filter((x) => x !== j)) {
        if (this.fase === 'terminado') break;
        this.cobrar(r, c.valor, j);
      }
    } else if (c.efecto === 'retroceder') {
      j.pos = (j.pos - c.valor + TABLERO.length) % TABLERO.length;
      this.caer(j);
    }
  }

  casaGratis(j) {
    const mias = this.suyas(j.id).filter((i) => TABLERO[i].tipo === 'calle' && this.props[i].nivel < 4);
    if (mias.length) {
      const i = this.elegir(mias);
      this.props[i].nivel++;
      this.avisar({ tipo: 'obra', casilla: i, de: j.id });
      this.log(`Casa gratis en ${TABLERO[i].nombre}`);
    } else {
      j.dinero += 100;
      this.log(`${j.nombre} no tiene dónde construir y recibe S/100`);
    }
  }

  // Sorpresa para toda la mesa.
  fenomeno(f = this.elegir(FENOMENOS)) {
    if (f.id !== 'nino') this.avisar({ tipo: 'carta', clase: 'fenomeno', icono: f.icono, texto: f.texto, jugador: f.nombre });
    this.log(`${f.icono} ${f.nombre}: ${f.texto}`);
    const vivos = this.vivos().sort((a, b) => b.dinero - a.dinero);
    if (f.id === 'nino') {
      // El agua se lleva hasta 3 propiedades completas (con todo lo construido).
      const lista = Object.keys(this.props).map(Number)
        .filter((i) => !this.inmune(this.jugador(this.props[i].dueno)));
      const perdidas = [];
      this.avisar({ tipo: 'nino', perdidas });
      for (let k = 0; k < 3 && lista.length; k++) {
        const [i] = lista.splice(Math.floor(this.azar() * lista.length), 1);
        const dueno = this.jugador(this.props[i].dueno);
        delete this.props[i];
        perdidas.push({ casilla: i, nombre: TABLERO[i].nombre, dueno: dueno.nombre, color: dueno.color });
        this.log(`🌊 ${dueno.nombre} pierde ${TABLERO[i].nombre}`);
      }
    } else if (f.id === 'plata') {
      for (const j of vivos) j.dinero += 100;
    } else if (f.id === 'sunat') {
      const rico = vivos[0];
      if (!this.inmune(rico)) {
        const monto = Math.min(200, rico.dinero);
        rico.dinero -= monto;
        this.pozo += monto;
      }
    } else if (f.id === 'bono') {
      vivos[vivos.length - 1].dinero += 250;
    }
  }

  arrestar(j) {
    if (this.inmune(j)) return this.log(`🧿 ${j.nombre} tiene inmunidad y se salva de la cárcel`);
    j.pos = TABLERO.findIndex((c) => c.tipo === 'visita');
    j.carcel = 3;
    this.dobles = 0;
    this.avisar({ tipo: 'carcel', de: j.id });
    this.log(`${j.nombre} va a la cárcel`);
  }

  pagarFianza(j) {
    if (this.fase !== 'tirar' || j.carcel === 0) throw new Error('No estás preso');
    if (j.pases > 0) {
      j.pases--;
      this.log(`${j.nombre} usa su pase y sale de la cárcel`);
    } else {
      if (j.dinero < FIANZA) throw new Error('No te alcanza');
      j.dinero -= FIANZA;
      this.pozo += FIANZA;
      this.log(`${j.nombre} paga S/${FIANZA} de fianza`);
    }
    j.carcel = 0;
    this.avisar({ tipo: 'libre', de: j.id });
  }

  grupoCompleto(dueno, grupo) {
    return TABLERO.every((c, i) => c.grupo !== grupo || this.props[i]?.dueno === dueno);
  }

  calcularRenta(i) {
    const c = TABLERO[i];
    const p = this.props[i];
    const dueno = this.jugador(p.dueno);
    if (dueno.carcel > 0) return 0;
    let monto;
    if (c.tipo === 'unica') {
      monto = Math.round(c.precio * 0.3) * [1, 2, 3, 4, 6][p.nivel];
    } else if (c.tipo === 'transporte') {
      if (this.evento?.id === 'paro') return 0;
      const n = TABLERO.filter((t, k) => t.tipo === 'transporte' && this.props[k]?.dueno === p.dueno).length;
      monto = 25 * 2 ** (n - 1);
    } else {
      const base = Math.round(c.precio * 0.12);
      monto = p.nivel > 0
        ? base * [0, 4, 9, 16, 24][p.nivel]
        : base * (this.grupoCompleto(p.dueno, c.grupo) ? 2 : 1);
    }
    if (this.evento?.id === 'turismo') monto *= 1.5;
    if (dueno.x2 > 0) monto *= 2;
    return Math.round(monto);
  }

  comprar(j) {
    if (this.fase !== 'comprar') throw new Error('No hay nada que comprar');
    const precio = TABLERO[j.pos].precio;
    if (j.dinero < precio) throw new Error('No te alcanza');
    j.dinero -= precio;
    this.props[j.pos] = { dueno: j.id, nivel: 0 };
    this.log(`${j.nombre} compra ${TABLERO[j.pos].nombre} por S/${precio}`);
    this.fase = 'fin';
  }

  abrirSubasta() {
    if (this.fase !== 'comprar') throw new Error('No hay nada que subastar');
    this.iniciarSubasta(this.actual.pos);
  }

  // Valor de la puja si alguien sube "extra".
  siguientePuja(extra) {
    const s = this.subasta;
    return Math.min(s.tope, s.lider ? s.monto + extra : s.base);
  }

  // El banco abre a mitad de precio; un dueño, al valor completo. Nadie paga más de 1.5 veces.
  iniciarSubasta(casilla, vendedor = null, volver = 'fin') {
    const precio = TABLERO[casilla].precio;
    const base = vendedor ? precio : Math.round(precio / 20) * 10;
    const tope = Math.round(precio * 1.5);
    this.subasta = { casilla, vendedor, volver, base, tope, monto: 0, lider: null, cierra: this.ahora() + TIEMPO_SUBASTA };
    this.fase = 'subasta';
    this.log(`🔨 ¡Subasta de ${TABLERO[casilla].nombre}!`);
  }

  rematar() {
    const libres = TABLERO.map((c, i) => i).filter((i) => TABLERO[i].precio && !this.props[i]);
    if (libres.length) this.iniciarSubasta(this.elegir(libres));
  }

  subastarPropia(j, i) {
    if (this.fase !== 'tirar' && this.fase !== 'fin') throw new Error('Ahora no puedes subastar');
    const p = this.props[i];
    if (p?.dueno !== j.id) throw new Error('No es tuya');
    if (p.nivel > 0) throw new Error('Primero vende sus casas');
    this.iniciarSubasta(i, j.id, this.fase);
  }

  // Si el jugador no responde a tiempo, el juego decide por él.
  pasarPorTiempo() {
    const j = this.actual;
    this.log(`⏰ A ${j.nombre} se le acabó el tiempo`);
    if (this.fase === 'tirar') this.tirar(j);
    else if (this.fase === 'comprar') this.fase = 'fin';
    else if (this.fase === 'ruleta') this.girar(j);
    else if (this.fase === 'renta') this.pagarRenta(j);
    else if (this.fase === 'elegir') this.elegirCambio(j, this.elegir(this.vivos().filter((x) => x !== j)).id);
    else if (this.fase === 'fin') this.siguiente();
  }

  pujar(j, extra) {
    if (this.fase !== 'subasta') throw new Error('No hay subasta');
    if (j.quebrado) throw new Error('Estás fuera del juego');
    if (this.subasta.vendedor === j.id) throw new Error('No puedes pujar por lo tuyo');
    if (![10, 20, 50].includes(extra)) throw new Error('Puja inválida');
    const monto = this.siguientePuja(extra);
    if (this.subasta.lider && monto <= this.subasta.monto) throw new Error('Ya se llegó al máximo');
    if (monto > j.dinero) throw new Error('No te alcanza');
    Object.assign(this.subasta, { monto, lider: j.id, cierra: this.ahora() + TIEMPO_SUBASTA });
  }

  cerrarSubasta() {
    if (this.fase !== 'subasta') return;
    const { casilla, monto, lider } = this.subasta;
    const j = lider && this.jugador(lider);
    if (j && !j.quebrado) {
      j.dinero -= monto;
      const vendedor = this.jugador(this.subasta.vendedor);
      if (vendedor && !vendedor.quebrado) vendedor.dinero += monto;
      this.props[casilla] = { dueno: j.id, nivel: 0 };
      this.log(`${j.nombre} gana la subasta de ${TABLERO[casilla].nombre} por S/${monto}`);
    } else {
      this.log(`Nadie pujó por ${TABLERO[casilla].nombre}`);
    }
    this.fase = this.subasta.volver ?? 'fin';
    this.subasta = null;
  }

  pagarRenta(j) {
    if (this.fase !== 'renta') throw new Error('No debes renta');
    const { dueno, monto, casilla } = this.renta;
    this.renta = null;
    this.fase = 'fin';
    const cobrador = this.jugador(dueno);
    if (cobrador.x2 > 0) cobrador.x2--;
    this.log(`${j.nombre} paga S/${monto} de renta en ${TABLERO[casilla].nombre}`);
    this.cobrar(j, monto, this.jugador(dueno));
  }

  // Duelo: ruleta rusa con un cuetón. Disparan por turnos; a quien le revienta, pierde.
  // Si pierde el retador paga el doble; si pierde el dueño, no se paga nada.
  duelo(j) {
    if (this.fase !== 'renta') throw new Error('No hay a quién retar');
    if (j.duelos <= 0) throw new Error('Ya no te quedan duelos');
    j.duelos--;
    this.ruso = {
      num: ++this.contador, retador: j.id, rival: this.renta.dueno, turno: j.id,
      bala: Math.floor(this.azar() * 6), tiros: 0, perdedor: null,
    };
    this.cierra = this.ahora() + TIEMPO_DISPARO;
    this.fase = 'duelo';
    this.log(`⚔️ ${j.nombre} reta a ${this.jugador(this.renta.dueno).nombre} a la ruleta rusa`);
  }

  jalar(j) {
    const r = this.ruso;
    if (this.fase !== 'duelo' || r.perdedor) throw new Error('No hay duelo');
    if (j.id !== r.turno) throw new Error('Le toca al otro');
    if (r.tiros === r.bala) {
      r.perdedor = j.id;
      this.cierra = this.ahora() + 4000;
      this.log(`💥 ¡Le reventó el cuetón a ${j.nombre}!`);
    } else {
      r.tiros++;
      r.turno = j.id === r.retador ? r.rival : r.retador;
      this.cierra = this.ahora() + TIEMPO_DISPARO;
    }
  }

  resolverDuelo() {
    const r = this.ruso;
    if (!r.perdedor) return this.jalar(this.jugador(r.turno));
    this.ruso = null;
    this.fase = 'renta';
    if (r.perdedor === r.retador) {
      this.renta.monto *= 2;
      this.pagarRenta(this.actual);
    } else {
      this.renta = null;
      this.fase = 'fin';
    }
  }

  costoCasa(i) {
    return TABLERO[i].tipo === 'unica' ? 200 : 50 * (1 + Math.floor(TABLERO[i].grupo / 2));
  }

  // Motivo por el que no se puede construir en la casilla i, o null si se puede.
  // Las ciudades piden todo el color; el Vaticano se construye solo.
  trabaObra(j, i) {
    const c = TABLERO[i];
    const p = this.props[i];
    if (!c || (c.tipo !== 'calle' && c.tipo !== 'unica') || p?.dueno !== j.id) return 'Ahí no puedes construir';
    if (c.tipo === 'calle' && !this.grupoCompleto(j.id, c.grupo)) return 'Necesitas todas las ciudades de ese color';
    if (p.nivel >= MAX_NIVEL) return 'Ya tiene hotel';
    return null;
  }

  construir(j, i) {
    if (this.fase !== 'tirar' && this.fase !== 'fin') throw new Error('Ahora no puedes construir');
    const traba = this.trabaObra(j, i);
    if (traba) throw new Error(traba);
    const costo = this.costoCasa(i);
    if (j.dinero < costo) throw new Error('No te alcanza');
    j.dinero -= costo;
    this.props[i].nivel++;
    this.avisar({ tipo: 'obra', casilla: i, de: j.id });
    this.log(`${j.nombre} construye en ${TABLERO[i].nombre}`);
  }

  vender(j, i) {
    if (!['tirar', 'comprar', 'renta', 'fin'].includes(this.fase)) throw new Error('Ahora no puedes vender');
    if (this.props[i]?.dueno !== j.id) throw new Error('No es tuya');
    this.liquidar(j, i);
  }

  liquidar(j, i) {
    const p = this.props[i];
    if (p.nivel > 0) {
      p.nivel--;
      j.dinero += this.costoCasa(i) / 2;
      this.log(`${j.nombre} vende una casa de ${TABLERO[i].nombre}`);
    } else {
      delete this.props[i];
      j.dinero += TABLERO[i].precio / 2;
      this.log(`${j.nombre} vende ${TABLERO[i].nombre} al banco`);
    }
  }

  suyas(id) {
    return Object.keys(this.props).map(Number).filter((i) => this.props[i].dueno === id);
  }

  // Cobra una deuda; vende bienes si hace falta. Devuelve false si el jugador quiebra.
  cobrar(j, monto, acreedor) {
    while (j.dinero < monto) {
      const lista = this.suyas(j.id);
      if (lista.length === 0) break;
      lista.sort((a, b) => (this.props[b].nivel - this.props[a].nivel) || (TABLERO[a].precio - TABLERO[b].precio));
      this.liquidar(j, lista[0]);
    }
    const pagado = Math.min(j.dinero, monto);
    j.dinero -= pagado;
    if (acreedor) acreedor.dinero += pagado;
    if (pagado > 0) this.avisar({ tipo: 'pago', de: j.id, a: acreedor?.id ?? null, monto: pagado });
    if (pagado < monto) {
      this.quebrar(j, acreedor);
      return false;
    }
    return true;
  }

  quebrar(j, acreedor) {
    const eraActual = j === this.actual;
    j.quebrado = true;
    if (acreedor) acreedor.dinero += j.dinero;
    j.dinero = 0;
    for (const i of this.suyas(j.id)) delete this.props[i];
    this.log(`💀 ${j.nombre} está en bancarrota`);
    if (this.subasta?.lider === j.id) Object.assign(this.subasta, { lider: null, monto: 0 });
    if (this.renta?.dueno === j.id) {
      this.renta = null;
      this.fase = 'fin';
    }
    if (this.ruso && [this.ruso.retador, this.ruso.rival].includes(j.id)) {
      this.ruso = null;
      this.renta = null;
      this.fase = 'fin';
    }
    if (this.vivos().length <= 1) return this.terminar();
    if (eraActual) {
      this.subasta = null;
      this.renta = null;
      this.rueda = null;
      this.reto = null;
      this.ruso = null;
      this.dobles = 0;
      this.siguiente();
    }
  }

  sacarCarta(j) {
    const carta = this.elegir(CARTAS);
    this.anunciar(j, '🃏', carta.texto);
    const rivales = this.vivos().filter((x) => x !== j);
    const rico = [...rivales].sort((a, b) => b.dinero - a.dinero)[0];
    switch (carta.efecto) {
      case 'dinero':
        if (carta.monto > 0) j.dinero += carta.monto;
        else if (this.cobrar(j, -carta.monto, null)) this.pozo -= carta.monto;
        break;
      case 'cumple':
        for (const r of rivales) {
          if (j.quebrado || this.fase === 'terminado') break;
          if (carta.monto > 0) this.cobrar(r, carta.monto, j);
          else this.cobrar(j, -carta.monto, r);
        }
        break;
      case 'mover': {
        const destino = typeof carta.destino === 'number' ? carta.destino : TABLERO.findIndex((c) => c.nombre === carta.destino);
        if (destino <= j.pos) this.sueldo(j);
        j.pos = destino;
        this.caer(j);
        break;
      }
      case 'retroceder':
        j.pos = (j.pos - carta.pasos + TABLERO.length) % TABLERO.length;
        this.caer(j);
        break;
      case 'carcel': this.arrestar(j); break;
      case 'pase': j.pases++; break;
      case 'robo': {
        const monto = Math.min(carta.monto, rico.dinero);
        rico.dinero -= monto;
        j.dinero += monto;
        break;
      }
      case 'derrumbe': {
        const i = this.suyas(rico.id).find((k) => this.props[k].nivel > 0);
        if (i !== undefined) {
          this.props[i].nivel--;
          this.avisar({ tipo: 'demoler', casillas: [i] });
        }
        break;
      }
      case 'expropiar': {
        const i = this.suyas(rico.id).find((k) => TABLERO[k].tipo === 'calle' && !this.grupoCompleto(rico.id, TABLERO[k].grupo));
        const precio = i === undefined ? 0 : TABLERO[i].precio / 2;
        if (i !== undefined && j.dinero >= precio) {
          j.dinero -= precio;
          rico.dinero += precio;
          this.props[i].dueno = j.id;
          this.log(`${j.nombre} se queda con ${TABLERO[i].nombre}`);
        }
        break;
      }
    }
  }

  siguiente() {
    // Con dobles el mismo jugador vuelve a tirar.
    if (this.dobles > 0 && !this.actual.quebrado && this.actual.carcel === 0 && this.actual.pierde === 0) {
      this.fase = 'tirar';
      return;
    }
    this.dobles = 0;
    let vuelta = false;
    for (;;) {
      this.turno = (this.turno + 1) % this.jugadores.length;
      if (this.turno === 0) vuelta = true;
      if (this.actual.quebrado) continue;
      if (this.actual.pierde === 0) break;
      this.actual.pierde--;
      this.log(`💤 ${this.actual.nombre} pierde este turno`);
    }
    this.fase = 'tirar';
    if (vuelta) this.nuevaRonda();
  }

  nuevaRonda() {
    this.ronda++;
    this.evento = null;
    if (this.ronda > this.maxRondas) return this.terminar();
  }

  patrimonio(j) {
    return this.suyas(j.id).reduce(
      (s, i) => s + TABLERO[i].precio + (this.props[i].nivel ? this.props[i].nivel * this.costoCasa(i) : 0),
      j.dinero,
    );
  }

  terminar() {
    this.fase = 'terminado';
    this.subasta = null;
    this.renta = null;
    const orden = this.vivos().sort((a, b) => this.patrimonio(b) - this.patrimonio(a));
    this.ganador = orden[0]?.id ?? null;
    if (orden[0]) this.log(`🏆 ¡${orden[0].nombre} gana la partida!`);
  }

  estado() {
    const { jugadores, fase, turno, ronda, maxRondas, config, props, pozo, dados, tirada, registro, evento, carta, subasta, renta, ganador, rueda } = this;
    const { avisos } = this;
    const ruso = this.ruso && { ...this.ruso, bala: this.ruso.perdedor ? this.ruso.bala : null, resta: Math.max(0, this.cierra - this.ahora()) };
    const reto = this.reto && { ...this.reto, resta: Math.max(0, this.cierra - this.ahora()) };
    return {
      jugadores: jugadores.map((j) => ({ ...j, patrimonio: this.patrimonio(j) })),
      config: this.config,
      fase, turno, ronda, maxRondas, props, pozo, dados, tirada, registro, evento, carta, renta, ganador, rueda, reto, avisos, ruso,
      subasta: subasta && { ...subasta, resta: Math.max(0, subasta.cierra - this.ahora()) },
    };
  }
}

Object.assign(Game.prototype, actividades, poderes);
