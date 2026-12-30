//! Reglas del juego. El servidor es el único que decide; los navegadores solo piden acciones.

use crate::tratos::Trato;
use crate::datos::{Ajustes, Casilla, Sorpresa, DATOS, FIANZA, MAX_NIVEL, SUELDO};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub const TIEMPO_SUBASTA: u64 = 12_000;
pub const TIEMPO_DISPARO: u64 = 9_000;

pub type Resultado = Result<(), String>;

pub(crate) fn error<T>(texto: &str) -> Result<T, String> {
    Err(texto.to_string())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Fase {
    Sala,
    Tirar,
    Comprar,
    Subasta,
    Renta,
    Duelo,
    Ruleta,
    Girando,
    Reto,
    Elegir,
    Fin,
    Terminado,
}

/// Generador de azar. `Fijo` solo se usa en las pruebas.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Azar {
    Semilla(u64),
    Fijo(f64),
}

impl Azar {
    /// Número en [0, 1).
    pub fn siguiente(&mut self) -> f64 {
        match self {
            Azar::Fijo(v) => *v,
            Azar::Semilla(s) => {
                // splitmix64
                *s = s.wrapping_add(0x9E37_79B9_7F4A_7C15);
                let mut z = *s;
                z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
                z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
                ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
            }
        }
    }

