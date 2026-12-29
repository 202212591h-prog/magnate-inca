// Reglas del juego. El servidor es el único que decide; los navegadores solo piden acciones.
import { TABLERO, PERSONAJES, COLORES, CARTAS, EVENTOS, INICIAL, SUELDO, FIANZA, MAX_NIVEL } from './data.js';

export const MAX_JUGADORES = 6;
export const TIEMPO_SUBASTA = 8000;

export class Game {
  constructor({ azar = Math.random, maxRondas = 30 } = {}) {
    this.azar = azar;
    this.maxRondas = maxRondas;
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

  jugador(id) { return this.jugadores.find((j) => j.id === id); }
  get actual() { return this.jugadores[this.turno]; }
  vivos() { return this.jugadores.filter((j) => !j.quebrado); }
  dado() { return 1 + Math.floor(this.azar() * 6); }
  elegir(lista) { return lista[Math.floor(this.azar() * lista.length)]; }

  unir(id, nombre) {
    if (this.fase !== 'sala') throw new Error('La partida ya empezó');
    if (this.jugadores.length >= MAX_JUGADORES) throw new Error('La sala está llena');
    const usados = new Set(this.jugadores.map((j) => j.personaje));
    const personaje = PERSONAJES.find((p) => !usados.has(p.id)).id;
    const colorUsado = new Set(this.jugadores.map((j) => j.color));
    this.jugadores.push({
      id,
      nombre: String(nombre || 'Jugador').trim().slice(0, 16) || 'Jugador',
      personaje,
      color: COLORES.find((c) => !colorUsado.has(c)),
      dinero: INICIAL,
      pos: 0,
      carcel: 0, // turnos que le quedan preso
      pases: 0,
      duelos: 2,
      quebrado: false,
    });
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
      if (this.jugadores[0] !== j) throw new Error('Solo el anfitrión puede empezar');
      if (this.jugadores.length < 2) throw new Error('Faltan jugadores (mínimo 2)');
      this.fase = 'tirar';
      this.log(`¡Empieza la partida! Turno de ${this.actual.nombre}`);
      return;
    }
    if (a.tipo === 'pujar') return this.pujar(j, a.monto);

    if (this.fase === 'sala' || this.fase === 'terminado') throw new Error('No hay partida en curso');
    if (j !== this.actual) throw new Error('No es tu turno');

    switch (a.tipo) {
      case 'tirar': return this.tirar(j);
      case 'fianza': return this.pagarFianza(j);
      case 'comprar': return this.comprar(j);
      case 'rechazar': return this.abrirSubasta();
      case 'pagar': return this.pagarRenta(j);
      case 'duelo': return this.duelo(j);
      case 'construir': return this.construir(j, a.casilla);
      case 'vender': return this.vender(j, a.casilla);
      case 'terminar':
        if (this.fase !== 'fin') throw new Error('Aún no puedes terminar');
        return this.siguiente();
      default: throw new Error('Acción desconocida');
    }
  }

  tirar(j) {
    if (this.fase !== 'tirar') throw new Error('No puedes tirar ahora');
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
        this.log(`${j.nombre} sale de la cárcel con dobles`);
      } else if (--j.carcel > 0) {
        this.fase = 'fin';
        return;
      } else {
        this.log(`${j.nombre} paga la fianza obligatoria`);
        if (!this.cobrar(j, FIANZA, null)) return;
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
    const monto = SUELDO + (j.personaje === 'chasqui' ? 100 : 0);
    j.dinero += monto;
    this.log(`${j.nombre} pasa por la Salida y cobra S/${monto}`);
  }

