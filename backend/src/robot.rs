//! Jugadores controlados por la computadora. Usan las mismas acciones y reglas que las personas.

use crate::datos::{DATOS, FIANZA};
use crate::juego::{precio, Azar, Fase, Game};
use crate::tratos::Trato;
use serde_json::{json, Value};

const RESERVA: i64 = 150; // dinero que un robot intenta no gastar
const PAUSA: u64 = 2600; // ms de espera para que se vea lo que hace

/// Devuelve las acciones (idRobot, accion) que corresponden ahora.
/// `quieto`: ms transcurridos desde la última jugada.
pub fn jugadas_de_robots(juego: &Game, quieto: u64, azar: &mut Azar) -> Vec<(String, Value)> {
    let robots: Vec<usize> = juego.vivos().into_iter().filter(|&i| juego.jugadores[i].robot).collect();
    if robots.is_empty() {
        return Vec::new();
    }
    let id = |i: usize| juego.jugadores[i].id.clone();

    if juego.fase == Fase::Reto {
        let Some(reto) = &juego.reto else { return Vec::new() };
        if reto.clase == "toques" {
            // Un toque por latido (el juego a veces les cuenta doble): unos 6 por segundo.
            return robots.into_iter().map(|r| (id(r), json!({ "tipo": "toque" }))).collect();
        }
        if reto.ganador_cuy.is_some() {
            return Vec::new();
        }
        let mut apuestas = Vec::new();
        for r in robots {
            if !reto.apuestas.contains_key(&juego.jugadores[r].id) && azar.siguiente() < 0.15 {
                apuestas.push((id(r), json!({ "tipo": "apostar", "cuy": azar.indice(DATOS.cuyes.len()) })));
            }
        }
        return apuestas;
    }
    if quieto < PAUSA {
        return Vec::new();
    }

    if juego.fase == Fase::Duelo {
        let tirador = juego.ruso.as_ref().filter(|r| r.perdedor.is_none()).and_then(|r| {
            robots.iter().find(|&&i| juego.jugadores[i].id == r.turno)
        });
        return tirador.map(|&r| (id(r), json!({ "tipo": "jalar" }))).into_iter().collect();
    }

    if juego.fase == Fase::Subasta {
        let Some(s) = &juego.subasta else { return Vec::new() };
        let limite = precio(s.casilla) * 9 / 10;
        let minima = juego.siguiente_puja(10);
        let postor = robots.iter().copied().find(|&r| {
            let j = &juego.jugadores[r];
            s.lider.as_ref() != Some(&j.id)
                && s.vendedor.as_ref() != Some(&j.id)
                && minima <= limite
                && (s.lider.is_none() || minima > s.monto)
                && j.dinero - minima >= RESERVA
        });
        let Some(postor) = postor else { return Vec::new() };
        let alta = juego.siguiente_puja(50);
        let extra = if alta <= limite && juego.jugadores[postor].dinero - alta >= RESERVA { 50 } else { 10 };
        return vec![(id(postor), json!({ "tipo": "pujar", "monto": extra }))];
    }

    // Ofertas para un robot: acepta solo si sale ganando.
    if juego.se_puede_tratar() {
        if let Some((t, r)) = juego.tratos.iter().find_map(|t| robots.iter().find(|&&r| juego.jugadores[r].id == t.para).map(|&r| (t, r))) {
            let conviene = le_conviene(juego, t, r);
            return vec![(id(r), json!({ "tipo": "responder", "num": t.num, "aceptar": conviene }))];
        }
    }

    let t = juego.turno;
    let Some(j) = juego.actual().filter(|j| j.robot) else { return Vec::new() };
    let hacer = |accion: Value| vec![(j.id.clone(), accion)];
    let obra = juego
        .suyas(t)
        .into_iter()
        .find(|&i| juego.traba_obra(t, i).is_none() && j.dinero - juego.costo_casa(i) >= RESERVA);

    // De vez en cuando usan sus cartas de poder.
    let poder = (0..j.cartas.len()).find(|&i| juego.traba_carta(t, i).is_none());
    if let Some(indice) = poder {
        if azar.siguiente() < 0.25 {
            return hacer(json!({ "tipo": "carta", "indice": indice }));
        }
    }

    match juego.fase {
        Fase::Tirar if j.carcel > 0 && (j.pases > 0 || j.dinero >= FIANZA + 300) => hacer(json!({ "tipo": "fianza" })),
        Fase::Tirar => hacer(json!({ "tipo": "tirar" })),
        Fase::Comprar => {
            let tipo = if j.dinero - precio(j.pos) >= RESERVA { "comprar" } else { "rechazar" };
            hacer(json!({ "tipo": tipo }))
        }
        Fase::Ruleta => hacer(json!({ "tipo": "girar" })),
        Fase::Elegir => {
            let rico = juego.por_dinero(juego.rivales(t)).first().copied();
            rico.map(|r| hacer(json!({ "tipo": "elegir", "id": id(r) }))).unwrap_or_default()
        }
        Fase::Renta => {
            let grande = juego.renta.as_ref().is_some_and(|r| r.monto > 150);
            hacer(json!({ "tipo": if j.duelos > 0 && grande { "duelo" } else { "pagar" } }))
        }
        Fase::Fin if redimir(juego, t).is_some() => hacer(json!({ "tipo": "redimir", "casilla": redimir(juego, t) })),
        Fase::Fin => match obra {
            Some(casilla) => hacer(json!({ "tipo": "construir", "casilla": casilla })),
            None => hacer(json!({ "tipo": "terminar" })),
        },
        _ => Vec::new(),
    }
}

fn redimir(juego: &Game, t: usize) -> Option<usize> {
    juego.suyas(t).into_iter().find(|&i| juego.props[&i].hipotecada && juego.jugadores[t].dinero - Game::costo_redimir(i) >= RESERVA * 2)
}

/// Compara lo que recibe con lo que entrega; completar un color vale bastante más.
fn le_conviene(juego: &Game, t: &Trato, r: usize) -> bool {
    let valor = |i: usize| if juego.props.get(&i).is_some_and(|p| p.hipotecada) { precio(i) / 2 } else { precio(i) };
    // ¿Con esas casillas, `dueno` tendría un color entero?
    let completa = |i: usize, dueno: &str, nuevas: &[usize]| {
        let grupo = DATOS.tablero[i].grupo;
        grupo.is_some()
            && (0..DATOS.tablero.len())
                .filter(|&k| DATOS.tablero[k].grupo == grupo)
                .all(|k| nuevas.contains(&k) || juego.props.get(&k).is_some_and(|p| p.dueno == dueno))
    };
    let recibe: i64 = t.doy_dinero + t.doy.iter().map(|&i| if completa(i, &t.para, &t.doy) { valor(i) * 3 / 2 } else { valor(i) }).sum::<i64>();
    let entrega: i64 = t.pido_dinero + t.pido.iter().map(|&i| if completa(i, &t.de, &t.pido) { valor(i) * 5 / 2 } else { valor(i) }).sum::<i64>();
    recibe * 10 >= entrega * 11 && juego.jugadores[r].dinero + t.doy_dinero - t.pido_dinero >= 0
}