    pub fn indice(&mut self, largo: usize) -> usize {
        ((self.siguiente() * largo as f64) as usize).min(largo.saturating_sub(1))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CartaPoder {
    pub id: String,
    /// Ronda en la que vuelve a estar lista.
    pub desde: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Jugador {
    /// Identificador público: todos lo ven. No sirve para reconectarse.
    pub id: String,
    pub robot: bool,
    pub cartas: Vec<CartaPoder>,
    pub nombre: String,
    pub personaje: String,
    pub color: String,
    pub dinero: i64,
    pub pos: usize,
    pub carcel: u32,
    pub pases: u32,
    pub duelos: u32,
    pub inmune_hasta: u32,
    pub pierde: u32,
    pub x2: u32,
    pub escudo: u32,
    pub viajo: bool,
    pub vuelos: u32,
    pub quebrado: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Propiedad {
    pub dueno: String,
    pub nivel: u8,
    /// Hipotecada: no cobra renta hasta que se redima.
    #[serde(default)]
    pub hipotecada: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Subasta {
    pub casilla: usize,
    pub vendedor: Option<String>,
    pub volver: Fase,
    pub base: i64,
    pub tope: i64,
    pub monto: i64,
    pub lider: Option<String>,
    pub cierra: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Renta {
    pub casilla: usize,
    pub dueno: String,
    pub monto: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Ruso {
    pub num: u64,
    pub retador: String,
    pub rival: String,
    pub turno: String,
    pub bala: u32,
    pub tiros: u32,
    pub perdedor: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Rueda {
    pub clase: String,
    pub titulo: String,
    pub opciones: Vec<Sorpresa>,
    pub elegido: Option<usize>,
    pub num: Option<u64>,
    pub jugador: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reto {
    pub clase: String,
    pub num: u64,
    pub puntos: BTreeMap<String, u32>,
    pub apuestas: BTreeMap<String, usize>,
    pub ganador_cuy: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Game {
    pub azar: Azar,
    /// Reloj en milisegundos; lo actualiza quien usa el juego antes de cada operación.
    pub ahora: u64,
    pub config: Ajustes,
    pub max_rondas: u32,
    pub anfitrion_id: Option<String>,
    pub jugadores: Vec<Jugador>,
    pub fase: Fase,
    pub turno: usize,
    pub ronda: u32,
    pub props: BTreeMap<usize, Propiedad>,
    pub pozo: i64,
    pub dados: Vec<u8>,
    /// Hizo algo antes de tirar (viajar o cambiazo): al resolverlo vuelve a tirar.
    #[serde(default)]
    pub vuelve_a_tirar: bool,
    pub tirada: u64,
    pub registro: Vec<String>,
    pub avisos: Vec<Value>,
    pub contador: u64,
    pub subasta: Option<Subasta>,
    pub renta: Option<Renta>,
    pub rueda: Option<Rueda>,
    pub reto: Option<Reto>,
    pub ruso: Option<Ruso>,
    pub dobles: u8,
    /// Premio de la ruleta: el mismo jugador vuelve a tirar.
    #[serde(default)]
    pub otra_vez: bool,
    pub ganador: Option<String>,
    /// Plazo de la ruleta, el duelo y los minijuegos.
    pub cierra: u64,
    pub inicio_reto: u64,
    pub ultimo_toque: BTreeMap<String, u64>,
    /// Ofertas pendientes entre jugadores.
    #[serde(default)]
    pub tratos: Vec<Trato>,
    /// Lo ocurrido desde la última vez que se guardó.
    #[serde(skip)]
    pub eventos: Vec<Evento>,
}

use crate::estadisticas::Evento;

pub(crate) fn casilla(i: usize) -> &'static Casilla {
    &DATOS.tablero[i]
}

pub(crate) fn precio(i: usize) -> i64 {
    casilla(i).precio.unwrap_or(0)
}

impl Game {
    pub fn new(semilla: u64) -> Self {
        let config = DATOS.ajustes.clone();
        Game {
            azar: Azar::Semilla(semilla),
            ahora: 0,
            max_rondas: config.rondas,
            config,
            anfitrion_id: None,
            jugadores: Vec::new(),
            fase: Fase::Sala,
            turno: 0,
            ronda: 1,
            props: BTreeMap::new(),
            pozo: 0,
            dados: vec![1, 1],
            vuelve_a_tirar: false,
            tirada: 0,
            registro: Vec::new(),
            avisos: Vec::new(),
            contador: 0,
            subasta: None,
            renta: None,
            rueda: None,
            reto: None,
            ruso: None,
            dobles: 0,
            otra_vez: false,
            ganador: None,
            cierra: 0,
            inicio_reto: 0,
            ultimo_toque: BTreeMap::new(),
            tratos: Vec::new(),
            eventos: Vec::new(),
        }
    }

    pub fn log(&mut self, texto: impl Into<String>) {
        self.registro.push(texto.into());
        if self.registro.len() > 40 {
            self.registro.remove(0);
        }
    }

    pub(crate) fn numero(&mut self) -> u64 {
        self.contador += 1;
        self.contador
    }

    /// Cosas que los navegadores deben animar.
    pub(crate) fn avisar(&mut self, mut aviso: Value) {
        aviso["num"] = json!(self.numero());
        self.avisos.push(aviso);
        if self.avisos.len() > 15 {
            self.avisos.remove(0);
        }
    }

    // Los índices salen siempre de ids que están en la partida.
    pub fn indice(&self, id: &str) -> Option<usize> {
        self.jugadores.iter().position(|j| j.id == id)
    }

    pub fn jugador(&self, id: &str) -> Option<&Jugador> {
        self.jugadores.iter().find(|j| j.id == id)
    }

    pub fn actual(&self) -> Option<&Jugador> {
        self.jugadores.get(self.turno)
    }

    pub fn vivos(&self) -> Vec<usize> {
        (0..self.jugadores.len()).filter(|&i| !self.jugadores[i].quebrado).collect()
    }

    pub(crate) fn rivales(&self, j: usize) -> Vec<usize> {
        self.vivos().into_iter().filter(|&x| x != j).collect()
    }

    /// Jugadores en juego ordenados del más rico al más pobre.
    pub(crate) fn por_dinero(&self, mut lista: Vec<usize>) -> Vec<usize> {
        lista.sort_by_key(|&i| -self.jugadores[i].dinero);
        lista
    }

    fn dado(&mut self, caras: u8) -> u8 {
        1 + self.azar.indice(usize::from(caras)) as u8
    }

    /// El anfitrión es quien se eligió o, si no, la primera persona (nunca un robot).
    pub fn anfitrion(&self) -> Option<&Jugador> {
        self.jugadores
            .iter()
            .find(|j| Some(&j.id) == self.anfitrion_id.as_ref() && !j.robot)
            .or_else(|| self.jugadores.iter().find(|j| !j.robot))
    }

    pub fn unir(&mut self, id: &str, nombre: &str, robot: bool) -> Resultado {
        if self.fase != Fase::Sala {
            return error("La partida ya empezó");
        }
        // Si la sala está llena, una persona puede ocupar el sitio de un robot.
        if !robot && self.jugadores.len() >= self.config.maximo {
            if let Some(i) = self.jugadores.iter().rposition(|j| j.robot) {
                self.jugadores.remove(i);
            }
        }
        if self.jugadores.len() >= self.config.maximo {
            return error("La sala está llena");
        }
        let personaje = DATOS.personajes.iter().find(|p| self.jugadores.iter().all(|j| j.personaje != p.id));
        let color = DATOS.colores.iter().find(|c| self.jugadores.iter().all(|j| &j.color != *c));
        let (Some(personaje), Some(color)) = (personaje, color) else {
            return error("La sala está llena");
        };
        let recortado: String = nombre.trim().chars().take(16).collect();
        let jugador = Jugador {
            id: id.to_string(),
            robot,
            cartas: Vec::new(),
            nombre: if recortado.is_empty() { "Jugador".into() } else { recortado },
            personaje: personaje.id.clone(),
            color: color.clone(),
            dinero: DATOS.ajustes.dinero,
            pos: 0,
            carcel: 0,
            pases: 0,
            duelos: 1, // una sola ruleta rusa en toda la partida
            inmune_hasta: 0,
            pierde: 0,
            x2: 0,
            escudo: 0,
            viajo: false,
            vuelos: 0,
            quebrado: false,
        };
        self.jugadores.push(jugador);
        Ok(())
    }

    pub fn agregar_robot(&mut self) -> Resultado {
        let nombres = ["Robo Pepe", "Robo Lucha", "Robo Tito", "Robo Nina", "Robo Beto", "Robo Rosa"];
        let libre = nombres.iter().find(|n| self.jugadores.iter().all(|j| j.nombre != **n)).copied().unwrap_or("Robo");
        let id = format!("robot-{}", self.numero());
        self.unir(&id, libre, true)
    }

    pub fn quitar(&mut self, id: &str) {
        let Some(j) = self.indice(id) else { return };
        if self.fase == Fase::Sala {
            self.jugadores.remove(j);
        } else if !self.jugadores[j].quebrado && self.fase != Fase::Terminado {
            let nombre = self.jugadores[j].nombre.clone();
            self.log(format!("{nombre} abandonó la partida"));
            self.quebrar(j, None);
        }
    }

    pub fn empezar(&mut self, j: usize) -> Resultado {
        if self.fase != Fase::Sala {
            return error("Ya empezó");
        }
        if self.anfitrion().map(|a| &a.id) != Some(&self.jugadores[j].id) {
            return error("Solo el anfitrión puede empezar");
        }
        if self.jugadores.len() < 2 {
            return error("Faltan jugadores (mínimo 2)");
        }
        self.aplicar_ajustes();
        self.fase = Fase::Tirar;
        let nombre = self.jugadores[self.turno].nombre.clone();
        self.log(format!("¡Empieza la partida! Turno de {nombre}"));
        Ok(())
    }

    /// Ejecuta lo que pide un navegador (o un robot). `a` es el mensaje tal como llega.
    pub fn accion(&mut self, id: &str, a: &Value) -> Resultado {
        let Some(j) = self.indice(id) else { return error("No estás en la partida") };
        let tipo = a["tipo"].as_str().unwrap_or("");
        let numero = |clave: &str| a[clave].as_u64().map(|n| n as usize);
        let casilla_pedida = || numero("casilla").filter(|&c| c < DATOS.tablero.len()).ok_or("Casilla inválida".to_string());

        match tipo {
            "personaje" => {
                if self.fase != Fase::Sala {
                    return error("Ya no se puede cambiar");
                }
                let valor = a["valor"].as_str().unwrap_or("");
                if !DATOS.personajes.iter().any(|p| p.id == valor) {
                    return error("Personaje inválido");
                }
                if self.jugadores.iter().enumerate().any(|(x, o)| x != j && o.personaje == valor) {
                    return error("Ese personaje ya está elegido");
                }
                self.jugadores[j].personaje = valor.to_string();
                return Ok(());
            }
            "empezar" => return self.empezar(j),
            "pujar" => return self.pujar(j, a["monto"].as_i64().unwrap_or(0)),
            "toque" => {
                self.toque(j);
                return Ok(());
            }
            "jalar" => return self.jalar(j),
            "apostar" => return self.apostar(j, numero("cuy").ok_or("Ese cuy no existe")?),
            "proponer" | "responder" if matches!(self.fase, Fase::Sala | Fase::Terminado) => return error("No hay partida en curso"),
            "proponer" | "responder" if self.jugadores[j].quebrado => return error("Estás fuera del juego"),
            "proponer" => return self.proponer(j, a),
            "responder" => return self.responder(j, a["num"].as_u64().unwrap_or(0), a["aceptar"] == true),
            _ => {}
        }

        if matches!(self.fase, Fase::Sala | Fase::Terminado) {
            return error("No hay partida en curso");
        }
        if j != self.turno {
            return error("No es tu turno");
        }

        match tipo {
            "tirar" => self.tirar(j),
            "girar" => self.girar(j),
            "fianza" => self.pagar_fianza(j),
            "comprar" => self.comprar(j),
            "rechazar" => self.abrir_subasta(),
            "pagar" => self.pagar_renta(j),
            "duelo" => self.duelo(j),
            "elegir" => self.elegir_cambio(j, a["id"].as_str().unwrap_or("")),
            "viajar" => self.viajar(j, casilla_pedida()?),
            "construir" => self.construir(j, casilla_pedida()?),
            "vender" => self.vender(j, casilla_pedida()?),
            "hipotecar" => self.hipotecar(j, casilla_pedida()?),
            "redimir" => self.redimir(j, casilla_pedida()?),
            "subastar" => self.subastar_propia(j, casilla_pedida()?),
            "carta" => self.usar_carta(j, numero("indice").ok_or("No tienes esa carta")?),
            "terminar" => {
                if self.fase != Fase::Fin {
                    return error("Aún no puedes terminar");
                }
                self.cerrar_turno();
                Ok(())
            }
            _ => error("Acción desconocida"),
        }
    }

    /// Desde un transporte puedes ir a otro antes de tirar, una vez por turno.
    fn viajar(&mut self, j: usize, destino: usize) -> Resultado {
        let pos = self.jugadores[j].pos;
        if self.fase != Fase::Tirar || casilla(pos).tipo != "transporte" || self.jugadores[j].carcel > 0 {
            return error("Solo se viaja desde un transporte, antes de tirar");
        }
        if self.jugadores[j].viajo {
            return error("Ya viajaste en este turno");
        }
        if casilla(destino).tipo != "transporte" || destino == pos {
            return error("Elige otro transporte");
        }
        self.jugadores[j].viajo = true;
        if destino < pos {
            self.sueldo(j);
        }
        self.jugadores[j].pos = destino;
        self.jugadores[j].vuelos += 1;
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre} viaja a {}", casilla(destino).nombre));
        // El pasaje ya se pagó al llegar: aquí no se cobra renta, y si está libre se puede comprar.
        if !self.props.contains_key(&destino) {
            self.vuelve_a_tirar = true;
            self.fase = Fase::Comprar;
        }
        Ok(())
    }

    fn tirar(&mut self, j: usize) -> Resultado {
        if self.fase != Fase::Tirar {
            return error("No puedes tirar ahora");
        }
        let (cantidad, caras) = self.config.cantidad_y_caras();
        let d: Vec<u8> = (0..cantidad).map(|_| self.dado(caras)).collect();
        self.dados = d.clone();
        self.tirada += 1;
        // Dobles: todos los dados iguales; con un solo dado, sacar la cara más alta.
        let doble = if cantidad > 1 { d.iter().all(|&x| x == d[0]) } else { d[0] == caras };
        let total: usize = d.iter().map(|&x| usize::from(x)).sum();
        let nombre = self.jugadores[j].nombre.clone();
        let id = self.jugadores[j].id.clone();
        let detalle = d.iter().map(u8::to_string).collect::<Vec<_>>().join(" + ");
        self.log(format!("{nombre} sacó {detalle}"));
        self.avisar(json!({ "tipo": "tirada", "de": id, "dados": d }));

        if self.jugadores[j].carcel > 0 {
            if doble {
                self.jugadores[j].carcel = 0;
                self.avisar(json!({ "tipo": "libre", "de": id }));
                self.log(format!("{nombre} sale de la cárcel con dobles"));
            } else {
                self.jugadores[j].carcel -= 1;
                if self.jugadores[j].carcel > 0 {
                    self.fase = Fase::Fin;
                    return Ok(());
                }
                self.log(format!("{nombre} paga la fianza obligatoria"));
                if !self.cobrar(j, FIANZA, None) {
                    return Ok(());
                }
                self.avisar(json!({ "tipo": "libre", "de": id }));
            }
            self.dobles = 0;
        } else if doble {
            self.dobles += 1;
            self.avisar(json!({ "tipo": "dobles", "de": id, "veces": self.dobles }));
            if self.dobles == 3 {
                self.log(format!("{nombre} sacó dobles 3 veces seguidas: a la cárcel"));
                self.arrestar(j);
                self.fase = Fase::Fin;
                return Ok(());
            }
        } else {
            self.dobles = 0;
        }
        self.avanzar(j, total);
        Ok(())
    }

    fn avanzar(&mut self, j: usize, pasos: usize) {
        let destino = self.jugadores[j].pos + pasos;
        if destino >= DATOS.tablero.len() {
            self.sueldo(j);
        }
        self.jugadores[j].pos = destino % DATOS.tablero.len();
        self.caer(j);
    }

    pub(crate) fn sueldo(&mut self, j: usize) {
        self.jugadores[j].dinero += SUELDO;
        let (id, nombre) = (self.jugadores[j].id.clone(), self.jugadores[j].nombre.clone());
        self.avisar(json!({ "tipo": "sueldo", "de": id, "monto": SUELDO }));
        self.log(format!("{nombre} pasa por la Salida y cobra S/{SUELDO}"));
    }

    pub fn caer(&mut self, j: usize) {
        let i = self.jugadores[j].pos;
        let c = casilla(i);
        let nombre = self.jugadores[j].nombre.clone();
        self.fase = Fase::Fin;
        self.anota("cae", j, Some(i), 0, "");
        if c.precio.is_some() {
            match self.props.get(&i).map(|p| p.dueno.clone()) {
                None if c.tipo == "unica" => self.iniciar_subasta(i, None, Fase::Fin),
                None => self.fase = Fase::Comprar,
                Some(dueno) if dueno != self.jugadores[j].id => {
                    let monto = self.calcular_renta(i);
                    if monto > 0 && self.inmune(j) {
                        self.log(format!("{nombre} tiene inmunidad y no paga renta"));
                    } else if monto > 0 {
                        self.renta = Some(Renta { casilla: i, dueno, monto });
                        self.fase = Fase::Renta;
                        // Solo se pregunta si aún puede jugarse la ruleta rusa; si no, paga de frente.
                        if self.jugadores[j].duelos == 0 {
                            let _ = self.pagar_renta(j);
                        }
                    }
                }
                Some(_) => {}
            }
            return;
        }
        match c.tipo.as_str() {
            "impuesto" => {
                if self.inmune(j) {
                    return self.log(format!("{nombre} tiene inmunidad y no paga impuestos"));
                }
                let monto = c.monto.unwrap_or(0);
                self.log(format!("{nombre} paga S/{monto} a la SUNAT"));
                if self.cobrar(j, monto, None) {
                    self.pozo += monto;
                }
            }
            "feria" => {
                if self.pozo > 0 {
                    let pozo = std::mem::take(&mut self.pozo);
                    self.jugadores[j].dinero += pozo;
                    self.log(format!("¡{nombre} se lleva el pozo de la Feria: S/{pozo}!"));
                }
                self.abrir_ruleta();
            }
            "ruleta" => self.abrir_ruleta(),
            "arresto" => self.arrestar(j),
            "suerte" => self.sacar_carta(j),
            _ if c.efecto.is_some() => self.casilla_especial(j, c),
            _ => {}
        }
    }

    /// Muestra un aviso grande a todos.
    pub(crate) fn anunciar(&mut self, j: usize, icono: &str, texto: &str, clase: &str, lugar: &str) {
        let (id, nombre) = (self.jugadores[j].id.clone(), self.jugadores[j].nombre.clone());
        self.avisar(json!({ "tipo": "carta", "clase": clase, "icono": icono, "texto": texto, "jugador": nombre, "de": id, "lugar": lugar }));
        self.log(format!("{icono} {nombre}: {texto}"));
    }

    pub fn inmune(&self, j: usize) -> bool {
        self.jugadores[j].inmune_hasta >= self.ronda
    }

    pub(crate) fn dar_inmunidad(&mut self, j: usize) {
        self.jugadores[j].inmune_hasta = self.ronda + 2;
    }

    fn casilla_especial(&mut self, j: usize, c: &Casilla) {
        let sorpresa = if c.efecto.as_deref() == Some("mazo") {
            let Some(mazo) = DATOS.mazos.get(&c.tipo) else { return };
            mazo[self.azar.indice(mazo.len())].clone()
        } else {
            Sorpresa {
                icono: c.icono.clone().unwrap_or_default(),
                texto: c.texto.clone().unwrap_or_default(),
                efecto: c.efecto.clone().unwrap_or_default(),
                valor: c.valor.unwrap_or(0),
                ..Default::default()
            }
        };
        self.anunciar(j, &sorpresa.icono, &sorpresa.texto, &c.tipo, &c.nombre);
        let antes = self.jugadores[j].dinero;
        self.aplicar(j, &sorpresa);
        let cambio = self.jugadores[j].dinero - antes;
        self.anota("carta", j, None, cambio, format!("{}: {}", c.nombre, sorpresa.texto));
    }

    pub fn aplicar(&mut self, j: usize, c: &Sorpresa) {
        let nombre = self.jugadores[j].nombre.clone();
        let efecto = c.efecto.as_str();
        if self.inmune(j) && ["turno", "pagar", "retroceder", "vender2"].contains(&efecto) {
            return self.log(format!("La inmunidad salva a {nombre}"));
        }
        match efecto {
            "inicio" => {
                self.jugadores[j].pos = 0;
                self.jugadores[j].vuelos += 1;
                self.sueldo(j);
            }
            "todos" => {
                for x in self.vivos() {
                    self.jugadores[x].dinero += c.valor;
                }
            }
            "vender2" => {
                // Solo vende casas: si no tienes, no pierdes nada.
                let mut vendidas = Vec::new();
                for i in self.suyas(j) {
                    while vendidas.len() < 2 && self.props.get(&i).is_some_and(|p| p.nivel > 0) {
                        self.liquidar(j, i);
                        vendidas.push(i);
                    }
                }
                if vendidas.is_empty() {
                    self.log(format!("{nombre} no tiene casas: no pierde nada"));
                } else {
                    self.avisar(json!({ "tipo": "demoler", "casillas": vendidas, "titulo": "Vendiste casas por CR7" }));
                }
            }
            "remate" => self.rematar(),
            "inmunidad" => self.dar_inmunidad(j),
            "x2" => self.jugadores[j].x2 += 1,
            "escudo" => self.jugadores[j].escudo += 1,
            "pase" => self.jugadores[j].pases += 1,
            "duelo" => self.jugadores[j].duelos += 1,
            "casa" => self.casa_gratis(j),
            "turno" => {
                self.jugadores[j].pierde = c.valor.max(1) as u32;
                self.dobles = 0;
            }
            "ganar" => self.jugadores[j].dinero += c.valor,
            "pagar" => {
                if self.cobrar(j, c.valor, None) {
                    self.pozo += c.valor;
                }
            }
            "cobrar" => {
                for r in self.rivales(j) {
                    if self.fase == Fase::Terminado {
                        break;
                    }
                    self.cobrar(r, c.valor, Some(j));
                }
            }
            "retroceder" => {
                let total = DATOS.tablero.len();
                self.jugadores[j].pos = (self.jugadores[j].pos + total - c.valor as usize % total) % total;
                self.caer(j);
            }
            _ => {}
        }
    }

    pub(crate) fn casa_gratis(&mut self, j: usize) {
        let mias: Vec<usize> = self
            .suyas(j)
            .into_iter()
            .filter(|i| casilla(*i).tipo == "calle" && self.props[i].nivel < MAX_NIVEL && !self.hay_hipotecas(*i))
            .collect();
        if mias.is_empty() {
            self.jugadores[j].dinero += 100;
            let nombre = self.jugadores[j].nombre.clone();
            self.log(format!("{nombre} no tiene dónde construir y recibe S/100"));
            return;
        }
        let i = mias[self.azar.indice(mias.len())];
        if let Some(p) = self.props.get_mut(&i) {
            p.nivel += 1;
        }
        let id = self.jugadores[j].id.clone();
        self.avisar(json!({ "tipo": "obra", "casilla": i, "de": id }));
        self.log(format!("Casa gratis en {}", casilla(i).nombre));
    }

    /// El agua se lleva hasta 3 propiedades completas (con todo lo construido).
    pub fn fenomeno_del_nino(&mut self) {
        self.log("Fenómeno del Niño: ¡Huaicos e inundaciones! El agua se lleva 3 propiedades al azar");
        let mut lista: Vec<usize> = self
            .props
            .iter()
            .filter(|(_, p)| self.indice(&p.dueno).is_some_and(|d| !self.inmune(d)))
            .map(|(i, _)| *i)
            .collect();
        let mut perdidas = Vec::new();
        for _ in 0..3 {
            if lista.is_empty() {
                break;
            }
            let i = lista.remove(self.azar.indice(lista.len()));
            let Some(d) = self.props.remove(&i).and_then(|p| self.indice(&p.dueno)) else { continue };
            let dueno = &self.jugadores[d];
            let (nombre, color) = (dueno.nombre.clone(), dueno.color.clone());
            perdidas.push(json!({ "casilla": i, "nombre": casilla(i).nombre, "dueno": nombre, "color": color }));
            self.log(format!("{nombre} pierde {}", casilla(i).nombre));
        }
        self.avisar(json!({ "tipo": "nino", "perdidas": perdidas }));
    }

    pub(crate) fn arrestar(&mut self, j: usize) {
        let (id, nombre) = (self.jugadores[j].id.clone(), self.jugadores[j].nombre.clone());
        if self.inmune(j) {
            return self.log(format!("{nombre} tiene inmunidad y se salva de la cárcel"));
        }
        if let Some(carcel) = DATOS.tablero.iter().position(|c| c.tipo == "visita") {
            self.jugadores[j].pos = carcel;
        }
        self.jugadores[j].carcel = 3;
        self.dobles = 0;
        self.avisar(json!({ "tipo": "carcel", "de": id }));
        self.log(format!("{nombre} va a la cárcel"));
    }

    fn pagar_fianza(&mut self, j: usize) -> Resultado {
        if self.fase != Fase::Tirar || self.jugadores[j].carcel == 0 {
            return error("No estás preso");
        }
        let nombre = self.jugadores[j].nombre.clone();
        if self.jugadores[j].pases > 0 {
            self.jugadores[j].pases -= 1;
            self.log(format!("{nombre} usa su pase y sale de la cárcel"));
        } else {
            if self.jugadores[j].dinero < FIANZA {
                return error("No te alcanza");
            }
            self.jugadores[j].dinero -= FIANZA;
            self.pozo += FIANZA;
            self.log(format!("{nombre} paga S/{FIANZA} de fianza"));
        }
        self.jugadores[j].carcel = 0;
        let id = self.jugadores[j].id.clone();
        self.avisar(json!({ "tipo": "libre", "de": id }));
        Ok(())
    }

    pub fn grupo_completo(&self, dueno: &str, grupo: Option<usize>) -> bool {
        DATOS
            .tablero
            .iter()
            .enumerate()
            .all(|(i, c)| c.grupo != grupo || self.props.get(&i).is_some_and(|p| p.dueno == dueno))
    }

    /// La casilla `i` debe tener dueño.
    pub fn calcular_renta(&self, i: usize) -> i64 {
        let c = casilla(i);
        let Some(p) = self.props.get(&i) else { return 0 };
        let Some(dueno) = self.jugador(&p.dueno) else { return 0 };
        if dueno.carcel > 0 || p.hipotecada {
            return 0;
        }
        let nivel = usize::from(p.nivel);
        let mut monto = match c.tipo.as_str() {
            "unica" => (precio(i) as f64 * 0.3).round() as i64 * [1, 2, 3, 4, 6][nivel],
            "transporte" => {
                let n = self
                    .props
                    .iter()
                    .filter(|(k, q)| casilla(**k).tipo == "transporte" && q.dueno == p.dueno)
                    .count() as u32;
                25 * 2i64.pow(n.saturating_sub(1))
            }
            _ => {
                let base = (precio(i) as f64 * 0.12).round() as i64;
                if nivel > 0 {
                    base * [0, 4, 9, 16, 24][nivel]
                } else if self.grupo_completo(&p.dueno, c.grupo) {
                    base * 2
                } else {
                    base
                }
            }
        };
        if dueno.x2 > 0 {
            monto *= 2;
        }
        monto
    }

    fn comprar(&mut self, j: usize) -> Resultado {
        if self.fase != Fase::Comprar {
            return error("No hay nada que comprar");
        }
        let pos = self.jugadores[j].pos;
        let costo = precio(pos);
        if self.jugadores[j].dinero < costo {
            return error("No te alcanza");
        }
        self.jugadores[j].dinero -= costo;
        self.props.insert(pos, Propiedad { dueno: self.jugadores[j].id.clone(), nivel: 0, hipotecada: false });
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre} compra {} por S/{costo}", casilla(pos).nombre));
        self.anota("compra", j, Some(pos), costo, "");
        self.fase = Fase::Fin;
        Ok(())
    }

    fn abrir_subasta(&mut self) -> Resultado {
        if self.fase != Fase::Comprar {
            return error("No hay nada que subastar");
        }
        let pos = self.jugadores[self.turno].pos;
        self.iniciar_subasta(pos, None, Fase::Fin);
        Ok(())
    }

    /// Valor de la puja si alguien sube `extra`.
    pub fn siguiente_puja(&self, extra: i64) -> i64 {
        match &self.subasta {
            Some(s) if s.lider.is_some() => s.tope.min(s.monto + extra),
            Some(s) => s.tope.min(s.base),
            None => 0,
        }
    }

    /// El banco abre a mitad de precio; un dueño, al valor completo. Nadie paga más de 1.5 veces.
    fn iniciar_subasta(&mut self, i: usize, vendedor: Option<String>, volver: Fase) {
        let valor = precio(i);
        let base = if vendedor.is_some() { valor } else { (valor as f64 / 20.0).round() as i64 * 10 };
        let tope = (valor as f64 * 1.5).round() as i64;
        let cierra = self.ahora + TIEMPO_SUBASTA;
        self.subasta = Some(Subasta { casilla: i, vendedor, volver, base, tope, monto: 0, lider: None, cierra });
        self.fase = Fase::Subasta;
        self.log(format!("¡Subasta de {}!", casilla(i).nombre));
    }

    pub(crate) fn rematar(&mut self) {
        let libres: Vec<usize> = (0..DATOS.tablero.len())
            .filter(|i| casilla(*i).precio.is_some() && !self.props.contains_key(i))
            .collect();
        if !libres.is_empty() {
            let i = libres[self.azar.indice(libres.len())];
            self.iniciar_subasta(i, None, Fase::Fin);
        }
    }

    fn subastar_propia(&mut self, j: usize, i: usize) -> Resultado {
        if !matches!(self.fase, Fase::Tirar | Fase::Fin) {
            return error("Ahora no puedes subastar");
        }
        let id = self.jugadores[j].id.clone();
        let Some(p) = self.props.get(&i).filter(|p| p.dueno == id) else { return error("No es tuya") };
        if p.nivel > 0 {
            return error("Primero vende sus casas");
        }
        if p.hipotecada {
            return error("Primero redime la hipoteca");
        }
        self.iniciar_subasta(i, Some(id), self.fase);
        Ok(())
    }

    /// Si el jugador no responde a tiempo, el juego decide por él.
    pub fn pasar_por_tiempo(&mut self) {
        let j = self.turno;
        let Some(nombre) = self.actual().map(|j| j.nombre.clone()) else { return };
        self.log(format!("A {nombre} se le acabó el tiempo"));
        match self.fase {
            Fase::Tirar => {
                let _ = self.tirar(j);
            }
            Fase::Comprar => self.fase = Fase::Fin,
            Fase::Ruleta => {
                let _ = self.girar(j);
            }
            Fase::Renta => {
                let _ = self.pagar_renta(j);
            }
            Fase::Elegir => {
                let rivales = self.rivales(j);
                if !rivales.is_empty() {
                    let id = self.jugadores[rivales[self.azar.indice(rivales.len())]].id.clone();
                    let _ = self.elegir_cambio(j, &id);
                }
            }
            Fase::Fin => self.cerrar_turno(),
            _ => {}
        }
    }

    fn pujar(&mut self, j: usize, extra: i64) -> Resultado {
        if self.fase != Fase::Subasta {
            return error("No hay subasta");
        }
        if self.jugadores[j].quebrado {
            return error("Estás fuera del juego");
        }
        let monto = self.siguiente_puja(extra);
        let (id, dinero) = (self.jugadores[j].id.clone(), self.jugadores[j].dinero);
        let ahora = self.ahora;
        let Some(s) = self.subasta.as_mut() else { return error("No hay subasta") };
        if s.vendedor.as_ref() == Some(&id) {
            return error("No puedes pujar por lo tuyo");
        }
        if ![10, 20, 50].contains(&extra) {
            return error("Puja inválida");
        }
        if s.lider.is_some() && monto <= s.monto {
            return error("Ya se llegó al máximo");
        }
        if monto > dinero {
            return error("No te alcanza");
        }
        s.monto = monto;
        s.lider = Some(id);
        s.cierra = ahora + TIEMPO_SUBASTA;
        Ok(())
    }

    pub fn cerrar_subasta(&mut self) {
        if self.fase != Fase::Subasta {
            return;
        }
        let Some(s) = self.subasta.take() else { return };
        let ganador = s.lider.as_deref().and_then(|id| self.indice(id)).filter(|&j| !self.jugadores[j].quebrado);
        let lugar = &casilla(s.casilla).nombre;
        if let Some(j) = ganador {
            self.jugadores[j].dinero -= s.monto;
            if let Some(v) = s.vendedor.as_deref().and_then(|id| self.indice(id)) {
                if !self.jugadores[v].quebrado {
                    self.jugadores[v].dinero += s.monto;
                }
            }
            self.props.insert(s.casilla, Propiedad { dueno: self.jugadores[j].id.clone(), nivel: 0, hipotecada: false });
            let nombre = self.jugadores[j].nombre.clone();
            self.log(format!("{nombre} gana la subasta de {lugar} por S/{}", s.monto));
            self.anota("compra", j, Some(s.casilla), s.monto, "subasta");
        } else {
            self.log(format!("Nadie pujó por {lugar}"));
        }
        self.fase = s.volver;
    }

    fn pagar_renta(&mut self, j: usize) -> Resultado {
        if self.fase != Fase::Renta {
            return error("No debes renta");
        }
        let Some(r) = self.renta.take() else { return error("No debes renta") };
        self.fase = Fase::Fin;
        let cobrador = self.indice(&r.dueno);
        if let Some(c) = cobrador {
            self.jugadores[c].x2 = self.jugadores[c].x2.saturating_sub(1);
        }
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre} paga S/{} de renta en {}", r.monto, casilla(r.casilla).nombre));
        let antes = cobrador.map_or(0, |c| self.jugadores[c].dinero);
        self.cobrar(j, r.monto, cobrador);
        let pagado = cobrador.map_or(r.monto, |c| self.jugadores[c].dinero - antes);
        self.anota("renta", j, Some(r.casilla), pagado, "");
        Ok(())
    }

    /// Ruleta rusa con un cuetón. Disparan por turnos; a quien le revienta, pierde.
    /// Si pierde el retador paga el doble; si pierde el dueño, no se paga nada.
    fn duelo(&mut self, j: usize) -> Resultado {
        let Some(rival) = self.renta.as_ref().filter(|_| self.fase == Fase::Renta).map(|r| r.dueno.clone()) else {
            return error("No hay a quién retar");
        };
        if self.jugadores[j].duelos == 0 {
            return error("Ya no te quedan duelos");
        }
        self.jugadores[j].duelos -= 1;
        let id = self.jugadores[j].id.clone();
        let num = self.numero();
        let bala = self.azar.indice(6) as u32;
        self.ruso = Some(Ruso { num, retador: id.clone(), rival: rival.clone(), turno: id, bala, tiros: 0, perdedor: None });
        self.cierra = self.ahora + TIEMPO_DISPARO;
        self.fase = Fase::Duelo;
        let nombre = self.jugadores[j].nombre.clone();
        let otro = self.jugador(&rival).map(|r| r.nombre.clone()).unwrap_or_default();
        self.log(format!("{nombre} reta a {otro} a la ruleta rusa"));
        Ok(())
    }

    fn jalar(&mut self, j: usize) -> Resultado {
        let id = self.jugadores[j].id.clone();
        let nombre = self.jugadores[j].nombre.clone();
        let ahora = self.ahora;
        let Some(r) = self.ruso.as_mut().filter(|r| self.fase == Fase::Duelo && r.perdedor.is_none()) else {
            return error("No hay duelo");
        };
        if id != r.turno {
            return error("Le toca al otro");
        }
        if r.tiros == r.bala {
            r.perdedor = Some(id);
            self.cierra = ahora + 4000;
            self.log(format!("¡Le reventó el cuetón a {nombre}!"));
        } else {
            r.tiros += 1;
            r.turno = if id == r.retador { r.rival.clone() } else { r.retador.clone() };
            self.cierra = ahora + TIEMPO_DISPARO;
        }
        Ok(())
    }

    pub(crate) fn resolver_duelo(&mut self) {
        let Some(r) = self.ruso.clone() else { return };
        let Some(perdedor) = r.perdedor else {
            if let Some(t) = self.indice(&r.turno) {
                let _ = self.jalar(t);
            }
            return;
        };
        self.ruso = None;
        self.fase = Fase::Renta;
        if let Some(t) = self.indice(&r.retador) {
            self.anota("duelo", t, None, 0, if perdedor == r.retador { "perdió" } else { "ganó" });
        }
        if perdedor == r.retador {
            if let Some(renta) = self.renta.as_mut() {
                renta.monto *= 2;
            }
            let _ = self.pagar_renta(self.turno);
        } else {
            self.renta = None;
            self.fase = Fase::Fin;
        }
    }

    pub fn costo_casa(&self, i: usize) -> i64 {
        let c = casilla(i);
        if c.tipo == "unica" {
            200
        } else {
            50 * (1 + c.grupo.unwrap_or(0) as i64 / 2)
        }
    }

    /// Motivo por el que no se puede construir en la casilla `i`, o None si se puede.
    /// Las ciudades piden todo el color; el Vaticano se construye solo.
    pub fn traba_obra(&self, j: usize, i: usize) -> Option<&'static str> {
        let c = casilla(i);
        let id = &self.jugadores[j].id;
        let propia = self.props.get(&i).filter(|p| &p.dueno == id);
        let Some(p) = propia.filter(|_| c.tipo == "calle" || c.tipo == "unica") else {
            return Some("Ahí no puedes construir");
        };
        if c.tipo == "calle" && !self.grupo_completo(id, c.grupo) {
            return Some("Necesitas todas las ciudades de ese color");
        }
        if self.hay_hipotecas(i) {
            return Some("Primero redime las hipotecas de ese color");
        }
        (p.nivel >= MAX_NIVEL).then_some("Ya tiene hotel")
    }

    fn construir(&mut self, j: usize, i: usize) -> Resultado {
        if !matches!(self.fase, Fase::Tirar | Fase::Fin) {
            return error("Ahora no puedes construir");
        }
        if let Some(traba) = self.traba_obra(j, i) {
            return error(traba);
        }
        let costo = self.costo_casa(i);
        if self.jugadores[j].dinero < costo {
            return error("No te alcanza");
        }
        self.jugadores[j].dinero -= costo;
        if let Some(p) = self.props.get_mut(&i) {
            p.nivel += 1;
        }
        let (id, nombre) = (self.jugadores[j].id.clone(), self.jugadores[j].nombre.clone());
        self.avisar(json!({ "tipo": "obra", "casilla": i, "de": id }));
        self.log(format!("{nombre} construye en {}", casilla(i).nombre));
        Ok(())
    }

    fn vender(&mut self, j: usize, i: usize) -> Resultado {
        if !matches!(self.fase, Fase::Tirar | Fase::Comprar | Fase::Renta | Fase::Fin) {
            return error("Ahora no puedes vender");
        }
        let Some(p) = self.props.get(&i).filter(|p| p.dueno == self.jugadores[j].id) else { return error("No es tuya") };
        if p.hipotecada {
            return error("Está hipotecada: redímela antes de venderla");
        }
        self.liquidar(j, i);
        Ok(())
    }

    /// Las casillas del mismo color que `i` (o solo `i` si no es una ciudad).
    fn del_color(i: usize) -> impl Iterator<Item = usize> {
        let c = casilla(i);
        (0..DATOS.tablero.len()).filter(move |&k| k == i || (c.grupo.is_some() && casilla(k).grupo == c.grupo))
    }

    pub fn hay_casas(&self, i: usize) -> bool {
        Self::del_color(i).any(|k| self.props.get(&k).is_some_and(|p| p.nivel > 0))
    }

    pub fn hay_hipotecas(&self, i: usize) -> bool {
        Self::del_color(i).any(|k| self.props.get(&k).is_some_and(|p| p.hipotecada))
    }

    /// Lo que presta el banco: la mitad del precio.
    pub fn valor_hipoteca(i: usize) -> i64 {
        precio(i) / 2
    }

    /// Para redimir se devuelve el préstamo más un 10 %.
    pub fn costo_redimir(i: usize) -> i64 {
        let prestamo = Self::valor_hipoteca(i);
        prestamo + (prestamo + 5) / 10
    }

    fn hipotecar(&mut self, j: usize, i: usize) -> Resultado {
        if !matches!(self.fase, Fase::Tirar | Fase::Comprar | Fase::Renta | Fase::Fin) {
            return error("Ahora no puedes hipotecar");
        }
        let Some(p) = self.props.get(&i).filter(|p| p.dueno == self.jugadores[j].id) else { return error("No es tuya") };
        if p.hipotecada {
            return error("Ya está hipotecada");
        }
        if self.hay_casas(i) {
            return error("Primero vende las casas de ese color");
        }
        self.empenar(j, i);
        Ok(())
    }

    fn empenar(&mut self, j: usize, i: usize) {
        if let Some(p) = self.props.get_mut(&i) {
            p.hipotecada = true;
        }
        self.jugadores[j].dinero += Self::valor_hipoteca(i);
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre} hipoteca {}", casilla(i).nombre));
    }

    fn redimir(&mut self, j: usize, i: usize) -> Resultado {
        if !matches!(self.fase, Fase::Tirar | Fase::Comprar | Fase::Fin) {
            return error("Ahora no puedes redimir");
        }
        if !self.props.get(&i).is_some_and(|p| p.dueno == self.jugadores[j].id && p.hipotecada) {
            return error("No tienes esa hipoteca");
        }
        let costo = Self::costo_redimir(i);
        if self.jugadores[j].dinero < costo {
            return error("No te alcanza");
        }
        self.jugadores[j].dinero -= costo;
        if let Some(p) = self.props.get_mut(&i) {
            p.hipotecada = false;
        }
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre} redime {}", casilla(i).nombre));
        Ok(())
    }

    fn liquidar(&mut self, j: usize, i: usize) {
        let costo = self.costo_casa(i);
        let nombre = self.jugadores[j].nombre.clone();
        let Some(p) = self.props.get_mut(&i) else { return };
        if p.nivel > 0 {
            p.nivel -= 1;
            self.jugadores[j].dinero += costo / 2;
            self.log(format!("{nombre} vende una casa de {}", casilla(i).nombre));
        } else {
            self.props.remove(&i);
            self.jugadores[j].dinero += precio(i) / 2;
            self.log(format!("{nombre} vende {} al banco", casilla(i).nombre));
        }
    }

    pub fn suyas(&self, j: usize) -> Vec<usize> {
        let id = &self.jugadores[j].id;
        self.props.iter().filter(|(_, p)| &p.dueno == id).map(|(i, _)| *i).collect()
    }

    /// Cobra una deuda; vende bienes si hace falta. Devuelve false si el jugador quiebra.
    pub(crate) fn cobrar(&mut self, j: usize, monto: i64, acreedor: Option<usize>) -> bool {
        while self.jugadores[j].dinero < monto {
            // Primero se venden casas (de lo más construido); después se hipoteca lo más barato.
            let suyas = self.suyas(j);
            if let Some(i) = suyas.iter().copied().filter(|i| self.props[i].nivel > 0).min_by_key(|&i| (MAX_NIVEL - self.props[&i].nivel.min(MAX_NIVEL), precio(i))) {
                self.liquidar(j, i);
            } else if let Some(i) = suyas.into_iter().filter(|i| !self.props[i].hipotecada).min_by_key(|&i| precio(i)) {
                self.empenar(j, i);
            } else {
                break;
            }
        }
        let pagado = self.jugadores[j].dinero.min(monto);
        self.jugadores[j].dinero -= pagado;
        if let Some(a) = acreedor {
            self.jugadores[a].dinero += pagado;
        }
        if pagado > 0 {
            let de = self.jugadores[j].id.clone();
            let a = acreedor.map(|a| self.jugadores[a].id.clone());
            self.avisar(json!({ "tipo": "pago", "de": de, "a": a, "monto": pagado }));
        }
        if pagado < monto {
            self.quebrar(j, acreedor);
            return false;
        }
        true
    }

    fn quebrar(&mut self, j: usize, acreedor: Option<usize>) {
        let era_actual = j == self.turno;
        let id = self.jugadores[j].id.clone();
        let resto = std::mem::take(&mut self.jugadores[j].dinero);
        self.jugadores[j].quebrado = true;
        if let Some(a) = acreedor {
            self.jugadores[a].dinero += resto;
        }
        self.props.retain(|_, p| p.dueno != id);
        self.tratos.retain(|t| t.de != id && t.para != id);
        let nombre = self.jugadores[j].nombre.clone();
        self.log(format!("{nombre} está en bancarrota"));
        self.anota("quiebra", j, None, 0, "");
        if let Some(s) = self.subasta.as_mut().filter(|s| s.lider.as_ref() == Some(&id)) {
            s.lider = None;
            s.monto = 0;
        }
        if self.renta.as_ref().is_some_and(|r| r.dueno == id) {
            self.renta = None;
            self.fase = Fase::Fin;
        }
        if self.ruso.as_ref().is_some_and(|r| r.retador == id || r.rival == id) {
            self.ruso = None;
            self.renta = None;
            self.fase = Fase::Fin;
        }
        if self.vivos().len() <= 1 {
            return self.terminar();
        }
        if era_actual {
            self.subasta = None;
            self.renta = None;
            self.rueda = None;
            self.reto = None;
            self.ruso = None;
            self.dobles = 0;
            self.siguiente();
        }
    }

    fn sacar_carta(&mut self, j: usize) {
        let n = self.azar.indice(DATOS.cartas.len());
        let antes = self.jugadores[j].dinero;
        self.jugar_suerte(j, n);
        let cambio = self.jugadores[j].dinero - antes;
        self.anota("carta", j, None, cambio, format!("Suerte: {}", DATOS.cartas[n].texto));
    }

    fn jugar_suerte(&mut self, j: usize, n: usize) {
        let carta = &DATOS.cartas[n];
        self.anunciar(j, "", &carta.texto, "suerte", "");
        let rivales = self.rivales(j);
        let rico = self.por_dinero(rivales.clone()).first().copied();
        let total = DATOS.tablero.len();
        match carta.efecto.as_str() {
            "dinero" => {
                if carta.monto > 0 {
                    self.jugadores[j].dinero += carta.monto;
                } else if self.cobrar(j, -carta.monto, None) {
                    self.pozo -= carta.monto;
                }
            }
            "cumple" => {
                for r in rivales {
                    if self.jugadores[j].quebrado || self.fase == Fase::Terminado {
                        break;
                    }
                    if carta.monto > 0 {
                        self.cobrar(r, carta.monto, Some(j));
                    } else {
                        self.cobrar(j, -carta.monto, Some(r));
                    }
                }
            }
            "mover" => {
                let destino = carta
                    .destino
                    .as_u64()
                    .map(|n| n as usize % total)
                    .or_else(|| DATOS.tablero.iter().position(|c| Some(c.nombre.as_str()) == carta.destino.as_str()));
                if let Some(destino) = destino {
                    if destino <= self.jugadores[j].pos {
                        self.sueldo(j);
                    }
                    self.jugadores[j].pos = destino;
                    self.caer(j);
                }
            }
            "retroceder" => {
                self.jugadores[j].pos = (self.jugadores[j].pos + total - carta.pasos) % total;
                self.caer(j);
            }
            "carcel" => self.arrestar(j),
            "pase" => self.jugadores[j].pases += 1,
            "robo" => {
                if let Some(rico) = rico {
                    let monto = carta.monto.min(self.jugadores[rico].dinero);
                    self.jugadores[rico].dinero -= monto;
                    self.jugadores[j].dinero += monto;
                }
            }
            "derrumbe" => {
                let i = rico.and_then(|r| self.suyas(r).into_iter().find(|i| self.props[i].nivel > 0));
                if let Some(i) = i {
                    if let Some(p) = self.props.get_mut(&i) {
                        p.nivel -= 1;
                    }
                    self.avisar(json!({ "tipo": "demoler", "casillas": [i] }));
                }
            }
            "expropiar" => {
                let Some(rico) = rico else { return };
                let id_rico = self.jugadores[rico].id.clone();
                let suelta = self
                    .suyas(rico)
                    .into_iter()
                    .find(|&i| casilla(i).tipo == "calle" && !self.grupo_completo(&id_rico, casilla(i).grupo));
                let Some(i) = suelta else { return };
                let mitad = precio(i) / 2;
                if self.jugadores[j].dinero >= mitad {
                    self.jugadores[j].dinero -= mitad;
                    self.jugadores[rico].dinero += mitad;
                    let id = self.jugadores[j].id.clone();
                    if let Some(p) = self.props.get_mut(&i) {
                        p.dueno = id;
                    }
                    let nombre = self.jugadores[j].nombre.clone();
                    self.log(format!("{nombre} se queda con {}", casilla(i).nombre));
                }
            }
            _ => {}
        }
    }

    /// La jugada terminó: el turno pasa solo, sin botón.
    pub fn cerrar_turno(&mut self) {
        if std::mem::take(&mut self.vuelve_a_tirar) && self.actual().is_some_and(|j| !j.quebrado) {
            self.fase = Fase::Tirar;
        } else {
            self.siguiente();
        }
    }

    pub(crate) fn siguiente(&mut self) {
        // Con dobles el mismo jugador vuelve a tirar.
        let repite = self.dobles > 0 || std::mem::take(&mut self.otra_vez);
        if repite && self.actual().is_some_and(|j| !j.quebrado && j.carcel == 0 && j.pierde == 0) {
            self.fase = Fase::Tirar;
            return;
        }
        self.dobles = 0;
        if self.vivos().is_empty() {
            return self.terminar();
        }
        let mut vuelta = false;
        loop {
            self.turno = (self.turno + 1) % self.jugadores.len();
            vuelta |= self.turno == 0;
            let j = &mut self.jugadores[self.turno];
            if j.quebrado {
                continue;
            }
            if j.pierde == 0 {
                j.viajo = false;
                break;
            }
            j.pierde -= 1;
            let nombre = j.nombre.clone();
            self.log(format!("{nombre} pierde este turno"));
        }
        self.fase = Fase::Tirar;
        if vuelta {
            for i in self.vivos() {
                let total = self.patrimonio(i);
                self.anota("ronda", i, None, total, "");
            }
            self.ronda += 1;
            if self.ronda > self.max_rondas {
                self.terminar();
            }
        }
    }

    pub fn patrimonio(&self, j: usize) -> i64 {
        self.suyas(j).into_iter().fold(self.jugadores[j].dinero, |total, i| {
            let terreno = if self.props[&i].hipotecada { precio(i) - Self::valor_hipoteca(i) } else { precio(i) };
            total + terreno + i64::from(self.props[&i].nivel) * self.costo_casa(i)
        })
    }

    fn terminar(&mut self) {
        self.fase = Fase::Terminado;
        self.subasta = None;
        self.renta = None;
        let mut orden = self.vivos();
        orden.sort_by_key(|&i| -self.patrimonio(i));
        self.ganador = orden.first().map(|&i| self.jugadores[i].id.clone());
        for i in 0..self.jugadores.len() {
            let total = self.patrimonio(i);
            let gano = orden.first() == Some(&i);
            self.anota("fin", i, None, total, if gano { "ganó" } else { "" });
        }
        if let Some(&g) = orden.first() {
            let nombre = self.jugadores[g].nombre.clone();
            self.log(format!("¡{nombre} gana la partida!"));
        }
    }

    /// Lo que ven los navegadores (sin el azar ni la bala del duelo).
    pub fn estado(&self) -> Value {
        let resta = |cierra: u64| cierra.saturating_sub(self.ahora);
        let jugadores: Vec<Value> = (0..self.jugadores.len())
            .map(|i| {
                let mut v = json!(self.jugadores[i]);
                v["patrimonio"] = json!(self.patrimonio(i));
                v
            })
            .collect();
        let ruso = self.ruso.as_ref().map(|r| {
            let mut v = json!(r);
            if r.perdedor.is_none() {
                v["bala"] = Value::Null;
            }
            v["resta"] = json!(resta(self.cierra));
            v
        });
        let reto = self.reto.as_ref().map(|r| {
            let mut v = json!(r);
            v["resta"] = json!(resta(self.cierra));
            v
        });
        let subasta = self.subasta.as_ref().map(|s| {
            let mut v = json!(s);
            v["resta"] = json!(resta(s.cierra));
            v
        });
        let props: BTreeMap<usize, Value> = self
            .props
            .iter()
            .map(|(&i, p)| {
                let mut v = json!(p);
                v["renta"] = json!(self.calcular_renta(i));
                (i, v)
            })
            .collect();
        json!({
            "tratos": self.tratos, "otraVez": self.otra_vez || self.dobles > 0, "jugadores": jugadores, "config": self.config, "fase": self.fase, "turno": self.turno,
            "ronda": self.ronda, "maxRondas": self.max_rondas, "props": props, "pozo": self.pozo,
            "dados": self.dados, "tirada": self.tirada, "registro": self.registro, "evento": null, "carta": null,
            "renta": self.renta, "ganador": self.ganador, "rueda": self.rueda, "reto": reto,
            "avisos": self.avisos, "ruso": ruso, "subasta": subasta,
        })
    }
}
