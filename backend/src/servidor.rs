//! Entrega la página y sincroniza a los jugadores por WebSocket, con varias salas a la vez.

use crate::datos::DATOS;
use crate::db::{Db, Resultado as Fila};
use crate::juego::{Azar, Fase, Game, Resultado};
use crate::robot::jugadas_de_robots;
use crate::tratos::Trato;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::body::Bytes;
use axum::extract::{ConnectInfo, Path as UrlPath, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::net::{IpAddr, SocketAddr};
use std::path::Path;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, Mutex};
use tower_http::services::ServeDir;
use tower_http::set_header::SetResponseHeaderLayer;

const SALA_PRINCIPAL: &str = "INCA";
const TIEMPO_AUSENTE: u64 = 10_000;
const FASES_CON_RELOJ: [Fase; 6] = [Fase::Tirar, Fase::Comprar, Fase::Ruleta, Fase::Renta, Fase::Elegir, Fase::Fin];

pub fn ahora() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn nueva_partida() -> Game {
    Game::new(uuid::Uuid::new_v4().as_u128() as u64)
}

/// Cuánto dura cada animación: robots y relojes esperan a que termine.
fn duracion(tipo: &str) -> u64 {
    match tipo {
        "carta" => 5000,
        "pago" => 1200,
        "sueldo" => 1500,
        "nino" => 7000,
        "demoler" => 3000,
        "cambio" => 4500,
        "obra" => 2200,
        "carcel" => 3200,
        "libre" => 2000,
        _ => 0,
    }
}

/// Lo que se guarda de una sala.
#[derive(Serialize, Deserialize)]
struct Guardado {
    partida: String,
    juego: Game,
    /// Clave secreta de reconexión -> id público del jugador.
    claves: BTreeMap<String, String>,
    /// id público -> cuenta.
    usuarios: BTreeMap<String, i64>,
    resultado_guardado: bool,
    /// id público -> foto de perfil (opcional).
    #[serde(default)]
    fotos: BTreeMap<String, String>,
    /// Últimos mensajes del chat de la sala.
    #[serde(default)]
    chat: Vec<Value>,
}

const CHAT_GUARDADOS: usize = 60;

struct Cliente {
    id: String,
    salida: mpsc::UnboundedSender<Message>,
}

struct Sala {
    codigo: String,
    g: Guardado,
    clientes: HashMap<u64, Cliente>,
    ausencias: HashMap<String, u32>,
    locales: HashSet<String>,
    ocupado_hasta: u64,
    ultimo_aviso: u64,
    ultima_tirada: u64,
    ultima_jugada: u64,
    azar_robots: Azar,
    /// Cuándo escribió cada conexión por última vez, para frenar el spam.
    ultimo_chat: HashMap<u64, u64>,
}

impl Sala {
    fn new(codigo: &str, mut g: Guardado) -> Sala {
        let ya = ahora();
        g.juego.ahora = ya;
        // Al recuperar una partida se da un respiro antes de vencer plazos.
        g.juego.cierra = g.juego.cierra.max(ya + 10_000);
        if let Some(s) = g.juego.subasta.as_mut() {
            s.cierra = s.cierra.max(ya + 10_000);
        }
        Sala {
            codigo: codigo.to_string(),
            ultimo_aviso: g.juego.contador,
            ultima_tirada: g.juego.tirada,
            g,
            clientes: HashMap::new(),
            ausencias: HashMap::new(),
            locales: HashSet::new(),
            ocupado_hasta: 0,
            ultima_jugada: ya,
            azar_robots: Azar::Semilla(ya),
            ultimo_chat: HashMap::new(),
        }
    }

    fn publicar(&mut self, mensaje: Value) {
        let texto = json!({ "tipo": "chat", "mensaje": mensaje }).to_string();
        for c in self.clientes.values() {
            let _ = c.salida.send(Message::text(texto.clone()));
        }
        self.g.chat.push(mensaje);
        let sobran = self.g.chat.len().saturating_sub(CHAT_GUARDADOS);
        self.g.chat.drain(..sobran);
    }

