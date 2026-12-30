// Servidor: entrega la página y sincroniza a los jugadores por WebSocket.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import { exec } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { jugadasDeRobots } from './robot.js';
import { TABLERO, PERSONAJES, GRUPOS, NOMBRES_GRUPOS } from './data.js';
import { CUYES, PREMIO_RETO } from './actividades.js';
import { OPCIONES, PODERES } from './cartas.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.env.PORT) || 3000;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.jfif': 'image/jpeg', '.webp': 'image/webp' };

// Solo estas carpetas son visibles desde el navegador.
const RUTAS = {
  '/vendor/three/': path.join(raiz, 'node_modules/three/build'),
  '/vendor/addons/': path.join(raiz, 'node_modules/three/examples/jsm'),
  '/imagenes/': path.join(raiz, 'backend/imagenes'),
  '/': path.join(raiz, 'public'),
};

const web = http.createServer(async (req, res) => {
  try {
    let url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/') url = '/index.html';
    const prefijo = Object.keys(RUTAS).find((p) => url.startsWith(p));
    const archivo = path.join(RUTAS[prefijo], url.slice(prefijo.length));
    if (!archivo.startsWith(RUTAS[prefijo] + path.sep)) throw new Error('fuera de la carpeta');
    const datos = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': `${TIPOS[path.extname(archivo)] ?? 'application/octet-stream'}; charset=utf-8` });
    res.end(datos);
  } catch {
    res.writeHead(404).end('No encontrado');
  }
});

let juego = new Game();
const clientes = new Map(); // socket -> id del jugador
let reloj = null;

// Segundos para actuar; quien no responde dos veces seguidas pasa a modo rápido.
const TIEMPO_TURNO = Number(process.env.TIEMPO_TURNO) || 40000;
const TIEMPO_AUSENTE = 10000;
const ausencias = new Map();
const FASES_CON_RELOJ = ['tirar', 'comprar', 'ruleta', 'renta', 'elegir', 'fin'];
// Cuánto dura cada animación: robots y relojes esperan a que termine.
const DURACION = { carta: 5000, pago: 2200, sueldo: 2600, nino: 7000, demoler: 3000, cambio: 4500, obra: 2200, carcel: 3200, libre: 2000 };
let ocupadoHasta = 0;
let ultimoAviso = 0;
let ultimaTirada = 0;
function medirAnimaciones() {
  let demora = 0;
  if (juego.tirada !== ultimaTirada) demora += 3500;
  for (const a of juego.avisos) if (a.num > ultimoAviso) demora += DURACION[a.tipo] ?? 0;
  ultimaTirada = juego.tirada;
  ultimoAviso = juego.avisos.at(-1)?.num ?? 0;
  if (demora) ocupadoHasta = Math.max(Date.now(), ocupadoHasta) + demora;
}
const desde = () => Math.max(ultimaJugada, ocupadoHasta);
let ultimaJugada = Date.now();

function tiempoRestante() {
  const j = juego.actual;
  if (!j || j.robot || !FASES_CON_RELOJ.includes(juego.fase)) return null;
  const limite = (ausencias.get(j.id) ?? 0) >= 2 ? Math.min(TIEMPO_AUSENTE, TIEMPO_TURNO) : TIEMPO_TURNO;
  return Math.max(0, limite - Math.max(0, Date.now() - desde()));
}

const enviar = (ws, datos) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(datos));

function difundir() {
  medirAnimaciones();
  const conectados = [...clientes.values()];
  const estado = juego.estado();
  estado.anfitrion = juego.anfitrion?.id;
  estado.reloj = tiempoRestante();
  for (const j of estado.jugadores) j.conectado = j.robot || conectados.includes(j.id);
  for (const ws of clientes.keys()) enviar(ws, { tipo: 'estado', estado });
}

