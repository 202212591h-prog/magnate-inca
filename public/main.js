// Conexión con el servidor e interfaz.
import { crearTablero } from '/tablero.js';

const $ = (id) => document.getElementById(id);
// Todo texto se inserta como texto, nunca como HTML (los nombres los escriben los jugadores).
function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos.filter((h) => h !== null && h !== false));
  return n;
}

let ws, datos, tablero, estado, miId;
let cartaVista = '';
let relojSubasta;

const token = () => sessionStorage.getItem('token');
const enviar = (tipo, extra = {}) => ws.readyState === 1 && ws.send(JSON.stringify({ tipo, ...extra }));

function conectar() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => token() && enviar('entrar', { token: token(), nombre: sessionStorage.getItem('nombre') });
  ws.onclose = () => {
    mostrarError('Se perdió la conexión. Reintentando…');
    setTimeout(conectar, 2000);
  };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.tipo === 'datos') {
      datos = m;
      tablero ??= crearTablero($('escena'), m.tablero, m.grupos);
    } else if (m.tipo === 'bienvenida') {
      miId = m.token;
      sessionStorage.setItem('token', m.token);
      $('entrada').classList.add('oculto');
    } else if (m.tipo === 'estado') {
      estado = m.estado;
      pintar();
    } else if (m.tipo === 'error') {
      mostrarError(m.texto);
    }
  };
}

let relojError;
function mostrarError(texto) {
  $('error').textContent = texto;
  $('error').classList.remove('oculto');
  clearTimeout(relojError);
  relojError = setTimeout(() => $('error').classList.add('oculto'), 3000);
}

$('form-entrar').onsubmit = (e) => {
  e.preventDefault();
  const nombre = $('nombre').value;
  sessionStorage.setItem('nombre', nombre);
  enviar('entrar', { nombre, token: token() });
};
$('empezar').onclick = () => enviar('empezar');

function boton(texto, tipo, extra, deshabilitado = false, clase = '') {
  return el('button', { textContent: texto, disabled: deshabilitado, className: clase, onclick: () => enviar(tipo, extra) });
}

function pintar() {
  const yo = estado.jugadores.find((j) => j.id === miId);
  $('entrada').classList.toggle('oculto', !!yo);
  if (!yo) return;
  tablero.actualizar(estado, datos.personajes);
  const enSala = estado.fase === 'sala';
  $('sala').classList.toggle('oculto', !enSala);
  $('barra').classList.toggle('oculto', enSala);
  $('derecha').classList.toggle('oculto', enSala);
  $('jugadores').classList.toggle('oculto', enSala);
  pintarSala(yo);
  pintarJugadores();
  pintarBarra(yo);
  pintarPropiedades(yo);

  $('ronda').textContent = `Ronda ${Math.min(estado.ronda, estado.maxRondas)} de ${estado.maxRondas} · Pozo S/${estado.pozo}`;
  $('evento').classList.toggle('oculto', !estado.evento);
  if (estado.evento) $('evento').textContent = `📢 ${estado.evento.nombre}: ${estado.evento.texto}`;
  $('registro').replaceChildren(...[...estado.registro].reverse().map((t) => el('div', { textContent: t })));

  const clave = estado.carta ? `${estado.tirada}-${estado.carta.texto}` : '';
  if (clave && clave !== cartaVista) {
    $('carta').textContent = `🃏 ${estado.carta.jugador}: ${estado.carta.texto}`;
    $('carta').classList.remove('oculto');
    setTimeout(() => $('carta').classList.add('oculto'), 3500);
  }
  cartaVista = clave;
}

function pintarSala(yo) {
  if (estado.fase !== 'sala') return;
  $('personajes').replaceChildren(...datos.personajes.map((p) => {
    const tomado = estado.jugadores.some((j) => j.personaje === p.id && j.id !== yo.id);
    return el('button', {
      className: `personaje${yo.personaje === p.id ? ' mio' : ''}`,
      disabled: tomado,
      onclick: () => enviar('personaje', { valor: p.id }),
    }, el('span', { textContent: p.icono }), el('b', { textContent: p.nombre }), el('div', { textContent: p.poder }));
  }));
  $('lista-sala').replaceChildren(...estado.jugadores.map((j, i) => el('li', {
    textContent: `${j.nombre}${i === 0 ? ' 👑' : ''}${j.id === yo.id ? ' (tú)' : ''}`,
    style: `color:${j.color}`,
  })));
  const anfitrion = estado.jugadores[0].id === yo.id;
  $('empezar').classList.toggle('oculto', !anfitrion);
  $('empezar').disabled = estado.jugadores.length < 2;
  $('espera').classList.toggle('oculto', anfitrion);
}

