//! Lo que pasa en cada partida, para equilibrar el juego con datos.

use crate::datos::DATOS;
use crate::juego::Game;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Serialize)]
pub struct Evento {
    pub ronda: u32,
    /// cae, compra, renta, carta, ruleta, poder, minijuego, duelo, quiebra, ronda o fin.
    pub tipo: String,
    pub jugador: String,
    pub robot: bool,
    pub casilla: Option<usize>,
    pub monto: i64,
    pub detalle: String,
}

impl Game {
    pub(crate) fn anota(&mut self, tipo: &str, j: usize, casilla: Option<usize>, monto: i64, detalle: impl Into<String>) {
        let quien = &self.jugadores[j];
        self.eventos.push(Evento {
            ronda: self.ronda,
            tipo: tipo.into(),
            jugador: quien.id.clone(),
            robot: quien.robot,
            casilla,
            monto,
            detalle: detalle.into(),
        });
    }
}

fn grupo(i: usize) -> Option<String> {
    let c = DATOS.tablero.get(i)?;
    match c.tipo.as_str() {
        "calle" => DATOS.grupos_nombres.get(c.grupo?).cloned(),
        "transporte" => Some("Paraderos".into()),
        "unica" => Some(c.nombre.clone()),
        _ => None,
    }
}

fn porciento(parte: usize, total: usize) -> Option<usize> {
    (total > 0).then(|| (parte * 100 + total / 2) / total)
}

/// Resume los eventos, dados como (partida, evento) en el orden en que ocurrieron.
pub fn resumir(eventos: &[(String, Evento)]) -> Value {
    let mut partidas = BTreeSet::new();
    // Quién ganó cada partida terminada.
    let mut ganador: BTreeMap<&str, &str> = BTreeMap::new();
    let (mut finales, mut victorias) = (0usize, 0usize);
    for (p, e) in eventos {
        partidas.insert(p.as_str());
        if e.tipo == "fin" {
            finales += 1;
            if e.detalle == "ganó" {
                victorias += 1;
                ganador.insert(p, &e.jugador);
            }
        }
    }

    #[derive(Default)]
    struct Lugar<'a> {
        caidas: usize,
        compras: usize,
        cobros: usize,
        renta: i64,
        compradores: BTreeSet<(&'a str, &'a str)>,
    }
    let mut casillas: BTreeMap<usize, Lugar> = BTreeMap::new();
    let mut grupos: BTreeMap<String, Lugar> = BTreeMap::new();
    let mut sorpresas: BTreeMap<(&str, &str), (usize, i64)> = BTreeMap::new();
    let mut juegos: BTreeMap<(&str, bool), (usize, usize)> = BTreeMap::new();
    let mut rondas: BTreeMap<(u32, &str), Vec<(&str, i64)>> = BTreeMap::new();
    let mut quiebras = 0usize;

    for (p, e) in eventos {
        if let Some(i) = e.casilla {
            let sumar = |l: &mut Lugar<'_>| match e.tipo.as_str() {
                "cae" => l.caidas += 1,
                "compra" => l.compras += 1,
                "renta" => {
                    l.cobros += 1;
                    l.renta += e.monto;
                }
                _ => {}
            };
            sumar(casillas.entry(i).or_default());
            if let Some(g) = grupo(i) {
                let l = grupos.entry(g).or_default();
                sumar(l);
                if e.tipo == "compra" {
                    l.compradores.insert((p, &e.jugador));
                }
            }
        }
        match e.tipo.as_str() {
            "carta" | "ruleta" | "poder" => {
                let s = sorpresas.entry((&e.tipo, &e.detalle)).or_default();
                s.0 += 1;
                s.1 += e.monto;
            }
            "minijuego" | "duelo" => {
                let nombre = if e.tipo == "duelo" { "duelo" } else { e.detalle.as_str() };
                let gano = if e.tipo == "duelo" { e.detalle == "ganó" } else { e.monto > 0 };
                let m = juegos.entry((nombre, e.robot)).or_default();
                m.0 += 1;
                m.1 += usize::from(gano);
            }
            "ronda" => rondas.entry((e.ronda, p)).or_default().push((&e.jugador, e.monto)),
            "quiebra" => quiebras += 1,
            _ => {}
        }
    }

    // ¿Desde qué ronda el que va primero termina ganando?
    let mut lider: BTreeMap<u32, (usize, usize)> = BTreeMap::new();
    for ((ronda, p), lista) in &rondas {
        let (Some(g), Some(primero)) = (ganador.get(p), lista.iter().max_by_key(|x| x.1)) else { continue };
        let l = lider.entry(*ronda).or_default();
        l.0 += 1;
        l.1 += usize::from(primero.0 == *g);
    }

    let terminadas = ganador.len();
    let por_partida = |n: i64| if partidas.is_empty() { 0 } else { n / partidas.len() as i64 };
    let grupos: Vec<Value> = grupos
        .iter()
        .map(|(nombre, l)| {
            let decididas: Vec<_> = l.compradores.iter().filter(|(p, _)| ganador.contains_key(p)).collect();
            let gano = decididas.iter().filter(|(p, j)| ganador.get(p) == Some(j)).count();
            json!({ "nombre": nombre, "caidas": l.caidas, "compras": l.compras, "rentaPorPartida": por_partida(l.renta),
                "compradores": decididas.len(), "ganaComprador": porciento(gano, decididas.len()) })
        })
        .collect();
    let casillas: Vec<Value> = casillas
        .iter()
        .filter(|(i, _)| grupo(**i).is_some())
        .map(|(i, l)| {
            json!({ "nombre": DATOS.tablero[*i].nombre, "precio": DATOS.tablero[*i].precio, "caidas": l.caidas, "compras": l.compras,
                "cobros": l.cobros, "rentaPorPartida": por_partida(l.renta) })
        })
        .collect();
    let sorpresas: Vec<Value> = sorpresas
        .iter()
        .map(|((origen, detalle), (veces, total))| json!({ "origen": origen, "detalle": detalle, "veces": veces, "promedio": total / *veces as i64 }))
        .collect();
    let minijuegos: Vec<Value> = juegos
        .iter()
        .map(|((juego, robot), (veces, ganadas))| json!({ "juego": juego, "robot": robot, "veces": veces, "gana": porciento(*ganadas, *veces) }))
        .collect();
    let lider: Vec<Value> = lider.iter().map(|(r, (n, ok))| json!({ "ronda": r, "partidas": n, "acierto": porciento(*ok, *n) })).collect();

    json!({
        "partidas": partidas.len(), "terminadas": terminadas, "quiebras": quiebras,
        // Probabilidad de ganar de un jugador cualquiera: sirve para comparar.
        "base": porciento(victorias, finales),
        "grupos": grupos, "casillas": casillas, "sorpresas": sorpresas, "minijuegos": minijuegos, "lider": lider,
    })
}
