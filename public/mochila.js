// Mis propiedades, cartas de poder, ficha de cada jugador y tratos.
const $ = (id) => document.getElementById(id);
let estado, datos, miId, enviar;
let abierto = null; // null, 'cartas', 'mias', 'jugador' o 'trato'
let otroId = null; // jugador que se está mirando o con quien se negocia
let oferta = ofertaVacia();
let pintado = ''; // evita redibujar el formulario de trato mientras se escribe

function ofertaVacia() {
  return { doy: new Set(), pido: new Set(), doyDinero: 0, pidoDinero: 0 };
}

function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos.filter(Boolean));
  return n;
}
const boton = (texto, onclick, activo = true, clase = '') => el('button', { type: 'button', textContent: texto, onclick, disabled: !activo, className: `chico ${clase}` });

const colorDe = (c) => (c.tipo === 'calle' ? datos.grupos[c.grupo] : c.tipo === 'unica' ? '#57514a' : '#607d8b');
const edificios = (nivel) => (nivel === 4 ? '1 hotel' : nivel ? `${nivel} ${nivel === 1 ? 'casa' : 'casas'}` : '');
const jugador = (id) => estado.jugadores.find((j) => j.id === id);
const suyas = (id) => Object.entries(estado.props).filter(([, p]) => p.dueno === id).map(([i]) => Number(i)).sort((a, b) => a - b);
const delColor = (i) => {
  const c = datos.tablero[i];
  return c.tipo === 'calle' ? datos.tablero.map((_, k) => k).filter((k) => datos.tablero[k].grupo === c.grupo) : [i];
};
const hayCasas = (i) => delColor(i).some((k) => estado.props[k]?.nivel > 0);
const hayHipotecas = (i) => delColor(i).some((k) => estado.props[k]?.hipotecada);
const colorCompleto = (id, i) => datos.tablero[i].tipo === 'calle' && delColor(i).every((k) => estado.props[k]?.dueno === id);

// Mismas cuentas que hace el servidor.
const costoCasa = (i) => (datos.tablero[i].tipo === 'unica' ? 200 : 50 * (1 + Math.floor(datos.tablero[i].grupo / 2)));
const prestamo = (i) => Math.floor(datos.tablero[i].precio / 2);
const costoRedimir = (i) => prestamo(i) + Math.floor((prestamo(i) + 5) / 10);

/** Totales de un jugador, para el resumen y su ficha. */
function cuentas(id) {
  const lista = suyas(id);
  const nivel = (i) => estado.props[i].nivel;
  return {
    lugares: lista.length,
    casas: lista.reduce((s, i) => s + (nivel(i) < 4 ? nivel(i) : 0), 0),
    hoteles: lista.filter((i) => nivel(i) === 4).length,
    hipotecadas: lista.filter((i) => estado.props[i].hipotecada).length,
    terrenos: lista.reduce((s, i) => s + datos.tablero[i].precio, 0),
    obras: lista.reduce((s, i) => s + nivel(i) * costoCasa(i), 0),
  };
}
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** Propiedades de un jugador agrupadas por color; con `acciones` se agregan los botones. */
function listaPropiedades(id, acciones) {
  const lista = suyas(id);
  if (!lista.length) return [el('p', { className: 'vacio', textContent: id === miId ? 'Todavía no tienes propiedades. Compra al caer en una.' : 'Todavía no tiene propiedades.' })];
  const grupos = new Map();
  for (const i of lista) {
    const c = datos.tablero[i];
    const clave = c.tipo === 'calle' ? c.grupo : c.tipo;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(i);
  }
  return [...grupos].map(([clave, mias]) => {
    const calle = typeof clave === 'number';
    const todas = calle ? delColor(mias[0]) : mias;
    const completo = calle && mias.length === todas.length;
    const titulo = calle ? datos.nombresGrupos[clave] : clave === 'transporte' ? 'Paraderos' : 'Lugar único';
    const nota = !calle ? (clave === 'unica' ? 'se construye sin juntar color' : `tienes ${mias.length} de 4`)
      : completo ? 'color completo' : `${mias.length} de ${todas.length}`;
    return el('section', { className: 'grupo', style: `border-color:${colorDe(datos.tablero[mias[0]])}` },
      el('h3', { textContent: titulo }, el('small', { textContent: ` · ${id === miId ? nota : nota.replace('tienes', 'tiene')}` })),
      ...todas.map((i) => fila(id, i, completo, acciones)));
  });
}

