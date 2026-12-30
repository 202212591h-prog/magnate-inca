// Conexión con el servidor e interfaz.
import { crearTablero } from '/tablero.js';
import { chat, iniciarChat } from '/chat.js';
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

// La sala va en la dirección (?sala=CODIGO); la clave secreta permite volver a tu sitio.
const salaPedida = () => new URLSearchParams(location.search).get('sala') ?? '';
const claveDeSala = () => `token:${salaPedida().toUpperCase()}`;
const token = () => sessionStorage.getItem(claveDeSala());
const entrar = (nombre, contrasena) => enviar('entrar', {
  nombre, contrasena, sala: salaPedida(), token: token(), recordado: localStorage.getItem(claveDeSala()),
});
let contrasena = '';
const enviar = (tipo, extra = {}) => ws.readyState === 1 && ws.send(JSON.stringify({ tipo, ...extra }));

function conectar() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => token() && entrar(sessionStorage.getItem('nombre'), contrasena);
  ws.onclose = () => {
    mostrarError('Se perdió la conexión. Reintentando…');
    setTimeout(conectar, 2000);
  };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.tipo === 'datos') {
      datos = m;
      if (!tablero) {
        tablero = crearTablero($('escena'), m.tablero, m.grupos, m.nombresGrupos);
        tablero.alSenalar(mostrarCasilla);
        tablero.alTocarDados(() => enviar('tirar'));
        rotularVista(tablero.en2d());
      }
    } else if (m.tipo === 'bienvenida') {
      miId = m.id;
      sessionStorage.setItem(claveDeSala(), m.token);
      localStorage.setItem(claveDeSala(), m.token);
      $('entrada').classList.add('oculto');
      chat.ver(!!datos.chat);
    } else if (m.tipo === 'chats') {
      chat.cargar(m.lista);
    } else if (m.tipo === 'chat') {
      chat.nuevo(m.mensaje);
    } else if (m.tipo === 'estado') {
      estado = m.estado;
      pintar();
    } else if (m.tipo === 'fuera') {
      sessionStorage.removeItem(claveDeSala());
      localStorage.removeItem(claveDeSala());
      miId = null;
      chat.ver(false);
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
  contrasena = $('contrasena').value;
  // Cambiar de sala cambia la dirección, para poder compartirla y recargar.
  const sala = $('sala-codigo').value.trim().toUpperCase();
  history.replaceState(null, '', sala ? `?sala=${encodeURIComponent(sala)}` : location.pathname);
  entrar(nombre, contrasena);
};
$('empezar').onclick = () => enviar('empezar');
$('mando').onclick = () => enviar('mando');

const ETIQUETAS = {
  maximo: ['Jugadores (máximo)', (v) => v],
  dinero: ['Dinero inicial', (v) => `S/${v}`],
  rondas: ['Rondas', (v) => v],
  cartas: ['Cartas de poder', (v) => (v ? `${v} por jugador` : 'Sin cartas')],
  uso: ['Al usar una carta', (v) => (v === 'una' ? 'Se gasta' : 'Vuelve en 4 rondas')],
  dados: ['Dados', (v) => ({ '2d6': '2 dados de 6', '2d8': '2 de 8 caras', '3d4': '3 tetraedros', '1d12': '1 dodecaedro', '1d20': '1 icosaedro' })[v] ?? v],
};

// El enlace se copia a la manera clásica: el portapapeles moderno no funciona con http.
function filaEnlace(url) {
  const campo = el('input', { value: url, readOnly: true });
  return el('div', { className: 'enlace' }, campo, el('button', {
    textContent: 'Copiar',
    onclick: (e) => {
      campo.select();
      document.execCommand('copy');
      e.target.textContent = 'Copiado';
    },
  }));
}
let invitacionLista = false;

function pintarAjustes(anfitrion) {
  if (!invitacionLista) {
    invitacionLista = true;
    $('invitar').replaceChildren(el('b', { textContent: 'Manda este enlace a tus amigos' }), ...datos.enlaces.map((url) => filaEnlace(salaPedida() ? `${url}/?sala=${encodeURIComponent(salaPedida())}` : url)));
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

const rotularVista = (en2d) => { $('vista').textContent = en2d ? 'Vista 3D' : 'Vista 2D'; };
$('vista').onclick = () => rotularVista(tablero.cambiarVista());
iniciarChat((tipo, extra) => enviar(tipo, extra));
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
    el('b', { textContent: c.nombre, style: c.tipo === 'calle' ? `border-color:${datos.grupos[c.grupo]}` : '' }),
    c.imagen ? el('img', { src: `/imagenes/${c.imagen}`, alt: '', className: 'ilustracion' }) : null,
    c.tipo === 'calle' ? el('div', { textContent: `Grupo: ${datos.nombresGrupos[c.grupo]}` }) : null,
    c.precio ? el('div', { textContent: `Precio S/${c.precio}` }) : null,
    c.precio ? el('div', { textContent: dueno ? `Dueño: ${dueno.nombre}` : 'Sin dueño' }) : null,
    p?.nivel ? el('div', { textContent: p.nivel === 4 ? 'Hotel' : `Casas: ${p.nivel}` }) : null,
    p?.hipotecada ? el('div', { textContent: 'Hipotecada: no cobra renta' }) : p?.renta !== undefined ? el('div', { textContent: `Renta S/${p.renta}` }) : null,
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

// Foto de perfil: se recorta al centro y se achica aquí antes de subirla.
function subirFoto(cuerpo) {
  return fetch(`/api/foto?sala=${encodeURIComponent(estado.sala)}`, { method: 'POST', headers: { 'x-token': token() }, body: cuerpo })
    .then(async (r) => { if (!r.ok) alert(await r.text()); })
    .catch(() => alert('No se pudo subir la foto'));
}
$('foto-archivo').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  let foto;
  try {
    foto = await createImageBitmap(archivo);
  } catch {
    return alert('Ese archivo no es una imagen que se pueda usar');
  }
  const lienzo = Object.assign(document.createElement('canvas'), { width: 192, height: 192 });
  const corte = Math.min(foto.width, foto.height);
  const g = lienzo.getContext('2d');
  g.fillStyle = '#fff'; // los PNG transparentes quedarían negros en JPEG
  g.fillRect(0, 0, 192, 192);
  g.drawImage(foto, (foto.width - corte) / 2, (foto.height - corte) / 2, corte, corte, 0, 0, 192, 192);
  lienzo.toBlob(subirFoto, 'image/jpeg', 0.85);
});
$('foto-quitar').addEventListener('click', () => subirFoto(''));