// Cierra subastas, ruletas y minijuegos cuando se cumple su tiempo.
function programarPlazo() {
  clearTimeout(reloj);
  const plazo = juego.plazo();
  if (plazo === null) return;
  reloj = setTimeout(() => {
    juego.vencer();
    ultimaJugada = Date.now();
    programarPlazo();
    difundir();
  }, Math.max(0, plazo - Date.now()));
}

// Los robots juegan solos mientras haya alguna persona conectada.
setInterval(() => {
  if (clientes.size === 0 || juego.fase === 'sala' || juego.fase === 'terminado') return;
  if (tiempoRestante() === 0) {
    const id = juego.actual.id;
    ausencias.set(id, (ausencias.get(id) ?? 0) + 1);
    juego.pasarPorTiempo();
    ultimaJugada = Date.now();
    programarPlazo();
    return difundir();
  }
  const jugadas = jugadasDeRobots(juego, Date.now() - desde());
  if (jugadas.length === 0) return;
  for (const [id, accion] of jugadas) {
    try { juego.accion(id, accion); } catch (e) { console.error('Robot:', e.message); }
  }
  ultimaJugada = Date.now();
  programarPlazo();
  difundir();
}, 200);

const wss = new WebSocketServer({ server: web, maxPayload: 2048 });

// Direcciones de esta PC: sirven para el enlace de invitación y para saber quién es el dueño del juego.
const propias = () => Object.entries(os.networkInterfaces())
  .flatMap(([nombre, redes]) => redes.map((r) => ({ nombre, ...r })));
function enlaces() {
  if (process.argv.includes('--cable')) return [`http://${direccionCable()}:${PUERTO}`];
  return propias()
    .filter((r) => r.family === 'IPv4' && !r.internal && !/^vEthernet/i.test(r.nombre) && !r.address.startsWith('169.254'))
    .map((r) => `http://${r.address}:${PUERTO}`);
}
const locales = new Set(); // jugadores conectados desde la PC del juego
const esLocal = (ip = '') => {
  const limpia = ip.replace(/^::ffff:/, '');
  return limpia === '::1' || propias().some((r) => r.address === limpia);
};

wss.on('connection', (ws, req) => {
  const local = esLocal(req.socket.remoteAddress);
  enviar(ws, { tipo: 'datos', tablero: TABLERO, personajes: PERSONAJES, grupos: GRUPOS, nombresGrupos: NOMBRES_GRUPOS, cuyes: CUYES, premio: PREMIO_RETO, opciones: OPCIONES, poderes: PODERES, enlaces: enlaces(), local });

  ws.on('message', (crudo) => {
    try {
      const m = JSON.parse(crudo);
      if (m.tipo === 'entrar') {
        // El token permite volver a tu sitio si se cae la conexión o recargas.
        let id = juego.jugador(m.token) ? m.token : null;
        if (!id) {
          id = randomUUID();
          juego.unir(id, m.nombre);
          juego.log(`${juego.jugador(id).nombre} entró a la sala`);
        }
        clientes.set(ws, id);
        if (local) {
          locales.add(id);
          // La PC del juego manda, salvo que ya mande otra pestaña de la misma PC.
          if (!locales.has(juego.anfitrion?.id) || ![...clientes.values()].includes(juego.anfitrion.id)) juego.anfitrionId = id;
        }
        enviar(ws, { tipo: 'bienvenida', token: id, id });
      } else {
        const id = clientes.get(ws);
        if (!id) throw new Error('Primero entra a la sala');
        const anfitrion = juego.anfitrion?.id === id;
        if (m.tipo === 'mando') {
          if (!local) throw new Error('Solo desde la PC del juego');
          juego.anfitrionId = id;
        } else if (m.tipo === 'ajuste') {
          if (!anfitrion) throw new Error('Solo el anfitrión cambia los ajustes');
          juego.configurar(m.clave, m.valor);
        } else if (m.tipo === 'sacar') {
          if (!anfitrion || juego.fase !== 'sala' || m.id === id) throw new Error('No se puede sacar a ese jugador');
          for (const [otro, suyo] of clientes) {
            if (suyo !== m.id) continue;
            clientes.delete(otro);
            enviar(otro, { tipo: 'fuera' });
          }
          juego.quitar(m.id);
        } else if (m.tipo === 'reiniciar') {
          if (!anfitrion) throw new Error('Solo el anfitrión puede reiniciar');
          const anteriores = juego.jugadores;
          const { config, anfitrionId } = juego;
          juego = new Game();
          ocupadoHasta = ultimoAviso = ultimaTirada = 0;
          Object.assign(juego, { config, anfitrionId });
          for (const a of anteriores) {
            if (!a.robot && ![...clientes.values()].includes(a.id)) continue;
            juego.unir(a.id, a.nombre, a.robot);
            juego.jugador(a.id).personaje = a.personaje;
          }
        } else if (m.tipo === 'robot' || m.tipo === 'quitarRobot') {
          if (juego.fase !== 'sala') throw new Error('Los robots se agregan antes de empezar');
          if (m.tipo === 'robot') juego.agregarRobot();
          else juego.quitar(juego.jugadores.findLast((j) => j.robot)?.id);
        } else if (m.tipo === 'expulsar') {
          if (!anfitrion) throw new Error('Solo el anfitrión puede expulsar');
          if ([...clientes.values()].includes(m.id)) throw new Error('Ese jugador sigue conectado');
          juego.quitar(m.id);
        } else {
          juego.accion(id, m);
          ausencias.delete(id);
        }
      }
      ultimaJugada = Date.now();
      programarPlazo();
      difundir();
    } catch (e) {
      enviar(ws, { tipo: 'error', texto: e.message });
    }
  });

  ws.on('close', () => {
    const id = clientes.get(ws);
    clientes.delete(ws);
    // En la sala se libera el puesto; en partida se conserva para que pueda volver.
    if (juego.fase === 'sala' && id && ![...clientes.values()].includes(id)) juego.quitar(id);
    programarPlazo();
    difundir();
  });
});

