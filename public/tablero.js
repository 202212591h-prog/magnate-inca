// Tablero 3D: casillas, fichas, construcciones, dados y cámara.
import * as THREE from 'three';
import { crearPlano } from '/plano.js';
import { crearDados } from '/dados.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mate, pieza, bloque, ficha, casa, hotel, cofre, trebol, ruedita, vaticano, club, machupicchu, jaula, paisaje } from '/figuras.js';

const ANCHO = 2.3; // ancho de cada casilla, igual en los cuatro lados
const FONDO = 3.5; // profundidad hacia el centro (también el tamaño de las esquinas)
const MITAD = (9 * ANCHO) / 2; // medio ancho del espacio central
const BORDE = MITAD + FONDO;

// Datos de la casilla i (recorrido en sentido horario). El tablero es apaisado como la pantalla.
function lugar(i) {
  const k = i % 10;
  const lado = Math.floor(i / 10);
  const horizontal = lado % 2 === 0; // lados de abajo y arriba
  const a = k === 0 ? null : MITAD - (k - 0.5) * ANCHO;
  const m = MITAD + FONDO / 2;
  const esquinas = [[m, m], [-m, m], [-m, -m], [m, -m]];
  const [x, z] = k === 0 ? esquinas[lado] : [[a, m], [-m, a], [-a, -m], [m, -a]][lado];
  const dentro = [[0, -1], [1, 0], [0, 1], [-1, 0]][lado]; // hacia el centro
  return {
    x, z, dentro, lado, esquina: k === 0,
    w: k === 0 || !horizontal ? FONDO : ANCHO,
    d: k === 0 || horizontal ? FONDO : ANCHO,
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

// Todas las casillas comparten un formato: franja con la categoría, nombre, dibujo y precio.
const PAPEL = '#f2ebdc';
const TINTA = '#2b2621';
const FRANJA = '#57514a'; // casillas que no son de un grupo
const ROTULO = {
  salida: ['INICIO', '', 'Cobra S/200'],
  suerte: ['SORPRESA', ''],
  impuesto: ['IMPUESTO', ''],
  visita: ['DE VISITA', ''],
  feria: ['FERIA', '', 'Gana el pozo'],
  arresto: ['ARRESTO', ''],
  ruleta: ['RULETA', ''],
  peru: ['SORPRESA', ''],
  transporte: ['TRANSPORTE', ''],
  farandula: ['SORPRESA', ''],
  cofre: ['SORPRESA', ''],
  trebol: ['SORPRESA', ''],
  unica: ['ÚNICO', ''],
};

// Escribe el texto en una o dos líneas; si no entra, achica la letra.
function ajustar(g, texto, x, y, maximo, tam) {
  const palabras = texto.split(' ');
  g.font = `700 ${tam}px Segoe UI`;
  let lineas = [texto];
  if (palabras.length > 1 && g.measureText(texto).width > maximo) {
    // Se corta donde las dos líneas quedan más parejas.
    const cortes = palabras.slice(1).map((_, k) => [palabras.slice(0, k + 1).join(' '), palabras.slice(k + 1).join(' ')]);
    const largo = (par) => Math.max(...par.map((l) => g.measureText(l).width));
    lineas = cortes.reduce((mejor, par) => (largo(par) < largo(mejor) ? par : mejor));
  }
  const ancho = Math.max(...lineas.map((l) => g.measureText(l).width));
  if (ancho > maximo) {
    tam = Math.floor((tam * maximo) / ancho);
    g.font = `700 ${tam}px Segoe UI`;
  }
  lineas.forEach((l, k) => g.fillText(l, x, y + (k - (lineas.length - 1) / 2) * tam * 1.05, maximo));
}

function texturaCasilla(c, ancho, alto, color, categoria) {
  const E = 150; // píxeles por unidad
  const W = Math.round(ancho * E);
  const H = Math.round(alto * E);
  let contexto;
  let marco; // dónde va la ilustración
  const textura = lienzo(W, H, (g) => {
    contexto = g;
    const [rotulo, icono, nota] = c.tipo === 'calle' ? [categoria.toUpperCase()] : ROTULO[c.tipo];
    g.fillStyle = PAPEL;
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const franja = 74;
    g.fillStyle = color ?? FRANJA;
    g.fillRect(0, 0, W, franja);
    g.fillStyle = '#fff';
    ajustar(g, rotulo, W / 2, franja / 2 + 2, W - 16, 38);
    const arriba = franja;
    const resto = H - franja;
    g.fillStyle = TINTA;
    ajustar(g, c.nombre, W / 2, arriba + resto * 0.14, W - 24, 52);
    const lado = Math.min(resto * 0.53, W - 36);
    marco = [W / 2, arriba + resto * 0.53, lado]; // centro y tamaño del cuadro
    if (!c.imagen) {
      g.font = '108px "Segoe UI Emoji"';
      g.fillText(rotulo, W / 2, arriba + resto * 0.525, W - 20);
    }
    const precio = c.precio ?? c.monto;
    const pie = precio ? `S/${precio}` : nota;
    if (pie) ajustar(g, pie, W / 2, arriba + resto * 0.9, W - 28, precio ? 58 : 40);
    g.strokeStyle = TINTA;
    g.lineWidth = 5;
    g.strokeRect(0, 0, W, H);
  });
  if (c.imagen) {
    const foto = new Image();
    foto.onload = () => {
      const [x, y, lado] = marco;
      // Recorta al centro para que la imagen no se deforme.
      const corte = Math.min(foto.width, foto.height);
      contexto.save();
      contexto.translate(x, y);
      contexto.beginPath();
      contexto.roundRect(-lado / 2, -lado / 2, lado, lado, 18);
      contexto.clip();
      contexto.drawImage(foto, (foto.width - corte) / 2, (foto.height - corte) / 2, corte, corte, -lado / 2, -lado / 2, lado, lado);
      contexto.restore();
      textura.needsUpdate = true;
    };
    foto.src = `/imagenes/${c.imagen}`;
  }
  return textura;
}

export function crearTablero(contenedor, casillas, grupos, nombresGrupos) {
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
    cielo.addColorStop(0, '#222b3a');
    cielo.addColorStop(1, '#55697a');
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
  pieza(escena, bloque(BORDE * 2 + 1, 0.8, BORDE * 2 + 1, 0.25), mate('#16110d'), 0, -0.9);
  const oro = mate('#9a8150', { metalness: 0.6, roughness: 0.45 });
  const filoX = BORDE + 0.3;
  const filoZ = BORDE + 0.3;
  for (const s of [-1, 1]) {
    pieza(escena, bloque(filoX * 2, 0.4, 0.4, 0.14), oro, 0, -0.36, s * filoZ);
    pieza(escena, bloque(0.4, 0.4, filoZ * 2, 0.14), oro, s * filoX, -0.36, 0);
    for (const r of [-1, 1]) {
      pieza(escena, new THREE.CylinderGeometry(0.3, 0.4, 1.2, 16), oro, s * filoX, 0.15, r * filoZ);
      pieza(escena, new THREE.SphereGeometry(0.34, 16, 12), mate('#cdb98a'), s * filoX, 1, r * filoZ);
    }
  }

  const centro = new THREE.Mesh(
    new THREE.PlaneGeometry(MITAD * 2, MITAD * 2),
    new THREE.MeshStandardMaterial({
      map: lienzo(1536, 1536, (g) => {
        const fondo = g.createRadialGradient(768, 768, 80, 768, 768, 1100);
        fondo.addColorStop(0, '#5d7268');
        fondo.addColorStop(1, '#33453f');
        g.fillStyle = fondo;
        g.fillRect(0, 0, 1536, 1536);
        // Guarda de rombos al estilo de un tejido andino.
        const tonos = ['#b89b62', '#8f5446', '#cfc6b0'];
        const rombo = (x, y, color) => {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(x, y - 14);
          g.lineTo(x + 14, y);
          g.lineTo(x, y + 14);
          g.lineTo(x - 14, y);
          g.fill();
        };
        for (let k = 0; k < 34; k++) for (const y of [24, 1512]) rombo(26 + k * 45, y, tonos[k % 3]);
        for (let k = 1; k < 33; k++) for (const x of [26, 1511]) rombo(x, 24 + k * 45, tonos[k % 3]);
        g.textAlign = 'center';
        g.font = '900 150px Segoe UI';
        g.fillStyle = '#e3cf9c';
        g.fillText('MAGNATE INCA', 768, 1390, 1300);
      }),
    }),
  );
  centro.rotation.x = -Math.PI / 2;
  centro.position.y = -0.22;
  centro.receiveShadow = true;
  escena.add(centro);

  const clicables = [];
  const caras = []; // dibujo de cada casilla, compartido con la vista 2D
  casillas.forEach((casilla, i) => {
    const l = lugar(i);
    pieza(escena, bloque(l.w - 0.04, 0.5, l.d - 0.04, 0.05), mate('#b7a888'), l.x, -0.27, l.z);
    // Como en el Monopoly: cada lado se lee desde fuera, así que al girar el tablero
    // el lado que queda adelante siempre se ve derecho.
    const lateral = !l.esquina && l.lado % 2 === 1;
    const [ancho, alto] = lateral ? [l.d, l.w] : [l.w, l.d];
    const calle = casilla.tipo === 'calle';
    const textura = texturaCasilla(casilla, ancho, alto, calle ? grupos[casilla.grupo] : null,
      calle ? nombresGrupos[casilla.grupo] : '');
    caras[i] = textura.image;
    // Sin sombreado de luz para que colores y letras se vean nítidos.
    const cara = new THREE.Mesh(
      new THREE.PlaneGeometry(ancho - 0.08, alto - 0.08),
      new THREE.MeshBasicMaterial({ map: textura, toneMapped: false }),
    );
    cara.rotation.x = -Math.PI / 2;
    cara.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][l.lado];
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
    const donde = FONDO / 2 - 0.1; // en el borde del centro, para no tapar la casilla
    obra.position.set(l.x + l.dentro[0] * donde, 0, l.z + l.dentro[1] * donde);
    obra.rotation.y = Math.atan2(-l.dentro[0], -l.dentro[1]);
    escena.add(obra);
  });

  const rotulos = new Map();
  function rotuloDueno(j, hipotecada) {
    const texto = hipotecada ? 'Hipotecada' : j.nombre;
    const clave = texto + j.color;
    if (!rotulos.has(clave)) {
      const textura = lienzo(384, 92, (g) => {
        g.fillStyle = j.color;
        g.fillRect(0, 0, 384, 92);
        g.fillStyle = '#fff';
        g.font = '800 52px Segoe UI';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(texto, 192, 50, 360);
      });
      rotulos.set(clave, new THREE.MeshBasicMaterial({ map: textura, toneMapped: false }));
    }
    return rotulos.get(clave);
  }

  // Figuras 3D sobre cofres, tréboles y ruletas.
  const adornos = [];
  casillas.forEach((casilla, i) => {
    const crear = { cofre, trebol, ruleta: ruedita }[casilla.tipo];
    if (!crear) return;
    const l = lugar(i);
    const adorno = crear();
    adorno.position.set(l.x + l.dentro[0] * (FONDO / 2), 0, l.z + l.dentro[1] * (FONDO / 2));
    adorno.userData.tipo = casilla.tipo;
    escena.add(adorno);
    adornos.push(adorno);
  });

  const animarPaisaje = paisaje(escena);
  const marcador = pieza(escena, new THREE.OctahedronGeometry(0.34), mate('#ffe57f', { emissive: '#ffab00', metalness: 0.4 }));
  let turnoId = null;
  let yoId = null;
  let tipoDado = '2d6';

  const dados = crearDados(escena);
  dados.preparar('2d6');

  // Aro que invita a tocar los dados cuando te toca.
  const invita = pieza(escena, new THREE.TorusGeometry(2.6, 0.12, 12, 48), mate('#ffd54f', { emissive: '#ffab00' }), 0, -0.1, 2.5);
  invita.rotation.x = Math.PI / 2;
  invita.visible = false;
  let meToca = false;
  let alTocarDados = () => {};
  const fichas = new Map();
  const construcciones = new THREE.Group();
  escena.add(construcciones);
  let tiradaVista = null;
  let valores = [1, 1];

  // Puestos fijos según cuántas fichas comparten la casilla: [a lo ancho, hacia el centro].
  const PUESTOS = {
    1: [[0, 0]],
    2: [[-0.55, 0], [0.55, 0]],
    3: [[-0.55, 0.55], [0.55, 0.55], [0, -0.55]],
    4: [[-0.55, 0.55], [0.55, 0.55], [-0.55, -0.55], [0.55, -0.55]],
    5: [[-0.55, 0.85], [0.55, 0.85], [-0.55, 0], [0.55, 0], [0, -0.85]],
    6: [[-0.55, 0.85], [0.55, 0.85], [-0.55, 0], [0.55, 0], [-0.55, -0.85], [0.55, -0.85]],
  };
  const ESCALA = [0, 1, 0.7, 0.66, 0.66, 0.55, 0.55]; // tamaño de la ficha 3D
  const PLANA = [0, 6, 3.8, 3.7, 3.7, 3, 3]; // ancho en la vista 2D, en % del tablero
  const sitio = (i, [ancho, hondo]) => {
    const l = lugar(i);
    const adentro = hondo + (l.esquina ? 0 : 0.2);
    return new THREE.Vector3(
      l.x + l.dentro[0] * adentro + Math.abs(l.dentro[1]) * ancho,
      0,
      l.z + l.dentro[1] * adentro + Math.abs(l.dentro[0]) * ancho,
    );
  };
  const enMedio = (i) => sitio(i, [0, 0]);

  // Marco que señala la casilla de quien tiene el turno.
  const foco = new THREE.Group();
  escena.add(foco);
  function enfocar(j) {
    foco.clear();
    if (!j) return;
    const l = lugar(j.pos);
    const luz = mate(j.color, { emissive: j.color, emissiveIntensity: 0.9 });
    for (const s of [-1, 1]) {
      pieza(foco, bloque(l.w + 0.12, 0.3, 0.16, 0.05), luz, l.x, 0.12, l.z + s * (l.d / 2));
      pieza(foco, bloque(0.16, 0.3, l.d + 0.12, 0.05), luz, l.x + s * (l.w / 2), 0.12, l.z);
    }
  }

  function actualizar(estado, miId) {
    plano.actualizar(estado);
    yoId = miId;
    meToca = estado.fase === 'tirar' && estado.jugadores[estado.turno]?.id === miId;
    valores = estado.dados;
    tipoDado = estado.config?.dados ?? '2d6';
    dados.preparar(tipoDado);
    dados.mostrar(valores);
    turnoId = estado.fase === 'sala' || estado.fase === 'terminado' ? null : estado.jugadores[estado.turno]?.id;
    for (const [id, f] of fichas) {
      if (!estado.jugadores.some((j) => j.id === id && !j.quebrado)) {
        escena.remove(f.grupo);
        fichas.delete(id);
      }
    }
    if (estado.tirada !== tiradaVista && tiradaVista !== null) dados.lanzar();
    tiradaVista = estado.tirada;

    const activos = estado.jugadores.filter((j) => !j.quebrado);
    for (const j of activos) {
      // Quienes comparten casilla se reparten los puestos en orden de juego.
      const juntos = activos.filter((o) => o.pos === j.pos);
      const hogar = sitio(j.pos, PUESTOS[juntos.length][juntos.indexOf(j)]);
      let f = fichas.get(j.id);
      const clave = j.personaje + j.color + j.nombre + (j.foto ?? '');
      if (f && f.clave !== clave) {
        escena.remove(f.grupo);
        f = null;
      }
      if (!f) {
        const grupo = ficha(j.personaje, j.color, j.nombre, j.foto);
        grupo.userData.jaula = jaula();
        grupo.add(grupo.userData.jaula);
        grupo.position.copy(hogar);
        grupo.scale.setScalar(ESCALA[juntos.length]);
        escena.add(grupo);
        f = { grupo, pos: j.pos, vuelos: j.vuelos, ruta: [], clave, color: j.color, escala: ESCALA[juntos.length] };
        fichas.set(j.id, f);
      }
      f.grupo.userData.jaula.visible = j.carcel > 0;
      f.grupo.userData.nombre.visible = j.id === turnoId || j.id === miId;
      Object.assign(f, { hogar, talla: ESCALA[juntos.length], tamano: PLANA[juntos.length] });
      if (f.pos !== j.pos || f.vuelos !== j.vuelos) {
        const n = casillas.length;
        const pasos = (j.pos - f.pos + n) % n;
        // Avances normales saltan casilla a casilla; cárcel y viajes van volando.
        if (f.vuelos !== j.vuelos) f.ruta.push({ i: j.pos, vuelo: true });
        else if (pasos <= 12 && !j.carcel) for (let k = 1; k <= pasos; k++) f.ruta.push({ i: (f.pos + k) % n });
        else f.ruta.push({ i: j.pos });
        Object.assign(f, { pos: j.pos, vuelos: j.vuelos });
      }
    }
    enfocar(activos.find((j) => j.id === turnoId));

    construcciones.clear();
    for (const [i, p] of Object.entries(estado.props)) {
      const dueno = estado.jugadores.find((j) => j.id === p.dueno);
      const color = dueno.color;
      const l = lugar(Number(i));
      const [dx, dz] = l.dentro;
      const rumbo = Math.atan2(-dx, -dz); // las fachadas miran hacia fuera
      // Franja del dueño en el borde exterior.
      const franja = pieza(construcciones, bloque(1.6, 0.22, 0.3, 0.06), mate(color, { emissive: color, emissiveIntensity: 0.45 }),
        l.x - dx * (FONDO / 2 + 0.02), 0.06, l.z - dz * (FONDO / 2 + 0.02));
      franja.rotation.y = rumbo;
      // La casilla entera se tiñe del color del dueño.
      const tinte = new THREE.Mesh(new THREE.PlaneGeometry(l.w - 0.14, l.d - 0.14), new THREE.MeshBasicMaterial({ color: p.hipotecada ? '#2b2621' : color, transparent: true, opacity: p.hipotecada ? 0.65 : 0.45, depthWrite: false }));
      tinte.rotation.x = -Math.PI / 2;
      tinte.position.set(l.x, 0.005, l.z);
      construcciones.add(tinte);
      const luz = mate(color, { emissive: color, emissiveIntensity: 0.6 });
      for (const s of [-1, 1]) {
        pieza(construcciones, bloque(l.w, 0.26, 0.22, 0.05), luz, l.x, 0.08, l.z + s * (l.d / 2 - 0.09));
        pieza(construcciones, bloque(0.22, 0.26, l.d, 0.05), luz, l.x + s * (l.w / 2 - 0.09), 0.08, l.z);
      }
      const rotulo = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO - 0.24, 0.46), rotuloDueno(dueno, p.hipotecada));
      rotulo.rotation.set(-Math.PI / 2, 0, [0, -Math.PI / 2, Math.PI, Math.PI / 2][l.lado]);
      rotulo.position.set(l.x - dx * (FONDO / 2 - 0.3), 0.03, l.z - dz * (FONDO / 2 - 0.3));
      construcciones.add(rotulo);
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
  function encuadrar() {
    const { clientWidth: w, clientHeight: h } = contenedor;
    renderer.setSize(w, h);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    const ancho = w > 900 ? (w - 400) / w : 0.98; // espacio de los paneles laterales
    const elevacion = 1.22;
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
    return rayo.intersectObjects([...dados.objetos(), invita]).length > 0;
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

  let en2d = localStorage.getItem('vista2d') === 'si';
  const plano = crearPlano(contenedor, {
    casillas, caras, lugar, borde: BORDE,
    avisarCasilla: (i, x, y) => alSenalar(i, x, y),
    tocarDados: () => {
      if (!meToca) return;
      meToca = false;
      alTocarDados();
    },
  });
  plano.mostrar(en2d);

  renderer.setAnimationLoop((t) => {
    animarEfectos(t);
    animarPaisaje(t);
    for (const a of adornos) {
      if (a.userData.disco) a.userData.disco.rotation.z = t / 600;
      else if (a.userData.tipo === 'trebol') a.rotation.y = t / 700;
    }
    const enTurno = fichas.get(turnoId);
    marcador.visible = !!enTurno;
    if (enTurno) {
      marcador.position.copy(enTurno.grupo.position);
      marcador.position.y += 2 + Math.sin(t / 250) * 0.15;
      marcador.rotation.y = t / 500;
    }
    dados.cuadro(t, control.getAzimuthalAngle(), meToca);
    invita.visible = meToca;
    invita.scale.setScalar(1 + Math.sin(t / 200) * 0.06);

    control.update();
    // Los retratos quedan derechos aunque se gire el tablero.
    const rumbo = control.getAzimuthalAngle();
    for (const f of fichas.values()) {
      mover(f, t);
      f.grupo.userData.cara.rotation.z = rumbo - f.grupo.rotation.y;
    }
    // En 2D el 3D sigue moviendo las fichas, pero no hace falta dibujarlo.
    if (en2d) plano.cuadro(fichas, valores, turnoId, meToca, yoId, dados.rodando(), Number(tipoDado.split('d')[1]));
    else renderer.render(escena, camara);
  });

  // Cada casilla es un salto en arco por su centro; el último cae en el puesto que le toca.
  function mover(f, t) {
    const grupo = f.grupo;
    f.escala += (f.talla - f.escala) * 0.15;
    let aplaste = 0;
    if (f.golpe !== undefined) {
      const p = Math.min(1, (t - f.golpe) / 200);
      aplaste = Math.sin(p * Math.PI) * 0.2;
      if (p === 1) f.golpe = undefined;
    }
    grupo.scale.set(1 + aplaste, 1 - aplaste, 1 + aplaste).multiplyScalar(f.escala);
    const paso = f.ruta[0];
    if (!paso) {
      // Si alguien llega o se va, los demás se acomodan sin saltar.
      grupo.position.lerp(f.hogar, 0.15);
      return;
    }
    if (dados.rodando()) return;
    const destino = f.ruta.length === 1 ? f.hogar : enMedio(paso.i);
    if (!f.salto) {
      const desde = grupo.position.clone();
      const vuelo = paso.vuelo || desde.distanceTo(destino) > 7;
      f.salto = { desde, inicio: t, vuelo, dura: vuelo ? 1100 : 280, alto: vuelo ? 6 : 1.1 };
    }
    const { desde, inicio, dura, alto, vuelo } = f.salto;
    const p = Math.min(1, (t - inicio) / dura);
    grupo.position.lerpVectors(desde, destino, p);
    grupo.position.y = Math.sin(p * Math.PI) * alto;
    if (vuelo) grupo.rotation.y = p * Math.PI * 4;
    if (p < 1) return;
    grupo.position.copy(destino);
    grupo.rotation.y = 0;
    f.salto = null;
    f.golpe = t;
    f.ruta.shift();
    if (!f.ruta.length) onda(destino, f.color, 1.6);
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
    moviendo: () => dados.rodando() || [...fichas.values()].some((f) => f.ruta.length),
    alTocarDados(fn) { alTocarDados = fn; },
    alSenalar(fn) { alSenalar = fn; },
    en2d: () => en2d,
    cambiarVista() {
      en2d = !en2d;
      localStorage.setItem('vista2d', en2d ? 'si' : 'no');
      plano.mostrar(en2d);
      return en2d;
    },
  };
}
