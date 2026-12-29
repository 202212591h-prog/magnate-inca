// Tablero 3D: casillas, fichas, construcciones, dados y cámara.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mate, pieza, bloque, ficha, casa, hotel, cofre, trebol, ruedita, vaticano, club, machupicchu, jaula, paisaje } from '/figuras.js';

const ANCHO_H = 3; // ancho de las casillas de arriba y abajo
const ANCHO_V = 2.1; // alto de las casillas de los costados
const FONDO = 4; // profundidad hacia el centro (también el tamaño de las esquinas)
const MITAD_X = (9 * ANCHO_H) / 2; // medio ancho del espacio central
const MITAD_Z = (9 * ANCHO_V) / 2;
const BORDE_X = MITAD_X + FONDO;
const BORDE_Z = MITAD_Z + FONDO;

// Datos de la casilla i (recorrido en sentido horario). El tablero es apaisado como la pantalla.
function lugar(i) {
  const k = i % 10;
  const lado = Math.floor(i / 10);
  const horizontal = lado % 2 === 0; // lados de abajo y arriba
  const medio = horizontal ? MITAD_X : MITAD_Z;
  const paso = horizontal ? ANCHO_H : ANCHO_V;
  const a = k === 0 ? null : medio - (k - 0.5) * paso;
  const mx = MITAD_X + FONDO / 2;
  const mz = MITAD_Z + FONDO / 2;
  const esquinas = [[mx, mz], [-mx, mz], [-mx, -mz], [mx, -mz]];
  const [x, z] = k === 0 ? esquinas[lado] : [[a, mz], [-mx, a], [-a, -mz], [mx, -a]][lado];
  const dentro = [[0, -1], [1, 0], [0, 1], [-1, 0]][lado]; // hacia el centro
  return {
    x, z, dentro, esquina: k === 0,
    w: k === 0 || !horizontal ? FONDO : ANCHO_H,
    d: k === 0 || horizontal ? FONDO : ANCHO_V,
  };
}

export const posicion = (i) => new THREE.Vector3(lugar(i).x, 0, lugar(i).z);