function pintarSala(yo) {
  if (estado.fase !== 'sala') return;
  $('foto').classList.toggle('oculto', !datos.fotos);
  $('foto-vista').src = yo.foto ?? `/imagenes/personaje_${yo.personaje}.svg`;
  $('foto-quitar').classList.toggle('oculto', !yo.foto);
  $('personajes').replaceChildren(...datos.personajes.map((p) => {
    const tomado = estado.jugadores.some((j) => j.personaje === p.id && j.id !== yo.id);
    return el('button', {
      className: `personaje${yo.personaje === p.id ? ' mio' : ''}`,
      disabled: tomado,
      onclick: () => enviar('personaje', { valor: p.id }),
    }, el('img', { src: `/imagenes/personaje_${p.id}.svg`, alt: '' }), el('b', { textContent: p.nombre }));
  }));
  const mando = estado.anfitrion === yo.id;
  $('lista-sala').replaceChildren(...estado.jugadores.map((j) => el('li', { style: `color:${j.color}` },
    `${j.nombre}${j.robot ? ' · bot' : ''}${j.id === estado.anfitrion ? ' · anfitrión' : ''}${j.id === yo.id ? ' (tú)' : ''} `,
    mando && j.id !== yo.id && boton('×', 'sacar', { id: j.id }, false, 'mini sec'))));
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
    aviso = g ? `¡${g.nombre} gana la partida!` : 'Partida terminada';
    if (estado.anfitrion === yo.id) botones.push(boton('Jugar otra vez', 'reiniciar'));
  } else if (estado.fase === 'subasta') {
    aviso = `Subasta de ${datos.tablero[estado.subasta.casilla].nombre}`;
  } else if (miTurno) {
    if (estado.fase === 'tirar') {
      aviso = '¡Es tu turno! Toca los dados';
      botones.push(boton('Tirar dados', 'tirar'));
      // Desde un paradero se puede viajar a otro antes de tirar.
      if (casilla.tipo === 'transporte' && !yo.viajo && !yo.carcel) {
        datos.tablero.forEach((c, i) => {
          if (c.tipo === 'transporte' && i !== yo.pos) botones.push(boton(`Viajar a ${c.nombre.replace('Paradero ', '')}`, 'viajar', { casilla: i }, false, 'sec'));
        });
      }
      if (yo.carcel) botones.push(boton(yo.pases ? 'Usar pase' : 'Pagar fianza S/100', 'fianza', {}, !yo.pases && yo.dinero < 100, 'sec'));
    } else if (estado.fase === 'comprar') {
      aviso = `¿Compras ${casilla.nombre}?`;
    } else if (estado.fase === 'renta') {
      aviso = 'Decide: pagar o ruleta rusa';
    } else if (estado.fase === 'ruleta') {
      aviso = estado.rueda.titulo;
      botones.push(boton('Girar la ruleta', 'girar'));
    } else if (estado.fase === 'fin') {
      // El turno pasa solo en cuanto termina la jugada.
      aviso = estado.otraVez ? 'Vuelves a tirar…' : 'Fin de tu jugada';
    }
  }
  if (aviso !== null) $('aviso').textContent = aviso;
  clearInterval(relojTurno);
  $('cuenta').classList.toggle('oculto', estado.reloj === null || estado.fase === 'fin');
  if (estado.reloj !== null) {
    const fin = Date.now() + estado.reloj;
    const marcar = () => {
      const seg = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      $('cuenta').textContent = `${seg}s`;
      $('cuenta').classList.toggle('apurado', seg <= 10);
    };
    marcar();
    relojTurno = setInterval(marcar, 250);
  }
  $('botones').replaceChildren(...botones);
}

$('sala-codigo').value = salaPedida();
// Ranking de las personas con cuenta.
fetch('/api/ranking').then((r) => r.json()).then((lista) => {
  if (!lista.length) return;
  $('ranking').replaceChildren(el('b', { textContent: 'Ranking' }), el('ol', {},
    ...lista.map((p) => el('li', { textContent: `${p.nombre}: ${p.victorias} de ${p.partidas} ganadas` }))));
}).catch(() => {});

conectar();
