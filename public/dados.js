// Dados de 4, 6, 8, 12 y 20 caras, y su lanzamiento animado.
import * as THREE from 'three';

const PUNTOS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FORMAS = {
  4: () => new THREE.TetrahedronGeometry(1.25),
  6: () => new THREE.BoxGeometry(1.5, 1.5, 1.5),
  8: () => new THREE.OctahedronGeometry(1.15),
  12: () => new THREE.DodecahedronGeometry(1.15),
  20: () => new THREE.IcosahedronGeometry(1.2),
};
const ROTULO = { 4: 0.85, 6: 1.45, 8: 0.95, 12: 0.85, 20: 0.66 };
const DURA = 1500; // milisegundos en el aire y rebotando

/** Caras planas de la figura: centro, normal y hacia dónde queda "arriba" el número. */
function carasDe(geometria) {
  const g = geometria.index ? geometria.toNonIndexed() : geometria;
  const p = g.getAttribute('position');
  const caras = [];
  for (let k = 0; k < p.count; k += 3) {
    const v = [0, 1, 2].map((n) => new THREE.Vector3().fromBufferAttribute(p, k + n));
    const cruz = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    const area = cruz.length();
    const normal = cruz.normalize();
    let cara = caras.find((c) => c.normal.dot(normal) > 0.99);
    if (!cara) caras.push(cara = { normal, suma: new THREE.Vector3(), area: 0, punta: v[0] });
    cara.suma.addScaledVector(v[0].clone().add(v[1]).add(v[2]).divideScalar(3), area);
    cara.area += area;
  }
  const cuadrada = caras.length === 6;
  return caras.map(({ normal, suma, area, punta }) => {
    const centro = suma.divideScalar(area);
    // En el cubo el número va recto; en las demás, apuntando a un vértice.
    const hacia = cuadrada
      ? new THREE.Vector3(0, Math.abs(normal.y) > 0.9 ? 0 : 1, Math.abs(normal.y) > 0.9 ? -1 : 0)
      : punta.clone().sub(centro);
    const arriba = hacia.addScaledVector(normal, -hacia.dot(normal)).normalize();
    const giro = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(arriba, normal), arriba, normal);
    return { centro, normal, giro: new THREE.Quaternion().setFromRotationMatrix(giro) };
  });
}

function rotulo(n, caras) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#9b2f24';
  if (caras === 6) {
    for (const p of PUNTOS[n]) {
      g.beginPath();
      g.arc(32 + (p % 3) * 32, 32 + Math.floor(p / 3) * 32, 13, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.font = '900 72px Segoe UI';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 64, 66);
    // El 6 y el 9 se distinguen con una raya.
    if (n === 6 || n === 9) g.fillRect(40, 104, 48, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

function crearDado(tipo) {
  const geometria = FORMAS[tipo]();
  const grupo = new THREE.Group();
  const cuerpo = new THREE.Mesh(geometria, new THREE.MeshStandardMaterial({ color: '#f7f1e1', roughness: 0.35, flatShading: true }));
  cuerpo.castShadow = true;
  const bordes = new THREE.LineSegments(new THREE.EdgesGeometry(geometria), new THREE.LineBasicMaterial({ color: '#9a8150' }));
  grupo.add(cuerpo, bordes);
  const caras = carasDe(geometria);
  caras.forEach((cara, k) => {
    const plano = new THREE.Mesh(new THREE.PlaneGeometry(ROTULO[tipo], ROTULO[tipo]), rotulo(k + 1, tipo));
    plano.position.copy(cara.centro).addScaledVector(cara.normal, 0.012);
    plano.quaternion.copy(cara.giro);
    grupo.add(plano);
  });
  // Cuánto sube el dado para apoyar sobre el tablero con un número arriba.
  const alReves = Math.max(...Array.from({ length: geometria.getAttribute('position').count }, (_, i) => -new THREE.Vector3()
    .fromBufferAttribute(geometria.getAttribute('position'), i).dot(caras[0].normal)));
  return { grupo, caras, apoyo: alReves - 0.2 };
}

/** Número 1 → cara plana arriba y legible desde la cámara. */
const DERECHO = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)));

export function crearDados(escena) {
  let dados = [];
  let tipo = null;
  let inicio = null;
  const arriba = new THREE.Vector3(0, 1, 0);
  const giro = new THREE.Quaternion();
  const vuelta = new THREE.Quaternion();

  return {
    objetos: () => dados.map((d) => d.grupo),
    rodando: () => inicio !== null,
    /** `spec` como "2d6"; crea los dados que hagan falta. */
    preparar(spec) {
      const [cantidad, caras] = (spec ?? '2d6').split('d').map(Number);
      if (spec === tipo) return;
      tipo = spec;
      dados.forEach((d) => escena.remove(d.grupo));
      dados = Array.from({ length: cantidad }, (_, k) => {
        const dado = crearDado(caras);
        dado.x = (k - (cantidad - 1) / 2) * 2.5;
        dado.valor = 1;
        dado.eje = new THREE.Vector3(1, 0.4, 0.6).normalize();
        escena.add(dado.grupo);
        return dado;
      });
    },
    mostrar(valores) {
      dados.forEach((d, k) => { d.valor = valores[k] ?? d.valor; });
    },
    lanzar() {
      inicio = performance.now();
      for (const d of dados) d.eje = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    },
    cuadro(t, rumbo, meToca) {
      let todos = true;
      dados.forEach((d, k) => {
        const p = inicio === null ? 1 : Math.max(0, Math.min(1, (performance.now() - inicio - k * 110) / DURA));
        if (p < 1) todos = false;
        const falta = 1 - p;
        // Entran lanzados desde un lado, rebotan cada vez menos y ruedan hasta su sitio.
        const rebote = 6 * falta * falta * Math.abs(Math.cos(p * Math.PI * 3.5));
        const salto = meToca ? Math.abs(Math.sin(t / 260 + k)) * 0.45 : 0;
        d.grupo.position.set(d.x - 9 * falta * falta, d.apoyo + rebote + salto, 2.5 + 3 * falta * falta * (k % 2 ? -1 : 1));
        const cara = d.caras[d.valor - 1] ?? d.caras[0];
        giro.setFromAxisAngle(arriba, rumbo).multiply(DERECHO).multiply(vuelta.copy(cara.giro).invert());
        d.grupo.quaternion.copy(giro).multiply(vuelta.setFromAxisAngle(d.eje, falta * falta * falta * Math.PI * 7));
      });
      if (todos) inicio = null;
    },
  };
}