function lienzo(ancho, alto, pintar) {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  pintar(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

// Fondo, color del texto e icono de cada tipo de casilla.
const ESTILO = {
  salida: ['#00b34a', '#ffffff', '🚩'],
  suerte: ['#ff9100', '#ffffff', '🃏'],
  impuesto: ['#b00020', '#ffffff', '💰'],
  visita: ['#37474f', '#ffffff', '🔒'],
  feria: ['#c400a8', '#ffffff', '🎪'],
  arresto: ['#0d1b66', '#ffffff', '👮'],
  ruleta: ['#6a00d4', '#ffffff', '🎡'],
  peru: ['#ff5722', '#ffffff', '❓'],
  transporte: ['#1c1c1c', '#ffd000', '🚌'],
  farandula: ['#ff1f8e', '#ffffff', '📸'],
  cofre: ['#7a3e00', '#ffe082', '🧰'],
  trebol: ['#00c853', '#ffffff', '🍀'],
  unica: ['#f5c518', '#1a1200', '⭐'],
};

// Color de cada grupo de ciudades y color del texto sobre él.
const GRUPO = [["#8b3a0e","#ffffff"],["#00a8f0","#ffffff"],["#f0107c","#ffffff"],["#ff7a00","#ffffff"],["#e00b16","#ffffff"],["#ffd000","#1a1200"],["#00963c","#ffffff"],["#1233c4","#ffffff"]];

// Escribe el texto en una o dos líneas, achicando hasta que entre.
function ajustar(g, texto, x, y, maximo, tam) {
  const palabras = texto.split(' ');
  g.font = `900 ${tam}px Segoe UI`;
  let lineas = [texto];
  if (palabras.length > 1 && g.measureText(texto).width > maximo) {
    const corte = Math.ceil(palabras.length / 2);
    lineas = [palabras.slice(0, corte).join(' '), palabras.slice(corte).join(' ')];
  }
  lineas.forEach((l, k) => g.fillText(l, x, y + (k - (lineas.length - 1) / 2) * tam * 1.02, maximo));
}

function placa(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, 26);
  g.fill();
}

function texturaCasilla(c, w, d) {
  const E = 130; // píxeles por unidad
  const W = Math.round((w - 0.1) * E);
  const H = Math.round((d - 0.1) * E);
  return lienzo(W, H, (g) => {
    const calle = c.tipo === 'calle';
    const [fondo, tinta, icono] = calle ? [...GRUPO[c.grupo], ''] : ESTILO[c.tipo];
    g.fillStyle = fondo;
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const dibujo = c.icono ?? icono;
    const precio = c.precio ?? c.monto;
    const emoji = (x, y, r) => {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round(r * 1.3)}px "Segoe UI Emoji"`;
      g.fillStyle = '#000';
      g.fillText(dibujo, x, y + r * 0.08);
    };

    if (W > H * 1.3) {
      // Casillas de los costados: dibujo a la izquierda, nombre y precio a la derecha.
      emoji(H / 2, H / 2, H * 0.37);
      const x0 = H;
      const ancho = W - x0 - 14;
      placa(g, x0, 14, ancho, precio ? H * 0.6 : H - 28, '#ffffff');
      g.fillStyle = '#111';
      ajustar(g, c.nombre, x0 + ancho / 2, precio ? 14 + H * 0.3 : H / 2, ancho - 20, 62);
      if (precio) {
        g.fillStyle = tinta;
        g.font = '900 68px Segoe UI';
        g.fillText(`S/${precio}`, x0 + ancho / 2, H * 0.83);
      }
    } else {
      emoji(W / 2, H * 0.27, Math.min(W * 0.36, H * 0.22));
      placa(g, 14, H * 0.52, W - 28, H * (precio ? 0.27 : 0.4), '#ffffff');
      g.fillStyle = '#111';
      ajustar(g, c.nombre, W / 2, H * (precio ? 0.655 : 0.72), W - 50, 66);
      if (precio) {
        g.fillStyle = tinta;
        g.font = '900 78px Segoe UI';
        g.fillText(`S/${precio}`, W / 2, H * 0.9);
      }
    }
    g.strokeStyle = '#ffffff';
    g.lineWidth = 16;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.strokeStyle = '#111';
    g.lineWidth = 8;
    g.strokeRect(0, 0, W, H);
  });
}

function caraDado(n) {
  const puntos = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  return lienzo(128, 128, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#b71c1c';
    for (const p of puntos[n]) {
      g.beginPath();
      g.arc(32 + (p % 3) * 32, 32 + Math.floor(p / 3) * 32, 13, 0, Math.PI * 2);
      g.fill();
    }
  });
}

// Caras del cubo en orden +x,-x,+y,-y,+z,-z y el giro que deja cada número arriba.
const CARAS = [3, 4, 1, 6, 2, 5];
const ARRIBA = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] };

export function crearTablero(contenedor, casillas) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  contenedor.append(renderer.domElement);

  const escena = new THREE.Scene();
  escena.background = lienzo(16, 512, (g) => {
    const cielo = g.createLinearGradient(0, 0, 0, 512);
    cielo.addColorStop(0, '#1b2a6b');
    cielo.addColorStop(1, '#37b6c9');
    g.fillStyle = cielo;
    g.fillRect(0, 0, 16, 512);
  });
  const camara = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
  const control = new OrbitControls(camara, renderer.domElement);
  control.enablePan = false;
  control.minDistance = 12;
  control.maxDistance = 120;
  control.maxPolarAngle = 1.3;

  escena.add(new THREE.HemisphereLight('#fdf6ff', '#3a3550', 1.5));
  const sol = new THREE.DirectionalLight('#ffe8c2', 2);
  sol.position.set(12, 24, 9);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.bias = -0.0005;
  Object.assign(sol.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22 });
  escena.add(sol);

  // Mesa, base y marco.
  const madera = lienzo(1024, 1024, (g) => {
    g.fillStyle = '#3b2415';
    g.fillRect(0, 0, 1024, 1024);
    for (let k = 0; k < 900; k++) {
      g.strokeStyle = k % 2 ? '#4c301c99' : '#2a190d88';
      g.lineWidth = 1 + Math.random() * 4;
      const y = Math.random() * 1024;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(340, y + Math.random() * 30 - 15, 680, y + Math.random() * 30 - 15, 1024, y);
      g.stroke();
    }
  });
  pieza(escena, bloque(64, 0.8, 52, 0.3), new THREE.MeshStandardMaterial({ map: madera, roughness: 0.45 }), 0, -1.65);
  pieza(escena, bloque(BORDE_X * 2 + 1, 0.8, BORDE_Z * 2 + 1, 0.25), mate('#16110d'), 0, -0.9);
  const oro = mate('#e0b23c', { metalness: 0.8, roughness: 0.28 });
  const filoX = BORDE_X + 0.3;
  const filoZ = BORDE_Z + 0.3;
  for (const s of [-1, 1]) {
    pieza(escena, bloque(filoX * 2, 0.4, 0.4, 0.14), oro, 0, -0.36, s * filoZ);
    pieza(escena, bloque(0.4, 0.4, filoZ * 2, 0.14), oro, s * filoX, -0.36, 0);
    for (const r of [-1, 1]) {
      pieza(escena, new THREE.CylinderGeometry(0.3, 0.4, 1.2, 16), oro, s * filoX, 0.15, r * filoZ);
      pieza(escena, new THREE.SphereGeometry(0.34, 16, 12), mate('#fff3c4', { emissive: '#ffb300' }), s * filoX, 1, r * filoZ);
    }
  }

  const centro = new THREE.Mesh(
    new THREE.PlaneGeometry(MITAD_X * 2, MITAD_Z * 2),
    new THREE.MeshStandardMaterial({
      map: lienzo(1536, 1075, (g) => {
        const fondo = g.createRadialGradient(768, 537, 80, 768, 537, 950);
        fondo.addColorStop(0, '#12a58f');
        fondo.addColorStop(1, '#073b5c');
        g.fillStyle = fondo;
        g.fillRect(0, 0, 1536, 1075);
        // Guarda de rombos al estilo de un tejido andino.
        const tonos = ['#ffca28', '#ff1744', '#ffffff'];
        const rombo = (x, y, color) => {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(x, y - 18);
          g.lineTo(x + 18, y);
          g.lineTo(x, y + 18);
          g.lineTo(x - 18, y);
          g.fill();
        };
        for (let k = 0; k < 34; k++) for (const y of [24, 1051]) rombo(26 + k * 45, y, tonos[k % 3]);
        for (let k = 1; k < 23; k++) for (const x of [26, 1510]) rombo(x, 24 + k * 45, tonos[k % 3]);
        g.textAlign = 'center';
        g.font = '900 170px Segoe UI';
        g.lineWidth = 22;
        g.strokeStyle = '#3a1d00';
        g.strokeText('MAGNATE INCA', 768, 945, 1300);
        g.fillStyle = '#ffd000';
        g.fillText('MAGNATE INCA', 768, 945, 1300);
      }),
    }),
  );
  centro.rotation.x = -Math.PI / 2;
  centro.position.y = -0.22;
  centro.receiveShadow = true;
  escena.add(centro);

  const clicables = [];
  casillas.forEach((casilla, i) => {
    const l = lugar(i);
    const lateral = casilla.tipo === 'calle' ? GRUPO[casilla.grupo][0] : '#8a6d3b';
    pieza(escena, bloque(l.w - 0.06, 0.5, l.d - 0.06, 0.08), mate(lateral), l.x, -0.27, l.z);
    // Sin sombreado de luz para que colores y letras se vean nítidos.
    const cara = new THREE.Mesh(
      new THREE.PlaneGeometry(l.w - 0.14, l.d - 0.14),
      new THREE.MeshBasicMaterial({ map: texturaCasilla(casilla, l.w, l.d), toneMapped: false }),
    );
    cara.rotation.x = -Math.PI / 2;
    cara.position.set(l.x, -0.012, l.z);
    cara.userData.casilla = i;
    escena.add(cara);
    clicables.push(cara);
  });

  const EDIFICIOS = { Vaticano: vaticano, Puticlub: club, 'Machu Picchu': machupicchu };
  casillas.forEach((casilla, i) => {
    if (!EDIFICIOS[casilla.nombre]) return;
    const l = lugar(i);
    const obra = EDIFICIOS[casilla.nombre]();
    obra.scale.setScalar(0.9);
    // En la fila del fondo el edificio va detrás, para no tapar el nombre.
    const donde = l.dentro[1] === 1 ? -2.1 : 1.8;
    obra.position.set(l.x + l.dentro[0] * donde, 0, l.z + l.dentro[1] * donde);
    obra.rotation.y = Math.atan2(-l.dentro[0], -l.dentro[1]);
    escena.add(obra);
  });

  // Cartel flotante con la cara y el nombre del dueño.
  const CARAS_PJ = { chasqui: '🏃', alpaca: '🦙', puma: '🐆', cuy: '🐹', oso: '🐻', condor: '🦅' };
  const carteles = new Map();
  function cartelDueno(j) {
    const clave = j.personaje + j.color + j.nombre;
    if (!carteles.has(clave)) {
      const textura = lienzo(256, 300, (g) => {
        g.fillStyle = j.color;
        g.beginPath();
        g.arc(128, 116, 112, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(68, 205);
        g.lineTo(128, 298);
        g.lineTo(188, 205);
        g.fill();
        g.lineWidth = 12;
        g.strokeStyle = '#fff';
        g.beginPath();
        g.arc(128, 116, 106, 0, Math.PI * 2);
        g.stroke();
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '100px "Segoe UI Emoji"';
        g.fillText(CARAS_PJ[j.personaje], 128, 92);
        g.font = '900 44px Segoe UI';
        g.lineWidth = 9;
        g.strokeStyle = '#000b';
        g.strokeText(j.nombre, 128, 174, 190);
        g.fillStyle = '#fff';
        g.fillText(j.nombre, 128, 174, 190);
      });
      carteles.set(clave, new THREE.SpriteMaterial({ map: textura, depthTest: false, toneMapped: false }));
    }
    const cartel = new THREE.Sprite(carteles.get(clave));
    cartel.scale.set(1.4, 1.64, 1);
    cartel.renderOrder = 4;
    return cartel;
  }

  // Figuras 3D sobre cofres, tréboles y ruletas.
  const adornos = [];
  casillas.forEach((casilla, i) => {
    const crear = { cofre, trebol, ruleta: ruedita }[casilla.tipo];
    if (!crear) return;
    const l = lugar(i);
    const adorno = crear();
    adorno.position.set(l.x + l.dentro[0] * 1.75, 0, l.z + l.dentro[1] * 1.75);
    adorno.userData.tipo = casilla.tipo;
    escena.add(adorno);
    adornos.push(adorno);
  });

  // Los cofres brillan en dorado y los tréboles en verde.
  const destello = (color) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const luz = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    luz.addColorStop(0, '#ffffff');
    luz.addColorStop(0.25, color);
    luz.addColorStop(1, color + '00');
    g.fillStyle = luz;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  };
  const luces = { cofre: destello('#ffc400'), trebol: destello('#00ff6a') };
  const brillos = [];
  casillas.forEach((casilla, i) => {
    const mapa = luces[casilla.tipo];
    if (!mapa) return;
    const l = lugar(i);
    const brillar = () => ({ map: mapa, transparent: true, depthWrite: false, toneMapped: false });
    const suelo = new THREE.Mesh(new THREE.PlaneGeometry(l.w * 1.25, l.d * 1.25), new THREE.MeshBasicMaterial(brillar()));
    suelo.rotation.x = -Math.PI / 2;
    suelo.position.set(l.x, 0.04, l.z);
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ ...brillar(), blending: THREE.AdditiveBlending }));
    aura.position.set(l.x + l.dentro[0] * 1.75, 0.5, l.z + l.dentro[1] * 1.75);
    const chispas = Array.from({ length: 5 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ ...brillar(), blending: THREE.AdditiveBlending }));
      escena.add(s);
      return s;
    });
    escena.add(suelo, aura);
    brillos.push({ l, suelo, aura, chispas, fase: i });
  });
  function animarBrillos(t) {
    for (const b of brillos) {
      const pulso = 0.5 + 0.5 * Math.sin(t / 320 + b.fase);
      b.suelo.material.opacity = 0.2 + pulso * 0.4;
      b.aura.scale.setScalar(1.9 + pulso * 0.8);
      b.chispas.forEach((s, k) => {
        const sube = (t / 1500 + k / 5) % 1;
        const a = k * 2.4 + t / 900;
        s.position.set(b.l.x + Math.cos(a) * b.l.w * 0.4, 0.1 + sube * 1.8, b.l.z + Math.sin(a) * b.l.d * 0.4);
        s.scale.setScalar(0.45 * Math.sin(sube * Math.PI));
      });
    }
  }

  const animarPaisaje = paisaje(escena);
  const marcador = pieza(escena, new THREE.OctahedronGeometry(0.34), mate('#ffe57f', { emissive: '#ffab00', metalness: 0.4 }));
  let turnoId = null;

  const materialesDado = CARAS.map((n) => new THREE.MeshStandardMaterial({ map: caraDado(n), roughness: 0.4 }));
  const dados = [-1, 1].map((x) => {
    const d = pieza(escena, new THREE.BoxGeometry(1.5, 1.5, 1.5), mate('#ffffff'), x * 1.3, 0.55, 2.5);
    d.material = materialesDado;
    return d;
  });

  // Aro que invita a tocar los dados cuando te toca.
  const invita = pieza(escena, new THREE.TorusGeometry(2.6, 0.12, 12, 48), mate('#ffd54f', { emissive: '#ffab00' }), 0, -0.1, 2.5);
  invita.rotation.x = Math.PI / 2;
  invita.visible = false;
  let meToca = false;
  let alTocarDados = () => {};
  const fichas = new Map();
  const construcciones = new THREE.Group();
  escena.add(construcciones);
  let giro = null;
  let tiradaVista = null;
  let valores = [1, 1];

  // Las fichas se paran en la mitad interior para no tapar el nombre.
  const sitio = (i, orden) => {
    const l = lugar(i);
    const lejos = l.esquina ? 0 : 0.95;
    const costado = (orden % 3 - 1) * 0.8;
    const fila = Math.floor(orden / 3) * 0.6;
    return new THREE.Vector3(
      l.x + l.dentro[0] * (lejos - fila) + Math.abs(l.dentro[1]) * costado,
      0,
      l.z + l.dentro[1] * (lejos - fila) + Math.abs(l.dentro[0]) * costado,
    );
  };

  function actualizar(estado, miId) {
    meToca = estado.fase === 'tirar' && estado.jugadores[estado.turno]?.id === miId;
    valores = estado.dados;
    turnoId = estado.fase === 'sala' || estado.fase === 'terminado' ? null : estado.jugadores[estado.turno]?.id;
    for (const [id, f] of fichas) {
      if (!estado.jugadores.some((j) => j.id === id && !j.quebrado)) {
        escena.remove(f.grupo);
        fichas.delete(id);
      }
    }
    if (estado.tirada !== tiradaVista && tiradaVista !== null) giro = { inicio: performance.now() };
    tiradaVista = estado.tirada;

    estado.jugadores.forEach((j, orden) => {
      if (j.quebrado) return;
      let f = fichas.get(j.id);
      const clave = j.personaje + j.color + j.nombre;
      if (f && f.clave !== clave) {
        escena.remove(f.grupo);
        f = null;
      }
      if (!f) {
        const grupo = ficha(j.personaje, j.color, j.nombre);
        grupo.userData.jaula = jaula();
        grupo.add(grupo.userData.jaula);
        grupo.position.copy(sitio(j.pos, orden));
        escena.add(grupo);
        f = { grupo, pos: j.pos, vuelos: j.vuelos, ruta: [], clave, orden, color: j.color };
        fichas.set(j.id, f);
      }
      f.grupo.userData.jaula.visible = j.carcel > 0;
      if (f.pos !== j.pos || f.orden !== orden) {
        const n = casillas.length;
        const pasos = (j.pos - f.pos + n) % n;
        // Avances normales saltan casilla a casilla; cárcel y viajes van volando.
        if (f.vuelos !== j.vuelos) f.ruta.push(Object.assign(sitio(j.pos, orden), { vuelo: true }));
        else if (pasos <= 12 && !j.carcel) for (let k = 1; k <= pasos; k++) f.ruta.push(sitio((f.pos + k) % n, orden));
        else f.ruta.push(sitio(j.pos, orden));
        Object.assign(f, { pos: j.pos, orden, vuelos: j.vuelos });
      }
    });

    construcciones.clear();
    for (const [i, p] of Object.entries(estado.props)) {
      const dueno = estado.jugadores.find((j) => j.id === p.dueno);
      const color = dueno.color;
      const l = lugar(Number(i));
      const [dx, dz] = l.dentro;
      const rumbo = Math.atan2(-dx, -dz); // las fachadas miran hacia fuera
      // Franja del dueño en el borde exterior.
      const franja = pieza(construcciones, bloque(1.8, 0.22, 0.3, 0.06), mate(color, { emissive: color, emissiveIntensity: 0.45 }),
        l.x - dx * (FONDO / 2 + 0.02), 0.06, l.z - dz * (FONDO / 2 + 0.02));
      franja.rotation.y = rumbo;
      // La casilla entera se tiñe del color del dueño.
      const tinte = new THREE.Mesh(new THREE.PlaneGeometry(l.w - 0.14, l.d - 0.14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }));
      tinte.rotation.x = -Math.PI / 2;
      tinte.position.set(l.x, 0.005, l.z);
      construcciones.add(tinte);
      const luz = mate(color, { emissive: color, emissiveIntensity: 0.6 });
      for (const s of [-1, 1]) {
        pieza(construcciones, bloque(l.w, 0.26, 0.22, 0.05), luz, l.x, 0.08, l.z + s * (l.d / 2 - 0.09));
        pieza(construcciones, bloque(0.22, 0.26, l.d, 0.05), luz, l.x + s * (l.w / 2 - 0.09), 0.08, l.z);
      }
      const cartel = cartelDueno(dueno);
      cartel.position.set(l.x + dx * 0.2, 1.75, l.z + dz * 0.2);
      construcciones.add(cartel);
      // Casas y hotel en el borde interior.
      const bx = l.x + dx * (FONDO / 2 - 0.15);
      const bz = l.z + dz * (FONDO / 2 - 0.15);
      const cuantas = p.nivel === 4 ? 1 : p.nivel;
      for (let k = 0; k < cuantas; k++) {
        const obra = p.nivel === 4 ? hotel(color) : casa(color);
        const corrido = p.nivel === 4 ? 0 : (k - (cuantas - 1) / 2) * 0.62;
        obra.position.set(bx + Math.abs(dz) * corrido, 0, bz + Math.abs(dx) * corrido);
        obra.rotation.y = rumbo;
        obra.scale.setScalar(p.nivel === 4 ? 1.35 : 1.5);
        construcciones.add(obra);
      }
    }
  }

  // La cámara se aleja lo justo para que el tablero entero quepa entre los paneles.
  let desdeArriba = false;
  function encuadrar() {
    const { clientWidth: w, clientHeight: h } = contenedor;
    renderer.setSize(w, h);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    const ancho = w > 900 ? (w - 400) / w : 0.98; // espacio de los paneles laterales
    const elevacion = desdeArriba ? 1.55 : 1.22;
    const meta = new THREE.Vector3(0, 0, 0);
    const esquinas = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.Vector3(x * filoX, 0, z * filoZ));
    let distancia = 45;
    for (let vuelta = 0; vuelta < 10; vuelta++) {
      camara.position.set(0, Math.sin(elevacion) * distancia, meta.z + Math.cos(elevacion) * distancia);
      camara.lookAt(meta);
      camara.updateMatrixWorld();
      const puntos = esquinas.map((p) => p.clone().project(camara));
      const xs = puntos.map((p) => Math.abs(p.x));
      const ys = puntos.map((p) => p.y);
      const alto = Math.max(...ys) - Math.min(...ys);
      meta.z -= ((Math.max(...ys) + Math.min(...ys)) / 2 - 0.03) * distancia * 0.3;
      distancia *= Math.max(Math.max(...xs) / ancho, alto / 1.86);
    }
    control.target.copy(meta);
    control.update();
  }
  addEventListener('resize', encuadrar);
  encuadrar();

  // Al pasar el mouse o tocar una casilla se avisa cuál es.
  const rayo = new THREE.Raycaster();
  let alSenalar = () => {};
  const senalar = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    rayo.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camara);
    const toque = rayo.intersectObjects(clicables)[0];
    alSenalar(toque ? toque.object.userData.casilla : null, e.clientX, e.clientY);
  };
  renderer.domElement.addEventListener('pointermove', senalar);
  renderer.domElement.addEventListener('pointerdown', senalar);
  const sobreDados = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    rayo.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camara);
    return rayo.intersectObjects([...dados, invita]).length > 0;
  };
  // Cuenta como toque solo si no se arrastró para girar la cámara.
  let apoyo = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { apoyo = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (meToca && apoyo && Math.hypot(e.clientX - apoyo[0], e.clientY - apoyo[1]) < 8 && sobreDados(e)) {
      meToca = false;
      alTocarDados();
    }
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    renderer.domElement.style.cursor = meToca && sobreDados(e) ? 'pointer' : '';
  });
  renderer.domElement.addEventListener('pointerleave', () => alSenalar(null));

  renderer.setAnimationLoop((t) => {
    animarEfectos(t);
    animarPaisaje(t);
    animarBrillos(t);
    for (const a of adornos) {
      if (a.userData.disco) a.userData.disco.rotation.z = t / 600;
      else if (a.userData.tipo === 'trebol') a.rotation.y = t / 700;
    }
    const enTurno = fichas.get(turnoId);
    marcador.visible = !!enTurno;
    if (enTurno) {
      marcador.position.copy(enTurno.grupo.position);
      marcador.position.y += 3.1 + Math.sin(t / 250) * 0.18;
      marcador.rotation.y = t / 500;
    }
    const progreso = giro ? Math.min(1, (performance.now() - giro.inicio) / 1600) : 1;
    dados.forEach((d, k) => {
      const cara = ARRIBA[valores[k]];
      const resto = (1 - progreso) ** 2 * 12;
      d.rotation.set(cara[0] + resto, cara[1], cara[2] + resto * (k ? -1 : 1));
      d.position.y = 0.55 + Math.sin(progreso * Math.PI) * 3.5 + (meToca ? Math.abs(Math.sin(t / 220 + k)) * 0.5 : 0);
    });
    if (progreso === 1) giro = null;
    invita.visible = meToca;
    invita.scale.setScalar(1 + Math.sin(t / 200) * 0.06);

    for (const f of fichas.values()) mover(f, t);
    control.update();
    renderer.render(escena, camara);
  });

  // Cada casilla es un salto en arco; al caer la ficha se aplasta y suelta una onda.
  function mover(f, t) {
    const grupo = f.grupo;
    if (f.golpe !== undefined) {
      const p = Math.min(1, (t - f.golpe) / 220);
      const aplaste = Math.sin(p * Math.PI) * 0.28;
      grupo.scale.set(1 + aplaste, 1 - aplaste, 1 + aplaste);
      if (p === 1) f.golpe = undefined;
    }
    const destino = f.ruta[0];
    if (!destino || giro) return;
    if (!f.salto) {
      const desde = grupo.position.clone();
      const lejos = desde.distanceTo(destino);
      const vuelo = destino.vuelo || lejos > 7;
      f.salto = { desde, inicio: t, vuelo, dura: vuelo ? 1100 : 260, alto: vuelo ? 6 : 1.3 };
    }
    const { desde, inicio, dura, alto, vuelo } = f.salto;
    const p = Math.min(1, (t - inicio) / dura);
    grupo.position.lerpVectors(desde, destino, p);
    grupo.position.y = Math.sin(p * Math.PI) * alto;
    if (vuelo) grupo.rotation.y = p * Math.PI * 4;
    else if (desde.distanceToSquared(destino) > 0.01) grupo.rotation.y = Math.atan2(destino.x - desde.x, destino.z - desde.z) * Math.sin(p * Math.PI);
    if (p < 1) return;
    grupo.position.copy(destino);
    grupo.rotation.y = 0;
    f.salto = null;
    f.golpe = t;
    f.ruta.shift();
    onda(destino, f.color, f.ruta.length ? 1.2 : 2.8);
    if (!f.ruta.length) onda(destino, '#ffffff', 1.9);
  }

  function onda(donde, color, radio) {
    const aro = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    aro.rotation.x = -Math.PI / 2;
    aro.position.set(donde.x, 0.1, donde.z);
    efecto(aro, 520, (p) => {
      aro.scale.setScalar(0.3 + p * radio);
      aro.material.opacity = 1 - p;
    });
  }

  // Inundación y demolición.
  const efectos = [];
  function animarEfectos(t) {
    for (let k = efectos.length - 1; k >= 0; k--) {
      const e = efectos[k];
      e.inicio ??= t;
      const p = (t - e.inicio) / e.dura;
      if (p >= 1) {
        escena.remove(e.objeto);
        efectos.splice(k, 1);
      } else {
        e.paso(p, t);
      }
    }
  }
  function efecto(objeto, dura, paso) {
    escena.add(objeto);
    efectos.push({ objeto, dura, paso });
  }
  const agua = (w, d, color = '#1e9bff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 40, 40),
      new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.7, roughness: 0.15, metalness: 0.3 }));
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  const olear = (m, t, alto) => {
    const v = m.geometry.attributes.position;
    for (let k = 0; k < v.count; k++) v.setZ(k, Math.sin(v.getX(k) * 1.3 + t / 180) * alto + Math.cos(v.getY(k) * 1.7 + t / 230) * alto);
    v.needsUpdate = true;
  };

  // Un río cruza el tablero y deja charcos con remolino en las casillas afectadas.
  function inundar(perdidas) {
    const rio = agua(filoX * 2, 9);
    efecto(rio, 3800, (p, t) => {
      rio.position.set(0, 0.45, -filoZ - 3 + p * (filoZ * 2 + 6));
      olear(rio, t, 0.22);
    });
    perdidas.forEach(({ casilla, color }, k) => {
      // La casa del dueño sale flotando río abajo.
      const sitioCasa = lugar(casilla);
      const barca = casa(color);
      barca.scale.setScalar(2.2);
      efecto(barca, 6000 + k * 200, (p, ms) => {
        const lejos = Math.max(0, p - 0.3) / 0.7;
        barca.position.set(sitioCasa.x + Math.sin(ms / 300 + k) * lejos, 0.6 + Math.sin(ms / 160 + k) * 0.2 - lejos * lejos * 1.5, sitioCasa.z + lejos * 9);
        barca.rotation.set(Math.sin(ms / 220) * 0.35 * p, ms / 500 * lejos, Math.cos(ms / 260) * 0.35 * p);
      });
    });
    for (const { casilla: i } of perdidas) {
      const l = lugar(i);
      const charco = agua(l.w + 0.5, l.d + 0.5, '#0d7ae0');
      charco.position.set(l.x, 0, l.z);
      efecto(charco, 7000, (p, t) => {
        charco.position.y = Math.min(0.75, p * 4) * (p < 0.8 ? 1 : (1 - p) * 5);
        olear(charco, t, 0.1);
      });
    }
  }

  // Caen ladrillos, sale polvo y la construcción aparece rebotando.
  function construir(i) {
    const l = lugar(i);
    const base = new THREE.Vector3(l.x + l.dentro[0] * (FONDO / 2 - 0.15), 0, l.z + l.dentro[1] * (FONDO / 2 - 0.15));
    const obra = new THREE.Group();
    obra.position.copy(base);
    const ladrillos = Array.from({ length: 18 }, (_, k) => {
      const c = pieza(obra, new THREE.BoxGeometry(0.34, 0.18, 0.2), k % 3 ? '#d35400' : '#f39c12');
      return { c, x: (Math.random() - 0.5) * 1.6, z: (Math.random() - 0.5) * 0.8, turno: k / 36 };
    });
    const polvo = Array.from({ length: 10 }, (_, k) => {
      const bola = pieza(obra, new THREE.SphereGeometry(0.22, 10, 8), mate('#f5e6c8', { transparent: true, opacity: 0.75 }));
      bola.castShadow = false;
      return { bola, a: (k / 10) * Math.PI * 2 };
    });
    const martillo = new THREE.Group();
    pieza(martillo, new THREE.BoxGeometry(0.12, 1, 0.12), '#8d5524', 0, 0.5, 0);
    pieza(martillo, new THREE.BoxGeometry(0.55, 0.28, 0.28), '#607d8b', 0, 1.05, 0);
    martillo.position.set(0.9, 0.2, 0);
    obra.add(martillo);
    efecto(obra, 2200, (p) => {
      for (const q of ladrillos) {
        const caida = Math.min(1, Math.max(0, (p - q.turno) * 3));
        q.c.position.set(q.x * (1 - p), 5 * (1 - caida) + 0.1, q.z);
        q.c.visible = p > q.turno && p < 0.7;
      }
      for (const q of polvo) {
        const s = Math.max(0, p - 0.45) * 2;
        q.bola.visible = s > 0;
        q.bola.position.set(Math.cos(q.a) * s * 1.4, 0.3 + s * 0.4, Math.sin(q.a) * s * 1.4);
        q.bola.scale.setScalar(Math.max(0.01, 1.4 - s));
      }
      martillo.rotation.z = Math.abs(Math.sin(p * 18)) * 1.1;
      martillo.visible = p < 0.75;
    });
  }

  function demoler(lista) {
    for (const i of lista) {
      const l = lugar(i);
      const escombros = new THREE.Group();
      escombros.position.set(l.x, 0.2, l.z);
      const trozos = Array.from({ length: 26 }, () => {
        const c = pieza(escombros, new THREE.BoxGeometry(0.28, 0.28, 0.28), Math.random() < 0.5 ? '#8d6e63' : '#bdbdbd');
        return { c, vx: (Math.random() - 0.5) * 4, vy: 3 + Math.random() * 5, vz: (Math.random() - 0.5) * 4 };
      });
      efecto(escombros, 2600, (p) => {
        const s = p * 2.6;
        for (const q of trozos) {
          q.c.position.set(q.vx * s, Math.max(0, q.vy * s - 4.5 * s * s), q.vz * s);
          q.c.rotation.set(s * q.vx, s * q.vz, 0);
        }
      });
    }
  }

  return {
    actualizar,
    inundar,
    construir,
    demoler,
    moviendo: () => !!giro || [...fichas.values()].some((f) => f.ruta.length),
    alTocarDados(fn) { alTocarDados = fn; },
    alSenalar(fn) { alSenalar = fn; },
    cambiarVista() {
      desdeArriba = !desdeArriba;
      encuadrar();
      return desdeArriba;
    },
  };
}
