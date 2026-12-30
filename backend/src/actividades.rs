//! Ruleta de actividades y minijuegos para todos.

use crate::datos::DATOS;
use crate::juego::{casilla, error, Fase, Game, Propiedad, Resultado, Reto, Rueda};
use serde_json::json;
use std::collections::BTreeMap;

pub const TIEMPO_GIRO: u64 = 4_500;
pub const TIEMPO_TOQUES: u64 = 9_000; // incluye 3 s de cuenta regresiva
pub const TIEMPO_CARRERA: u64 = 15_000;
pub const TIEMPO_CORRIENDO: u64 = 9_000;

impl Game {
    pub(crate) fn abrir_ruleta(&mut self) {
        self.rueda = Some(Rueda {
            clase: "ruleta".into(),
            titulo: "Ruleta de actividades".into(),
            opciones: DATOS.ruleta.clone(),
            elegido: None,
            num: None,
            jugador: None,
        });
        self.fase = Fase::Ruleta;
    }

    pub(crate) fn girar(&mut self, j: usize) -> Resultado {
        if self.fase != Fase::Ruleta {
            return error("No hay ruleta para girar");
        }
        let num = self.numero();
        let nombre = self.jugadores[j].nombre.clone();
        let Some(rueda) = self.rueda.as_mut() else { return error("No hay ruleta para girar") };
        // Cada porción sale según su porcentaje.
        let total: u32 = rueda.opciones.iter().map(|o| o.peso.max(1)).sum();
        let mut punto = self.azar.siguiente() * f64::from(total);
        let elegido = rueda.opciones.iter().position(|o| {
            punto -= f64::from(o.peso.max(1));
            punto < 0.0
        });
        let elegido = elegido.unwrap_or(rueda.opciones.len() - 1);
        rueda.elegido = Some(elegido);
        let chistes = rueda.opciones[elegido].chistes.clone();
        if !chistes.is_empty() {
            rueda.opciones[elegido].texto = chistes[self.azar.indice(chistes.len())].clone();
        }
        rueda.num = Some(num);
        rueda.jugador = Some(nombre);
        self.cierra = self.ahora + TIEMPO_GIRO;
        self.fase = Fase::Girando;
        Ok(())
    }