function pintarJugadores() {
  const anfitrion = estado.jugadores[0]?.id === miId;
  $('jugadores').replaceChildren(...estado.jugadores.map((j, i) => {
    const p = datos.personajes.find((x) => x.id === j.personaje);
    return el('div', {
      className: `jugador${i === estado.turno ? ' turno' : ''}${j.quebrado ? ' fuera' : ''}`,
      style: `border-color:${j.color}`,
      title: p.poder,
    },
    el('b', { textContent: `${p.icono} ${j.nombre}` }),
    el('div', { textContent: j.quebrado ? 'En bancarrota' : `S/${j.dinero} · total S/${j.patrimonio}${j.carcel ? ' · 🔒' : ''}` }),
    !j.conectado && !j.quebrado && el('div', { textContent: 'Desconectado ' },
      anfitrion && boton('Expulsar', 'expulsar', { id: j.id }, false, 'mini sec')));
  }));
}

function pintarBarra(yo) {
  clearInterval(relojSubasta);
  const actual = estado.jugadores[estado.turno];
  const miTurno = actual.id === yo.id && !yo.quebrado;
  const casilla = datos.tablero[actual.pos];
  let aviso = miTurno ? '¡Es tu turno!' : `Turno de ${actual.nombre}`;
  const botones = [];

  if (estado.fase === 'terminado') {
    const g = estado.jugadores.find((j) => j.id === estado.ganador);
    aviso = g ? `🏆 ¡${g.nombre} gana la partida!` : 'Partida terminada';
    if (estado.jugadores[0].id === yo.id) botones.push(boton('Jugar otra vez', 'reiniciar'));
  } else if (estado.fase === 'subasta') {
    const s = estado.subasta;
    const lider = estado.jugadores.find((j) => j.id === s.lider);
    const fin = Date.now() + s.resta;
    const texto = () => {
      const seg = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      $('aviso').textContent = `🔨 Subasta de ${datos.tablero[s.casilla].nombre}: ${lider ? `S/${s.monto} (${lider.nombre})` : 'sin pujas'} · ${seg}s`;
    };
    texto();
    relojSubasta = setInterval(texto, 250);
    aviso = null;
    for (const n of [10, 50, 100]) botones.push(boton(`+S/${n}`, 'pujar', { monto: n }, yo.quebrado || s.monto + n > yo.dinero));
  } else if (miTurno) {
    if (estado.fase === 'tirar') {
      botones.push(boton('🎲 Tirar dados', 'tirar'));
      if (yo.carcel) botones.push(boton(yo.pases ? 'Usar pase' : 'Pagar fianza S/100', 'fianza', {}, !yo.pases && yo.dinero < 100, 'sec'));
    } else if (estado.fase === 'comprar') {
      const precio = Math.round(casilla.precio * (yo.personaje === 'oso' ? 0.9 : 1));
      aviso = `¿Compras ${casilla.nombre}?`;
      botones.push(boton(`Comprar S/${precio}`, 'comprar', {}, yo.dinero < precio), boton('Subastar', 'rechazar', {}, false, 'sec'));
    } else if (estado.fase === 'renta') {
      const dueno = estado.jugadores.find((j) => j.id === estado.renta.dueno);
      aviso = `Caíste en ${casilla.nombre}, de ${dueno.nombre}`;
      botones.push(
        boton(`Pagar S/${estado.renta.monto}`, 'pagar'),
        boton(`⚔️ Duelo: nada o doble (${yo.duelos})`, 'duelo', {}, !yo.duelos, 'sec'),
      );
    } else if (estado.fase === 'fin') {
      botones.push(boton('Terminar turno', 'terminar'));
    }
  }
  if (aviso !== null) $('aviso').textContent = aviso;
  $('botones').replaceChildren(...botones);
}

function pintarPropiedades(yo) {
  const mias = Object.entries(estado.props).filter(([, p]) => p.dueno === yo.id);
  $('propiedades').classList.toggle('oculto', estado.fase === 'sala' || mias.length === 0);
  const miTurno = estado.jugadores[estado.turno].id === yo.id;
  const puedeConstruir = miTurno && (estado.fase === 'tirar' || estado.fase === 'fin');
  const puedeVender = miTurno && ['tirar', 'comprar', 'renta', 'fin'].includes(estado.fase);
  $('propiedades').replaceChildren(el('b', { textContent: 'Tus propiedades' }), ...mias.map(([i, p]) => {
    const c = datos.tablero[i];
    const completo = c.tipo === 'calle' && datos.tablero.every((t, k) => t.grupo !== c.grupo || estado.props[k]?.dueno === yo.id);
    return el('div', { className: 'prop' },
      el('i', { style: `background:${c.tipo === 'calle' ? datos.grupos[c.grupo] : '#9e9e9e'}` }),
      el('span', { textContent: `${c.nombre} ${p.nivel === 4 ? '🏨' : '🏠'.repeat(p.nivel)}` }),
      completo && p.nivel < 4 && boton('+🏠', 'construir', { casilla: Number(i) }, !puedeConstruir, 'mini'),
      boton('Vender', 'vender', { casilla: Number(i) }, !puedeVender, 'mini sec'));
  }));
}

conectar();
