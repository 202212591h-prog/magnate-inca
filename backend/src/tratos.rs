//! Tratos entre jugadores: propiedades y dinero a cambio de propiedades y dinero.

use crate::juego::{casilla, error, Fase, Game, Resultado};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Trato {
    pub num: u64,
    pub de: String,
    pub para: String,
    /// Lo que entrega quien propone.
    pub doy: Vec<usize>,
    pub doy_dinero: i64,
    /// Lo que pide a cambio.
    pub pido: Vec<usize>,
    pub pido_dinero: i64,
}

impl Game {
    /// En subastas, duelos y minijuegos no se mueve nada: hay plata comprometida.
    pub fn se_puede_tratar(&self) -> bool {
        matches!(self.fase, Fase::Tirar | Fase::Comprar | Fase::Renta | Fase::Ruleta | Fase::Elegir | Fase::Fin)
    }

    fn revisar_trato(&self, t: &Trato) -> Resultado {
        let (Some(a), Some(b)) = (self.jugador(&t.de), self.jugador(&t.para)) else { return error("Ese jugador ya no está") };
        if a.quebrado || b.quebrado || a.id == b.id {
            return error("No se puede tratar con ese jugador");
        }
        if t.doy.is_empty() && t.pido.is_empty() {
            return error("El trato debe incluir al menos una propiedad");
        }
        if t.doy_dinero < 0 || t.pido_dinero < 0 || t.doy_dinero > a.dinero || t.pido_dinero > b.dinero {
            return error("No alcanza el dinero para ese trato");
        }
        for (lista, dueno) in [(&t.doy, &t.de), (&t.pido, &t.para)] {
            for (k, &i) in lista.iter().enumerate() {
                if lista[..k].contains(&i) || self.props.get(&i).is_none_or(|p| &p.dueno != dueno) {
                    return error("Alguna propiedad ya no es de quien la ofrece");
                }
                if self.hay_casas(i) {
                    return error("Primero hay que vender las casas de ese color");
                }
            }
        }
        Ok(())
    }

    /// Cada jugador tiene como máximo una oferta pendiente: la nueva reemplaza a la anterior.
    pub(crate) fn proponer(&mut self, j: usize, a: &Value) -> Resultado {
        if !self.se_puede_tratar() {
            return error("Espera a que termine lo que está pasando");
        }
        let lista = |clave: &str| -> Vec<usize> {
            a[clave].as_array().map(|v| v.iter().filter_map(|x| x.as_u64()).map(|x| x as usize).take(40).collect()).unwrap_or_default()
        };
        let trato = Trato {
            num: self.numero(),
            de: self.jugadores[j].id.clone(),
            para: a["para"].as_str().unwrap_or("").to_string(),
            doy: lista("doy"),
            doy_dinero: a["doyDinero"].as_i64().unwrap_or(0),
            pido: lista("pido"),
            pido_dinero: a["pidoDinero"].as_i64().unwrap_or(0),
        };
        self.revisar_trato(&trato)?;
        let otro = self.jugador(&trato.para).map(|p| p.nombre.clone()).unwrap_or_default();
        self.log(format!("{} le propone un trato a {otro}", self.jugadores[j].nombre));
        self.tratos.retain(|t| t.de != trato.de);
        self.tratos.push(trato);
        Ok(())
    }

    /// Quien recibe acepta o rechaza; quien propuso puede retirarla (rechazando).
    pub(crate) fn responder(&mut self, j: usize, num: u64, aceptar: bool) -> Resultado {
        let id = self.jugadores[j].id.clone();
        let Some(k) = self.tratos.iter().position(|t| t.num == num && (t.para == id || (!aceptar && t.de == id))) else {
            return error("Ese trato ya no existe");
        };
        if !aceptar {
            let t = self.tratos.remove(k);
            let verbo = if t.de == id { "retira su oferta" } else { "rechaza el trato" };
            self.log(format!("{} {verbo}", self.jugadores[j].nombre));
            return Ok(());
        }
        if !self.se_puede_tratar() {
            return error("Espera a que termine lo que está pasando");
        }
        let t = self.tratos.remove(k);
        self.revisar_trato(&t)?;
        let (Some(a), Some(b)) = (self.indice(&t.de), self.indice(&t.para)) else { return error("Ese jugador ya no está") };
        self.jugadores[a].dinero += t.pido_dinero - t.doy_dinero;
        self.jugadores[b].dinero += t.doy_dinero - t.pido_dinero;
        for (lista, nuevo) in [(&t.doy, &t.para), (&t.pido, &t.de)] {
            for i in lista {
                if let Some(p) = self.props.get_mut(i) {
                    p.dueno = nuevo.clone();
                }
                self.log(format!("{} pasa a {}", casilla(*i).nombre, self.jugador(nuevo).map_or("", |p| &p.nombre)));
            }
        }
        self.avisar(json!({ "tipo": "trato", "de": t.de, "a": t.para }));
        Ok(())
    }
}
