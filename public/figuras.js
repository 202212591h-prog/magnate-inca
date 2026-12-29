// Modelos 3D hechos con figuras simples: personajes, casas, hotel y paisaje.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const materiales = new Map();
export function mate(color, extra = {}) {
  const clave = color + JSON.stringify(extra);
  if (!materiales.has(clave)) materiales.set(clave, new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...extra }));
  return materiales.get(clave);
}

export function pieza(padre, geometria, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometria, typeof material === 'string' ? mate(material) : material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  padre.add(m);
  return m;
}

export const bloque = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);
const bola = (r) => new THREE.SphereGeometry(r, 18, 14);
const tubo = (a, b, h, lados = 16) => new THREE.CylinderGeometry(a, b, h, lados);
const cono = (r, h, lados = 16) => new THREE.ConeGeometry(r, h, lados);

// Figura de cada personaje sobre una base del color del jugador. Mira hacia +z.
export function figura(personaje, color) {
  const g = new THREE.Group();
  pieza(g, tubo(0.4, 0.46, 0.14, 24), mate(color, { metalness: 0.5, roughness: 0.3 }), 0, 0.07);
  const ojos = (y, z, sep = 0.08) => [-sep, sep].forEach((x) => pieza(g, bola(0.028), '#111111', x, y, z));
  const patas = (c, sep = 0.13, alto = 0.24) => [[-sep, -0.14], [sep, -0.14], [-sep, 0.14], [sep, 0.14]]
    .forEach(([x, z]) => pieza(g, tubo(0.05, 0.05, alto, 8), c, x, 0.14 + alto / 2, z));

  if (personaje === 'alpaca') {
    patas('#e8dcc4');
    pieza(g, bloque(0.4, 0.32, 0.52, 0.15), '#f3ead8', 0, 0.52);
    pieza(g, tubo(0.1, 0.12, 0.42), '#f3ead8', 0, 0.82, 0.18);
    pieza(g, bloque(0.22, 0.2, 0.28, 0.08), '#f3ead8', 0, 1.06, 0.24);
    [-0.07, 0.07].forEach((x) => pieza(g, cono(0.04, 0.16, 8), '#c9ab84', x, 1.23, 0.2));
    pieza(g, bloque(0.42, 0.06, 0.24, 0.02), color, 0, 0.68);
    ojos(1.09, 0.38, 0.07);
  } else if (personaje === 'puma') {
    patas('#c8893f');
    pieza(g, bloque(0.36, 0.28, 0.62, 0.12), '#d99a4e', 0, 0.5);
    pieza(g, bola(0.19), '#d99a4e', 0, 0.68, 0.34);
    [-0.12, 0.12].forEach((x) => pieza(g, cono(0.07, 0.13, 8), '#a8702f', x, 0.87, 0.34));
    pieza(g, bola(0.08), '#f5e1c0', 0, 0.63, 0.5);
    pieza(g, tubo(0.04, 0.05, 0.45, 8), '#c8893f', 0, 0.7, -0.4).rotation.x = -0.8;
    ojos(0.73, 0.51);
  } else if (personaje === 'cuy') {
    pieza(g, bola(0.3), '#d98c4a', 0, 0.42, -0.04).scale.set(1, 0.85, 1.15);
    pieza(g, bola(0.21), '#f7efe3', 0, 0.55, 0.26);
    [-0.17, 0.17].forEach((x) => pieza(g, bola(0.08), '#a5622f', x, 0.73, 0.2));
    pieza(g, bola(0.04), '#e57373', 0, 0.52, 0.47);
    ojos(0.62, 0.44, 0.09);
  } else if (personaje === 'oso') {
    pieza(g, bola(0.29), '#2b2421', 0, 0.45).scale.set(1, 1.1, 0.9);
    pieza(g, bola(0.23), '#2b2421', 0, 0.88, 0.04);
    [-0.17, 0.17].forEach((x) => pieza(g, bola(0.085), '#2b2421', x, 1.07));
    // Anteojos claros del oso andino.
    [-0.08, 0.08].forEach((x) => pieza(g, new THREE.TorusGeometry(0.065, 0.022, 8, 16), '#f0e0b8', x, 0.92, 0.24));
    pieza(g, bola(0.09), '#e9d5a8', 0, 0.8, 0.22);
    pieza(g, bola(0.035), '#111111', 0, 0.83, 0.31);
    ojos(0.92, 0.25);
  } else if (personaje === 'condor') {
    pieza(g, tubo(0.04, 0.04, 0.25, 8), '#8d6e63', 0, 0.25);
    pieza(g, bola(0.2), '#1f1f24', 0, 0.55).scale.set(1, 1, 1.35);
    [-1, 1].forEach((s) => {
      const ala = pieza(g, bloque(0.55, 0.06, 0.3, 0.02), '#2c2c34', s * 0.39, 0.68);
      ala.rotation.z = s * 0.35;
      pieza(ala, bloque(0.22, 0.07, 0.22, 0.02), '#eeeeee', s * 0.12);
    });
    pieza(g, new THREE.TorusGeometry(0.1, 0.045, 8, 16), '#ffffff', 0, 0.67, 0.2);
    pieza(g, bola(0.12), '#d96b5f', 0, 0.82, 0.27);
    pieza(g, cono(0.05, 0.16, 8), '#f2c14e', 0, 0.8, 0.42).rotation.x = Math.PI / 2;
    ojos(0.86, 0.36, 0.07);
  } else {
    // Chasqui
    [-0.09, 0.09].forEach((x) => pieza(g, tubo(0.055, 0.055, 0.3, 8), '#b9774a', x, 0.29));
    pieza(g, cono(0.27, 0.5, 4), color, 0, 0.66).rotation.y = Math.PI / 4;
    pieza(g, bola(0.17), '#c68656', 0, 1.02);
    pieza(g, tubo(0.175, 0.175, 0.07), '#c62828', 0, 1.12);
    pieza(g, cono(0.06, 0.24, 8), '#ffca28', 0, 1.29);
    pieza(g, bloque(0.22, 0.24, 0.16, 0.05), '#8d6e63', 0, 0.72, -0.2);
    ojos(1.04, 0.16, 0.06);
  }
  g.scale.setScalar(1.05);
  return g;
}

