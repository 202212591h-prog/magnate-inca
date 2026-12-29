// Todo lo 3D: tablero, fichas, casas y dados.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const LADO = 8; // casillas entre esquina y esquina
const CELDA = 2;

// Posición de la casilla i en el tablero (recorrido en sentido horario).
export function posicion(i) {
  const m = (LADO / 2) * CELDA;
  const k = i % LADO;
  const lado = Math.floor(i / LADO);
  const d = k * CELDA;
  if (lado === 0) return new THREE.Vector3(m - d, 0, m);
  if (lado === 1) return new THREE.Vector3(-m, 0, m - d);
  if (lado === 2) return new THREE.Vector3(-m + d, 0, -m);
  return new THREE.Vector3(m, 0, -m + d);
}

function lienzo(ancho, alto, pintar) {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  pintar(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const ICONOS = { salida: '🚩', suerte: '🃏', transporte: '🚌', impuesto: '💰', visita: '🔒', feria: '🎡', arresto: '👮' };

function texturaCasilla(c, grupos) {
  return lienzo(256, 256, (g) => {
    g.fillStyle = '#f6efdc';
    g.fillRect(0, 0, 256, 256);
    g.textAlign = 'center';
    g.fillStyle = '#2b2b2b';
    if (c.tipo === 'calle') {
      g.fillStyle = grupos[c.grupo];
      g.fillRect(0, 0, 256, 70);
      g.fillStyle = '#2b2b2b';
    } else {
      g.font = '80px "Segoe UI Emoji"';
      g.fillText(ICONOS[c.tipo], 128, 115);
    }
    g.font = 'bold 36px Segoe UI';
    g.fillText(c.nombre, 128, c.tipo === 'calle' ? 140 : 175, 240);
    if (c.precio || c.monto) {
      g.font = '32px Segoe UI';
      g.fillText(`S/${c.precio ?? c.monto}`, 128, 225);
    }
    g.strokeStyle = '#5d4a2f';
    g.lineWidth = 6;
    g.strokeRect(0, 0, 256, 256);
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
      g.arc(32 + (p % 3) * 32, 32 + Math.floor(p / 3) * 32, 12, 0, Math.PI * 2);
      g.fill();
    }
  });
}

// Caras del cubo en orden +x,-x,+y,-y,+z,-z y el giro que deja cada número arriba.
const CARAS = [3, 4, 1, 6, 2, 5];
const ARRIBA = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] };

