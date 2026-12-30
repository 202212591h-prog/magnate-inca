// Ventanas animadas: ruletas y minijuegos.
import { icono } from '/iconos.js';
const $ = (id) => document.getElementById(id);
const COLORES = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00bfa5', '#1e88e5', '#5e35b1', '#d81b60'];
const CUY_COLORES = ['#d98c4a', '#ffd54f', '#bcaaa4', '#fafafa'];

let sonido;
function tono(frecuencia, duracion = 0.05, volumen = 0.06) {
  try {
    sonido ??= new AudioContext();
    const o = sonido.createOscillator();
    const g = sonido.createGain();
    o.frequency.value = frecuencia;
    g.gain.setValueAtTime(volumen, sonido.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, sonido.currentTime + duracion);
    o.connect(g).connect(sonido.destination);
    o.start();
    o.stop(sonido.currentTime + duracion);
  } catch { /* sin audio */ }
}

function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos);
  return n;
}

// Color y nombre de cada grupo; el tamaño de la porción es su probabilidad.
const GRUPOS = {
  gana: ['#5f8a5a', 'Ganas dinero'],
  pierde: ['#b5564a', 'Pierdes'],
  ventaja: ['#4f7396', 'Ventajas'],
  juego: ['#7d6590', 'Minijuegos'],
  caos: ['#b87443', 'Caos'],
};
const peso = (op) => op.peso || 1;
/** Ángulo (en grados desde arriba) donde empieza cada porción y cuánto ocupa. */
function porciones(opciones) {
  const total = opciones.reduce((s, op) => s + peso(op), 0);
  let desde = 0;
  return opciones.map((op) => {
    const ancho = (peso(op) / total) * 360;
    const porcion = { op, desde, ancho };
    desde += ancho;
    return porcion;
  });
}

function dibujarRueda(opciones) {
  const c = el('canvas', { width: 1000, height: 1000, id: 'rueda' });
  const g = c.getContext('2d');
  const rad = (grados) => ((grados - 90) * Math.PI) / 180;
  for (const { op, desde, ancho } of porciones(opciones)) {
    g.beginPath();
    g.moveTo(500, 500);
    g.arc(500, 500, 470, rad(desde), rad(desde + ancho));
    g.fillStyle = GRUPOS[op.grupo]?.[0] ?? '#57514a';
    g.fill();
    g.strokeStyle = '#f2ebdc';
    g.lineWidth = 4;
    g.stroke();
    g.save();
    g.translate(500, 500);
    g.rotate(rad(desde + ancho / 2));
    g.textBaseline = 'middle';
    g.textAlign = 'right';
    g.fillStyle = '#fff';
    // Las porciones finas solo muestran el porcentaje.
    g.font = `800 ${Math.min(30, ancho * 5.5)}px Segoe UI`;
    g.fillText(ancho >= 14 ? `${op.corto}  ${peso(op)}%` : `${peso(op)}%`, 452, 0, 300);
    g.restore();
  }
  g.beginPath();
  g.arc(500, 500, 482, 0, Math.PI * 2);
  g.strokeStyle = '#cda54e';
  g.lineWidth = 26;
  g.stroke();
  g.beginPath();
  g.arc(500, 500, 70, 0, Math.PI * 2);
  g.fillStyle = '#cda54e';
  g.fill();
  return c;
}

/** Lista de premios por grupo, con su porcentaje. */
function leyenda(opciones) {
  const grupos = Object.entries(GRUPOS).map(([clave, [color, nombre]]) => {
    const suyas = opciones.filter((op) => op.grupo === clave).sort((a, b) => peso(b) - peso(a));
    return el('section', { style: `border-color:${color}` },
      el('h4', { textContent: `${nombre} ${suyas.reduce((s, op) => s + peso(op), 0)}%` }),
      ...suyas.map((op) => el('div', {}, el('span', { textContent: op.corto }), el('b', { textContent: `${peso(op)}%` }))));
  });
  return el('div', { className: 'leyenda' }, ...grupos);
}

const tablaRueda = (rueda, opciones) => el('div', { className: 'ruleta-caja' },
  el('div', { className: 'marco-rueda' }, el('div', { className: 'flecha', textContent: '▼' }), rueda),
  leyenda(opciones));

/** Antes de girar: todos ven qué puede tocar y con qué probabilidad. */
function mostrarRuleta(estado, yo, enviar) {
  const r = estado.rueda;
  const turno = estado.jugadores[estado.turno];
  const clave = `lista-${estado.ronda}-${turno.id}`;
  if (vista === clave) return;
  abrir(clave,
    el('h2', { textContent: `${r.titulo} · ${turno.nombre}` }),
    tablaRueda(dibujarRueda(r.opciones), r.opciones),
    turno.id === yo?.id
      ? el('button', { type: 'button', className: 'grande', textContent: 'Girar la ruleta', onclick: () => enviar('girar') })
      : el('div', { className: 'resultado', textContent: `Esperando a ${turno.nombre}…` }));
}

