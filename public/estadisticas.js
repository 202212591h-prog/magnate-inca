const $ = (id) => document.getElementById(id);
const nodo = (tipo, texto) => Object.assign(document.createElement(tipo), texto === undefined ? {} : { textContent: texto });
const pct = (n) => (n === null ? '—' : `${n}%`);
const soles = (n) => `${n < 0 ? '−' : ''}S/${Math.abs(n)}`;
const NOMBRES = { toques: 'Dedos rápidos', carrera: 'Carrera de cuyes', duelo: 'Ruleta rusa (quien reta)', carta: 'Casilla', ruleta: 'Ruleta', poder: 'Poder' };

function seccion(titulo, explicacion, columnas, filas) {
  const fila = (celdas, tipo) => {
    const tr = nodo('tr');
    tr.append(...celdas.map((c) => nodo(tipo, String(c))));
    return tr;
  };
  const tabla = nodo('table');
  tabla.append(fila(columnas, 'th'), ...filas.map((f) => fila(f, 'td')));
  const caja = nodo('div');
  caja.className = 'tabla';
  caja.append(filas.length ? tabla : nodo('p', 'Todavía no hay datos.'));
  const s = nodo('section');
  s.append(nodo('h2', titulo), nodo('p', explicacion), caja);
  return s;
}

async function cargar(origen) {
  for (const id of ['reales', 'simuladas']) $(id).classList.toggle('activo', id === origen);
  $('resumen').textContent = 'Cargando…';
  $('contenido').replaceChildren();
  let d;
  try {
    const r = await fetch(`/api/estadisticas?origen=${origen}`);
    if (!r.ok) throw new Error(r.status);
    d = await r.json();
  } catch {
    $('resumen').textContent = 'No se pudieron leer las estadísticas.';
    return;
  }
  if (!d.partidas) {
    $('resumen').textContent = origen === 'simuladas'
      ? 'No hay simulaciones. En la carpeta del juego ejecuta: npm run simular -- 300'
      : 'Aún no hay partidas registradas. Se anotan desde ahora, al jugar.';
    return;
  }
  $('resumen').textContent = `${d.partidas} partidas, ${d.terminadas} terminadas, ${d.quiebras} quiebras.`
    + (d.terminadas < 20 ? ' Son pocas partidas: los porcentajes todavía no dicen mucho.' : '');
  $('contenido').replaceChildren(
    seccion('¿Qué grupo conviene comprar?',
      `"Gana quien compró" compara con ${pct(d.base)}, que es lo que gana un jugador cualquiera. Muy por encima: el grupo es fuerte; muy por debajo: es débil.`,
      ['Grupo', 'Gana quien compró', 'Renta por partida', 'Compras', 'Veces que caen'],
      [...d.grupos].sort((a, b) => b.rentaPorPartida - a.rentaPorPartida).map((g) => [g.nombre, pct(g.ganaComprador), soles(g.rentaPorPartida), g.compras, g.caidas])),
    seccion('Cada propiedad', 'Ordenadas por la renta que dejan en una partida promedio.',
      ['Lugar', 'Precio', 'Renta por partida', 'Cobros', 'Compras', 'Caídas'],
      [...d.casillas].sort((a, b) => b.rentaPorPartida - a.rentaPorPartida).map((c) => [c.nombre, soles(c.precio), soles(c.rentaPorPartida), c.cobros, c.compras, c.caidas])),
    seccion('Sorpresas, ruleta y poderes', 'Cambio promedio en el dinero de quien la sacó. No cuenta casas ni propiedades ganadas o perdidas.',
      ['Qué salió', 'Veces', 'Promedio'],
      [...d.sorpresas].sort((a, b) => b.veces - a.veces).map((s) => [`${NOMBRES[s.origen]}: ${s.detalle}`, s.veces, soles(s.promedio)])),
    seccion('Minijuegos y duelos', 'Con qué frecuencia gana quien participa, separando personas de robots.',
      ['Juego', 'Quién', 'Participaciones', 'Gana'],
      d.minijuegos.map((m) => [NOMBRES[m.juego] ?? m.juego, m.robot ? 'Robots' : 'Personas', m.veces, pct(m.gana)])),
    seccion('¿Desde cuándo se decide la partida?', 'De las partidas en que el líder de esa ronda terminó ganando. Si es alto muy pronto, el resto de la partida sobra.',
      ['Ronda', 'El líder gana', 'Partidas'],
      d.lider.filter((l) => l.ronda === 1 || l.ronda % 5 === 0).map((l) => [l.ronda, pct(l.acierto), l.partidas])),
  );
}

$('reales').onclick = () => cargar('reales');
$('simuladas').onclick = () => cargar('simuladas');
cargar('reales');
