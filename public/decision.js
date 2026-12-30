// Ventana central para decidir: comprar o subastar, pagar o ruleta rusa, y pujar.
import { icono } from '/iconos.js';
import { animando } from '/escenas.js';

const caja = () => document.getElementById('decision');
let estado, datos, miId, enviar, tablero, finSubasta, finTurno;

function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos.filter(Boolean));
  return n;
}
const boton = (texto, clase, activo, alPulsar) => el('button', { textContent: texto, className: clase, disabled: !activo, onclick: alPulsar });

// Título de propiedad de la casilla.
function titulo(i, ...abajo) {
  const c = datos.tablero[i];
  const color = c.tipo === 'calle' ? datos.grupos[c.grupo] : c.tipo === 'unica' ? '#111' : '#37474f';
  return el('div', { className: 'escritura' },
    el('header', { style: `background:${color}`, textContent: c.tipo === 'unica' ? 'LUGAR ÚNICO' : c.tipo === 'transporte' ? 'TRANSPORTE' : 'TÍTULO DE PROPIEDAD' }),
    c.imagen ? el('img', { src: `/imagenes/${c.imagen}`, alt: '', className: 'ilustracion' }) : el('div', { className: 'dibujo' }, icono('suerte')),
    el('h2', { textContent: c.nombre }),
    el('div', { className: 'valor', textContent: `Vale S/${c.precio}` }),
    ...abajo);
}

function armar() {
  const yo = estado.jugadores.find((j) => j.id === miId);
  if (!yo || yo.quebrado) return null;
  const miTurno = estado.jugadores[estado.turno].id === miId;
  const reloj = el('div', { className: 'reloj' });

  if (estado.fase === 'subasta') {
    const s = estado.subasta;
    const lider = estado.jugadores.find((j) => j.id === s.lider);
    const vendedor = estado.jugadores.find((j) => j.id === s.vendedor);
    reloj.dataset.fin = 'subasta';
    return titulo(s.casilla,
      el('div', { className: 'puja', textContent: lider ? `S/${s.monto}` : `Sale en S/${s.base}`, style: lider ? `color:${lider.color}` : '' }),
      el('div', { textContent: lider ? `Va ganando ${lider.nombre}` : vendedor ? `Vende ${vendedor.nombre}` : '¡Subasta! Nadie ha pujado' }),
      reloj,
      el('div', { className: 'acciones' }, ...[10, 20, 50].map((n) => {
        const monto = Math.min(s.tope, s.lider ? s.monto + n : s.base);
        const puede = s.vendedor !== miId && s.lider !== miId && monto <= yo.dinero && (!s.lider || monto > s.monto);
        return boton(s.lider ? `+${n} → ${monto}` : `Ofrecer ${monto}`, '', puede, () => enviar('pujar', { monto: n }));
      }).slice(0, s.lider ? 3 : 1)),
      el('small', { textContent: `Máximo permitido: S/${s.tope}` }));
  }
  if (!miTurno) return null;
  if (estado.fase === 'tirar' && yo.carcel) {
    return el('div', { className: 'escritura celda' },
      el('header', { textContent: 'ESTÁS EN LA CÁRCEL' }),
      el('div', { className: 'dibujo' }, icono('carcel')),
      el('div', { textContent: `Te quedan ${yo.carcel} intento(s) para sacar dobles` }),
      reloj,
      el('div', { className: 'acciones' },
        boton(yo.pases ? 'Usar mi pase' : 'Pagar S/100 y salir', 'grande', yo.pases > 0 || yo.dinero >= 100, () => enviar('fianza')),
        boton('Intentar dobles', 'grande sec', true, () => enviar('tirar'))));
  }
  if (estado.fase === 'comprar') {
    const i = yo.pos;
    const precio = datos.tablero[i].precio;
    return titulo(i, reloj, el('div', { className: 'acciones' },
      boton(`Comprar S/${precio}`, 'grande', yo.dinero >= precio, () => enviar('comprar')),
      boton('Subastar', 'grande sec', true, () => enviar('rechazar'))));
  }
  if (estado.fase === 'renta') {
    const dueno = estado.jugadores.find((j) => j.id === estado.renta.dueno);
    return titulo(estado.renta.casilla,
      el('div', { textContent: `Es de ${dueno.nombre}. Debes:` }),
      el('div', { className: 'puja', textContent: `S/${estado.renta.monto}` }),
      reloj,
      el('div', { className: 'acciones' },
        boton('Pagar', 'grande', true, () => enviar('pagar')),
        boton('Ruleta rusa (1 vez)', 'grande rusa', yo.duelos > 0, () => enviar('duelo'))),
      el('small', { textContent: 'Ruleta rusa: si ganas no pagas; si pierdes pagas el doble.' }));
  }
  return null;
}

let firma = '';
function pintar() {
  if (!estado) return;
  // Primero se ven las fichas y las animaciones; luego se pregunta.
  const libre = !tablero.moviendo() && !animando() && estado.fase !== 'sala';
  const nueva = libre ? JSON.stringify([estado.fase, estado.turno, estado.subasta?.monto, estado.subasta?.lider, estado.renta?.monto, estado.jugadores[estado.turno]?.carcel]) : '';
  if (nueva !== firma) {
    firma = nueva;
    const contenido = libre ? armar() : null;
    caja().replaceChildren(...(contenido ? [contenido] : []));
    caja().classList.toggle('oculto', !contenido);
  }
  const reloj = caja().querySelector('.reloj');
  if (reloj) {
    const fin = reloj.dataset.fin ? finSubasta : finTurno;
    reloj.textContent = fin ? `${Math.max(0, Math.ceil((fin - Date.now()) / 1000))}s` : '';
  }
}
setInterval(pintar, 150);

export function decision(nuevoEstado, nuevosDatos, id, mandar, nuevoTablero) {
  [estado, datos, miId, enviar, tablero] = [nuevoEstado, nuevosDatos, id, mandar, nuevoTablero];
  finSubasta = estado.subasta ? Date.now() + estado.subasta.resta : null;
  finTurno = estado.reloj === null ? null : Date.now() + estado.reloj;
  pintar();
}
