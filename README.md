# Magnate Inca

Juego de mesa multijugador (2 a 6 jugadores) para comprar ciudades del Perú y dejar en bancarrota a tus amigos. Tablero 3D en el navegador.

## Cómo jugar

Necesitas [Node.js](https://nodejs.org) 18 o superior **solo en la PC anfitriona**.

1. Doble clic en `iniciar.bat` (o `npm install` y `npm start`).
2. El anfitrión abre `http://localhost:3000`.
3. Los demás, en la misma red (Wi-Fi o cable), abren la dirección `http://IP:3000` que muestra la ventana negra.

Si Windows pregunta por el firewall, permite el acceso en redes privadas.

Con un cable Ethernet directo entre dos PCs, usa la IP que aparece junto a "Ethernet".

## Robots

En la sala, el anfitrión puede agregar robots para jugar solo o completar el grupo. Los personajes son solo apariencia: nadie tiene ventajas.

## Antes de empezar

El anfitrión (la PC que tiene el juego) elige máximo de jugadores, dinero inicial, rondas, cuántas cartas de poder recibe cada uno y si se gastan o se recargan. En la sala está el enlace para invitar.

## Casillas especiales

El Vaticano no se compra: al caer libre se subasta entre todos, y su dueño puede construir sin juntar color. En el Puticlub pierdes 3 turnos.

En las subastas el banco abre a mitad de precio (un dueño, al precio completo) y nadie puede ofrecer más de 1.5 veces su valor.

## Transportes y cárcel

Los 4 transportes cuestan S/200 y cobran S/25, 50, 100 o 200 según cuántos tenga su dueño. Al caer en uno puedes viajar a otro.

De la cárcel sales pagando S/100, usando un pase o sacando dobles.

## Turnos

Toca los dados para lanzarlos. Hay 40 segundos por acción; si nadie responde, el juego avanza solo (y en 10 segundos a partir de la segunda ausencia seguida).

Puedes subastar tus ciudades sin casas con el botón 🔨.

## Reglas principales

- Cada jugador empieza con S/1500 y cobra S/200 al pasar por la Salida.
- Si no compras una ciudad, se subasta entre todos.
- Con todas las ciudades de un color puedes construir casas y un hotel.
- Al deber renta puedes retar al dueño a una **ruleta rusa de cuetón** (2 retos por partida): si pierde él, no pagas; si pierdes tú, pagas el doble.
- **Casillas especiales:** Farándula y Magaly TV, cofres, trébol, pollada y el Puticlub.
- **Inmunidad:** durante 2 rondas no pagas rentas ni castigos.
- Cartas de **sabotaje** contra el rival más rico.
- **Ruleta de actividades** (casillas Ruleta y Feria): premios, multas, casa o ciudad gratis, Robin Hood y más.
- **Minijuegos para todos**: Dedos rápidos y Carrera de cuyes (premio S/200).
- **Destino**: una ruleta te manda a una ciudad al azar.
- Impuestos y fianzas van al pozo de la Feria.
- La partida termina cuando queda un jugador, o a las 30 rondas (gana el de mayor patrimonio).

## Archivos

| Archivo | Contenido |
|---|---|
| `server/data.js` | Ciudades, precios, personajes, cartas y eventos |
| `server/game.js` | Reglas |
| `server/actividades.js` | Ruletas y minijuegos |
| `server/index.js` | Servidor |
| `public/` | Interfaz y tablero 3D |
| `test/simular.js` | Prueba automática (`npm test`) |

## Pendiente

- Música y más sonidos
- Más minijuegos
- Intercambios entre jugadores
- Jugar por internet
