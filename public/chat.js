// Chat de la sala. Todo el texto se pone con textContent: nada se interpreta como HTML.
const $ = (id) => document.getElementById(id);
let sinLeer = 0;

const cerrado = () => $('chat').classList.contains('cerrado');
function titulo() {
  $('chat-titulo').textContent = sinLeer ? `Chat (${sinLeer} ${sinLeer === 1 ? 'nuevo' : 'nuevos'})` : 'Chat';
}

function linea(m) {
  const p = document.createElement('p');
  if (m.sistema) {
    p.className = 'sistema';
    p.textContent = m.texto;
  } else {
    const quien = document.createElement('b');
    quien.textContent = `${m.nombre}: `;
    quien.style.color = m.color;
    p.append(quien, m.texto);
  }
  return p;
}

function agregar(mensajes) {
  const lista = $('chat-lista');
  lista.append(...mensajes.map(linea));
  while (lista.children.length > 60) lista.firstChild.remove();
  lista.scrollTop = lista.scrollHeight;
}

export function iniciarChat(enviar) {
  if (innerWidth < 900) $('chat').classList.add('cerrado');
  $('chat-titulo').onclick = () => {
    $('chat').classList.toggle('cerrado');
    sinLeer = 0;
    titulo();
    $('chat-lista').scrollTop = $('chat-lista').scrollHeight;
  };
  $('chat-form').onsubmit = (e) => {
    e.preventDefault();
    const texto = $('chat-texto').value.trim();
    if (!texto) return;
    enviar('chat', { texto });
    $('chat-texto').value = '';
  };
}

export const chat = {
  ver(visible) { $('chat').classList.toggle('oculto', !visible); },
  cargar(lista) {
    $('chat-lista').replaceChildren();
    agregar(lista);
  },
  nuevo(mensaje) {
    agregar([mensaje]);
    if (cerrado()) {
      sinLeer += 1;
      titulo();
    }
  },
};