    /// Deja constancia en el chat de lo que pasa con un trato, para que todos lo sepan.
    fn contar_trato(&self, jugador: &str, m: &Value) -> Option<String> {
        let juego = &self.g.juego;
        let nombre = |id: &str| juego.jugador(id).map_or("?", |j| j.nombre.as_str());
        match m["tipo"].as_str()? {
            "proponer" => {
                let t = juego.tratos.iter().find(|t| t.de == jugador)?;
                Some(format!("{} propone a {}: {}", nombre(&t.de), nombre(&t.para), describir(t)))
            }
            "responder" => {
                let t = juego.tratos.iter().find(|t| Some(t.num) == m["num"].as_u64())?;
                let verbo = if m["aceptar"] == true {
                    "acepta"
                } else if t.de == jugador {
                    "retira"
                } else {
                    "rechaza"
                };
                Some(format!("{} {verbo} el trato: {}", nombre(jugador), describir(t)))
            }
            _ => None,
        }
    }

    fn conectado(&self, id: &str) -> bool {
        self.clientes.values().any(|c| c.id == id)
    }

    fn medir_animaciones(&mut self) {
        let mut demora = 0;
        if self.g.juego.tirada != self.ultima_tirada {
            demora += 3500;
        }
        for a in &self.g.juego.avisos {
            if a["num"].as_u64().unwrap_or(0) > self.ultimo_aviso {
                demora += duracion(a["tipo"].as_str().unwrap_or(""));
            }
        }
        self.ultima_tirada = self.g.juego.tirada;
        self.ultimo_aviso = self.g.juego.avisos.last().and_then(|a| a["num"].as_u64()).unwrap_or(0);
        if demora > 0 {
            self.ocupado_hasta = ahora().max(self.ocupado_hasta) + demora;
        }
    }

    /// Ya no queda nada que decidir y dio tiempo de ver moverse la ficha.
    /// Los robots cierran su turno ellos mismos.
    fn turno_resuelto(&self, ya: u64) -> bool {
        let juego = &self.g.juego;
        let pasos: u64 = juego.dados.iter().map(|&d| u64::from(d)).sum();
        juego.fase == Fase::Fin
            && juego.actual().is_some_and(|j| !j.robot)
            && ya.saturating_sub(self.desde()) >= 1500 + 280 * pasos.min(20)
    }

    fn desde(&self) -> u64 {
        self.ultima_jugada.max(self.ocupado_hasta)
    }

    fn tiempo_restante(&self, tiempo_turno: u64) -> Option<u64> {
        let j = self.g.juego.actual()?;
        if j.robot || !FASES_CON_RELOJ.contains(&self.g.juego.fase) {
            return None;
        }
        let ausente = self.ausencias.get(&j.id).copied().unwrap_or(0) >= 2;
        let limite = if ausente { TIEMPO_AUSENTE.min(tiempo_turno) } else { tiempo_turno };
        Some(limite.saturating_sub(ahora().saturating_sub(self.desde())))
    }

    fn difundir(&mut self, tiempo_turno: u64) {
        self.medir_animaciones();
        self.g.juego.ahora = ahora();
        let mut estado = self.g.juego.estado();
        estado["anfitrion"] = json!(self.g.juego.anfitrion().map(|a| &a.id));
        estado["reloj"] = json!(self.tiempo_restante(tiempo_turno));
        estado["sala"] = json!(self.codigo);
        if let Some(lista) = estado["jugadores"].as_array_mut() {
            for j in lista {
                let conectado = j["robot"] == true || j["id"].as_str().is_some_and(|id| self.conectado(id));
                j["conectado"] = json!(conectado);
                if let Some(foto) = j["id"].as_str().and_then(|id| self.g.fotos.get(id)) {
                    j["foto"] = json!(format!("/api/foto/{foto}"));
                }
            }
        }
        let texto = json!({ "tipo": "estado", "estado": estado }).to_string();
        for c in self.clientes.values() {
            let _ = c.salida.send(Message::text(texto.clone()));
        }
    }

