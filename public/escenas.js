// Cola de animaciones: se muestran una por una para que se entienda lo que pasa.
import { icono } from '/iconos.js';
const CLASES = {
  suerte: ['Suerte', '#ff9800', '#e65100'],
  farandula: ['Farándula', '#ff4fa3', '#b0005a'],
  cofre: ['Cofre', '#ffd54f', '#a86b00'],
  trebol: ['Trébol', '#2fd46b', '#00793a'],
  peru: ['¡Qué roche!', '#ff8a3d', '#c43e00'],
  poder: ['Carta de poder', '#9c4dff', '#4a148c'],
  fenomeno: ['¡Sorpresa!', '#29b6f6', '#01579b'],
};

function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos);
  return n;
}
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

const cola = [];
let visto = null; // último aviso ya encolado
let ocupado = false;
let estado, tablero, yo;
export const animando = () => ocupado;

// Centro en pantalla del panel de un jugador (null = el banco, al centro arriba).
function punto(id) {
  const panel = id && document.querySelector(`[data-jugador="${id}"] .avatar`);
  if (!panel) return [innerWidth / 2, 60];
  const r = panel.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

let audio;
function golpe(frecuencia) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'square';
    o.frequency.value = frecuencia;
    g.gain.setValueAtTime(0.14, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.25);
  } catch { /* sin audio */ }
}