let vista = null; // identificador de la ventana que se está mostrando
let temporizadores = [];
function limpiar() {
  temporizadores.forEach(clearInterval);
  temporizadores = [];
}
function cerrar() {
  limpiar();
  vista = null;
  $('actividad').classList.add('oculto');
}
function abrir(clave, ...contenido) {
  limpiar();
  vista = clave;
  $('actividad').replaceChildren(el('div', { className: 'caja' }, ...contenido));
  $('actividad').classList.remove('oculto');
}

function mostrarGiro(r) {
  const rueda = dibujarRueda(r.opciones);
  const resultado = el('div', { className: 'resultado', textContent: 'Girando…' });
  abrir(`giro${r.num}`,
    el('h2', { textContent: `${r.titulo} · ${r.jugador}` }),
    tablaRueda(rueda, r.opciones),
    resultado);
  const elegida = porciones(r.opciones)[r.elegido];
  requestAnimationFrame(() => requestAnimationFrame(() => {
    rueda.style.transform = `rotate(${360 * 6 - (elegida.desde + elegida.ancho / 2)}deg)`;
  }));
  let espera = 60;
  let total = 0;
  const tic = () => {
    tono(700, 0.03);
    espera *= 1.09;
    total += espera;
    if (total < 3900) temporizadores.push(setTimeout(tic, espera));
  };
  tic();
  temporizadores.push(setTimeout(() => {
    const op = r.opciones[r.elegido];
    resultado.classList.add('final');
    resultado.replaceChildren(el('b', { textContent: op.texto }));
    rueda.parentElement.classList.add('gano');
    tono(1100, 0.4, 0.1);
  }, 4100));
}

// Carrera: cuatro carriles; el ganador (ya decidido por el servidor) llega primero a la meta.
function mostrarCarrera(r, datos) {
  if (vista === `carrera${r.num}`) return;
  const corredores = datos.cuyes.map((nombre, i) => {
    const cuy = el('div', { className: 'corredor' }, el('img', { src: '/imagenes/personaje_cuy.svg', alt: '', style: `background:${CUY_COLORES[i]}` }));
    return { nombre, i, cuy, carril: el('div', { className: 'carril' }, el('b', { textContent: nombre }), cuy) };
  });
  const titulo = el('h2', { textContent: '¡Y arrancan los cuyes!' });
  abrir(`carrera${r.num}`, titulo, el('div', { className: 'pista' }, ...corredores.map((c) => c.carril)));
  const inicio = performance.now();
  const fases = corredores.map(() => Math.random() * 6);
  let pasos = 0;
  temporizadores.push(setInterval(() => {
    const t = Math.min(1, (performance.now() - inicio) / 7000);
    corredores.forEach((c, k) => {
      // Todos zigzaguean; solo el ganador alcanza el 100%.
      const meta = c.i === r.ganadorCuy ? 1 : 0.74 + ((c.i * 7 + r.num) % 4) * 0.05;
      const avance = Math.max(0, Math.min(meta, t * meta + Math.sin(t * 14 + fases[k]) * 0.06 * (1 - t)));
      c.cuy.style.left = `calc(${avance * 100}% - ${avance * 46}px)`;
    });
    if (t < 1) { if (pasos++ % 4 === 0) tono(300 + Math.random() * 300, 0.03, 0.04); } else {
      titulo.textContent = `¡Ganó ${datos.cuyes[r.ganadorCuy]}!`;
      corredores[r.ganadorCuy].carril.classList.add('ganador');
      tono(1100, 0.5, 0.1);
      limpiar();
    }
  }, 50));
}

// Ruleta rusa de cuetón: el tambor gira y dispara por turnos.
function mostrarDuelo(estado, yo, enviar) {
  const r = estado.ruso;
  const de = (id) => estado.jugadores.find((j) => j.id === id);
  if (vista !== `duelo${r.num}`) {
    const tambor = el('div', { id: 'tambor' }, ...Array.from({ length: 6 }, (_, k) => el('i', { style: `transform:rotate(${k * 60}deg) translateY(-62px)` })));
    abrir(`duelo${r.num}`,
      icono('duelo'),
      el('h2', { textContent: 'Ruleta rusa de cuetón' }),
      el('div', { id: 'duelistas' }),
      tambor,
      el('h2', { id: 'estado-duelo' }),
      el('button', { id: 'jalar', textContent: '¡Jalar!', onclick: () => enviar('jalar') }),
      el('p', { textContent: 'Si pierde quien reta, paga el doble. Si pierde el dueño, no se paga.' }));
  }
  $('duelistas').replaceChildren(...[r.retador, r.rival].map((id) => el('div', {
    className: `duelista${r.turno === id && !r.perdedor ? ' turno' : ''}${r.perdedor === id ? ' revienta' : ''}`,
    style: `border-color:${de(id).color}`,
    textContent: de(id).nombre,
  })));
  $('tambor').style.transform = `rotate(${r.tiros * -60}deg)`;
  [...$('tambor').children].forEach((hueco, k) => {
    hueco.className = k < r.tiros ? 'vacio' : r.perdedor && k === r.tiros ? 'fuego' : '';
  });
  $('estado-duelo').textContent = r.perdedor
    ? `¡BOOM! Perdió ${de(r.perdedor).nombre}`
    : r.tiros ? `Clic… a salvo. Le toca a ${de(r.turno).nombre}` : `Empieza ${de(r.turno).nombre}`;
  $('jalar').classList.toggle('oculto', r.turno !== yo.id || !!r.perdedor);
  if (vista && r.tiros !== Number($('tambor').dataset.tiros ?? 0)) tono(160, 0.08, 0.12);
  if (r.perdedor && !$('tambor').dataset.boom) {
    $('tambor').dataset.boom = '1';
    for (let k = 0; k < 8; k++) tono(60 + Math.random() * 120, 0.3, 0.15);
  }
  $('tambor').dataset.tiros = r.tiros;
}