    /// Guarda la sala y, si la partida acaba de terminar, sus resultados.
    async fn guardar(&mut self, db: &Db) {
        let eventos = std::mem::take(&mut self.g.juego.eventos);
        if let Err(e) = db.guardar_eventos(&self.g.partida, &eventos).await {
            eprintln!("No se guardaron las estadísticas: {e}");
        }
        if self.g.juego.fase == Fase::Terminado && !self.g.resultado_guardado {
            let j = &self.g.juego;
            let filas: Vec<Fila> = j
                .jugadores
                .iter()
                .enumerate()
                .map(|(i, p)| Fila {
                    usuario_id: self.g.usuarios.get(&p.id).copied(),
                    nombre: p.nombre.clone(),
                    robot: p.robot,
                    patrimonio: j.patrimonio(i),
                    quebrado: p.quebrado,
                    gano: j.ganador.as_ref() == Some(&p.id),
                })
                .collect();
            match db.guardar_resultado(&self.g.partida, &self.codigo, j.ronda.min(j.max_rondas), &filas).await {
                Ok(()) => self.g.resultado_guardado = true,
                Err(e) => eprintln!("No se guardó el resultado: {e}"),
            }
        }
        let guardado = match serde_json::to_string(&self.g) {
            Ok(texto) => db.guardar_sala(&self.codigo, &texto).await.map_err(|e| e.to_string()),
            Err(e) => Err(e.to_string()),
        };
        if let Err(e) = guardado {
            eprintln!("No se guardó la sala {}: {e}", self.codigo);
        }
    }

    async fn anotar(&self, db: &Db, jugador: &str, accion: &Value) {
        // Los toques del minijuego son muchísimos y no aportan al historial.
        if accion["tipo"] == "toque" {
            return;
        }
        if let Err(e) = db.anotar_jugada(&self.g.partida, jugador, &accion.to_string()).await {
            eprintln!("No se anotó la jugada: {e}");
        }
    }
}

fn describir(t: &Trato) -> String {
    let lado = |casillas: &[usize], dinero: i64| {
        let mut partes: Vec<String> = casillas.iter().filter_map(|&i| DATOS.tablero.get(i)).map(|c| c.nombre.clone()).collect();
        if dinero > 0 {
            partes.push(format!("S/{dinero}"));
        }
        if partes.is_empty() { "nada".to_string() } else { partes.join(", ") }
    };
    format!("da {} a cambio de {}", lado(&t.doy, t.doy_dinero), lado(&t.pido, t.pido_dinero))
}

type SalaCompartida = Arc<Mutex<Sala>>;

pub struct App {
    db: Db,
    salas: Mutex<HashMap<String, SalaCompartida>>,
    puerto: u16,
    cable: bool,
    tiempo_turno: u64,
}

impl App {
    pub fn new(db: Db, puerto: u16, cable: bool, tiempo_turno: u64) -> Arc<App> {
        Arc::new(App { db, salas: Mutex::new(HashMap::new()), puerto, cable, tiempo_turno })
    }

    async fn sala(&self, codigo: &str) -> Result<SalaCompartida, String> {
        let mut salas = self.salas.lock().await;
        if let Some(s) = salas.get(codigo) {
            return Ok(s.clone());
        }
        let guardada = self.db.cargar_sala(codigo).await.map_err(|e| {
            eprintln!("No se pudo leer la sala {codigo}: {e}");
            "No se pudo abrir la sala".to_string()
        })?;
        // Un guardado de una versión incompatible se descarta y se abre una sala nueva.
        let guardado = guardada.and_then(|t| serde_json::from_str::<Guardado>(&t).ok()).unwrap_or_else(|| Guardado {
            partida: uuid::Uuid::new_v4().to_string(),
            juego: nueva_partida(),
            claves: BTreeMap::new(),
            usuarios: BTreeMap::new(),
            resultado_guardado: false,
            fotos: BTreeMap::new(),
            chat: Vec::new(),
        });
        let sala = Arc::new(Mutex::new(Sala::new(codigo, guardado)));
        salas.insert(codigo.to_string(), sala.clone());
        Ok(sala)
    }
}

