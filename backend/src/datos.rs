//! Tablero, cartas y ruleta. Se leen de `datos/juego.json`: cambia nombres y precios allí.

use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, path::Path, sync::LazyLock};

pub const SUELDO: i64 = 200;
pub const FIANZA: i64 = 100;
pub const MAX_NIVEL: u8 = 4; // 1-3 casas, 4 = hotel

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Casilla {
    pub tipo: String,
    pub nombre: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub grupo: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub precio: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub monto: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icono: Option<String>,
    /// Archivo dentro de `backend/imagenes`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imagen: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub texto: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub efecto: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub valor: Option<i64>,
}

/// Sorpresa de un mazo o porción de la ruleta.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Sorpresa {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub id: String,
    pub icono: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub corto: String,
    pub texto: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub efecto: String,
    pub valor: i64,
    /// Solo en la ruleta: probabilidad en porcentaje, color y textos alternativos.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub grupo: String,
    #[serde(skip_serializing_if = "is_zero")]
    pub peso: u32,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub chistes: Vec<String>,
}

fn is_zero(n: &u32) -> bool {
    *n == 0
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Carta {
    pub texto: String,
    pub efecto: String,
    pub monto: i64,
    pub pasos: usize,
    /// Número de casilla o nombre del lugar.
    pub destino: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Personaje {
    pub id: String,
    pub nombre: String,
    pub icono: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Poder {
    pub icono: String,
    pub nombre: String,
    pub texto: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Ajustes {
    pub maximo: usize,
    pub dinero: i64,
    pub rondas: u32,
    pub cartas: usize,
    pub uso: String,
    /// Dados de la partida: "2d6", "3d4", "1d20"… (cantidad y caras).
    #[serde(default = "dados_clasicos")]
    pub dados: String,
}

fn dados_clasicos() -> String {
    "2d6".into()
}

impl Ajustes {
    pub fn cantidad_y_caras(&self) -> (usize, u8) {
        let leido = self.dados.split_once('d').and_then(|(n, c)| Some((n.parse().ok()?, c.parse().ok()?)));
        leido.unwrap_or((2, 6))
    }
}

#[derive(Debug, Deserialize)]
pub struct Datos {
    pub tablero: Vec<Casilla>,
    pub grupos: Vec<String>,
    pub grupos_nombres: Vec<String>,
    pub personajes: Vec<Personaje>,
    pub colores: Vec<String>,
    pub cartas: Vec<Carta>,
    pub mazos: BTreeMap<String, Vec<Sorpresa>>,
    pub ruleta: Vec<Sorpresa>,
    pub cuyes: Vec<String>,
    pub premio_reto: i64,
    /// Dedos rápidos paga menos: se gana por habilidad, no por suerte.
    pub premio_toques: i64,
    pub opciones: BTreeMap<String, Vec<serde_json::Value>>,
    pub ajustes: Ajustes,
    pub poderes: BTreeMap<String, Poder>,
}

const INCLUIDOS: &str = include_str!("../datos/juego.json");

/// Si existe el archivo en disco se usa (se puede editar sin compilar); si no, la copia incluida.
pub static DATOS: LazyLock<Datos> = LazyLock::new(|| {
    let ruta = concat!(env!("CARGO_MANIFEST_DIR"), "/datos/juego.json");
    let texto = std::fs::read_to_string(ruta).unwrap_or_else(|_| INCLUIDOS.to_string());
    let mut datos: Datos = serde_json::from_str(&texto).expect("datos/juego.json tiene un error");
    preferir_fotos(&mut datos.tablero, Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/imagenes")));
    datos
});

/// Si junto a `lugar.svg` hay una foto `lugar.jpg` (o png, jpeg, webp), se usa la foto.
pub fn preferir_fotos(tablero: &mut [Casilla], carpeta: &Path) {
    for c in tablero {
        let Some(imagen) = &c.imagen else { continue };
        let base = Path::new(imagen).with_extension("");
        let foto = ["jpg", "jpeg", "jfif", "png", "webp"]
            .iter()
            .map(|ext| base.with_extension(ext))
            .find(|nombre| carpeta.join(nombre).is_file());
        if let Some(foto) = foto {
            c.imagen = Some(foto.to_string_lossy().into_owned());
        }
    }
}