  caer(j) {
    const i = j.pos;
    const c = TABLERO[i];
    this.fase = 'fin';
    if (c.tipo === 'calle' || c.tipo === 'transporte') {
      const p = this.props[i];
      if (!p) {
        this.fase = 'comprar';
      } else if (p.dueno !== j.id) {
        const monto = this.calcularRenta(i, j);
        if (monto > 0) {
          this.renta = { casilla: i, dueno: p.dueno, monto };
          this.fase = 'renta';
        }
      }
    } else if (c.tipo === 'impuesto') {
      if (j.personaje === 'cuy') {
        this.log(`${j.nombre} se escabulle y no paga impuestos`);
      } else {
        this.log(`${j.nombre} paga S/${c.monto} a la SUNAT`);
        if (this.cobrar(j, c.monto, null)) this.pozo += c.monto;
      }
    } else if (c.tipo === 'feria') {
      if (this.pozo > 0) {
        j.dinero += this.pozo;
        this.log(`¡${j.nombre} se lleva el pozo de la Feria: S/${this.pozo}!`);
        this.pozo = 0;
      }
    } else if (c.tipo === 'arresto') {
      this.arrestar(j);
    } else if (c.tipo === 'suerte') {
      this.sacarCarta(j);
    }
  }

  arrestar(j) {
    j.pos = TABLERO.findIndex((c) => c.tipo === 'visita');
    j.carcel = 3;
    this.dobles = 0;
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
  }

  grupoCompleto(dueno, grupo) {
    return TABLERO.every((c, i) => c.grupo !== grupo || this.props[i]?.dueno === dueno);
  }

