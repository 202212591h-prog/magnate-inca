// Tablero, personajes y cartas. Cambia aquí nombres y precios.

export const INICIAL = 1500;
export const SUELDO = 200;
export const FIANZA = 100;
export const MAX_NIVEL = 4; // 1-3 casas, 4 = hotel

export const GRUPOS = ['#8b3a0e','#00a8f0','#f0107c','#ff7a00','#e00b16','#ffd000','#00963c','#1233c4'];

const ICONOS = {"Kuélap":"🛖","Manglares de Tumbes":"🦩","Catacaos":"👒","Torre Torre":"🗿","Pampa de Quinua":"⚔️","Cueva Lechuzas":"🦉","Arco de Tacna":"🏛️","Baños del Inca":"♨️","Chan Chan":"🏺","Señor de Sipán":"👑","Huascarán":"🏔️","Islas Uros":"⛵","Playa Máncora":"🏄","Huacachina":"🏜️","Santa Catalina":"🌋","Líneas de Nazca":"🛩️","Larcomar":"🌊","Sacsayhuamán":"🏯","Plaza del Cusco":"⛲","Valle Sagrado":"🌄","Machu Picchu":"⛰️","Terminal Norte":"🚌","Tren Central":"🚂","Puerto Iquitos":"🚤","Aeropuerto":"✈️"};
const calle = (nombre, grupo, precio) => ({ tipo: 'calle', nombre, grupo, precio, icono: ICONOS[nombre] });
const transporte = (nombre) => ({ tipo: 'transporte', nombre, precio: 200, icono: ICONOS[nombre] });

// Casillas peruanas: cada una tiene su propio efecto.
const peru = (nombre, icono, texto, efecto, valor = 0) => ({ tipo: 'peru', nombre, icono, texto, efecto, valor });
// Lugares únicos: no se compran, se subastan entre todos.
const unica = (nombre, icono, precio) => ({ tipo: 'unica', nombre, icono, precio });

// Casillas con mazo: sacan una sorpresa distinta cada vez.
const mazo = (nombre, icono, clase) => ({ tipo: clase, nombre, icono, efecto: 'mazo' });
const PERU = [
  mazo('Farándula', '📸', 'farandula'),
  unica('Vaticano', '⛪', 500),
  peru('Pollada', '🍗', '¡Pollada bailable! Cada rival te compra su tarjeta: S/30', 'cobrar', 30),
  mazo('Cofre', '🧰', 'cofre'),
  peru('Puticlub', '🍸', '¡Te quedaste en el Puticlub! Se te fue la noche: pierdes 3 turnos', 'turno', 3),
  mazo('Trébol', '🍀', 'trebol'),
  mazo('Magaly TV', '📺', 'farandula'),
  mazo('Cofre', '🧰', 'cofre'),
];

const s = (icono, texto, efecto, valor = 0) => ({ icono, texto, efecto, valor });
export const MAZOS = {
  farandula: [
    s('📸', '¡Magaly te ampayó! Del roche pierdes un turno', 'turno'),
    s('📺', '¡Magaly te ampayó! Pagas S/150 para que no salga el video', 'pagar', 150),
    s('🍻', 'Saliste con la fingi de Charito, tomaste de más: pierdes un turno', 'turno'),
    s('💃', 'Te jalaron a un reality y ganaste la competencia: S/200', 'ganar', 200),
    s('🤳', 'Tu video bailando se hizo viral: cada rival te yapea S/40', 'cobrar', 40),
    s('😭', 'Lloraste en televisión nacional y te pagaron la entrevista: S/120', 'ganar', 120),
    s('🥊', 'Te agarraste a golpes en un set: pagas S/100 de reparación', 'pagar', 100),
    s('🕶️', 'Te escondiste de los reporteros: retrocedes 3 casillas', 'retroceder', 3),
    s('⚽', 'Conociste a CR7: vendes 2 casas para seguirlo (si no tienes, no pierdes nada)', 'vender2'),
    s('🐐', 'Messi te firmó la camiseta y la rematas en S/300', 'ganar', 300),
    s('🇵🇪', '¡Ganó la selección! Todo el barrio celebra: cada jugador recibe S/100', 'todos', 100),
    s('📋', 'Armaste tu viaje al Mundial y Perú no clasificó: pierdes S/150', 'pagar', 150),
  ],
  cofre: [
    s('💰', 'El cofre tenía el tesoro de Atahualpa: S/300', 'ganar', 300),
    s('🧿', 'Sacaste un ojo de huairuro: ¡INMUNIDAD por 2 rondas!', 'inmunidad'),
    s('🎟️', 'Encontraste un pase para salir de la cárcel', 'pase'),
    s('🧱', 'Había materiales de construcción: casa gratis', 'casa'),
    s('🕷️', 'El cofre solo tenía una araña: pagas S/60 en la posta', 'pagar', 60),
    s('💵', 'Billetes escondidos bajo el colchón: S/180', 'ganar', 180),
    s('🪙', '¡10 000 intis! Lástima que hoy valen un céntimo. Te damos S/1 por pena', 'ganar', 1),
    s('🏁', 'El cofre tenía un mapa que solo lleva a la Salida', 'inicio'),
    s('🧦', 'El cofre tenía medias viejas. Pagas S/40 de lavandería', 'pagar', 40),
  ],
  trebol: [
    s('🧿', '¡Qué suerte! INMUNIDAD por 2 rondas', 'inmunidad'),
    s('✖️', 'Trébol de la suerte: tu próxima renta cobrada vale doble', 'x2'),
    s('🍀', 'Te ganaste la Tinka chica: S/250', 'ganar', 250),
    s('🏁', 'El viento se llevó tu trébol: corres tras él hasta la Salida', 'inicio'),
    s('🐄', 'Una vaca se comió tu trébol: pierdes un turno', 'turno'),
    s('🥲', 'Era de tres hojas, pe. Pagas S/50 por ilusionarte', 'pagar', 50),
  ],
};