// Tono más oscuro del color del jugador, para techos.
const oscuro = (color) => `#${new THREE.Color(color).multiplyScalar(0.45).getHexString()}`;
const vivo = (color) => mate(color, { emissive: color, emissiveIntensity: 0.3 });

export function casa(color) {
  const g = new THREE.Group();
  pieza(g, bloque(0.42, 0.36, 0.4, 0.03), vivo(color), 0, 0.18);
  pieza(g, cono(0.38, 0.3, 4), oscuro(color), 0, 0.51).rotation.y = Math.PI / 4;
  pieza(g, bloque(0.11, 0.19, 0.03, 0.005), '#ffffff', 0, 0.095, 0.205);
  [-0.125, 0.125].forEach((x) => pieza(g, bloque(0.09, 0.09, 0.03, 0.005), '#ffffff', x, 0.23, 0.205));
  pieza(g, bloque(0.07, 0.2, 0.07, 0.01), '#ffffff', 0.12, 0.54, -0.06);
  return g;
}

export function hotel(color) {
  const g = new THREE.Group();
  pieza(g, bloque(1.2, 1.05, 0.5, 0.04), vivo(color), 0, 0.53);
  pieza(g, bloque(1.32, 0.12, 0.62, 0.02), oscuro(color), 0, 1.11);
  pieza(g, bloque(0.6, 0.24, 0.34, 0.02), '#ffffff', 0, 1.29);
  pieza(g, cono(0.14, 0.28, 5), '#ffc107', 0, 1.55);
  const vidrio = mate('#fff8c4', { emissive: '#ffd54f' });
  for (let f = 0; f < 3; f++) {
    for (let c = 0; c < 4; c++) pieza(g, bloque(0.14, 0.16, 0.02, 0.005), vidrio, -0.39 + c * 0.26, 0.34 + f * 0.26, 0.26);
  }
  pieza(g, bloque(0.22, 0.22, 0.04, 0.005), '#ffffff', 0, 0.11, 0.26);
  return g;
}

// Ficha: pedestal dorado, aro de color, figura y cartel con el nombre.
export function ficha(personaje, color, nombre) {
  const g = new THREE.Group();
  const oro = mate('#f2c14e', { metalness: 0.8, roughness: 0.25 });
  pieza(g, tubo(0.62, 0.7, 0.12, 32), oro, 0, 0.06);
  pieza(g, tubo(0.54, 0.54, 0.1, 32), vivo(color), 0, 0.16);
  pieza(g, new THREE.TorusGeometry(0.62, 0.05, 10, 36), vivo(color), 0, 0.13).rotation.x = Math.PI / 2;
  const cuerpo = figura(personaje, color);
  cuerpo.position.y = 0.14;
  cuerpo.scale.setScalar(1.25);
  g.add(cuerpo);
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = color;
  x.beginPath();
  x.roundRect(4, 4, 376, 88, 44);
  x.fill();
  x.lineWidth = 8;
  x.strokeStyle = '#fff';
  x.stroke();
  x.font = '900 52px Segoe UI';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = 10;
  x.strokeStyle = '#000b';
  x.strokeText(nombre, 192, 52, 340);
  x.fillStyle = '#fff';
  x.fillText(nombre, 192, 52, 340);
  const textura = new THREE.CanvasTexture(c);
  textura.colorSpace = THREE.SRGBColorSpace;
  const cartel = new THREE.Sprite(new THREE.SpriteMaterial({ map: textura, depthTest: false, toneMapped: false }));
  cartel.scale.set(1.8, 0.45, 1);
  cartel.position.y = 2.05;
  cartel.renderOrder = 5;
  g.add(cartel);
  return g;
}