  calcularRenta(i, pagador) {
    const c = TABLERO[i];
    const p = this.props[i];
    const dueno = this.jugador(p.dueno);
    if (dueno.carcel > 0) return 0;
    let monto;
    if (c.tipo === 'transporte') {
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
    if (dueno.personaje === 'puma') monto *= 1.2;
    if (pagador.personaje === 'alpaca') monto *= 0.8;
    return Math.round(monto);
  }

  precioPara(j, i) {
    return Math.round(TABLERO[i].precio * (j.personaje === 'oso' ? 0.9 : 1));
  }

  comprar(j) {
    if (this.fase !== 'comprar') throw new Error('No hay nada que comprar');
    const precio = this.precioPara(j, j.pos);
    if (j.dinero < precio) throw new Error('No te alcanza');
    j.dinero -= precio;
    this.props[j.pos] = { dueno: j.id, nivel: 0 };
    this.log(`${j.nombre} compra ${TABLERO[j.pos].nombre} por S/${precio}`);
    this.fase = 'fin';
  }

  abrirSubasta() {
    if (this.fase !== 'comprar') throw new Error('No hay nada que subastar');
    this.subasta = { casilla: this.actual.pos, monto: 0, lider: null, cierra: Date.now() + TIEMPO_SUBASTA };
    this.fase = 'subasta';
    this.log(`¡Subasta de ${TABLERO[this.actual.pos].nombre}!`);
  }

  pujar(j, extra) {
    if (this.fase !== 'subasta') throw new Error('No hay subasta');
    if (j.quebrado) throw new Error('Estás fuera del juego');
    if (![10, 50, 100].includes(extra)) throw new Error('Puja inválida');
    const monto = this.subasta.monto + extra;
    if (monto > j.dinero) throw new Error('No te alcanza');
    Object.assign(this.subasta, { monto, lider: j.id, cierra: Date.now() + TIEMPO_SUBASTA });
  }

  cerrarSubasta() {
    if (this.fase !== 'subasta') return;
    const { casilla, monto, lider } = this.subasta;
    const j = lider && this.jugador(lider);
    if (j && !j.quebrado) {
      j.dinero -= monto;
      this.props[casilla] = { dueno: j.id, nivel: 0 };
      this.log(`${j.nombre} gana la subasta de ${TABLERO[casilla].nombre} por S/${monto}`);
    } else {
      this.log(`Nadie pujó por ${TABLERO[casilla].nombre}`);
    }
    this.subasta = null;
    this.fase = 'fin';
  }

  pagarRenta(j) {
    if (this.fase !== 'renta') throw new Error('No debes renta');
    const { dueno, monto, casilla } = this.renta;
    this.renta = null;
    this.fase = 'fin';
    this.log(`${j.nombre} paga S/${monto} de renta en ${TABLERO[casilla].nombre}`);
    this.cobrar(j, monto, this.jugador(dueno));
  }

  // Duelo de dados: si gana no paga, si pierde paga el doble.
  duelo(j) {
    if (this.fase !== 'renta') throw new Error('No hay a quién retar');
    if (j.duelos <= 0) throw new Error('Ya no te quedan duelos');
    j.duelos--;
    const rival = this.jugador(this.renta.dueno);
    const tiro = (x) => this.dado() + this.dado() + (x.personaje === 'condor' ? 2 : 0);
    const mio = tiro(j);
    const suyo = tiro(rival);
    if (mio > suyo) {
      this.log(`⚔️ ${j.nombre} (${mio}) vence a ${rival.nombre} (${suyo}) y no paga`);
      this.renta = null;
      this.fase = 'fin';
    } else {
      this.renta.monto *= 2;
      this.log(`⚔️ ${j.nombre} (${mio}) pierde contra ${rival.nombre} (${suyo}): paga el doble`);
      this.pagarRenta(j);
    }
  }

  costoCasa(i) { return 50 * (1 + Math.floor(TABLERO[i].grupo / 2)); }

  construir(j, i) {
    if (this.fase !== 'tirar' && this.fase !== 'fin') throw new Error('Ahora no puedes construir');
    const c = TABLERO[i];
    const p = this.props[i];
    if (!c || c.tipo !== 'calle' || p?.dueno !== j.id) throw new Error('Esa ciudad no es tuya');
    if (this.evento?.id === 'apagon') throw new Error('Hay apagón, no se puede construir');
    if (!this.grupoCompleto(j.id, c.grupo)) throw new Error('Necesitas todas las ciudades de ese color');
    if (p.nivel >= MAX_NIVEL) throw new Error('Ya tiene hotel');
    const costo = this.costoCasa(i);
    if (j.dinero < costo) throw new Error('No te alcanza');
    j.dinero -= costo;
    p.nivel++;
    this.log(`${j.nombre} construye en ${c.nombre}`);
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
    if (this.vivos().length <= 1) return this.terminar();
    if (eraActual) {
      this.subasta = null;
      this.renta = null;
      this.dobles = 0;
      this.siguiente();
    }
  }

  sacarCarta(j) {
    const carta = this.elegir(CARTAS);
    this.carta = { texto: carta.texto, jugador: j.nombre };
    this.log(`🃏 ${j.nombre}: ${carta.texto}`);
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
      case 'mover':
        if (carta.destino <= j.pos) this.sueldo(j);
        j.pos = carta.destino;
        this.caer(j);
        break;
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
        if (i !== undefined) this.props[i].nivel--;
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
    if (this.dobles > 0 && !this.actual.quebrado && this.actual.carcel === 0) {
      this.fase = 'tirar';
      return;
    }
    this.dobles = 0;
    let vuelta = false;
    do {
      this.turno = (this.turno + 1) % this.jugadores.length;
      if (this.turno === 0) vuelta = true;
    } while (this.actual.quebrado);
    this.fase = 'tirar';
    if (vuelta) this.nuevaRonda();
  }

  nuevaRonda() {
    this.ronda++;
    this.evento = null;
    if (this.ronda > this.maxRondas) return this.terminar();
    if (this.ronda % 3 !== 0) return;
    this.evento = this.elegir(EVENTOS);
    this.log(`📢 ${this.evento.nombre}: ${this.evento.texto}`);
    if (this.evento.id === 'gratificacion') for (const j of this.vivos()) j.dinero += 150;
    if (this.evento.id === 'huayco') {
      const conCasas = Object.keys(this.props).filter((i) => this.props[i].nivel > 0);
      if (conCasas.length) this.props[this.elegir(conCasas)].nivel--;
    }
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
    const { jugadores, fase, turno, ronda, maxRondas, props, pozo, dados, tirada, registro, evento, carta, subasta, renta, ganador } = this;
    return {
      jugadores: jugadores.map((j) => ({ ...j, patrimonio: this.patrimonio(j) })),
      fase, turno, ronda, maxRondas, props, pozo, dados, tirada, registro, evento, carta, renta, ganador,
      subasta: subasta && { ...subasta, resta: Math.max(0, subasta.cierra - Date.now()) },
    };
  }
}
