// Sonidos, dinero flotante y confeti.
let audio;
function tono(f, d = 0.12, v = 0.07, tipo = 'triangle', retraso = 0) {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime + retraso;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = tipo;
    o.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + d);
  } catch { /* sin audio */ }
}

let previo = null;

export function efectos(estado) {
  const antes = previo;
  previo = {
    tirada: estado.tirada,
    fase: estado.fase,
    dinero: Object.fromEntries(estado.jugadores.map((j) => [j.id, j.dinero])),
  };
  if (!antes) return;

  if (estado.tirada !== antes.tirada) {
    for (let k = 0; k < 7; k++) tono(140 + Math.random() * 200, 0.05, 0.08, 'square', k * 0.09);
  }
  estado.jugadores.forEach((j, orden) => {
    const dif = j.dinero - (antes.dinero[j.id] ?? j.dinero);
    if (!dif) return;
    const n = document.createElement('div');
    n.className = `flotante ${dif > 0 ? 'gana' : 'pierde'}`;
    n.textContent = `${dif > 0 ? '+' : '−'}S/${Math.abs(dif)}`;
    n.style.top = `${30 + orden * 56}px`;
    document.body.append(n);
    setTimeout(() => n.remove(), 1800);
    if (dif > 0) { tono(880, 0.1); tono(1320, 0.18, 0.07, 'triangle', 0.09); } else { tono(300, 0.15, 0.07, 'sawtooth'); tono(200, 0.25, 0.07, 'sawtooth', 0.12); }
  });
  if (estado.fase === 'terminado' && antes.fase !== 'terminado') {
    [523, 659, 784, 1046].forEach((f, k) => tono(f, 0.4, 0.1, 'triangle', k * 0.16));
    confeti();
  }
}

function confeti() {
  const c = document.getElementById('confeti');
  c.width = innerWidth;
  c.height = innerHeight;
  const g = c.getContext('2d');
  const colores = ['#ff5252', '#ffd740', '#69f0ae', '#448aff', '#e040fb'];
  const papeles = Array.from({ length: 220 }, () => ({
    x: Math.random() * c.width, y: -Math.random() * c.height, v: 2 + Math.random() * 4,
    a: Math.random() * 6, color: colores[Math.floor(Math.random() * colores.length)],
  }));
  const inicio = performance.now();
  (function cuadro(t) {
    g.clearRect(0, 0, c.width, c.height);
    if (t - inicio > 6000) return;
    for (const p of papeles) {
      p.y += p.v;
      p.a += 0.1;
      g.fillStyle = p.color;
      g.fillRect(p.x + Math.sin(p.a) * 20, p.y, 9, 6 + Math.sin(p.a) * 4);
    }
    requestAnimationFrame(cuadro);
  })(inicio);
}
