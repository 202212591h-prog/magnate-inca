// Iconos de línea dibujados para alertas, cartas y minijuegos.
const DIBUJOS = {
  suerte: '<rect x="14" y="8" width="36" height="48" rx="5"/><path d="M32 22l3 7 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z"/>',
  farandula: '<rect x="8" y="20" width="48" height="32" rx="6"/><circle cx="32" cy="36" r="10"/><path d="M20 20l4-7h16l4 7"/>',
  cofre: '<path d="M10 28c0-18 44-18 44 0v24H10z"/><path d="M10 30h44"/><rect x="27" y="26" width="10" height="11" rx="2"/>',
  trebol: '<circle cx="23" cy="23" r="9"/><circle cx="41" cy="23" r="9"/><circle cx="23" cy="39" r="9"/><circle cx="41" cy="39" r="9"/><path d="M32 32c0 14 4 20 12 24"/>',
  peru: '<circle cx="32" cy="32" r="23"/><path d="M32 18v18"/><circle cx="32" cy="45" r="1.5"/>',
  poder: '<path d="M36 6L16 36h14l-4 22 22-32H34z"/>',
  fenomeno: '<path d="M8 40c6-6 10-6 16 0s10 6 16 0 10-6 16 0M8 52c6-6 10-6 16 0s10 6 16 0 10-6 16 0"/><path d="M20 26a10 10 0 012-20 13 13 0 0123 5 8 8 0 01-1 15z"/>',
  carcel: '<rect x="12" y="10" width="40" height="44" rx="4"/><path d="M22 10v44M32 10v44M42 10v44"/>',
  libre: '<rect x="14" y="30" width="36" height="26" rx="5"/><path d="M22 30V20a10 10 0 0120-2"/><circle cx="32" cy="43" r="3"/>',
  obra: '<path d="M10 30L32 12l22 18M16 27v27h32V27M27 54V40h10v14"/>',
  demoler: '<path d="M10 54h44M16 54V30l16-13M32 17l5 9-6 7 7 8-4 13M44 54V34"/>',
  cambio: '<path d="M14 24h32l-9-9M50 40H18l9 9"/>',
  dinero: '<circle cx="32" cy="32" r="23"/><path d="M39 23c-3-4-13-4-13 2 0 7 14 5 14 13 0 7-11 7-15 2M32 16v32"/>',
  duelo: '<circle cx="28" cy="38" r="17"/><path d="M40 26l7-7M47 19c0-6 4-9 9-8"/><path d="M52 24l7 2M55 16l6-4"/>',
  trofeo: '<path d="M20 10h24v14a12 12 0 01-24 0zM20 14H10c0 10 5 13 11 13M44 14h10c0 10-5 13-11 13M32 36v11M22 54h20M26 47h12v7H26z"/>',
};

export function icono(nombre) {
  const caja = document.createElement('span');
  caja.className = 'icono';
  caja.innerHTML = `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DIBUJOS[nombre] ?? DIBUJOS.suerte}</svg>`;
  return caja;
}
