// Tablero, personajes y cartas. Cambia aquí nombres y precios.

export const INICIAL = 1500;
export const SUELDO = 200;
export const FIANZA = 100;
export const MAX_NIVEL = 4; // 1-3 casas, 4 = hotel

export const GRUPOS = ['#8d5a3b', '#4fc3f7', '#ec407a', '#ff9800', '#e53935', '#fdd835', '#43a047', '#3949ab'];

const calle = (nombre, grupo, precio) => ({ tipo: 'calle', nombre, grupo, precio });
const transporte = (nombre) => ({ tipo: 'transporte', nombre, precio: 200 });

// 32 casillas: 4 esquinas y 7 casillas por lado.
export const TABLERO = [
  { tipo: 'salida', nombre: 'Salida' },
  calle('Tumbes', 0, 60),
  { tipo: 'suerte', nombre: 'Suerte' },
  calle('Piura', 0, 80),
  transporte('Terminal Norte'),
  calle('Chiclayo', 1, 100),
  calle('Trujillo', 1, 110),
  calle('Chimbote', 1, 120),
  { tipo: 'visita', nombre: 'Cárcel' },
  calle('Huaraz', 2, 140),
  { tipo: 'impuesto', nombre: 'SUNAT', monto: 150 },
  calle('Huánuco', 2, 160),
  transporte('Tren Central'),
  calle('Huancayo', 3, 180),
  calle('Ayacucho', 3, 190),
  calle('Ica', 3, 200),
  { tipo: 'feria', nombre: 'Feria' },
  calle('Cajamarca', 4, 220),
  { tipo: 'suerte', nombre: 'Suerte' },
  calle('Tarapoto', 4, 240),
  transporte('Puerto Iquitos'),
  calle('Tacna', 5, 260),
  calle('Puno', 5, 270),
  calle('Arequipa', 5, 280),
  { tipo: 'arresto', nombre: '¡A la cárcel!' },
  calle('Máncora', 6, 300),
  { tipo: 'suerte', nombre: 'Suerte' },
  calle('Cusco', 6, 320),
  transporte('Aeropuerto'),
  calle('Barranco', 7, 350),
  calle('San Isidro', 7, 370),
  calle('Miraflores', 7, 400),
];

export const PERSONAJES = [
  { id: 'chasqui', nombre: 'Chasqui', icono: '🏃', poder: 'Cobra S/100 extra al pasar por la Salida' },
  { id: 'alpaca', nombre: 'Alpaca', icono: '🦙', poder: 'Paga 20% menos de renta' },
  { id: 'puma', nombre: 'Puma', icono: '🐆', poder: 'Cobra 20% más de renta' },
  { id: 'cuy', nombre: 'Cuy', icono: '🐹', poder: 'No paga impuestos' },
  { id: 'oso', nombre: 'Oso andino', icono: '🐻', poder: 'Compra 10% más barato' },
  { id: 'condor', nombre: 'Cóndor', icono: '🦅', poder: 'Suma +2 en los duelos' },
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
  { texto: 'Viaje de fin de semana a Cusco', efecto: 'mover', destino: 27 },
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
