// Botones de abajo (cartas y construcción) y resumen de mis propiedades.
const $ = (id) => document.getElementById(id);
let estado, datos, miId, enviar;
let abierto = null; // 'cartas', 'obra' o null

function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos.filter(Boolean));
  return n;
}
const colorDe = (c) => (c.tipo === 'calle' ? datos.grupos[c.grupo] : c.tipo === 'unica' ? '#111' : '#607d8b');
const casas = (nivel) => (nivel === 4 ? '🏨' : '🏠'.repeat(nivel) || '—');
const misTurnos = () => estado.jugadores[estado.turno].id === miId;

// Grupos (colores) donde tengo al menos una propiedad.
function misGrupos() {
  const grupos = new Map();
  for (const [i, p] of Object.entries(estado.props)) {
    if (p.dueno !== miId) continue;
    const c = datos.tablero[i];
    const clave = c.tipo === 'calle' ? c.grupo : c.tipo;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(Number(i));
  }
  return [...grupos].map(([clave, mias]) => {
    const todas = typeof clave === 'number'
      ? datos.tablero.map((c, i) => i).filter((i) => datos.tablero[i].grupo === clave)
      : mias;
    return { clave, mias, todas, completo: typeof clave === 'number' && mias.length === todas.length };
  });
}

function costo(i) {
  const c = datos.tablero[i];
  return c.tipo === 'unica' ? 200 : 50 * (1 + Math.floor(c.grupo / 2));
}

function panelObra(yo) {
  const grupos = misGrupos();
  if (!grupos.length) return [el('p', { textContent: 'Todavía no tienes propiedades. ¡Compra al caer en una!' })];
  const enMiTurno = misTurnos() && (estado.fase === 'tirar' || estado.fase === 'fin');
  return grupos.map((g) => {
    const primera = datos.tablero[g.mias[0]];
    const nota = typeof g.clave !== 'number' ? (g.clave === 'unica' ? 'Se construye sin juntar color' : 'No se construye')
      : g.completo ? '✅ Color completo: puedes construir' : `Te faltan ${g.todas.length - g.mias.length} de este color`;
    return el('div', { className: 'grupo', style: `border-color:${colorDe(primera)}` },
      el('small', { textContent: nota }),
      ...g.todas.map((i) => {
        const c = datos.tablero[i];
        const p = estado.props[i];
        const mia = p?.dueno === miId;
        const puedeObra = mia && (g.completo || c.tipo === 'unica') && p.nivel < 4;
        return el('div', { className: `fila${mia ? '' : ' ajena'}` },
          el('span', { textContent: `${c.icono} ${c.nombre}` }),
          el('b', { textContent: mia ? casas(p.nivel) : 'falta' }),
          puedeObra && el('button', { textContent: `🏗️ S/${costo(i)}`, className: 'mini', disabled: !enMiTurno || yo.dinero < costo(i), onclick: () => enviar('construir', { casilla: i }) }),
          mia && el('button', { textContent: '🔨', title: 'Subastar', className: 'mini sec', disabled: !enMiTurno || p.nivel > 0, onclick: () => enviar('subastar', { casilla: i }) }),
          mia && el('button', { textContent: 'Vender', className: 'mini sec', disabled: !misTurnos() || !['tirar', 'comprar', 'renta', 'fin'].includes(estado.fase), onclick: () => enviar('vender', { casilla: i }) }));
      }));
  });
}

function panelCartas(yo) {
  if (!yo.cartas?.length) return [el('p', { textContent: 'No tienes cartas de poder.' })];
  const jugable = misTurnos() && (estado.fase === 'tirar' || estado.fase === 'fin');
  return [el('div', { className: 'mazo-mio' }, ...yo.cartas.map((c, indice) => {
    const p = datos.poderes[c.id];
    const despues = c.id === 'cambio' && estado.fase !== 'fin';
    const espera = c.desde > estado.ronda;
    return el('button', {
      className: 'poder', disabled: !jugable || espera || despues,
      onclick: () => { abierto = null; enviar('carta', { indice }); pintar(); },
    }, el('span', { textContent: p.icono }), el('b', { textContent: p.nombre }),
    el('small', { textContent: espera ? `Vuelve en ronda ${c.desde}` : p.texto }));
  }))];
}

function alternar(cual) {
  abierto = abierto === cual ? null : cual;
  pintar();
}

function pintar() {
  if (!estado) return;
  const yo = estado.jugadores.find((j) => j.id === miId);
  const jugando = yo && !yo.quebrado && estado.fase !== 'sala' && estado.fase !== 'terminado';
  $('herramientas').classList.toggle('oculto', !jugando);
  if (!jugando) abierto = null;

  const mias = Object.entries(estado.props).filter(([, p]) => p.dueno === miId);
  const hoteles = mias.filter(([, p]) => p.nivel === 4).length;
  const nCasas = mias.reduce((s, [, p]) => s + (p.nivel < 4 ? p.nivel : 0), 0);
  $('propiedades').classList.toggle('oculto', !jugando);
  $('propiedades').replaceChildren(
    el('b', { textContent: 'Mis propiedades' }),
    el('div', { className: 'cuentas', textContent: `📍 ${mias.length}   🏠 ${nCasas}   🏨 ${hoteles}` }),
    ...mias.map(([i, p]) => {
      const c = datos.tablero[i];
      return el('div', { className: 'prop' },
        el('i', { style: `background:${colorDe(c)}` }),
        el('span', { textContent: c.nombre }),
        el('b', { textContent: casas(p.nivel) }));
    }));
  if (!jugando) {
    $('ventana').classList.add('oculto');
    return;
  }
  const listas = (yo.cartas ?? []).filter((c) => c.desde <= estado.ronda).length;
  const obras = misGrupos().filter((g) => g.completo || g.clave === 'unica').length;
  $('ver-cartas').textContent = `🃏 Mis cartas (${listas})`;
  $('ver-obra').textContent = `🏗️ Construir${obras ? ` (${obras})` : ''}`;
  $('ver-obra').classList.toggle('brilla', obras > 0 && misTurnos());
  $('ventana').classList.toggle('oculto', !abierto);
  if (abierto) {
    $('ventana').replaceChildren(
      el('header', {}, el('h2', { textContent: abierto === 'cartas' ? '🃏 Mis cartas de poder' : '🏗️ Mis propiedades' }),
        el('button', { textContent: '✖', className: 'mini sec', onclick: () => alternar(null) })),
      ...(abierto === 'cartas' ? panelCartas(yo) : panelObra(yo)));
  }
}

$('ver-cartas').onclick = () => alternar('cartas');
$('ver-obra').onclick = () => alternar('obra');
$('ver-registro').onclick = () => $('registro').classList.toggle('oculto');

export function mochila(nuevoEstado, nuevosDatos, id, mandar) {
  [estado, datos, miId, enviar] = [nuevoEstado, nuevosDatos, id, mandar];
  pintar();
}