// Modo cable: solo se atiende por el adaptador Ethernet (no por Wi-Fi ni redes virtuales).
function direccionCable() {
  for (const [nombre, redes] of Object.entries(os.networkInterfaces())) {
    if (!/^ethernet/i.test(nombre)) continue;
    const r = redes.find((x) => x.family === 'IPv4' && !x.internal);
    if (r) return r.address;
  }
  return null;
}

const soloCable = process.argv.includes('--cable');
const ipCable = soloCable ? direccionCable() : null;
if (soloCable && !ipCable) {
  console.log('\n  No encontré una conexión Ethernet activa. Revisa el cable y vuelve a intentar.\n');
  process.exit(1);
}

web.listen(PUERTO, ipCable ?? undefined, () => {
  console.log('\n  MAGNATE INCA está en marcha\n');
  if (soloCable) {
    const url = `http://${ipCable}:${PUERTO}`;
    console.log(`  Solo por cable Ethernet:  ${url}\n`);
    console.log('  Esa dirección es para ti y para tus amigos (ya está copiada).');
    if (process.platform === 'win32') {
      exec('clip').stdin.end(url);
      if (!process.env.SIN_NAVEGADOR) exec(`start "" ${url}`);
    }
  } else {
    console.log(`  En esta PC:        http://localhost:${PUERTO}`);
    for (const [nombre, redes] of Object.entries(os.networkInterfaces())) {
      for (const r of redes) {
        if (r.family === 'IPv4' && !r.internal) console.log(`  Para tus amigos:   http://${r.address}:${PUERTO}   (${nombre})`);
      }
    }
  }
  console.log('\n  Para cerrar: Ctrl + C\n');
});

// Aviso claro si el juego ya está abierto en otra ventana.
function alFallar(e) {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log(`\n  El juego ya está abierto en otra ventana (puerto ${PUERTO} ocupado).`);
  console.log('  Cierra esa ventana y vuelve a iniciar.\n');
  process.exit(1);
}
wss.on('error', alFallar);
