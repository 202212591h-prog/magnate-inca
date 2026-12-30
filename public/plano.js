// Vista 2D: el mismo tablero en plano. Las fichas copian las posiciones del tablero 3D,
// así que avanzan casilla a casilla igual en las dos vistas.
const CARAS_DADO = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function el(clase, ...hijos) {
  const n = document.createElement('div');
  n.className = clase;
  n.append(...hijos);
  return n;
}

export function crearPlano(contenedor, { casillas, caras, lugar, borde, avisarCasilla, tocarDados }) {
  const pct = (v) => `${(v / (2 * borde)) * 100}%`;
  const centro = (x, z) => ({ left: pct(x + borde), top: pct(z + borde) });

  const tabla = el('tabla');
  const medio = el('plano-medio');
  const bandeja = el('dados');
  const total = document.createElement('b');
  total.className = 'total-dados';
  const invita = document.createElement('small');
  const nombre = document.createElement('strong');
  nombre.textContent = 'MAGNATE INCA';
  medio.append(bandeja, total, invita, nombre);
  bandeja.onclick = () => tocarDados();
  tabla.append(medio);

  const marcas = casillas.map((_, i) => {
    const l = lugar(i);
    const lateral = !l.esquina && l.lado % 2 === 1;
    const [ancho, alto] = lateral ? [l.d, l.w] : [l.w, l.d];
    const marca = el('marca');
    const obras = el('obras');
    const caja = el('casilla-plana', caras[i], marca, obras);
    Object.assign(caja.style, centro(l.x, l.z), { width: pct(ancho), height: pct(alto) });
    // Cada lado se lee desde fuera, igual que en la vista 3D.
    caja.style.transform = `translate(-50%, -50%) rotate(${[0, 90, 180, -90][l.lado]}deg)`;
    caja.addEventListener('pointermove', (e) => avisarCasilla(i, e.clientX, e.clientY));
    caja.addEventListener('pointerdown', (e) => avisarCasilla(i, e.clientX, e.clientY));
    caja.addEventListener('pointerleave', () => avisarCasilla(null));
    tabla.append(caja);
    return { caja, marca, obras };
  });

  const girar = document.createElement('button');
  girar.className = 'sec plano-girar';
  girar.textContent = 'Girar tablero';
  let giro = 0;
  girar.onclick = () => {
    giro += 90;
    tabla.style.setProperty('--giro', `${giro}deg`);
  };
  const raiz = el('plano oculto', tabla, girar);
  contenedor.append(raiz);

  function medir() {
    const { clientWidth: w, clientHeight: h } = contenedor;
    const lado = Math.max(280, Math.min(h - 16, w > 900 ? w - 520 : w - 8));
    tabla.style.width = tabla.style.height = `${lado}px`;
  }
  addEventListener('resize', medir);

  const fichas = new Map();
  const rotulo = el('rotulo-turno');
  tabla.append(rotulo);
  const tuyo = el('rotulo-turno', 'Tú');
  tabla.append(tuyo);
  let jugadores = [];
  let pintados = '';

  return {
    mostrar(si) {
      raiz.classList.toggle('oculto', !si);
      if (si) medir();
    },
    actualizar(estado) {
      jugadores = estado.jugadores;
      const activo = estado.fase === 'sala' || estado.fase === 'terminado' ? null : jugadores[estado.turno];
      marcas.forEach(({ caja, marca, obras }, i) => {
        caja.classList.toggle('activa', activo?.pos === i);
        caja.style.setProperty('--turno', activo?.color ?? 'transparent');
        const p = estado.props[i];
        const dueno = p && jugadores.find((j) => j.id === p.dueno);
        marca.className = dueno ? `marca puesta${p.hipotecada ? ' hipotecada' : ''}` : 'marca';
        marca.style.setProperty('--color', dueno?.color ?? 'transparent');
        marca.textContent = dueno ? (p.hipotecada ? 'Hipotecada' : dueno.nombre) : '';
        const nivel = p?.nivel ?? 0;
        obras.replaceChildren(...Array.from({ length: nivel === 4 ? 1 : nivel }, () => el(nivel === 4 ? 'hotel' : 'casita')));
      });
    },
    cuadro(piezas, valores, turnoId, meToca, yoId, rodando, caras) {
      for (const [id, ficha] of fichas) {
        if (!piezas.has(id)) {
          ficha.remove();
          fichas.delete(id);
        }
      }
      for (const [id, pieza] of piezas) {
        const j = jugadores.find((x) => x.id === id);
        if (!j) continue;
        let ficha = fichas.get(id);
        if (!ficha) {
          ficha = document.createElement('img');
          ficha.alt = '';
          fichas.set(id, ficha);
          tabla.append(ficha);
        }
        const foto = j.foto ?? `/imagenes/personaje_${j.personaje}.svg`;
        if (ficha.getAttribute('src') !== foto) ficha.src = foto;
        ficha.title = j.nombre;
        ficha.className = `ficha-plana${id === turnoId ? ' turno' : ''}${j.carcel > 0 ? ' preso' : ''}`;
        ficha.style.borderColor = j.color;
        const { x, y, z } = pieza.grupo.position;
        Object.assign(ficha.style, centro(x, z), { width: `${pieza.tamano}%` });
        ficha.style.setProperty('--salto', 1 + y * 0.3);
        if (id === turnoId) {
          rotulo.textContent = j.nombre;
          rotulo.style.background = j.color;
          Object.assign(rotulo.style, centro(x, z), { marginTop: `-${pieza.tamano / 2 + 0.4}%` });
        }
      }
      rotulo.hidden = !piezas.has(turnoId);
      // Mi ficha se marca siempre, aunque no sea mi turno.
      const mia = piezas.get(yoId);
      tuyo.hidden = !mia || yoId === turnoId;
      if (!tuyo.hidden) {
        const { x, z } = mia.grupo.position;
        tuyo.style.background = jugadores.find((j) => j.id === yoId)?.color ?? '#2b2621';
        Object.assign(tuyo.style, centro(x, z), { marginTop: `-${mia.tamano / 2 + 0.4}%` });
      }
      // Mientras ruedan, los números cambian; al caer muestran el resultado.
      const vistos = rodando ? valores.map(() => 1 + Math.floor(Math.random() * caras)) : valores;
      const marca = `${caras}:${rodando ? Math.floor(performance.now() / 90) : valores}`;
      if (marca !== pintados) {
        pintados = marca;
        bandeja.classList.toggle('rodando', rodando);
        bandeja.replaceChildren(...vistos.map((v) => {
          const dado = el(`dado d${caras}`);
          if (caras === 6) dado.append(...Array.from({ length: 9 }, (_, p) => el(CARAS_DADO[v].includes(p) ? 'punto' : 'hueco')));
          else dado.textContent = v;
          return dado;
        }));
        const suma = valores.reduce((a, b) => a + b, 0);
        total.textContent = rodando || valores.length < 2 ? '' : `Total ${suma}`;
      }
      medio.classList.toggle('me-toca', meToca);
      invita.textContent = meToca ? 'Toca los dados' : '';
    },
  };
}