function fila(id, i, completo, acciones) {
  const c = datos.tablero[i];
  const p = estado.props[i];
  if (p?.dueno !== id) {
    const dueno = p && jugador(p.dueno);
    return el('div', { className: 'fila ajena' }, el('span', { textContent: c.nombre }), el('small', { textContent: dueno ? `la tiene ${dueno.nombre}` : `libre · S/${c.precio}` }));
  }
  const detalle = [`precio S/${c.precio}`, p.hipotecada ? 'hipotecada' : p.renta !== undefined && `renta S/${p.renta}`, edificios(p.nivel)].filter(Boolean).join(' · ');
  return el('div', { className: `fila${p.hipotecada ? ' hipotecada' : ''}` },
    el('span', {}, el('b', { textContent: c.nombre }), el('small', { textContent: detalle })),
    acciones && el('div', { className: 'botones' }, ...botonesDe(i, completo)));
}

function botonesDe(i, completo) {
  const yo = jugador(miId);
  const p = estado.props[i];
  const c = datos.tablero[i];
  const miTurno = estado.jugadores[estado.turno].id === miId;
  const en = (...fases) => miTurno && fases.includes(estado.fase);
  const pedir = (tipo) => () => enviar(tipo, { casilla: i });
  const nuevas = !!estado.tratos; // el servidor anterior no tiene hipotecas
  if (p.hipotecada) {
    return [boton(`Redimir S/${costoRedimir(i)}`, pedir('redimir'), en('tirar', 'comprar', 'fin') && yo.dinero >= costoRedimir(i), 'principal')];
  }
  const construible = (c.tipo === 'unica' || completo) && p.nivel < 4;
  return [
    construible && boton(`${p.nivel === 3 ? 'Hotel' : 'Casa'} S/${costoCasa(i)}`, pedir('construir'), en('tirar', 'fin') && yo.dinero >= costoCasa(i) && !(nuevas && hayHipotecas(i)), 'principal'),
    p.nivel > 0 && boton(`Vender casa +S/${Math.floor(costoCasa(i) / 2)}`, pedir('vender'), en('tirar', 'comprar', 'renta', 'fin')),
    nuevas && !hayCasas(i) && boton(`Hipotecar +S/${prestamo(i)}`, pedir('hipotecar'), en('tirar', 'comprar', 'renta', 'fin')),
    p.nivel === 0 && boton('Subastar', pedir('subastar'), en('tirar', 'fin')),
    p.nivel === 0 && boton(`Vender al banco +S/${Math.floor(c.precio / 2)}`, pedir('vender'), en('tirar', 'comprar', 'renta', 'fin')),
  ].filter(Boolean);
}

function cabecera(titulo) {
  return el('header', {}, el('h2', { textContent: titulo }), boton('×', () => alternar(null)));
}

function resumen(id) {
  const j = jugador(id);
  const n = cuentas(id);
  const dato = (nombre, valor) => el('div', {}, el('small', { textContent: nombre }), el('b', { textContent: valor }));
  return el('div', { className: 'datos' },
    dato('Dinero', `S/${j.dinero}`), dato('Valor total', `S/${j.patrimonio}`), dato('Propiedades', n.lugares),
    dato('Valor de terrenos', `S/${n.terrenos}`), dato('Invertido en obras', `S/${n.obras}`), dato('Casas', n.casas),
    dato('Hoteles', n.hoteles), dato('Hipotecadas', n.hipotecadas), dato('Cartas de poder', j.cartas?.length ?? 0));
}

function panelMias() {
  return [cabecera('Mis propiedades'), resumen(miId),
    el('p', { className: 'ayuda', textContent: 'Construir y vender se hace en tu turno. Para construir necesitas todo el color; una hipotecada no cobra renta.' }),
    ...listaPropiedades(miId, true)];
}

function panelJugador() {
  const j = jugador(otroId);
  const estados = [j.quebrado && 'En bancarrota', j.carcel > 0 && 'En la cárcel', j.pierde > 0 && 'Pierde su turno', j.inmuneHasta >= estado.ronda && 'Con inmunidad'].filter(Boolean);
  const puedeTratar = estado.tratos && j.id !== miId && !j.quebrado && jugador(miId) && !jugador(miId).quebrado && estado.fase !== 'terminado';
  return [cabecera(j.id === miId ? `${j.nombre} (tú)` : j.nombre), resumen(j.id),
    estados.length && el('p', { className: 'ayuda', textContent: estados.join(' · ') }),
    puedeTratar && boton('Proponer un trato', () => tratarCon(j.id), true, 'principal ancho'),
    ...listaPropiedades(j.id, false)];
}