/// Direcciones de esta PC: (nombre del adaptador, IPv4).
pub fn direcciones() -> Vec<(String, IpAddr)> {
    local_ip_address::list_afinet_netifas()
        .unwrap_or_default()
        .into_iter()
        .filter(|(_, ip)| ip.is_ipv4() && !ip.is_loopback())
        .collect()
}

pub fn direccion_cable() -> Option<IpAddr> {
    direcciones().into_iter().find(|(n, _)| n.to_lowercase().starts_with("ethernet")).map(|(_, ip)| ip)
}

fn enlaces(app: &App) -> Vec<String> {
    let ips: Vec<IpAddr> = if app.cable {
        direccion_cable().into_iter().collect()
    } else {
        direcciones()
            .into_iter()
            .filter(|(n, ip)| !n.to_lowercase().starts_with("vethernet") && !ip.to_string().starts_with("169.254"))
            .map(|(_, ip)| ip)
            .collect()
    };
    ips.into_iter().map(|ip| format!("http://{ip}:{}", app.puerto)).collect()
}

fn es_local(ip: IpAddr) -> bool {
    let ip = ip.to_canonical();
    ip.is_loopback() || direcciones().iter().any(|(_, propia)| *propia == ip)
}

/// `raiz` es la carpeta del proyecto (la que tiene `public` y `node_modules`).
pub fn rutas(app: Arc<App>, raiz: &Path) -> Router {
    // Estas cuentan como las únicas carpetas visibles desde el navegador.
    Router::new()
        .route("/ws", get(conectar))
        .route("/api/ranking", get(ranking))
        .route("/api/estadisticas", get(estadisticas))
        .route("/api/foto", post(subir_foto))
        .route("/api/foto/{id}", get(ver_foto))
        .nest_service("/vendor/three", ServeDir::new(raiz.join("node_modules/three/build")))
        .nest_service("/vendor/addons", ServeDir::new(raiz.join("node_modules/three/examples/jsm")))
        .nest_service("/imagenes", ServeDir::new(raiz.join("backend/imagenes")))
        .fallback_service(ServeDir::new(raiz.join("public")))
        // El navegador pregunta siempre si el archivo cambió (evita mezclar versiones).
        .layer(SetResponseHeaderLayer::overriding(header::CACHE_CONTROL, HeaderValue::from_static("no-cache")))
        .with_state(app)
}

