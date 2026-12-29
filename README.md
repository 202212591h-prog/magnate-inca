# Magnate Inca

Juego de mesa multijugador (2 a 6 jugadores) para comprar ciudades del Perú y dejar en bancarrota a tus amigos. Tablero 3D en el navegador.

## Cómo jugar

Necesitas [Node.js](https://nodejs.org) 18 o superior **solo en la PC anfitriona**.

1. Doble clic en `iniciar.bat` (o `npm install` y `npm start`).
2. El anfitrión abre `http://localhost:3000`.
3. Los demás, en la misma red (Wi-Fi o cable), abren la dirección `http://IP:3000` que muestra la ventana negra.

Si Windows pregunta por el firewall, permite el acceso en redes privadas.

Con un cable Ethernet directo entre dos PCs, usa la IP que aparece junto a "Ethernet".

## Reglas principales

- Cada jugador empieza con S/1500 y cobra S/200 al pasar por la Salida.
- Si no compras una ciudad, se subasta entre todos.
- Con todas las ciudades de un color puedes construir casas y un hotel.
- Al deber renta puedes retar a un **duelo de dados** (2 por partida): ganas y no pagas, pierdes y pagas el doble.
- Cartas de **sabotaje** contra el rival más rico.
- Cada 3 rondas hay un **evento** (huayco, paro, apagón, temporada alta, gratificación).
- Impuestos y fianzas van al pozo de la Feria.
- La partida termina cuando queda un jugador, o a las 30 rondas (gana el de mayor patrimonio).

## Archivos

| Archivo | Contenido |
|---|---|
| `server/data.js` | Ciudades, precios, personajes, cartas y eventos |
| `server/game.js` | Reglas |
| `server/index.js` | Servidor |
| `public/` | Interfaz y tablero 3D |
| `test/simular.js` | Prueba automática (`npm test`) |

## Pendiente

- Sonidos y música
- Minijuegos
- Intercambios entre jugadores
- Jugar por internet
