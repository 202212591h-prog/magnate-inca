# Magnate Inca

Juego de mesa multijugador (2 a 6 jugadores) para comprar las provincias y lugares emblemáticos del Cusco y dejar en bancarrota a tus amigos. Tablero 3D en el navegador, con vista 2D, y servidor en Rust (Axum + SQLite).

## Cómo jugar

Solo la PC anfitriona necesita [Node.js](https://nodejs.org) 18 o superior (descarga las librerías 3D) y [Rust](https://rustup.rs) (el servidor).

1. Doble clic en `iniciar.bat` (o `npm install` y `npm start`). La primera vez tarda más porque compila el servidor.
2. El anfitrión abre `http://localhost:3000`.
3. Los demás, en la misma red (Wi-Fi o cable), abren la dirección `http://IP:3000` que muestra la ventana negra.

Si Windows pregunta por el firewall, permite el acceso en redes privadas. Con un cable Ethernet directo entre dos PCs, usa `iniciar-cable.bat`.

En Windows sin Visual Studio C++ se compila con MSYS2 (`C:\msys64\ucrt64\bin\gcc.exe` y la herramienta `stable-x86_64-pc-windows-gnu` de Rust); `iniciar.mjs` lo detecta solo.

## Salas, cuentas y partidas guardadas

- **Código de sala:** cada código es una mesa aparte. Sin código se usa la sala principal.
- **Contraseña (opcional):** la primera vez crea la cuenta; después permite volver a tu sitio y aparecer en el ranking. Viaja sin cifrar en la red local: no uses una importante.
- **Foto de perfil (opcional):** se pone en la sala de espera; con cuenta, se recuerda para las siguientes partidas.
- **Guardado:** todo queda en `magnate.db`. Si cierras el servidor, la partida continúa al volver a abrirlo.

## Antes de empezar

El anfitrión elige máximo de jugadores, dinero inicial, rondas (15, 30 o 50), dados, cuántas cartas de poder recibe cada uno y si se gastan o se recargan cada 4 rondas. También puede agregar robots. En la sala está el enlace para invitar.

## Reglas principales

- Cada jugador empieza con S/1500 y cobra S/200 al pasar por la Salida.
- Si no compras un lugar, se subasta entre todos. El banco abre a mitad de precio (un dueño, al precio completo) y nadie puede ofrecer más de 1.5 veces su valor.
- Con todos los lugares de un color puedes construir casas y un hotel.
- **Paraderos** (San Pedro, Limacpampa, Prado y Enaco): cuestan S/200 y cobran S/25, 50, 100 o 200 según cuántos tenga su dueño. Desde uno puedes viajar a otro antes de tirar.
- **El Vaticano** no pide color: al caer libre se subasta y su dueño puede construir ahí.
- **Cárcel:** sales pagando S/100, usando un pase o sacando dobles.
- **Dados:** 2 de 6 caras, 2 de 8, 3 tetraedros, 1 dodecaedro o 1 icosaedro. Dobles = todos iguales (con un dado, la cara más alta); tres seguidos mandan a la cárcel.
- **Turnos:** el turno pasa solo, así que construir, viajar o tratar se hace antes de tirar. Hay 40 segundos por acción; si nadie responde, el juego avanza (y en 10 segundos a partir de la segunda ausencia seguida).
- La partida termina cuando queda un jugador o se acaban las rondas (gana el de mayor patrimonio).

## Propiedades y tratos

En "Mis propiedades" se construye, vende, subasta, hipoteca (el banco presta la mitad) y redime (préstamo + 10 %). Al hacer clic en la tarjeta de un jugador se ve lo que tiene y se le puede proponer un trato. Las ofertas y su respuesta las ven todos, y hay chat de texto en la sala.

## Lo que no tiene el Monopoly clásico

- **Ruleta rusa de cuetón:** al deber renta puedes retar al dueño (1 reto por partida). Si pierde él, no pagas; si pierdes tú, pagas el doble.
- **Ruleta de actividades** (casillas Ruleta y Feria): premios, multas, casa o ciudad gratis, Robin Hood, Fenómeno del Niño y más. Las porciones son del tamaño de su probabilidad (30 % ganas, 25 % pierdes, 20 % ventajas, 15 % minijuegos, 10 % caos). Se ajustan en `backend/datos/juego.json` (campo `peso`, deben sumar 100).
- **Minijuegos:** Dedos rápidos (premio S/120) y Carrera de cuyes (premio S/200).
- **Cartas de poder:** inmunidad, renta doble, choro, demoler y albañil. El cambiazo de dinero solo sale en la ruleta.
- **Casillas de sorpresa:** Suerte y Cofre (como Casualidad y Arca comunal), además de Farándula, Magaly TV y Trébol.
- **Pollada** (cada rival te paga S/30), **Puticlub** (pierdes 1 turno) y **Feria** (te llevas el pozo de impuestos y fianzas).

## Estadísticas

Cada partida registra lo que pasa (caídas, compras, rentas, cartas, minijuegos, quién gana). Se ven en `http://localhost:3000/estadisticas.html` o desde la pantalla de inicio. Para probar el equilibrio con partidas solo de robots:

```powershell
npm run simular -- 300
```

Cada simulación reemplaza a la anterior y no se mezcla con las partidas jugadas.

## Archivos

| Archivo | Contenido |
|---|---|
| `backend/datos/juego.json` | Lugares, precios, personajes, cartas y ruleta |
| `backend/imagenes/` | Ilustración de cada casilla (pega una foto `jpg`, `png` o `webp` con el mismo nombre que el `.svg`, reinicia y se usa la foto) |
| `backend/src/juego.rs` | Reglas |
| `backend/src/actividades.rs`, `cartas.rs`, `tratos.rs`, `robot.rs` | Ruleta y minijuegos, cartas de poder, tratos, robots |
| `backend/src/servidor.rs` | Salas y conexión con los navegadores |
| `backend/src/db.rs` | Base de datos |
| `backend/src/estadisticas.rs`, `simulacion.rs` | Registro de partidas y simulador |
| `public/` | Interfaz y tablero 3D |
| `server/` | Servidor anterior en Node, como respaldo: no tiene las funciones nuevas |
| `backend/tests/` | Pruebas (`npm test`) |

## Pendiente

- Bajar la renta del Vaticano (en las simulaciones gana demasiado quien lo compra)
- Revisar la vista en celular
- Jugar por internet
- Música, más sonidos y más minijuegos
