// Servidor: entrega la página y sincroniza a los jugadores por WebSocket.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';
import { TABLERO, PERSONAJES, GRUPOS } from './data.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.env.PORT) || 3000;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

// Solo estas carpetas son visibles desde el navegador.
const RUTAS = {
  '/vendor/three/': path.join(raiz, 'node_modules/three/build'),
  '/vendor/addons/': path.join(raiz, 'node_modules/three/examples/jsm'),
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

const enviar = (ws, datos) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(datos));

function difundir() {
  const conectados = [...clientes.values()];
  const estado = juego.estado();
  for (const j of estado.jugadores) j.conectado = conectados.includes(j.id);
  for (const ws of clientes.keys()) enviar(ws, { tipo: 'estado', estado });
}

function programarSubasta() {
  clearTimeout(reloj);
  if (juego.fase !== 'subasta') return;
  reloj = setTimeout(() => {
    juego.cerrarSubasta();
    difundir();
  }, Math.max(0, juego.subasta.cierra - Date.now()));
}

const wss = new WebSocketServer({ server: web, maxPayload: 2048 });

wss.on('connection', (ws) => {
  enviar(ws, { tipo: 'datos', tablero: TABLERO, personajes: PERSONAJES, grupos: GRUPOS });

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
        enviar(ws, { tipo: 'bienvenida', token: id });
      } else {
        const id = clientes.get(ws);
        if (!id) throw new Error('Primero entra a la sala');
        const anfitrion = juego.jugadores[0]?.id === id;
        if (m.tipo === 'reiniciar') {
          if (!anfitrion) throw new Error('Solo el anfitrión puede reiniciar');
          const anteriores = juego.jugadores;
          juego = new Game();
          for (const a of anteriores) {
            if (![...clientes.values()].includes(a.id)) continue;
            juego.unir(a.id, a.nombre);
            juego.jugador(a.id).personaje = a.personaje;
          }
        } else if (m.tipo === 'expulsar') {
          if (!anfitrion) throw new Error('Solo el anfitrión puede expulsar');
          if ([...clientes.values()].includes(m.id)) throw new Error('Ese jugador sigue conectado');
          juego.quitar(m.id);
        } else {
          juego.accion(id, m);
        }
      }
      programarSubasta();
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
    difundir();
  });
});

web.listen(PUERTO, () => {
  console.log('\n  MAGNATE INCA está en marcha\n');
  console.log(`  En esta PC:        http://localhost:${PUERTO}`);
  for (const [nombre, redes] of Object.entries(os.networkInterfaces())) {
    for (const r of redes) {
      if (r.family === 'IPv4' && !r.internal) console.log(`  Para tus amigos:   http://${r.address}:${PUERTO}   (${nombre})`);
    }
  }
  console.log('\n  Para cerrar: Ctrl + C\n');
});