    pub fn resolver_giro(&mut self) {
        let j = self.turno;
        let Some(op) = self.rueda.as_ref().and_then(|r| r.opciones.get(r.elegido?).cloned()) else { return };
        self.fase = Fase::Fin;
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre}: {}", op.texto));
        let antes = self.jugadores[j].dinero;
        self.premiar(j, &op);
        let cambio = self.jugadores[j].dinero - antes;
        let etiqueta = [&op.corto, &op.id, &op.texto].into_iter().find(|t| !t.is_empty()).cloned().unwrap_or_default();
        self.anota("ruleta", j, None, cambio, etiqueta);
    }

    fn premiar(&mut self, j: usize, op: &crate::datos::Sorpresa) {
        let nombre = self.jugadores[j].nombre.clone();
        if !op.efecto.is_empty() {
            return self.aplicar(j, op);
        }
        match op.id.as_str() {
            "gana100" => self.jugadores[j].dinero += 100,
            "gana250" => self.jugadores[j].dinero += 250,
            "gana500" => self.jugadores[j].dinero += 500,
            "pierde100" => self.multar(j, 100),
            "pierde200" => self.multar(j, 200),
            "menos10" => self.multar(j, self.jugadores[j].dinero / 10),
            "otra" => {
                self.otra_vez = true;
                let id = self.jugadores[j].id.clone();
                self.avisar(json!({ "tipo": "otra", "de": id }));
            }
            "remate" => self.rematar(),
            "casa" => self.casa_gratis(j),
            "terreno" => {
                let libres: Vec<usize> = (0..DATOS.tablero.len())
                    .filter(|i| casilla(*i).precio.is_some() && casilla(*i).tipo != "unica" && !self.props.contains_key(i))
                    .collect();
                if libres.is_empty() {
                    self.jugadores[j].dinero += 150;
                    self.log(format!("Ya no quedan ciudades libres: {nombre} recibe S/150"));
                } else {
                    let i = libres[self.azar.indice(libres.len())];
                    self.props.insert(i, Propiedad { dueno: self.jugadores[j].id.clone(), nivel: 0, hipotecada: false });
                    self.anota("compra", j, Some(i), 0, "gratis");
                    self.log(format!("{nombre} recibe {} gratis", casilla(i).nombre));
                }
            }
            "pachamanca" => {
                for r in self.rivales(j) {
                    if self.fase == Fase::Terminado {
                        break;
                    }
                    self.cobrar(r, 40, Some(j));
                }
            }
            "robin" => {
                let orden = self.por_dinero(self.vivos());
                let (Some(&rico), Some(&pobre)) = (orden.first(), orden.last()) else { return };
                let monto = self.jugadores[rico].dinero.min(150);
                self.jugadores[rico].dinero -= monto;
                self.jugadores[pobre].dinero += monto;
                let (a, b) = (self.jugadores[rico].nombre.clone(), self.jugadores[pobre].nombre.clone());
                self.log(format!("{a} le da S/{monto} a {b}"));
            }
            "carcel" => self.arrestar(j),
            "x2" => self.jugadores[j].x2 += 1,
            "inmunidad" => self.dar_inmunidad(j),
            "nino" => self.fenomeno_del_nino(),
            "cambiazo" => self.fase = Fase::Elegir,
            "toques" | "carrera" => self.abrir_reto(&op.id),
            _ => {}
        }
    }

    fn multar(&mut self, j: usize, monto: i64) {
        if self.inmune(j) {
            let nombre = self.jugadores[j].nombre.clone();
            return self.log(format!("La inmunidad salva a {nombre}"));
        }
        if self.cobrar(j, monto, None) {
            self.pozo += monto;
        }
    }

    pub(crate) fn elegir_cambio(&mut self, j: usize, id: &str) -> Resultado {
        if self.fase != Fase::Elegir {
            return error("No hay cambio pendiente");
        }
        let Some(otro) = self.rivales(j).into_iter().find(|&x| self.jugadores[x].id == id) else {
            return error("Elige a un rival");
        };
        let (a, b) = (self.jugadores[j].clone(), self.jugadores[otro].clone());
        self.avisar(json!({ "tipo": "cambio", "a": a.id, "b": b.id, "antesA": a.dinero, "antesB": b.dinero }));
        self.jugadores[j].dinero = b.dinero;
        self.jugadores[otro].dinero = a.dinero;
        self.log(format!("{} y {} intercambian su dinero", a.nombre, b.nombre));
        self.fase = Fase::Fin;
        Ok(())
    }

    fn abrir_reto(&mut self, clase: &str) {
        let toques = clase == "toques";
        let num = self.numero();
        self.reto = Some(Reto {
            clase: clase.into(),
            num,
            puntos: BTreeMap::new(),
            apuestas: BTreeMap::new(),
            ganador_cuy: None,
        });
        self.cierra = self.ahora + if toques { TIEMPO_TOQUES } else { TIEMPO_CARRERA };
        self.inicio_reto = self.ahora + if toques { 3000 } else { 0 };
        self.ultimo_toque.clear();
        self.fase = Fase::Reto;
    }

    pub(crate) fn toque(&mut self, j: usize) {
        let ahora = self.ahora;
        if self.fase != Fase::Reto || self.jugadores[j].quebrado || ahora < self.inicio_reto {
            return;
        }
        let id = self.jugadores[j].id.clone();
        let Some(reto) = self.reto.as_mut().filter(|r| r.clase == "toques") else { return };
        if ahora.saturating_sub(self.ultimo_toque.get(&id).copied().unwrap_or(0)) < 60 {
            return;
        }
        self.ultimo_toque.insert(id.clone(), ahora);
        let doble = self.jugadores[j].robot && self.azar.siguiente() < 0.2;
        *reto.puntos.entry(id).or_insert(0) += if doble { 2 } else { 1 };
    }

    pub(crate) fn apostar(&mut self, j: usize, cuy: usize) -> Resultado {
        let vivos: Vec<String> = self.vivos().into_iter().map(|i| self.jugadores[i].id.clone()).collect();
        let (id, quebrado) = (self.jugadores[j].id.clone(), self.jugadores[j].quebrado);
        let fase = self.fase;
        let Some(reto) = self.reto.as_mut().filter(|r| fase == Fase::Reto && r.clase == "carrera") else {
            return error("No hay carrera");
        };
        if quebrado {
            return error("Estás fuera del juego");
        }
        if reto.ganador_cuy.is_some() {
            return error("La carrera ya empezó");
        }
        if cuy >= DATOS.cuyes.len() {
            return error("Ese cuy no existe");
        }
        reto.apuestas.insert(id, cuy);
        // Cuando todos apostaron la carrera empieza antes.
        if vivos.iter().all(|x| reto.apuestas.contains_key(x)) {
            self.cierra = self.cierra.min(self.ahora + 2000);
        }
        Ok(())
    }

    fn resolver_reto(&mut self) {
        let Some(mut r) = self.reto.take() else { return };
        // Cerradas las apuestas, primero corren los cuyes y después se paga.
        if r.clase == "carrera" && r.ganador_cuy.is_none() {
            r.ganador_cuy = Some(self.azar.indice(DATOS.cuyes.len()));
            self.cierra = self.ahora + TIEMPO_CORRIENDO;
            self.reto = Some(r);
            return;
        }
        let mejor = r.puntos.values().copied().max().unwrap_or(0);
        let premio = if r.clase == "toques" { DATOS.premio_toques } else { DATOS.premio_reto };
        if let Some(cuy) = r.ganador_cuy {
            self.log(format!("¡Gana el cuy {}!", DATOS.cuyes[cuy]));
        }
        let ganadores: Vec<usize> = self
            .vivos()
            .into_iter()
            .filter(|&i| {
                let id = &self.jugadores[i].id;
                match r.ganador_cuy {
                    Some(cuy) => r.apuestas.get(id) == Some(&cuy),
                    None => mejor > 0 && r.puntos.get(id) == Some(&mejor),
                }
            })
            .collect();
        for &g in &ganadores {
            self.jugadores[g].dinero += premio;
        }
        for i in self.vivos() {
            let id = &self.jugadores[i].id;
            if r.puntos.contains_key(id) || r.apuestas.contains_key(id) {
                let monto = if ganadores.contains(&i) { premio } else { 0 };
                self.anota("minijuego", i, None, monto, r.clase.clone());
            }
        }
        if ganadores.is_empty() {
            self.log("Nadie ganó esta vez");
        } else {
            let nombres: Vec<&str> = ganadores.iter().map(|&g| self.jugadores[g].nombre.as_str()).collect();
            let verbo = if nombres.len() > 1 { "ganan" } else { "gana" };
            self.log(format!("{} {verbo} S/{}", nombres.join(" y "), premio));
        }
        self.fase = Fase::Fin;
    }

    /// Lo llama el servidor cuando se cumple el tiempo de la fase actual.
    pub fn vencer(&mut self) {
        match self.fase {
            Fase::Subasta => self.cerrar_subasta(),
            Fase::Girando => self.resolver_giro(),
            Fase::Reto => self.resolver_reto(),
            Fase::Duelo => self.resolver_duelo(),
            _ => {}
        }
    }

    pub fn plazo(&self) -> Option<u64> {
        match self.fase {
            Fase::Subasta => self.subasta.as_ref().map(|s| s.cierra),
            Fase::Girando | Fase::Reto | Fase::Duelo => Some(self.cierra),
            _ => None,
        }
    }
}