// Sorpresas que aparecen de la nada al cambiar de turno.
export const FENOMENOS = [
  { id: 'nino', icono: '🌊', nombre: 'Fenómeno del Niño', texto: '¡Huaicos e inundaciones! El agua se lleva 3 propiedades al azar' },
  { id: 'plata', icono: '💸', nombre: 'Lluvia de plata', texto: '¡Aumento de sueldo para todos! Cada jugador recibe S/100' },
  { id: 'sunat', icono: '🕵️', nombre: 'SUNAT fiscaliza', texto: 'Le cayó fiscalización al más rico: paga S/200' },
  { id: 'bono', icono: '🎁', nombre: 'Bono del gobierno', texto: 'El que menos tiene recibe un bono de S/250' },
];

// 40 casillas: 4 esquinas y 9 casillas por lado.
const BASE = [
  { tipo: 'salida', nombre: 'Salida' },
  calle('Manglares de Tumbes', 0, 60),
  { tipo: 'ruleta', nombre: 'Ruleta' },
  calle('Catacaos', 0, 80),
  transporte('Terminal Norte'),
  calle('Torre Torre', 1, 100),
  calle('Pampa de Quinua', 1, 110),
  calle('Cueva Lechuzas', 1, 120),
  { tipo: 'visita', nombre: 'Cárcel' },
  calle('Arco de Tacna', 2, 140),
  { tipo: 'impuesto', nombre: 'SUNAT', monto: 150 },
  calle('Baños del Inca', 2, 160),
  transporte('Tren Central'),
  calle('Chan Chan', 3, 180),
  calle('Señor de Sipán', 3, 190),
  calle('Huascarán', 3, 200),
  { tipo: 'feria', nombre: 'Feria' },
  calle('Islas Uros', 4, 220),
  { tipo: 'suerte', nombre: 'Suerte' },
  calle('Playa Máncora', 4, 240),
  transporte('Puerto Iquitos'),
  calle('Huacachina', 5, 260),
  calle('Santa Catalina', 5, 270),
  calle('Líneas de Nazca', 5, 280),
  { tipo: 'arresto', nombre: '¡A la cárcel!' },
  calle('Larcomar', 6, 300),
  calle('Kuélap', 6, 310),
  calle('Sacsayhuamán', 6, 320),
  transporte('Aeropuerto'),
  calle('Plaza del Cusco', 7, 350),
  calle('Valle Sagrado', 7, 370),
  calle('Machu Picchu', 7, 400),
];

export const TABLERO = [0, 1, 2, 3].flatMap((lado) => {
  const casillas = BASE.slice(lado * 8, lado * 8 + 8);
  casillas.splice(3, 0, PERU[lado * 2]);
  casillas.splice(7, 0, PERU[lado * 2 + 1]);
  return casillas;
});

export const PERSONAJES = [
  { id: 'chasqui', nombre: 'Chasqui', icono: '🏃' },
  { id: 'alpaca', nombre: 'Alpaca', icono: '🦙' },
  { id: 'puma', nombre: 'Puma', icono: '🐆' },
  { id: 'cuy', nombre: 'Cuy', icono: '🐹' },
  { id: 'oso', nombre: 'Oso andino', icono: '🐻' },
  { id: 'condor', nombre: 'Cóndor', icono: '🦅' },
];

export const COLORES = ['#ff5252', '#448aff', '#69f0ae', '#ffd740', '#e040fb', '#ff9100'];

export const CARTAS = [
  { texto: 'Ganaste la Tinka', efecto: 'dinero', monto: 200 },
  { texto: 'Vendiste picarones en la feria', efecto: 'dinero', monto: 80 },
  { texto: 'Te pusieron una papeleta', efecto: 'dinero', monto: -60 },
  { texto: 'Se malogró la combi', efecto: 'dinero', monto: -100 },
  { texto: 'Es tu cumpleaños: cada rival te regala S/40', efecto: 'cumple', monto: 40 },
  { texto: 'Invitas el pollo a la brasa: pagas S/30 a cada rival', efecto: 'cumple', monto: -30 },
  { texto: 'Avanza hasta la Salida', efecto: 'mover', destino: 0 },
  { texto: 'Viaje de fin de semana a Sacsayhuamán', efecto: 'mover', destino: 'Sacsayhuamán' },
  { texto: 'Retrocede 3 casillas', efecto: 'retroceder', pasos: 3 },
  { texto: 'Te confundieron con otra persona: a la cárcel', efecto: 'carcel' },
  { texto: 'Tienes un tío juez: guarda este pase para salir de la cárcel', efecto: 'pase' },
  { texto: 'SABOTAJE: se derrumba una casa del rival más rico', efecto: 'derrumbe' },
  { texto: 'SABOTAJE: le quitas la mitad del sueldo (S/100) al rival más rico', efecto: 'robo', monto: 100 },
  { texto: 'SABOTAJE: te quedas una ciudad suelta del rival más rico pagando la mitad', efecto: 'expropiar' },
];

export const EVENTOS = [
  { id: 'turismo', nombre: 'Temporada alta', texto: 'Las rentas suben 50% durante esta ronda' },
  { id: 'paro', nombre: 'Paro de transportistas', texto: 'Los transportes no cobran durante esta ronda' },
  { id: 'huayco', nombre: 'Huayco', texto: 'Una ciudad con casas pierde un nivel' },
  { id: 'gratificacion', nombre: 'Gratificación', texto: 'Todos reciben S/150' },
  { id: 'apagon', nombre: 'Apagón', texto: 'Nadie puede construir durante esta ronda' },
];
