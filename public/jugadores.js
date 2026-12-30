// Paneles de los jugadores: se actualizan sin recrearse para poder animar el dinero.
const paneles = new Map();

function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos);
  return n;
}

function contar(nodo, hasta) {
  const desde = Number(nodo.dataset.valor ?? hasta);
  nodo.dataset.valor = hasta;
  cancelAnimationFrame(nodo.cuadro);
  const inicio = performance.now();
  const paso = (t) => {
    const p = Math.min(1, (t - inicio) / 1200);
    nodo.textContent = `S/${Math.round(desde + (hasta - desde) * p)}`;
    if (p < 1) nodo.cuadro = requestAnimationFrame(paso);
  };
  paso(inicio);
  if (desde !== hasta) {
    nodo.classList.remove('sube', 'baja');
    void nodo.offsetWidth; // reinicia la animación
    nodo.classList.add(hasta > desde ? 'sube' : 'baja');
  }
}

function crear(id) {
  const partes = {
    avatar: el('img', { className: 'avatar', alt: '' }),
    nombre: el('b'),
    dinero: el('div', { className: 'dinero' }),
    total: el('small'),
    chips: el('div', { className: 'chips' }),
    insignias: el('div', { className: 'insignias' }),
    fuera: el('button', { className: 'mini sec oculto', textContent: 'Expulsar' }),
  };
  const raiz = el('div', { className: 'jugador' },
    partes.avatar,
    el('div', { className: 'info' }, partes.nombre, partes.dinero, partes.total),
    partes.insignias, partes.chips, partes.fuera);
  raiz.dataset.jugador = id;
  raiz.title = 'Ver sus propiedades';
  return { raiz, ...partes };
}

export function pintarPaneles(estado, datos, miId, expulsar) {
  const caja = document.getElementById('jugadores');
  for (const [id, p] of paneles) {
    if (!estado.jugadores.some((j) => j.id === id)) {
      p.raiz.remove();
      paneles.delete(id);
    }
  }
  estado.jugadores.forEach((j, orden) => {
    let p = paneles.get(j.id);
    if (!p) {
      p = crear(j.id);
      paneles.set(j.id, p);
    }
    if (caja.children[orden] !== p.raiz) caja.insertBefore(p.raiz, caja.children[orden] ?? null);
    const personaje = datos.personajes.find((x) => x.id === j.personaje);
    p.raiz.style.setProperty('--color', j.color);
    p.raiz.classList.toggle('turno', orden === estado.turno && estado.fase !== 'terminado');
    p.raiz.classList.toggle('fuera', j.quebrado);
    const avatar = j.foto ?? `/imagenes/personaje_${personaje.id}.svg`;
    if (p.avatar.getAttribute('src') !== avatar) p.avatar.src = avatar;
    p.avatar.title = personaje.nombre;
    p.nombre.textContent = `${j.nombre}${j.id === miId ? ' (tú)' : j.robot ? ' · bot' : ''}`;
    contar(p.dinero, j.dinero);
    p.total.textContent = j.quebrado ? 'En bancarrota' : `Total S/${j.patrimonio}`;
    p.insignias.replaceChildren(...[
      j.carcel && 'Preso', j.pierde && 'Pierde turno', j.inmuneHasta >= estado.ronda && 'Inmune',
      j.escudo && 'Escudo', j.x2 && 'Doble', j.cartas?.length && `${j.cartas.length} ${j.cartas.length === 1 ? 'carta' : 'cartas'}`,
    ].filter(Boolean).map((t) => el('span', { textContent: t })));
    p.chips.replaceChildren(...Object.entries(estado.props).filter(([, q]) => q.dueno === j.id).map(([i, q]) => {
      const c = datos.tablero[i];
      return el('i', {
        title: c.nombre,
        textContent: q.nivel === 4 ? 'H' : q.nivel || '',
        style: `background:${c.tipo === 'calle' ? datos.grupos[c.grupo] : '#607d8b'}`,
      });
    }));
    const ausente = !j.conectado && !j.quebrado && estado.anfitrion === miId;
    p.fuera.classList.toggle('oculto', !ausente);
    p.fuera.onclick = () => expulsar(j.id);
  });
}