// Adornos 3D de las casillas especiales.
export function cofre() {
  const g = new THREE.Group();
  const oro = mate('#ffca28', { metalness: 0.7, roughness: 0.3 });
  pieza(g, bloque(0.7, 0.34, 0.42, 0.04), '#8d4a21', 0, 0.17);
  pieza(g, tubo(0.21, 0.21, 0.7, 16), '#a55a2a', 0, 0.34).rotation.z = Math.PI / 2;
  [-0.24, 0.24].forEach((x) => pieza(g, bloque(0.08, 0.58, 0.46, 0.02), oro, x, 0.27));
  pieza(g, bloque(0.13, 0.15, 0.05, 0.01), oro, 0, 0.32, 0.22);
  return g;
}

export function trebol() {
  const g = new THREE.Group();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    pieza(g, bola(0.2), vivo('#2ecc40'), Math.cos(a) * 0.21, 0.45 + Math.sin(a) * 0.21).scale.set(1, 1, 0.35);
  }
  pieza(g, tubo(0.03, 0.04, 0.34, 8), '#1b7a2b', 0, 0.14);
  return g;
}

export function ruedita() {
  const g = new THREE.Group();
  const disco = new THREE.Group();
  disco.position.y = 0.45;
  g.add(disco);
  const tonos = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#fb8c00'];
  tonos.forEach((t, k) => {
    pieza(disco, new THREE.CylinderGeometry(0.42, 0.42, 0.1, 8, 1, false, (k * Math.PI) / 3, Math.PI / 3), vivo(t)).rotation.x = Math.PI / 2;
  });
  pieza(disco, bola(0.1), '#ffffff', 0, 0, 0.06);
  pieza(g, bloque(0.1, 0.4, 0.1, 0.02), '#ffd54f', 0, 0.2, -0.12);
  g.userData.disco = disco;
  return g;
}

// Paisaje del centro: cerros, Machu Picchu, lago, árboles y el Inti.
export function paisaje(escena) {
  const g = new THREE.Group();
  g.scale.set(1.4, 1, 1); // el centro es más ancho que alto
  escena.add(g);
  for (const [x, z, r, h] of [[-5.2, -5.4, 2.2, 2.4], [-2.2, -6, 2, 3.4], [1.6, -5.8, 2.4, 2.1], [5.4, -5.2, 1.7, 1.7]]) {
    pieza(g, cono(r, h, 8), mate('#6d5a46', { flatShading: true }), x, h / 2 - 0.2, z);
    pieza(g, cono(r * 0.36, h * 0.36, 8), mate('#f4f8ff', { flatShading: true }), x, h * 0.83 - 0.18, z);
  }
  // Terrazas y casitas de piedra.
  for (let k = 0; k < 4; k++) {
    pieza(g, bloque(4 - k * 0.8, 0.25, 2.2 - k * 0.4), k % 2 ? '#7cb342' : '#9e8b78', 4.6, k * 0.25 - 0.08, -1.8);
  }
  for (const x of [4, 4.6, 5.2]) {
    const c = casa('#a1887f');
    c.position.set(x, 0.8, -1.9);
    c.scale.setScalar(0.9);
    g.add(c);
  }
  // Lago Titicaca con un caballito de totora.
  pieza(g, tubo(2.1, 2.1, 0.08, 40), mate('#2196f3', { roughness: 0.1, metalness: 0.3 }), -4.8, -0.14, 3.2);
  const bote = new THREE.Group();
  g.add(bote);
  pieza(bote, bloque(1.1, 0.18, 0.34, 0.09), '#d4b25a', 0, 0.05);
  [-0.6, 0.6].forEach((x) => { pieza(bote, cono(0.11, 0.4, 8), '#c9a44a', x, 0.2).rotation.z = -Math.sign(x) * 0.6; });

  for (const [x, z] of [[-7.4, -2], [-6.4, -0.6], [-7.3, 0.8], [7.4, 0.6], [6.6, 2.6], [7.3, 4.4], [-5.8, -2.4]]) {
    pieza(g, tubo(0.08, 0.13, 0.5, 8), '#5d4037', x, 0.05, z);
    pieza(g, cono(0.55, 0.9, 9), '#2e7d32', x, 0.65, z);
    pieza(g, cono(0.4, 0.75, 9), '#43a047', x, 1.1, z);
  }

  const inti = new THREE.Group();
  inti.position.set(-7.3, 2.4, -7.3);
  inti.scale.setScalar(0.6);
  g.add(inti);
  const oro = mate('#ffc107', { emissive: '#ff8f00', emissiveIntensity: 0.6 });
  pieza(inti, tubo(0.9, 0.9, 0.2, 32), oro).rotation.x = Math.PI / 2;
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    pieza(inti, cono(0.17, 0.7, 6), oro, Math.cos(a) * 1.35, Math.sin(a) * 1.35).rotation.z = a - Math.PI / 2;
  }

  return (t) => {
    inti.rotation.z = t / 3000;
    bote.position.set(-4.8 + Math.sin(t / 2500) * 0.8, 0, 3.2 + Math.cos(t / 2500) * 0.6);
    bote.rotation.y = t / 2500;
  };
}

