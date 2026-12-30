//! Ajustes de la partida y cartas de poder.

use crate::datos::DATOS;
use crate::juego::{error, CartaPoder, Fase, Game, Resultado};
use serde_json::{json, Value};

pub const RECARGA: u32 = 4;

impl Game {
    pub fn configurar(&mut self, clave: &str, valor: &Value) -> Resultado {
        if self.fase != Fase::Sala {
            return error("Los ajustes se cambian antes de empezar");
        }
        if !DATOS.opciones.get(clave).is_some_and(|o| o.contains(valor)) {
            return error("Ajuste inválido");
        }
        let numero = valor.as_u64().unwrap_or(0);
        match clave {
            "maximo" if (numero as usize) < self.jugadores.len() => return error("Ya hay más jugadores que eso"),
            "maximo" => self.config.maximo = numero as usize,
            "dinero" => self.config.dinero = numero as i64,
            "rondas" => self.config.rondas = numero as u32,
            "cartas" => self.config.cartas = numero as usize,
            "uso" => self.config.uso = valor.as_str().unwrap_or("una").to_string(),
            "dados" => self.config.dados = valor.as_str().unwrap_or("2d6").to_string(),
            _ => return error("Ajuste inválido"),
        }
        Ok(())
    }

    pub fn aplicar_ajustes(&mut self) {
        self.max_rondas = self.config.rondas;
        for j in &mut self.jugadores {
            j.dinero = self.config.dinero;
            let mut bolsa: Vec<&String> = DATOS.poderes.keys().filter(|k| *k != "cambio").collect();
            j.cartas = (0..self.config.cartas.min(bolsa.len()))
                .map(|_| CartaPoder { id: bolsa.remove(self.azar.indice(bolsa.len())).clone(), desde: 1 })
                .collect();
        }
    }

    /// Motivo por el que no se puede usar la carta, o None si se puede.
    pub fn traba_carta(&self, j: usize, indice: usize) -> Option<String> {
        let Some(carta) = self.jugadores[j].cartas.get(indice) else {
            return Some("No tienes esa carta".into());
        };
        if !matches!(self.fase, Fase::Tirar | Fase::Fin) {
            return Some("Ahora no puedes usar cartas".into());
        }
        if carta.desde > self.ronda {
            return Some(format!("Se recarga en la ronda {}", carta.desde));
        }
        if carta.id == "demoler" && self.casas_rivales(j).is_empty() {
            return Some("Ningún rival tiene casas".into());
        }
        None
    }

    fn casas_rivales(&self, j: usize) -> Vec<usize> {
        self.props
            .iter()
            .filter(|(_, p)| {
                p.dueno != self.jugadores[j].id && p.nivel > 0 && self.indice(&p.dueno).is_some_and(|d| !self.inmune(d))
            })
            .map(|(i, _)| *i)
            .collect()
    }

    pub(crate) fn usar_carta(&mut self, j: usize, indice: usize) -> Resultado {
        let id = self.jugadores[j].cartas.get(indice).map(|c| c.id.clone()).unwrap_or_default();
        let antes = self.jugadores[j].dinero;
        self.jugar_poder(j, indice)?;
        let cambio = self.jugadores[j].dinero - antes;
        self.anota("poder", j, None, cambio, id);
        Ok(())
    }

    fn jugar_poder(&mut self, j: usize, indice: usize) -> Resultado {
        if let Some(traba) = self.traba_carta(j, indice) {
            return Err(traba);
        }
        let id = self.jugadores[j].cartas[indice].id.clone();
        let Some(poder) = DATOS.poderes.get(&id) else { return error("Esa carta ya no existe") };
        if self.config.uso == "recarga" {
            self.jugadores[j].cartas[indice].desde = self.ronda + RECARGA;
        } else {
            self.jugadores[j].cartas.remove(indice);
        }
        let texto = format!("Usa la carta {}: {}", poder.nombre, poder.texto);
        self.anunciar(j, &poder.icono, &texto, "poder", "");
        match id.as_str() {
            "inmunidad" => self.dar_inmunidad(j),
            "x2" => self.jugadores[j].x2 += 1,
            "casa" => self.casa_gratis(j),
            "cambio" => {
                // Tras elegir rival, el jugador todavía tiene que tirar.
                self.vuelve_a_tirar |= self.fase == Fase::Tirar;
                self.fase = Fase::Elegir;
            }
            "demoler" => {
                let casas = self.casas_rivales(j);
                let i = casas[self.azar.indice(casas.len())];
                if let Some(p) = self.props.get_mut(&i) {
                    p.nivel -= 1;
                }
                self.avisar(json!({ "tipo": "demoler", "casillas": [i] }));
                self.log(format!("Cae una casa en {}", DATOS.tablero[i].nombre));
            }
            "robo" => {
                let Some(rico) = self.por_dinero(self.rivales(j)).first().copied() else { return Ok(()) };
                if self.inmune(rico) {
                    let nombre = self.jugadores[rico].nombre.clone();
                    self.log(format!("{nombre} tiene inmunidad y no le roban"));
                    return Ok(());
                }
                let monto = self.jugadores[rico].dinero.min(150);
                self.jugadores[rico].dinero -= monto;
                self.jugadores[j].dinero += monto;
            }
            _ => {}
        }
        Ok(())
    }
}