function mostrarCambio(estado, yo, enviar) {
  if (vista === 'cambio') return;
  const quien = estado.jugadores[estado.turno];
  const rivales = estado.jugadores.filter((j) => j.id !== quien.id && !j.quebrado);
  abrir('cambio',
    icono('cambio'),
    el('h2', { textContent: '¡Cambiazo! Elige con quién' }),
    el('p', { textContent: quien.id === yo.id ? `Tienes S/${quien.dinero}. ¿Con quién intercambias tu plata?` : `${quien.nombre} está eligiendo a quién cambiarle la plata…` }),
    el('div', { className: 'rivales' }, ...rivales.map((r) => el('button', {
      className: 'rival', disabled: quien.id !== yo.id, style: `border-color:${r.color}`,
      onclick: () => enviar('elegir', { id: r.id }),
    }, el('b', { textContent: r.nombre }), el('div', { textContent: `S/${r.dinero}` })))));
}

function mostrarReto(estado, datos, yo, enviar) {
  const r = estado.reto;
  if (r.ganadorCuy !== null) return mostrarCarrera(r, datos);
  if (vista !== `reto${r.num}`) {
    const reloj = el('h2', { id: 'reloj-reto' });
    const marcador = el('div', { id: 'marcador' });
    const fin = Date.now() + r.resta;
    let zona;
    if (r.clase === 'toques') {
      const boton = el('button', { id: 'toque', textContent: '¡TOCA!', disabled: true });
      boton.onpointerdown = () => { tono(500, 0.04); enviar('toque'); };
      zona = boton;
    } else {
      zona = el('div', { className: 'cuyes' }, ...datos.cuyes.map((nombre, i) => el('button', {
        className: 'cuy',
        onclick: (e) => {
          zona.querySelectorAll('button').forEach((b) => b.classList.remove('mio'));
          e.currentTarget.classList.add('mio');
          enviar('apostar', { cuy: i });
        },
      }, el('img', { src: '/imagenes/personaje_cuy.svg', alt: '', style: `background:${CUY_COLORES[i]}` }), el('b', { textContent: nombre }))));
    }
    abrir(`reto${r.num}`,
      el('h2', { textContent: r.clase === 'toques' ? 'Dedos rápidos' : 'Carrera de cuyes' }),
      el('p', { textContent: r.clase === 'toques' ? `Quien toque más veces gana S/${datos.premioToques ?? datos.premio}` : `Elige un cuy. Si gana el tuyo cobras S/${datos.premio}` }),
      reloj, zona, marcador);
    const actualizar = () => {
      const seg = Math.max(0, (fin - Date.now()) / 1000);
      if (r.clase === 'toques') {
        const cuenta = Math.ceil(seg - 6);
        reloj.textContent = cuenta > 0 ? `Prepárate… ${cuenta}` : `¡Ya! ${Math.ceil(seg)}s`;
        zona.disabled = cuenta > 0 || seg === 0 || yo.quebrado;
      } else {
        reloj.textContent = `Apuestas: ${Math.ceil(seg)}s`;
      }
    };
    actualizar();
    temporizadores.push(setInterval(actualizar, 100));
  }
  $('marcador').replaceChildren(...estado.jugadores.filter((j) => !j.quebrado).map((j) => el('div', {
    style: `color:${j.color}`,
    textContent: r.clase === 'toques'
      ? `${j.nombre}: ${r.puntos[j.id] ?? 0}`
      : `${j.nombre}: ${datos.cuyes[r.apuestas[j.id]] ?? 'pensando…'}`,
  })));
}

export function pintarActividad(estado, datos, yo, enviar) {
  if (estado.fase === 'ruleta') {
    mostrarRuleta(estado, yo, enviar);
  } else if (estado.fase === 'girando') {
    if (vista !== `giro${estado.rueda.num}`) mostrarGiro(estado.rueda);
  } else if (estado.fase === 'reto') {
    mostrarReto(estado, datos, yo, enviar);
  } else if (estado.fase === 'duelo') {
    mostrarDuelo(estado, yo, enviar);
  } else if (estado.fase === 'elegir') {
    mostrarCambio(estado, yo, enviar);
  } else if (vista?.startsWith('giro')) {
    // Se deja ver el resultado un momento antes de cerrar.
    const clave = vista;
    temporizadores.push(setTimeout(() => vista === clave && cerrar(), 2400));
  } else if (vista) {
    cerrar();
  }
}
