// Cola de animaciones: se muestran una por una para que se entienda lo que pasa.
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
    const m = el('div', { className: 'moneda', textContent: '🪙' });
    document.body.append(m);
    m.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(.5)`, opacity: 0 },
      { transform: `translate(${(x0 + x1) / 2 + (Math.random() - 0.5) * 220}px, ${(y0 + y1) / 2 - 140 - Math.random() * 80}px) scale(1.6)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(.8)`, opacity: 1 },
    ], { duration: 1100, delay: k * 55, easing: 'ease-in-out', fill: 'both' }).onfinish = () => m.remove();
  }
}

async function cartel(clase, contenido, ms) {
  const n = el('div', { className: `cartel ${clase}` }, ...contenido);
  document.body.append(n);
  await pausa(ms);
  n.classList.add('sale');
  await pausa(300);
  n.remove();
}

const nombre = (id) => estado.jugadores.find((j) => j.id === id)?.nombre ?? 'el banco';

const ESCENAS = {
  // Una carta sale del mazo, vuela al centro y se voltea.
  async carta(a) {
    let [titulo, claro, oscuro] = CLASES[a.clase] ?? CLASES.suerte;
    titulo = a.lugar || titulo;
    // La carta grande es solo para quien cayó; los demás ven un aviso pequeño.
    if (a.de && a.de !== yo) {
      const nota = el('div', { className: 'nota', style: `--oscuro:${oscuro}` },
        el('span', { textContent: a.icono }), el('div', {}, el('b', { textContent: `${a.jugador} · ${titulo}` }), el('div', { textContent: a.texto })));
      document.body.append(nota);
      await pausa(2800);
      nota.remove();
      return;
    }
    const dorso = el('div', { className: 'dorso' }, el('span', { textContent: '?' }), el('b', { textContent: titulo }));
    const cara = el('div', { className: 'cara' },
      el('header', { textContent: titulo }),
      el('div', { className: 'dibujo', textContent: a.icono }),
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
    await cartel('sueldo', [el('b', { textContent: `+S/${a.monto}` }), el('div', { textContent: `${nombre(a.de)} pasó por la Salida 🚩` })], 2100);
  },

  async pago(a) {
    monedas(punto(a.de), punto(a.a));
    await cartel('pago', [el('b', { textContent: `S/${a.monto}` }), el('div', { textContent: `${nombre(a.de)} ➜ ${nombre(a.a)}` })], 1800);
  },

  async nino(a) {
    tablero.inundar(a.perdidas);
    const lluvia = el('div', { className: 'lluvia' }, ...Array.from({ length: 90 }, () => el('i', {
      style: `left:${Math.random() * 100}%;animation-delay:${Math.random()}s;animation-duration:${0.5 + Math.random() * 0.5}s`,
    })));
    document.body.append(lluvia);
    await cartel('nino', [el('b', { textContent: '🌊 ¡FENÓMENO DEL NIÑO!' }), el('div', { textContent: a.perdidas.length ? 'El río se lleva estas propiedades:' : 'El río se desborda, pero nadie pierde nada' }),
      ...a.perdidas.map((q) => el('div', { textContent: `🌊 ${q.nombre} (${q.dueno})` }))], 3600);
    await pausa(3000);
    lluvia.remove();
  },

  // La reja cae de golpe sobre la pantalla.
  async carcel(a) {
    const reja = el('div', { className: 'reja' }, ...Array.from({ length: 12 }, () => el('i')));
    document.body.append(reja);
    for (let k = 0; k < 4; k++) setTimeout(() => golpe(90 + k * 25), 380 + k * 90);
    await cartel('preso', [el('b', { textContent: '👮 ¡A LA CÁRCEL!' }), el('div', { textContent: `${nombre(a.de)} queda preso. Sale con S/100 o sacando dobles` })], 2500);
    reja.classList.add('sube');
    await pausa(500);
    reja.remove();
  },

  async libre(a) {
    const reja = el('div', { className: 'reja abre' }, ...Array.from({ length: 12 }, () => el('i')));
    document.body.append(reja);
    await cartel('sueldo', [el('b', { textContent: '🔓 ¡LIBRE!' }), el('div', { textContent: `${nombre(a.de)} sale de la cárcel` })], 1300);
    reja.remove();
  },

  async obra(a) {
    tablero.construir(a.casilla);
    await cartel('obra', [el('b', { textContent: '🏗️ ¡Obra nueva!' }), el('div', { textContent: `${nombre(a.de)} construyó` })], 1700);
  },

  async demoler(a) {
    tablero.demoler(a.casillas);
    await cartel('demoler', [el('b', { textContent: a.titulo ?? '🚜 ¡Se cayó una casa!' })], 2400);
  },

  async cambio(a) {
    monedas(punto(a.a), punto(a.b), 18);
    monedas(punto(a.b), punto(a.a), 18);
    await cartel('cambio', [
      el('b', { textContent: '🔄 ¡CAMBIAZO!' }),
      el('div', { textContent: `${nombre(a.a)}: S/${a.antesA} ➜ S/${a.antesB}` }),
      el('div', { textContent: `${nombre(a.b)}: S/${a.antesB} ➜ S/${a.antesA}` }),
    ], 3800);
  },
};

async function seguir() {
  if (ocupado) return;
  ocupado = true;
  while (cola.length) {
    // Espera a que las fichas lleguen y a que se cierre la ruleta.
    while (tablero.moviendo() || !document.getElementById('actividad').classList.contains('oculto')) await pausa(150);
    const aviso = cola.shift();
    await ESCENAS[aviso.tipo]?.(aviso);
  }
  ocupado = false;
}

export function escenas(nuevoEstado, nuevoTablero, miId) {
  yo = miId;
  estado = nuevoEstado;
  tablero = nuevoTablero;
  const ultimo = estado.avisos.at(-1)?.num ?? 0;
  // Al entrar (o reiniciar) no se repite lo que ya pasó.
  if (visto !== null && estado.fase !== 'sala') cola.push(...estado.avisos.filter((a) => a.num > visto));
  visto = ultimo;
  seguir();
}