// Edificios de los lugares únicos.
export function vaticano() {
  const g = new THREE.Group();
  pieza(g, bloque(1.5, 0.16, 0.9, 0.04), '#e8dfc8', 0, 0.08);
  pieza(g, bloque(1.2, 0.45, 0.6, 0.03), '#f5ecd6', 0, 0.38);
  for (let k = 0; k < 6; k++) pieza(g, tubo(0.05, 0.05, 0.45, 8), '#ffffff', -0.55 + k * 0.22, 0.38, 0.34);
  pieza(g, tubo(0.32, 0.32, 0.25, 24), '#f5ecd6', 0, 0.73);
  pieza(g, new THREE.SphereGeometry(0.33, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mate('#c9a227', { metalness: 0.8, roughness: 0.25 }), 0, 0.85);
  pieza(g, bloque(0.04, 0.24, 0.04, 0.005), '#c9a227', 0, 1.3);
  pieza(g, bloque(0.16, 0.04, 0.04, 0.005), '#c9a227', 0, 1.34);
  return g;
}

export function club() {
  const g = new THREE.Group();
  const neon = mate('#ff2fb3', { emissive: '#ff2fb3', emissiveIntensity: 1 });
  pieza(g, bloque(1.3, 0.75, 0.6, 0.05), '#2a1240', 0, 0.38);
  pieza(g, bloque(1.4, 0.1, 0.7, 0.03), neon, 0, 0.8);
  pieza(g, bloque(0.26, 0.4, 0.04, 0.01), neon, 0, 0.2, 0.31);
  [-0.42, 0.42].forEach((x) => pieza(g, bloque(0.22, 0.2, 0.03, 0.01), mate('#00e5ff', { emissive: '#00e5ff' }), x, 0.45, 0.31));
  pieza(g, cono(0.3, 0.3, 20), neon, 0, 1.22).rotation.x = Math.PI;
  pieza(g, tubo(0.03, 0.03, 0.24, 8), neon, 0, 0.98);
  return g;
}

export function machupicchu() {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    pieza(g, bloque(1.5 - k * 0.35, 0.18, 0.95 - k * 0.2, 0.03), k % 2 ? '#8bc34a' : '#a89682', 0, 0.09 + k * 0.18);
  }
  [-0.25, 0.05, 0.32].forEach((x) => pieza(g, bloque(0.2, 0.18, 0.2, 0.02), '#8d7b68', x, 0.62, 0.05));
  pieza(g, cono(0.34, 1.05, 7), mate('#4e7d3a', { flatShading: true }), -0.45, 0.85, -0.3);
  pieza(g, cono(0.2, 0.65, 7), mate('#5d8f47', { flatShading: true }), 0.45, 0.65, -0.3);
  return g;
}

// Reja que encierra la ficha mientras está presa.
export function jaula() {
  const g = new THREE.Group();
  const hierro = mate('#b0bec5', { metalness: 0.9, roughness: 0.25 });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    pieza(g, tubo(0.04, 0.04, 1.75, 8), hierro, Math.cos(a) * 0.72, 0.9, Math.sin(a) * 0.72);
  }
  for (const y of [0.1, 1.77]) pieza(g, new THREE.TorusGeometry(0.72, 0.07, 10, 32), hierro, 0, y).rotation.x = Math.PI / 2;
  pieza(g, cono(0.78, 0.35, 16), mate('#37474f'), 0, 1.98);
  return g;
}