async fn ranking(State(app): State<Arc<App>>) -> Response {
    match app.db.ranking().await {
        Ok(lista) => Json(lista).into_response(),
        Err(e) => {
            eprintln!("Ranking: {e}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

/// `?origen=simuladas` muestra las partidas de `npm run simular`; si no, las jugadas de verdad.
async fn estadisticas(State(app): State<Arc<App>>, Query(q): Query<HashMap<String, String>>) -> Response {
    match app.db.eventos(q.get("origen").is_some_and(|o| o == "simuladas")).await {
        Ok(lista) => Json(crate::estadisticas::resumir(&lista)).into_response(),
        Err(e) => {
            eprintln!("Estadísticas: {e}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

const FOTO_MAXIMA: usize = 100_000;

/// Cambia la foto del jugador dueño de la clave secreta. Sin contenido, la quita.
async fn subir_foto(
    State(app): State<Arc<App>>,
    Query(q): Query<HashMap<String, String>>,
    cabeceras: HeaderMap,
    imagen: Bytes,
) -> Result<StatusCode, (StatusCode, &'static str)> {
    // La página la achica antes de mandarla; solo se acepta un JPEG pequeño.
    if !imagen.is_empty() && (imagen.len() > FOTO_MAXIMA || !imagen.starts_with(&[0xFF, 0xD8, 0xFF])) {
        return Err((StatusCode::BAD_REQUEST, "La foto no es válida"));
    }
    let fallo = (StatusCode::INTERNAL_SERVER_ERROR, "No se pudo guardar la foto");
    let abierta = app.salas.lock().await.get(q.get("sala").map_or("", String::as_str)).cloned();
    let clave = cabeceras.get("x-token").and_then(|v| v.to_str().ok()).unwrap_or("");
    let Some(sala) = abierta else { return Err((StatusCode::FORBIDDEN, "Entra primero a la sala")) };
    let mut s = sala.lock().await;
    let Some(id) = s.g.claves.get(clave).cloned() else { return Err((StatusCode::FORBIDDEN, "Entra primero a la sala")) };
    let usuario = s.g.usuarios.get(&id).copied();
    if imagen.is_empty() {
        s.g.fotos.remove(&id);
        if let Some(u) = usuario {
            app.db.olvidar_foto(u).await.map_err(|_| fallo)?;
        }
    } else {
        let foto = uuid::Uuid::new_v4().to_string();
        app.db.guardar_foto(&foto, &imagen, usuario).await.map_err(|_| fallo)?;
        s.g.fotos.insert(id, foto);
    }
    s.difundir(app.tiempo_turno);
    s.guardar(&app.db).await;
    Ok(StatusCode::NO_CONTENT)
}

async fn ver_foto(State(app): State<Arc<App>>, UrlPath(id): UrlPath<String>) -> Response {
    match app.db.cargar_foto(&id).await {
        Ok(Some(imagen)) => ([(header::CONTENT_TYPE, "image/jpeg"), (header::X_CONTENT_TYPE_OPTIONS, "nosniff")], imagen).into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn conectar(ws: WebSocketUpgrade, ConnectInfo(ip): ConnectInfo<SocketAddr>, State(app): State<Arc<App>>) -> Response {
    ws.max_message_size(2048).on_upgrade(move |socket| atender(socket, es_local(ip.ip()), app))
}

async fn atender(socket: WebSocket, local: bool, app: Arc<App>) {
    static SIGUIENTE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    let numero = SIGUIENTE.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let (mut escribir, mut leer) = socket.split();
    let (salida, mut cola) = mpsc::unbounded_channel::<Message>();
    let envio = tokio::spawn(async move {
        while let Some(m) = cola.recv().await {
            if escribir.send(m).await.is_err() {
                break;
            }
        }
    });
    let enviar = |v: Value| {
        let _ = salida.send(Message::text(v.to_string()));
    };

    enviar(json!({
        "tipo": "datos", "tablero": DATOS.tablero, "personajes": DATOS.personajes, "grupos": DATOS.grupos,
        "nombresGrupos": DATOS.grupos_nombres,
        "cuyes": DATOS.cuyes, "premio": DATOS.premio_reto, "premioToques": DATOS.premio_toques, "opciones": DATOS.opciones, "poderes": DATOS.poderes,
        "enlaces": enlaces(&app), "local": local, "fotos": true, "chat": true,
    }));

    let mut sala: Option<SalaCompartida> = None;
    while let Some(Ok(crudo)) = leer.next().await {
        let Message::Text(texto) = crudo else { continue };
        let resultado = match serde_json::from_str::<Value>(&texto) {
            Err(_) => Err("Mensaje inválido".to_string()),
            Ok(m) if m["tipo"] == "entrar" => match sala {
                Some(_) => Ok(()),
                None => entrar(&app, &m, numero, local, &salida).await.map(|s| sala = Some(s)),
            },
            Ok(m) => match &sala {
                None => Err("Primero entra a la sala".to_string()),
                Some(s) => mensaje(&app, &mut *s.lock().await, numero, local, &m).await,
            },
        };
        if let Err(texto) = resultado {
            enviar(json!({ "tipo": "error", "texto": texto }));
        }
    }

    if let Some(s) = sala {
        let mut s = s.lock().await;
        if let Some(c) = s.clientes.remove(&numero) {
            // En la sala de espera se libera el puesto; en partida se conserva para que pueda volver.
            if s.g.juego.fase == Fase::Sala && !s.conectado(&c.id) {
                s.g.juego.quitar(&c.id);
                s.g.claves.retain(|_, id| *id != c.id);
                s.g.usuarios.remove(&c.id);
            }
            s.difundir(app.tiempo_turno);
            s.guardar(&app.db).await;
        }
    }
    envio.abort();
}

async fn entrar(
    app: &App,
    m: &Value,
    numero: u64,
    local: bool,
    salida: &mpsc::UnboundedSender<Message>,
) -> Result<SalaCompartida, String> {
    let codigo: String = m["sala"]
        .as_str()
        .unwrap_or("")
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .take(12)
        .collect::<String>()
        .to_uppercase();
    let codigo = if codigo.is_empty() { SALA_PRINCIPAL.to_string() } else { codigo };
    let nombre: String = m["nombre"].as_str().unwrap_or("").trim().chars().take(16).collect();
    let cuenta = match m["contrasena"].as_str().filter(|c| !c.is_empty()) {
        Some(clave) if !nombre.is_empty() => Some(app.db.entrar(&nombre, clave).await?),
        _ => None,
    };

    let compartida = app.sala(&codigo).await?;
    let mut s = compartida.lock().await;
    s.g.juego.ahora = ahora();

    // Vuelve a su sitio: por la clave de esta pestaña, la recordada del equipo o su cuenta.
    let por_clave = |s: &Sala, campo: &str| {
        let id = s.g.claves.get(m[campo].as_str()?)?.clone();
        s.g.juego.jugador(&id).map(|_| id)
    };
    let libre = |s: &Sala, id: &String| !s.conectado(id);
    let previo = por_clave(&s, "token")
        .or_else(|| por_clave(&s, "recordado").filter(|id| libre(&s, id)))
        .or_else(|| {
            let u = cuenta?;
            s.g.usuarios.iter().find(|(id, usuario)| **usuario == u && libre(&s, id)).map(|(id, _)| id.clone())
        });

    let id = match previo {
        Some(id) => id,
        None => {
            // Una partida terminada que nadie mira deja la sala libre.
            if s.g.juego.fase == Fase::Terminado && s.clientes.is_empty() {
                reiniciar(&mut s);
            }
            let id = uuid::Uuid::new_v4().to_string();
            s.g.juego.unir(&id, &nombre, false).map_err(|e| {
                if s.g.juego.fase == Fase::Sala {
                    e
                } else {
                    format!("La sala {codigo} ya está jugando: usa otro código de sala")
                }
            })?;
            let nombre = s.g.juego.jugador(&id).map(|j| j.nombre.clone()).unwrap_or_default();
            s.g.juego.log(format!("{nombre} entró a la sala"));
            id
        }
    };

    // Cada entrada recibe una clave secreta nueva; el id público no sirve para suplantar.
    let clave = uuid::Uuid::new_v4().to_string();
    s.g.claves.retain(|_, x| *x != id);
    s.g.claves.insert(clave.clone(), id.clone());
    if let Some(u) = cuenta {
        s.g.usuarios.insert(id.clone(), u);
        // La cuenta trae su foto de otras partidas.
        if let Ok(Some(foto)) = app.db.foto_de(u).await {
            s.g.fotos.insert(id.clone(), foto);
        }
    }
    s.clientes.insert(numero, Cliente { id: id.clone(), salida: salida.clone() });
    if local {
        s.locales.insert(id.clone());
        // La PC del juego manda, salvo que ya mande otra pestaña de la misma PC.
        let manda = s.g.juego.anfitrion().map(|a| a.id.clone());
        if !manda.is_some_and(|a| s.locales.contains(&a) && s.conectado(&a)) {
            s.g.juego.anfitrion_id = Some(id.clone());
        }
    }
    let _ = salida.send(Message::text(json!({ "tipo": "bienvenida", "token": clave, "id": id, "sala": codigo }).to_string()));
    let _ = salida.send(Message::text(json!({ "tipo": "chats", "lista": s.g.chat }).to_string()));
    s.ultima_jugada = ahora();
    s.difundir(app.tiempo_turno);
    s.guardar(&app.db).await;
    drop(s);
    Ok(compartida)
}

/// Nueva partida en la misma sala, con los que siguen conectados y los robots.
fn reiniciar(s: &mut Sala) {
    let mut juego = nueva_partida();
    juego.ahora = ahora();
    juego.config = s.g.juego.config.clone();
    juego.anfitrion_id = s.g.juego.anfitrion_id.clone();
    for a in &s.g.juego.jugadores {
        if !a.robot && !s.conectado(&a.id) {
            continue;
        }
        if juego.unir(&a.id, &a.nombre, a.robot).is_ok() {
            if let Some(j) = juego.jugadores.last_mut() {
                j.personaje = a.personaje.clone();
            }
        }
    }
    s.g.claves.retain(|_, id| juego.jugador(id).is_some());
    s.g.usuarios.retain(|id, _| juego.jugador(id).is_some());
    s.g.juego = juego;
    s.g.partida = uuid::Uuid::new_v4().to_string();
    s.g.resultado_guardado = false;
    s.ocupado_hasta = 0;
    s.ultimo_aviso = 0;
    s.ultima_tirada = 0;
}

async fn mensaje(app: &App, s: &mut Sala, numero: u64, local: bool, m: &Value) -> Resultado {
    let Some(id) = s.clientes.get(&numero).map(|c| c.id.clone()) else {
        return Err("Primero entra a la sala".into());
    };
    s.g.juego.ahora = ahora();
    let anfitrion = s.g.juego.anfitrion().is_some_and(|a| a.id == id);
    let otro = m["id"].as_str().unwrap_or("").to_string();
    match m["tipo"].as_str().unwrap_or("") {
        "chat" => {
            let texto: String = m["texto"].as_str().unwrap_or("").chars().filter(|c| !c.is_control()).take(200).collect();
            let ya = ahora();
            if texto.trim().is_empty() || s.ultimo_chat.get(&numero).is_some_and(|&t| ya.saturating_sub(t) < 400) {
                return Ok(());
            }
            s.ultimo_chat.insert(numero, ya);
            if let Some(j) = s.g.juego.jugador(&id) {
                let mensaje = json!({ "nombre": j.nombre, "color": j.color, "texto": texto.trim() });
                s.publicar(mensaje);
                s.guardar(&app.db).await;
            }
            // Escribir no cuenta como jugada: no alarga el turno.
            return Ok(());
        }
        "mando" => {
            if !local {
                return Err("Solo desde la PC del juego".into());
            }
            s.g.juego.anfitrion_id = Some(id);
        }
        "ajuste" => {
            if !anfitrion {
                return Err("Solo el anfitrión cambia los ajustes".into());
            }
            s.g.juego.configurar(m["clave"].as_str().unwrap_or(""), &m["valor"])?;
        }
        "sacar" => {
            if !anfitrion || s.g.juego.fase != Fase::Sala || otro == id {
                return Err("No se puede sacar a ese jugador".into());
            }
            s.clientes.retain(|_, c| {
                if c.id != otro {
                    return true;
                }
                let _ = c.salida.send(Message::text(json!({ "tipo": "fuera" }).to_string()));
                false
            });
            s.g.juego.quitar(&otro);
            s.g.claves.retain(|_, x| *x != otro);
        }
        "reiniciar" => {
            if !anfitrion {
                return Err("Solo el anfitrión puede reiniciar".into());
            }
            reiniciar(s);
        }
        tipo @ ("robot" | "quitarRobot") => {
            if s.g.juego.fase != Fase::Sala {
                return Err("Los robots se agregan antes de empezar".into());
            }
            if tipo == "robot" {
                s.g.juego.agregar_robot()?;
            } else if let Some(r) = s.g.juego.jugadores.iter().rev().find(|j| j.robot).map(|j| j.id.clone()) {
                s.g.juego.quitar(&r);
            }
        }
        "expulsar" => {
            if !anfitrion {
                return Err("Solo el anfitrión puede expulsar".into());
            }
            if s.conectado(&otro) {
                return Err("Ese jugador sigue conectado".into());
            }
            s.g.juego.quitar(&otro);
        }
        _ => {
            // Una respuesta borra el trato: se describe antes de aplicarla.
            let antes = (m["tipo"] == "responder").then(|| s.contar_trato(&id, m)).flatten();
            s.g.juego.accion(&id, m)?;
            if let Some(texto) = antes.or_else(|| (m["tipo"] == "proponer").then(|| s.contar_trato(&id, m)).flatten()) {
                s.publicar(json!({ "sistema": true, "texto": texto }));
            }
            s.ausencias.remove(&id);
            s.anotar(&app.db, &id, m).await;
        }
    }
    // Las ofertas entre jugadores no alargan el turno de nadie.
    if !matches!(m["tipo"].as_str(), Some("proponer" | "responder")) {
        s.ultima_jugada = ahora();
    }
    s.difundir(app.tiempo_turno);
    // Guardar en cada toque del minijuego sería demasiado.
    if m["tipo"] != "toque" {
        s.guardar(&app.db).await;
    }
    Ok(())
}

/// Avanza una sala: plazos, turnos vencidos y robots. Solo mientras haya alguien mirando.
async fn latido(app: &App, s: &mut Sala) {
    if s.clientes.is_empty() || matches!(s.g.juego.fase, Fase::Sala | Fase::Terminado) {
        return;
    }
    let ya = ahora();
    s.g.juego.ahora = ya;
    if s.g.juego.plazo().is_some_and(|p| ya >= p) {
        s.g.juego.vencer();
    } else if s.tiempo_restante(app.tiempo_turno) == Some(0) {
        if let Some(id) = s.g.juego.actual().map(|j| j.id.clone()) {
            *s.ausencias.entry(id).or_insert(0) += 1;
        }
        s.g.juego.pasar_por_tiempo();
    } else if s.turno_resuelto(ya) {
        s.g.juego.cerrar_turno();
    } else {
        let quieto = ya.saturating_sub(s.desde());
        let jugadas = jugadas_de_robots(&s.g.juego, quieto, &mut s.azar_robots);
        if jugadas.is_empty() {
            return;
        }
        let solo_toques = jugadas.iter().all(|(_, a)| a["tipo"] == "toque");
        for (id, accion) in jugadas {
            let trato = s.contar_trato(&id, &accion);
            match s.g.juego.accion(&id, &accion) {
                Ok(()) => {
                    if let Some(texto) = trato {
                        s.publicar(json!({ "sistema": true, "texto": texto }));
                    }
                    s.anotar(&app.db, &id, &accion).await;
                }
                Err(e) => eprintln!("Robot: {e}"),
            }
        }
        s.ultima_jugada = ya;
        s.difundir(app.tiempo_turno);
        if !solo_toques {
            s.guardar(&app.db).await;
        }
        return;
    }
    s.ultima_jugada = ya;
    s.difundir(app.tiempo_turno);
    s.guardar(&app.db).await;
}

/// Reloj común de todas las salas.
pub async fn relojes(app: Arc<App>) {
    let mut pulso = tokio::time::interval(Duration::from_millis(200));
    pulso.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    loop {
        pulso.tick().await;
        let salas: Vec<SalaCompartida> = app.salas.lock().await.values().cloned().collect();
        for sala in salas {
            latido(&app, &mut *sala.lock().await).await;
        }
    }
}
