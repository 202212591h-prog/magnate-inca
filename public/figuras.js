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
// Retrato del jugador (su foto o su personaje) sobre un disco claro.
function retrato(personaje, foto) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f2ebdc';
  g.fillRect(0, 0, 256, 256);
  const textura = new THREE.CanvasTexture(c);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 16;
  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 0, 0, 256, 256);
    textura.needsUpdate = true;
  };
  img.src = foto ?? `/imagenes/personaje_${personaje}.svg`;
  return textura;
}

export function ficha(personaje, color, nombre, foto) {
  const g = new THREE.Group();
  pieza(g, tubo(0.72, 0.76, 0.3, 40), vivo(color), 0, 0.15);
  // Borde blanco: la ficha se distingue aunque la casilla sea de su mismo color.
  pieza(g, new THREE.TorusGeometry(0.72, 0.06, 10, 48), mate('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.5 }), 0, 0.31).rotation.x = Math.PI / 2;
  const cara = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40),
    new THREE.MeshBasicMaterial({ map: retrato(personaje, foto), toneMapped: false }));
  cara.rotation.x = -Math.PI / 2;
  cara.position.y = 0.315;
  g.add(cara);
  g.userData.cara = cara;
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
  cartel.position.set(0, 0.9, -0.75);
  cartel.renderOrder = 5;
  g.add(cartel);
  g.userData.nombre = cartel;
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