function monedas(de, a, cuantas = 14) {
  const [x0, y0] = de;
  const [x1, y1] = a;
  for (let k = 0; k < cuantas; k++) {
    const m = el('div', { className: 'moneda', });
    document.body.append(m);
    m.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(.5)`, opacity: 0 },
      { transform: `translate(${(x0 + x1) / 2 + (Math.random() - 0.5) * 220}px, ${(y0 + y1) / 2 - 140 - Math.random() * 80}px) scale(1.6)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(.8)`, opacity: 1 },
    ], { duration: 1100, delay: k * 55, easing: 'ease-in-out', fill: 'both' }).onfinish = () => m.remove();
  }
}

async function cartel(clase, contenido, ms, dibujo = 'dinero') {
  const n = el('div', { className: `cartel ${clase}` }, icono(dibujo), ...contenido);
  document.body.append(n);
  await pausa(ms);
  n.classList.add('sale');
  await pausa(300);
  n.remove();
}

const nombre = (id) => estado.jugadores.find((j) => j.id === id)?.nombre ?? 'el banco';

// Línea de cada aviso para la lista ordenada.
const TEXTOS = {
  tirada: (a) => `${nombre(a.de)} sacó ${a.dados.join(' + ')}${a.dados.length > 1 ? ` = ${a.dados.reduce((x, y) => x + y, 0)}` : ''}`,
  dobles: (a) => (a.veces >= 3 ? `${nombre(a.de)}: 3 dobles seguidos, a la cárcel` : `¡Dobles! ${nombre(a.de)} vuelve a tirar (${a.veces} de 3)`),
  sueldo: (a) => `${nombre(a.de)} pasó por la Salida: +S/${a.monto}`,
  pago: (a) => `${nombre(a.de)} paga S/${a.monto} ${a.a ? `a ${nombre(a.a)}` : 'al banco'}`,
  carcel: (a) => `${nombre(a.de)} va a la cárcel`,
  libre: (a) => `${nombre(a.de)} sale de la cárcel`,
  obra: (a) => `${nombre(a.de)} construyó`,
  demoler: (a) => a.titulo ?? 'Se cayó una casa',
  cambio: (a) => `Cambiazo entre ${nombre(a.a)} y ${nombre(a.b)}`,
  carta: (a) => `${a.jugador} · ${a.lugar || (CLASES[a.clase] ?? CLASES.suerte)[0]}: ${a.texto}`,
  nino: (a) => (a.perdidas.length ? `Fenómeno del Niño: se pierden ${a.perdidas.map((q) => q.nombre).join(', ')}` : 'Fenómeno del Niño: nadie pierde nada'),
  trato: (a) => `${nombre(a.de)} propone un trato a ${nombre(a.a)}`,
  otra: (a) => `${nombre(a.de)} gana otra tirada`,
};

function anotar(a) {
  const texto = TEXTOS[a.tipo]?.(a);
  if (!texto) return;
  const lista = document.getElementById('feed');
  const n = el('div', { className: `aviso-linea ${a.tipo}`, textContent: texto });
  lista.append(n);
  while (lista.children.length > 5) lista.firstChild.remove();
  setTimeout(() => n.remove(), 7000);
}

/** La escena grande es para quien le pasa; a los demás les basta la línea. */
const meAfecta = (a) => a.tipo === 'nino' || (a.tipo === 'carta' ? !a.de || a.de === yo : [a.de, a.a, a.b].includes(yo));
// Lo que cambia en el tablero se anima también cuando la escena es de otro.
const EN_TABLERO = { obra: (a) => tablero.construir(a.casilla), demoler: (a) => tablero.demoler(a.casillas) };

const ESCENAS = {
  // Una carta sale del mazo, vuela al centro y se voltea.
  async carta(a) {
    let [titulo, claro, oscuro] = CLASES[a.clase] ?? CLASES.suerte;
    titulo = a.lugar || titulo;
    const dorso = el('div', { className: 'dorso' }, el('span', { textContent: '?' }), el('b', { textContent: titulo }));
    const cara = el('div', { className: 'cara' },
      el('header', { textContent: titulo }),
      el('div', { className: 'dibujo' }, icono(a.clase)),
      el('b', { textContent: a.jugador }),
      el('p', { textContent: a.texto }));
    const carta = el('div', { className: 'naipe' }, dorso, cara);
    const fondo = el('div', { className: 'velo', style: `--claro:${claro};--oscuro:${oscuro}` },
      el('div', { className: 'mazo' }), carta);
    document.body.append(fondo);
    fondo.onclick = () => fondo.classList.add('sale');
    await pausa(900);
    carta.classList.add('volteada');
    await pausa(3800);
    fondo.classList.add('sale');
    await pausa(350);
    fondo.remove();
  },

  async sueldo(a) {
    monedas([innerWidth / 2, innerHeight * 0.75], punto(a.de), 20);
    await cartel('sueldo', [el('b', { textContent: `+S/${a.monto}` }), el('div', { textContent: `${nombre(a.de)} pasó por la Salida` })], 2100);
  },

  async pago(a) {
    monedas(punto(a.de), punto(a.a));
    await cartel('pago', [el('b', { textContent: `S/${a.monto}` }), el('div', { textContent: `${nombre(a.de)} → ${nombre(a.a)}` })], 1800);
  },

  async nino(a) {
    tablero.inundar(a.perdidas);
    const lluvia = el('div', { className: 'lluvia' }, ...Array.from({ length: 90 }, () => el('i', {
      style: `left:${Math.random() * 100}%;animation-delay:${Math.random()}s;animation-duration:${0.5 + Math.random() * 0.5}s`,
    })));
    document.body.append(lluvia);
    await cartel('nino', [el('b', { textContent: '¡FENÓMENO DEL NIÑO!' }), el('div', { textContent: a.perdidas.length ? 'El río se lleva estas propiedades:' : 'El río se desborda, pero nadie pierde nada' }),
      ...a.perdidas.map((q) => el('div', { textContent: `${q.nombre} (${q.dueno})` }))], 3600, 'fenomeno');
    await pausa(3000);
    lluvia.remove();
  },

  // La reja cae de golpe sobre la pantalla.
  async carcel(a) {
    const reja = el('div', { className: 'reja' }, ...Array.from({ length: 12 }, () => el('i')));
    document.body.append(reja);
    for (let k = 0; k < 4; k++) setTimeout(() => golpe(90 + k * 25), 380 + k * 90);
    await cartel('preso', [el('b', { textContent: '¡A LA CÁRCEL!' }), el('div', { textContent: `${nombre(a.de)} queda preso. Sale con S/100 o sacando dobles` })], 2500, 'carcel');
    reja.classList.add('sube');
    await pausa(500);
    reja.remove();
  },

  async libre(a) {
    const reja = el('div', { className: 'reja abre' }, ...Array.from({ length: 12 }, () => el('i')));
    document.body.append(reja);
    await cartel('sueldo', [el('b', { textContent: '¡LIBRE!' }), el('div', { textContent: `${nombre(a.de)} sale de la cárcel` })], 1300, 'libre');
    reja.remove();
  },

  async obra(a) {
    tablero.construir(a.casilla);
    await cartel('obra', [el('b', { textContent: '¡Obra nueva!' }), el('div', { textContent: `${nombre(a.de)} construyó` })], 1700, 'obra');
  },

  async demoler(a) {
    tablero.demoler(a.casillas);
    await cartel('demoler', [el('b', { textContent: a.titulo ?? '¡Se cayó una casa!' })], 2400, 'demoler');
  },

  async cambio(a) {
    monedas(punto(a.a), punto(a.b), 18);
    monedas(punto(a.b), punto(a.a), 18);
    await cartel('cambio', [
      el('b', { textContent: '¡CAMBIAZO!' }),
      el('div', { textContent: `${nombre(a.a)}: S/${a.antesA} → S/${a.antesB}` }),
      el('div', { textContent: `${nombre(a.b)}: S/${a.antesB} → S/${a.antesA}` }),
    ], 3800, 'cambio');
  },
};

const pendientes = []; // avisos que esperan a que la ficha llegue
let repartiendo = false;

async function repartir() {
  if (repartiendo) return;
  repartiendo = true;
  while (tablero.moviendo()) await pausa(100);
  // Salen todos juntos y en el orden en que pasaron.
  for (const a of pendientes.splice(0).sort((x, y) => x.num - y.num)) {
    anotar(a);
    if (ESCENAS[a.tipo] && meAfecta(a)) cola.push(a);
    else EN_TABLERO[a.tipo]?.(a);
  }
  repartiendo = false;
  seguir();
  if (pendientes.length) repartir();
}

async function seguir() {
  if (ocupado) return;
  ocupado = true;
  while (cola.length) {
    // Las escenas grandes esperan a que se cierre la ruleta.
    while (tablero.moviendo() || !document.getElementById('actividad').classList.contains('oculto')) await pausa(150);
    const a = cola.shift();
    await ESCENAS[a.tipo](a);
  }
  ocupado = false;
}

export function escenas(nuevoEstado, nuevoTablero, miId) {
  yo = miId;
  estado = nuevoEstado;
  tablero = nuevoTablero;
  const ultimo = estado.avisos.at(-1)?.num ?? 0;
  // Al entrar (o reiniciar) no se repite lo que ya pasó.
  if (visto !== null && estado.fase !== 'sala') pendientes.push(...estado.avisos.filter((a) => a.num > visto));
  visto = ultimo;
  repartir();
}