function panelTrato() {
  const yo = jugador(miId);
  const otro = jugador(otroId);
  const elegir = (id, marcadas) => {
    const lista = suyas(id);
    if (!lista.length) return [el('p', { className: 'vacio', textContent: 'Sin propiedades' })];
    return lista.map((i) => {
      const bloqueada = hayCasas(i);
      const casillaDe = datos.tablero[i];
      return el('label', { className: 'eleccion', style: `border-color:${colorDe(casillaDe)}` },
        el('input', { type: 'checkbox', checked: marcadas.has(i) && !bloqueada, disabled: bloqueada, onchange: (e) => { marcadas[e.target.checked ? 'add' : 'delete'](i); } }),
        el('span', {}, el('b', { textContent: casillaDe.nombre }),
          el('small', { textContent: bloqueada ? 'vende antes las casas del color' : `S/${casillaDe.precio}${estado.props[i].hipotecada ? ' · hipotecada' : ''}${colorCompleto(id, i) ? ' · color completo' : ''}` })));
    });
  };
  const dinero = (clave, maximo) => el('label', { className: 'monto' }, `Dinero (máx. S/${maximo})`,
    el('input', { type: 'number', min: 0, max: maximo, step: 10, value: oferta[clave], oninput: (e) => { oferta[clave] = Math.max(0, Math.min(maximo, Math.floor(Number(e.target.value) || 0))); } }));
  const proponer = () => {
    enviar('proponer', {
      para: otroId, doy: [...oferta.doy].filter((i) => estado.props[i]?.dueno === miId), doyDinero: oferta.doyDinero,
      pido: [...oferta.pido].filter((i) => estado.props[i]?.dueno === otroId), pidoDinero: oferta.pidoDinero,
    });
    alternar(null);
  };
  return [cabecera(`Trato con ${otro.nombre}`),
    el('div', { className: 'lados' },
      el('div', {}, el('h3', { textContent: 'Tú das' }), dinero('doyDinero', yo.dinero), ...elegir(miId, oferta.doy)),
      el('div', {}, el('h3', { textContent: 'Tú recibes' }), dinero('pidoDinero', otro.dinero), ...elegir(otroId, oferta.pido))),
    boton('Enviar oferta', proponer, true, 'principal ancho')];
}

/** Todas las ofertas se ven en la mesa; solo responde quien la recibe. */
function pintarTratos() {
  const caja = $('tratos');
  const texto = (lista, monto) => [...lista.map((i) => datos.tablero[i].nombre), monto ? `S/${monto}` : ''].filter(Boolean).join(', ') || 'nada';
  const puedo = ['tirar', 'comprar', 'renta', 'ruleta', 'elegir', 'fin'].includes(estado.fase);
  caja.replaceChildren(...(estado.tratos ?? []).map((t) => {
    const recibida = t.para === miId;
    const propia = t.de === miId;
    const quien = jugador(t.de)?.nombre;
    const para = jugador(t.para)?.nombre;
    const responder = (aceptar) => () => enviar('responder', { num: t.num, aceptar });
    return el('div', { className: 'oferta' },
      el('b', { textContent: recibida ? `${quien} te propone un trato` : propia ? `Ofreciste un trato a ${para}` : `${quien} le propone un trato a ${para}` }),
      el('div', { textContent: `${quien} da: ${texto(t.doy, t.doyDinero)}` }),
      el('div', { textContent: `${para} da: ${texto(t.pido, t.pidoDinero)}` }),
      recibida || propia
        ? el('div', { className: 'botones' },
          recibida && boton('Aceptar', responder(true), puedo, 'principal'),
          boton(recibida ? 'Rechazar' : 'Retirar', responder(false)))
        : el('small', { textContent: `Esperando la respuesta de ${para}` }));
  }));
}