export function crearTablero(contenedor, casillas, grupos) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  contenedor.append(renderer.domElement);

  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#141833');
  const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camara.position.set(0, 19, 18);
  const control = new OrbitControls(camara, renderer.domElement);
  control.target.set(0, 0, 1.6);
  control.enablePan = false;
  control.minDistance = 12;
  control.maxDistance = 45;
  control.maxPolarAngle = 1.35;

  escena.add(new THREE.HemisphereLight('#ffffff', '#40406a', 1.6));
  const sol = new THREE.DirectionalLight('#fff2d0', 1.6);
  sol.position.set(8, 20, 10);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  escena.add(sol);

  const caja = (w, h, d, material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const mate = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });

  const base = caja(19, 0.6, 19, mate('#3e2c1c'));
  base.position.y = -0.55;
  escena.add(base);

  const centro = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({
      map: lienzo(1024, 1024, (g) => {
        const fondo = g.createRadialGradient(512, 512, 50, 512, 512, 700);
        fondo.addColorStop(0, '#2e7d6b');
        fondo.addColorStop(1, '#12352f');
        g.fillStyle = fondo;
        g.fillRect(0, 0, 1024, 1024);
        g.textAlign = 'center';
        g.fillStyle = '#ffd54f';
        g.font = 'bold 120px Segoe UI';
        g.fillText('MAGNATE', 512, 300);
        g.fillText('INCA', 512, 420);
      }),
    }),
  );
  centro.rotation.x = -Math.PI / 2;
  centro.position.y = -0.2;
  centro.receiveShadow = true;
  escena.add(centro);

  const borde = mate('#c9b891');
  casillas.forEach((c, i) => {
    const cara = new THREE.MeshStandardMaterial({ map: texturaCasilla(c, grupos), roughness: 0.8 });
    const m = caja(1.95, 0.3, 1.95, [borde, borde, cara, borde, borde, borde]);
    m.position.copy(posicion(i)).y = -0.15;
    escena.add(m);
  });

  const materialesDado = CARAS.map((n) => new THREE.MeshStandardMaterial({ map: caraDado(n), roughness: 0.4 }));
  const dados = [-1, 1].map((x) => {
    const d = caja(1.2, 1.2, 1.2, materialesDado);
    d.position.set(x, 0.45, 2.5);
    escena.add(d);
    return d;
  });

  const fichas = new Map(); // id -> { grupo, pos, ruta }
  const construcciones = new THREE.Group();
  escena.add(construcciones);
  let giro = null;
  let tiradaVista = null;

  function crearFicha(j, icono) {
    const grupo = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 0.7, 20), mate(j.color));
    cuerpo.position.y = 0.35;
    cuerpo.castShadow = true;
    const cara = new THREE.Sprite(new THREE.SpriteMaterial({
      map: lienzo(128, 128, (g) => {
        g.fillStyle = j.color;
        g.beginPath();
        g.arc(64, 64, 62, 0, Math.PI * 2);
        g.fill();
        g.font = '74px "Segoe UI Emoji"';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(icono, 64, 70);
      }),
    }));
    cara.position.y = 1.15;
    cara.scale.set(0.85, 0.85, 1);
    grupo.add(cuerpo, cara);
    escena.add(grupo);
    return grupo;
  }

  const sitio = (i, orden) => posicion(i).add(new THREE.Vector3((orden % 3 - 1) * 0.55, 0, (Math.floor(orden / 3) - 0.5) * 0.7));

  function actualizar(estado, personajes) {
    for (const [id, f] of fichas) {
      if (!estado.jugadores.some((j) => j.id === id && !j.quebrado)) {
        escena.remove(f.grupo);
        fichas.delete(id);
      }
    }
    const tiro = estado.tirada !== tiradaVista;
    if (tiro && tiradaVista !== null) giro = { inicio: performance.now() };
    tiradaVista = estado.tirada;

    estado.jugadores.forEach((j, orden) => {
      if (j.quebrado) return;
      let f = fichas.get(j.id);
      const icono = personajes.find((p) => p.id === j.personaje).icono;
      if (f && f.clave !== icono + j.color) {
        escena.remove(f.grupo);
        f = null;
      }
      if (!f) {
        f = { grupo: crearFicha(j, icono), pos: j.pos, ruta: [], clave: icono + j.color, orden };
        f.grupo.position.copy(sitio(j.pos, orden));
        fichas.set(j.id, f);
      }
      if (f.pos !== j.pos || f.orden !== orden) {
        const n = casillas.length;
        const avance = (j.pos - f.pos + n) % n;
        // Avances normales saltan casilla a casilla; cárcel y viajes van directo.
        if (avance <= 12 && !j.carcel) for (let k = 1; k <= avance; k++) f.ruta.push(sitio((f.pos + k) % n, orden));
        else f.ruta.push(sitio(j.pos, orden));
        f.pos = j.pos;
        f.orden = orden;
      }
    });

    construcciones.clear();
    for (const [i, p] of Object.entries(estado.props)) {
      const dueno = estado.jugadores.find((j) => j.id === p.dueno);
      const centroCasilla = posicion(Number(i));
      const marca = caja(1.8, 0.1, 0.25, mate(dueno.color));
      marca.position.copy(centroCasilla).add(new THREE.Vector3(0, 0.05, 0.85));
      construcciones.add(marca);
      const hotel = p.nivel === 4;
      for (let k = 0; k < (hotel ? 1 : p.nivel); k++) {
        const casa = caja(hotel ? 1.1 : 0.4, hotel ? 0.7 : 0.4, 0.45, mate(hotel ? '#c62828' : '#2e7d32'));
        casa.position.copy(centroCasilla).add(new THREE.Vector3(hotel ? 0 : (k - 1) * 0.55, hotel ? 0.35 : 0.2, -0.65));
        construcciones.add(casa);
      }
    }
    return { dados: estado.dados };
  }

  let valores = [1, 1];
  function ajustar() {
    const { clientWidth: w, clientHeight: h } = contenedor;
    renderer.setSize(w, h);
    camara.aspect = w / h;
    camara.fov = w < h ? 70 : 45;
    camara.updateProjectionMatrix();
  }
  addEventListener('resize', ajustar);
  ajustar();

  renderer.setAnimationLoop((t) => {
    const progreso = giro ? Math.min(1, (performance.now() - giro.inicio) / 900) : 1;
    dados.forEach((d, k) => {
      const meta = ARRIBA[valores[k]];
      const resto = (1 - progreso) ** 2 * 12;
      d.rotation.set(meta[0] + resto, meta[1], meta[2] + resto * (k ? -1 : 1));
      d.position.y = 0.45 + Math.sin(progreso * Math.PI) * 3;
    });
    if (progreso === 1) giro = null;

    for (const f of fichas.values()) {
      const meta = f.ruta[0];
      if (!meta || giro) continue;
      const p = f.grupo.position;
      const dx = meta.x - p.x;
      const dz = meta.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.18) {
        p.copy(meta);
        f.ruta.shift();
      } else {
        p.x += (dx / dist) * 0.18;
        p.z += (dz / dist) * 0.18;
        p.y = Math.abs(Math.sin(t / 90)) * 0.5;
      }
    }
    control.update();
    renderer.render(escena, camara);
  });

  return {
    actualizar(estado, personajes) {
      valores = estado.dados;
      actualizar(estado, personajes);
    },
  };
}
