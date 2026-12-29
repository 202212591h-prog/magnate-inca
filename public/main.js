// Conexión con el servidor e interfaz.
import { crearTablero } from '/tablero.js';
import { pintarActividad } from '/actividades.js';
import { efectos } from '/efectos.js';
import { escenas } from '/escenas.js';
import { pintarPaneles } from '/jugadores.js';
import { decision } from '/decision.js';
import { mochila } from '/mochila.js';

const $ = (id) => document.getElementById(id);
// Todo texto se inserta como texto, nunca como HTML (los nombres los escriben los jugadores).
function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos.filter((h) => h !== null && h !== false));
  return n;
}

let ws, datos, tablero, estado, miId;
let relojSubasta;
let robotsPendientes = 0;
let relojTurno;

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
      if (!tablero) {
        tablero = crearTablero($('escena'), m.tablero);
        tablero.alSenalar(mostrarCasilla);
        tablero.alTocarDados(() => enviar('tirar'));
      }
    } else if (m.tipo === 'bienvenida') {
      miId = m.token;
      sessionStorage.setItem('token', m.token);
      $('entrada').classList.add('oculto');
    } else if (m.tipo === 'estado') {
      estado = m.estado;
      pintar();
    } else if (m.tipo === 'fuera') {
      sessionStorage.removeItem('token');
      miId = null;
      $('sala').classList.add('oculto');
      $('entrada').classList.remove('oculto');
      mostrarError('El anfitrión te sacó de la sala');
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
$('mando').onclick = () => enviar('mando');

const ETIQUETAS = {
  maximo: ['👥 Jugadores (máximo)', (v) => v],
  dinero: ['💰 Dinero inicial', (v) => `S/${v}`],
  rondas: ['⏳ Rondas', (v) => v],
  cartas: ['🃏 Cartas de poder', (v) => (v ? `${v} por jugador` : 'Sin cartas')],
  uso: ['♻️ Al usar una carta', (v) => (v === 'una' ? 'Se gasta' : 'Vuelve en 4 rondas')],
};

// El enlace se copia a la manera clásica: el portapapeles moderno no funciona con http.
function filaEnlace(url) {
  const campo = el('input', { value: url, readOnly: true });
  return el('div', { className: 'enlace' }, campo, el('button', {
    textContent: '📋 Copiar',
    onclick: (e) => {
      campo.select();
      document.execCommand('copy');
      e.target.textContent = '✅ Copiado';
    },
  }));
}
let invitacionLista = false;

function pintarAjustes(anfitrion) {
  if (!invitacionLista) {
    invitacionLista = true;
    $('invitar').replaceChildren(el('b', { textContent: '🔗 Manda este enlace a tus amigos' }), ...datos.enlaces.map(filaEnlace));
  }
  if (document.activeElement?.closest('#ajustes')) return;
  $('ajustes').replaceChildren(...Object.entries(ETIQUETAS).map(([clave, [titulo, ver]]) => {
    const lista = el('select', { disabled: !anfitrion },
      ...datos.opciones[clave].map((v) => el('option', { value: String(v), textContent: ver(v), selected: estado.config[clave] === v })));
    lista.onchange = () => {
      lista.blur();
      enviar('ajuste', { clave, valor: datos.opciones[clave][lista.selectedIndex] });
    };
    return el('label', {}, el('span', { textContent: titulo }), lista);
  }));
}

$('vista').onclick = () => { $('vista').textContent = tablero.cambiarVista() ? '🎲 Vista 3D' : '🔭 Ver desde arriba'; };
$('solo').onclick = () => {
  if (!$('nombre').reportValidity()) return;
  robotsPendientes = 3;
  $('form-entrar').requestSubmit();
};

// Tarjeta grande con los datos de la casilla señalada.
function mostrarCasilla(i, x, y) {
  const ficha = $('ficha-casilla');
  if (i === null || !estado || estado.fase === 'sala') return ficha.classList.add('oculto');
  const c = datos.tablero[i];
  const p = estado.props[i];
  const dueno = p && estado.jugadores.find((j) => j.id === p.dueno);
  ficha.replaceChildren(...[
    el('b', { textContent: `${c.icono ?? ''} ${c.nombre}`, style: c.tipo === 'calle' ? `border-color:${datos.grupos[c.grupo]}` : '' }),
    c.precio ? el('div', { textContent: `Precio S/${c.precio}` }) : null,
    c.precio ? el('div', { textContent: dueno ? `Dueño: ${dueno.nombre}` : 'Sin dueño' }) : null,
    p?.nivel ? el('div', { textContent: p.nivel === 4 ? '🏨 Hotel' : `Casas: ${p.nivel}` }) : null,
    c.texto ? el('div', { textContent: c.texto }) : null].filter(Boolean));
  ficha.style.left = `${Math.min(x + 16, innerWidth - 250)}px`;
  ficha.style.top = `${Math.max(8, y - 110)}px`;
  ficha.classList.remove('oculto');
}

function boton(texto, tipo, extra, deshabilitado = false, clase = '') {
  return el('button', { textContent: texto, disabled: deshabilitado, className: clase, onclick: () => enviar(tipo, extra) });
}

// Redibuja la pantalla con el estado que manda el servidor.
function pintar() {
  const yo = estado.jugadores.find((j) => j.id === miId);
  $('entrada').classList.toggle('oculto', !!yo);
  if (!yo) return;
  tablero.actualizar(estado, miId);
  if (robotsPendientes && estado.fase === 'sala') {
    for (; robotsPendientes > 0; robotsPendientes--) enviar('robot');
  }
  robotsPendientes = 0;
  const enSala = estado.fase === 'sala';
  $('sala').classList.toggle('oculto', !enSala);
  $('barra').classList.toggle('oculto', enSala);
  $('derecha').classList.toggle('oculto', enSala);
  $('jugadores').classList.toggle('oculto', enSala);
  pintarSala(yo);
  pintarPaneles(estado, datos, miId, (id) => enviar('expulsar', { id }));
  pintarBarra(yo);
  mochila(estado, datos, miId, enviar);
  pintarActividad(estado, datos, yo, enviar);
  efectos(estado);
  escenas(estado, tablero, miId);
  decision(estado, datos, miId, enviar, tablero);

  $('ronda').textContent = `Ronda ${Math.min(estado.ronda, estado.maxRondas)}/${estado.maxRondas} · Pozo S/${estado.pozo}`;
  $('evento').classList.add('oculto');
  $('registro').replaceChildren(...[...estado.registro].reverse().map((t) => el('div', { textContent: t })));
}

function pintarSala(yo) {
  if (estado.fase !== 'sala') return;
  $('personajes').replaceChildren(...datos.personajes.map((p) => {
    const tomado = estado.jugadores.some((j) => j.personaje === p.id && j.id !== yo.id);
    return el('button', {
      className: `personaje${yo.personaje === p.id ? ' mio' : ''}`,
      disabled: tomado,
      onclick: () => enviar('personaje', { valor: p.id }),
    }, el('span', { textContent: p.icono }), el('b', { textContent: p.nombre }));
  }));
  const mando = estado.anfitrion === yo.id;
  $('lista-sala').replaceChildren(...estado.jugadores.map((j) => el('li', { style: `color:${j.color}` },
    `${j.robot ? '🤖 ' : ''}${j.nombre}${j.id === estado.anfitrion ? ' 👑 anfitrión' : ''}${j.id === yo.id ? ' (tú)' : ''} `,
    mando && j.id !== yo.id && boton('✖', 'sacar', { id: j.id }, false, 'mini sec'))));
  $('mando').classList.toggle('oculto', mando || !datos.local);
  pintarAjustes(mando);
  const anfitrion = estado.anfitrion === yo.id;
  $('mas-robot').disabled = estado.jugadores.length >= estado.config.maximo;
  $('menos-robot').disabled = !estado.jugadores.some((j) => j.robot);
  $('empezar').classList.toggle('oculto', !anfitrion);
  $('empezar').disabled = estado.jugadores.length < 2;
  $('espera').classList.toggle('oculto', anfitrion);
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
    if (estado.anfitrion === yo.id) botones.push(boton('Jugar otra vez', 'reiniciar'));
  } else if (estado.fase === 'subasta') {
    aviso = `🔨 Subasta de ${datos.tablero[estado.subasta.casilla].nombre}`;
  } else if (miTurno) {
    if (estado.fase === 'tirar') {
      aviso = '¡Es tu turno! Toca los dados 🎲';
      botones.push(boton('🎲 Tirar dados', 'tirar'));
      if (yo.carcel) botones.push(boton(yo.pases ? 'Usar pase' : 'Pagar fianza S/100', 'fianza', {}, !yo.pases && yo.dinero < 100, 'sec'));
    } else if (estado.fase === 'comprar') {
      aviso = `¿Compras ${casilla.nombre}?`;
    } else if (estado.fase === 'renta') {
      aviso = 'Decide: pagar o ruleta rusa';
    } else if (estado.fase === 'ruleta') {
      aviso = estado.rueda.titulo;
      botones.push(boton('🎡 Girar la ruleta', 'girar'));
    } else if (estado.fase === 'fin') {
      // Desde un transporte se puede viajar a cualquiera de los otros tres.
      if (casilla.tipo === 'transporte' && !yo.viajo) {
        aviso = '🚌 ¿Quieres viajar a otro transporte?';
        datos.tablero.forEach((c, i) => {
          if (c.tipo === 'transporte' && i !== yo.pos) botones.push(boton(`${c.icono} ${c.nombre}`, 'viajar', { casilla: i }, false, 'sec'));
        });
      }
      botones.push(boton('Terminar turno', 'terminar'));
    }
  }
  if (aviso !== null) $('aviso').textContent = aviso;
  clearInterval(relojTurno);
  $('cuenta').classList.toggle('oculto', estado.reloj === null);
  if (estado.reloj !== null) {
    const fin = Date.now() + estado.reloj;
    const marcar = () => {
      const seg = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      $('cuenta').textContent = `⏱️ ${seg}s`;
      $('cuenta').classList.toggle('apurado', seg <= 10);
    };
    marcar();
    relojTurno = setInterval(marcar, 250);
  }
  $('botones').replaceChildren(...botones);
}

conectar();