function panelCartas(yo) {
  const miTurno = estado.jugadores[estado.turno].id === miId;
  const jugable = miTurno && (estado.fase === 'tirar' || estado.fase === 'fin');
  const cartas = !yo.cartas?.length ? [el('p', { className: 'vacio', textContent: 'No tienes cartas de poder.' })]
    : [el('div', { className: 'mazo-mio' }, ...yo.cartas.map((c, indice) => {
      const p = datos.poderes[c.id];
      const despues = c.id === 'cambio' && estado.fase !== 'fin';
      const espera = c.desde > estado.ronda;
      return el('button', {
        className: 'poder', disabled: !jugable || espera || despues,
        onclick: () => { abierto = null; enviar('carta', { indice }); pintar(); },
      }, el('b', { textContent: p.nombre }),
      el('small', { textContent: espera ? `Vuelve en ronda ${c.desde}` : p.texto }));
    }))];
  return [cabecera('Mis cartas de poder'), ...cartas];
}

function alternar(cual) {
  abierto = abierto === cual ? null : cual;
  pintado = '';
  pintar();
}

function tratarCon(id) {
  otroId = id;
  oferta = ofertaVacia();
  abierto = 'trato';
  pintado = '';
  pintar();
}

function pintar() {
  if (!estado) return;
  const yo = jugador(miId);
  const enPartida = estado.fase !== 'sala' && estado.fase !== 'terminado';
  const jugando = !!yo && !yo.quebrado && enPartida;
  $('herramientas').classList.toggle('oculto', !jugando);

  const n = jugando && cuentas(miId);
  $('propiedades').classList.toggle('oculto', !jugando);
  $('propiedades').replaceChildren(...(jugando ? [
    el('b', { textContent: 'Resumen' }),
    el('div', { className: 'cuentas', textContent: `${plural(n.lugares, 'propiedad', 'propiedades')} · ${plural(n.casas, 'casa', 'casas')} · ${plural(n.hoteles, 'hotel', 'hoteles')}` }),
    n.hipotecadas > 0 && el('div', { textContent: plural(n.hipotecadas, 'hipotecada', 'hipotecadas') }),
  ].filter(Boolean) : []));

  pintarTratos();
  if (jugando) {
    const listas = (yo.cartas ?? []).filter((c) => c.desde <= estado.ronda).length;
    const paraObrar = suyas(miId).some((i) => !estado.props[i].hipotecada && estado.props[i].nivel < 4
      && (datos.tablero[i].tipo === 'unica' || colorCompleto(miId, i)));
    $('ver-cartas').textContent = `Mis cartas (${listas})`;
    $('ver-obra').classList.toggle('brilla', paraObrar && estado.jugadores[estado.turno].id === miId);
  }

  // La ficha de un jugador se puede mirar aunque yo ya esté fuera.
  if (estado.fase === 'sala' || (abierto && abierto !== 'jugador' && !jugando) || (['jugador', 'trato'].includes(abierto) && !jugador(otroId))) abierto = null;
  if (abierto === 'trato' && jugador(otroId).quebrado) abierto = null;
  const ventana = $('ventana');
  ventana.classList.toggle('oculto', !abierto);
  if (!abierto) return;
  if (abierto === 'trato') {
    const marca = JSON.stringify([otroId, estado.props, yo.dinero, jugador(otroId).dinero]);
    if (marca === pintado) return;
    pintado = marca;
  }
  const panel = { cartas: () => panelCartas(yo), mias: panelMias, jugador: panelJugador, trato: panelTrato }[abierto]();
  const altura = ventana.scrollTop;
  ventana.replaceChildren(...panel.filter(Boolean));
  ventana.scrollTop = altura;
}

$('ver-cartas').onclick = () => alternar('cartas');
$('ver-obra').onclick = () => alternar('mias');
$('propiedades').onclick = () => alternar('mias');
$('ver-registro').onclick = () => $('registro').classList.toggle('oculto');
// Clic en la tarjeta de un jugador: su ficha completa.
$('jugadores').addEventListener('click', (e) => {
  const id = e.target.closest('[data-jugador]')?.dataset.jugador;
  if (!id || e.target.closest('button') || !estado || estado.fase === 'sala') return;
  const igual = abierto === 'jugador' && otroId === id;
  otroId = id;
  abierto = igual ? null : 'jugador';
  pintado = '';
  pintar();
});

export function mochila(nuevoEstado, nuevosDatos, id, mandar) {
  [estado, datos, miId, enviar] = [nuevoEstado, nuevosDatos, id, mandar];
  pintar();
}
