# Magnate Inca

Juego de mesa multijugador (2 a 6 jugadores) para comprar las provincias y lugares emblemáticos del Cusco y dejar en bancarrota a tus amigos. Tablero 3D en el navegador.

## Cómo jugar

Solo la PC anfitriona necesita [Node.js](https://nodejs.org) 18 o superior (descarga las librerías 3D) y [Rust](https://rustup.rs) (el servidor).

1. Doble clic en `iniciar.bat` (o `npm install` y `npm start`).
2. El anfitrión abre `http://localhost:3000`.
3. Los demás, en la misma red (Wi-Fi o cable), abren la dirección `http://IP:3000` que muestra la ventana negra.

Si Windows pregunta por el firewall, permite el acceso en redes privadas.

Con un cable Ethernet directo entre dos PCs, usa la IP que aparece junto a "Ethernet".

## Salas, cuentas y partidas guardadas

- **Código de sala:** cada código es una mesa aparte. Sin código se usa la sala principal.
- **Contraseña (opcional):** la primera vez crea la cuenta; después permite volver a tu sitio y aparecer en el ranking. Viaja sin cifrar en la red local: no uses una importante.
- **Foto de perfil (opcional):** se pone en la sala de espera; con cuenta, se recuerda para las siguientes partidas.
- **Propiedades y tratos:** en "Mis propiedades" se construye, vende, hipoteca (el banco presta la mitad) y redime (préstamo + 10 %). Al hacer clic en la tarjeta de un jugador se ve lo que tiene y se le puede proponer un trato.
- **Chat y vista 2D:** la sala tiene chat de texto; las ofertas de trato y su respuesta las ven todos. El botón "Vista 2D" muestra el tablero plano, que se puede girar.
- **Ruleta:** porciones fijas, del tamaño de su probabilidad (30 % ganas, 25 % pierdes, 20 % ventajas, 15 % minijuegos, 10 % caos). Se ajustan en `backend/datos/juego.json` (campo `peso`, deben sumar 100).
- **Dados:** el anfitrión elige 2 dados de 6, 2 de 8, 3 tetraedros, 1 dodecaedro o 1 icosaedro. Dobles = todos iguales (con un dado, la cara más alta); tres seguidos mandan a la cárcel. El turno pasa solo: lo que quieras hacer (construir, viajar, tratos) se hace antes de tirar.
- **Guardado:** todo queda en `magnate.db`. Si cierras el servidor, la partida continúa al volver a abrirlo.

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
- Al deber renta puedes retar al dueño a una **ruleta rusa de cuetón** (1 reto por partida): si pierde él, no pagas; si pierdes tú, pagas el doble.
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
| `backend/datos/juego.json` | Lugares, precios, personajes, cartas y ruleta |
| `backend/imagenes/` | Ilustración de cada casilla (pega una foto `jpg`, `png` o `webp` con el mismo nombre que el `.svg`, reinicia y se usa la foto) |
| `backend/src/juego.rs` | Reglas |
| `backend/src/actividades.rs`, `cartas.rs`, `robot.rs` | Ruleta y minijuegos, cartas de poder, robots |
| `backend/src/servidor.rs` | Salas y conexión con los navegadores |
| `backend/src/db.rs` | Base de datos |
| `public/` | Interfaz y tablero 3D |
| `backend/tests/` | Pruebas (`npm test`) |

En Windows sin Visual Studio C++ se compila con MSYS2: `cargo +stable-x86_64-pc-windows-gnu` y `C:\msys64\ucrt64\bin` en el PATH.

## Pendiente

- Música y más sonidos
- Más minijuegos
- Intercambios entre jugadores
- Jugar por internet

## Estadísticas

Cada partida registra lo que pasa (caídas, compras, rentas, cartas, minijuegos, quién gana).
Se ven en `/estadisticas.html`. Para probar el equilibrio con partidas solo de robots:

```powershell
npm run simular -- 300
```
