//! Todo lo que se guarda en SQLite: usuarios, salas, resultados y jugadas.

use crate::estadisticas::Evento;
use argon2::password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{Row, SqlitePool};

const ESQUEMA: &str = r#"
CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
    clave_hash TEXT NOT NULL,
    creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS salas (
    codigo TEXT PRIMARY KEY,
    estado TEXT NOT NULL,
    actualizada TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS partidas (
    id TEXT PRIMARY KEY,
    sala TEXT NOT NULL,
    rondas INTEGER NOT NULL,
    terminada TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS resultados (
    partida_id TEXT NOT NULL REFERENCES partidas(id),
    usuario_id INTEGER REFERENCES usuarios(id),
    nombre TEXT NOT NULL,
    robot INTEGER NOT NULL,
    patrimonio INTEGER NOT NULL,
    quebrado INTEGER NOT NULL,
    gano INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS jugadas (
    id INTEGER PRIMARY KEY,
    partida_id TEXT NOT NULL,
    jugador TEXT NOT NULL,
    accion TEXT NOT NULL,
    momento TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS eventos (
    id INTEGER PRIMARY KEY,
    partida_id TEXT NOT NULL,
    ronda INTEGER NOT NULL,
    tipo TEXT NOT NULL,
    jugador TEXT NOT NULL,
    robot INTEGER NOT NULL,
    casilla INTEGER,
    monto INTEGER NOT NULL,
    detalle TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fotos (
    id TEXT PRIMARY KEY,
    imagen BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS fotos_usuario (
    usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id),
    foto_id TEXT NOT NULL REFERENCES fotos(id)
);
"#;

pub struct Resultado {
    pub usuario_id: Option<i64>,
    pub nombre: String,
    pub robot: bool,
    pub patrimonio: i64,
    pub quebrado: bool,
    pub gano: bool,
}

#[derive(Serialize)]
pub struct Puesto {
    pub nombre: String,
    pub partidas: i64,
    pub victorias: i64,
    pub mejor_patrimonio: i64,
}

#[derive(Clone)]
pub struct Db(SqlitePool);

impl Db {
    /// `ruta` es un archivo, o ":memory:" para las pruebas.
    pub async fn abrir(ruta: &str) -> Result<Db, sqlx::Error> {
        let opciones = SqliteConnectOptions::new().filename(ruta).create_if_missing(true);
        // Una sola conexión: las escrituras no compiten y ":memory:" funciona.
        let pool = SqlitePoolOptions::new().max_connections(1).connect_with(opciones).await?;
        sqlx::raw_sql(ESQUEMA).execute(&pool).await?;
        Ok(Db(pool))
    }

    /// Crea la cuenta la primera vez que se usa el nombre; después exige la misma contraseña.
    pub async fn entrar(&self, nombre: &str, contrasena: &str) -> Result<i64, String> {
        if contrasena.chars().count() < 4 {
            return Err("La contraseña debe tener al menos 4 caracteres".into());
        }
        let fila = sqlx::query("SELECT id, clave_hash FROM usuarios WHERE nombre = ?")
            .bind(nombre)
            .fetch_optional(&self.0)
            .await
            .map_err(fallo)?;
        let clave = contrasena.to_string();
        if let Some(fila) = fila {
            let guardada: String = fila.get("clave_hash");
            // Argon2 es lento a propósito: se hace fuera del hilo que atiende el juego.
            let correcta = tokio::task::spawn_blocking(move || {
                PasswordHash::new(&guardada).is_ok_and(|h| Argon2::default().verify_password(clave.as_bytes(), &h).is_ok())
            })
            .await
            .map_err(fallo)?;
            return if correcta { Ok(fila.get("id")) } else { Err("Contraseña incorrecta para ese nombre".into()) };
        }
        let cifrada = tokio::task::spawn_blocking(move || {
            let sal = SaltString::generate(&mut OsRng);
            Argon2::default().hash_password(clave.as_bytes(), &sal).map(|h| h.to_string())
        })
        .await
        .map_err(fallo)?
        .map_err(fallo)?;
        let hecho = sqlx::query("INSERT INTO usuarios (nombre, clave_hash) VALUES (?, ?)")
            .bind(nombre)
            .bind(cifrada)
            .execute(&self.0)
            .await
            .map_err(fallo)?;
        Ok(hecho.last_insert_rowid())
    }

    /// Guarda una foto de perfil; si hay cuenta, queda como la de esa cuenta.
    pub async fn guardar_foto(&self, id: &str, imagen: &[u8], usuario: Option<i64>) -> Result<(), sqlx::Error> {
        sqlx::query("INSERT INTO fotos (id, imagen) VALUES (?, ?)").bind(id).bind(imagen).execute(&self.0).await?;
        if let Some(u) = usuario {
            sqlx::query("INSERT OR REPLACE INTO fotos_usuario VALUES (?, ?)").bind(u).bind(id).execute(&self.0).await?;
        }
        Ok(())
    }

    pub async fn olvidar_foto(&self, usuario: i64) -> Result<(), sqlx::Error> {
        sqlx::query("DELETE FROM fotos_usuario WHERE usuario_id = ?").bind(usuario).execute(&self.0).await?;
        Ok(())
    }

    pub async fn foto_de(&self, usuario: i64) -> Result<Option<String>, sqlx::Error> {
        let fila = sqlx::query("SELECT foto_id FROM fotos_usuario WHERE usuario_id = ?").bind(usuario).fetch_optional(&self.0).await?;
        Ok(fila.map(|f| f.get("foto_id")))
    }

    pub async fn cargar_foto(&self, id: &str) -> Result<Option<Vec<u8>>, sqlx::Error> {
        let fila = sqlx::query("SELECT imagen FROM fotos WHERE id = ?").bind(id).fetch_optional(&self.0).await?;
        Ok(fila.map(|f| f.get("imagen")))
    }

    pub async fn guardar_sala(&self, codigo: &str, estado: &str) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO salas (codigo, estado) VALUES (?, ?)
             ON CONFLICT(codigo) DO UPDATE SET estado = excluded.estado, actualizada = CURRENT_TIMESTAMP",
        )
        .bind(codigo)
        .bind(estado)
        .execute(&self.0)
        .await?;
        Ok(())
    }

    pub async fn cargar_sala(&self, codigo: &str) -> Result<Option<String>, sqlx::Error> {
        let fila = sqlx::query("SELECT estado FROM salas WHERE codigo = ?").bind(codigo).fetch_optional(&self.0).await?;
        Ok(fila.map(|f| f.get("estado")))
    }

    pub async fn guardar_resultado(&self, partida: &str, sala: &str, rondas: u32, lista: &[Resultado]) -> Result<(), sqlx::Error> {
        let mut tx = self.0.begin().await?;
        sqlx::query("INSERT OR IGNORE INTO partidas (id, sala, rondas) VALUES (?, ?, ?)")
            .bind(partida)
            .bind(sala)
            .bind(rondas)
            .execute(&mut *tx)
            .await?;
        for r in lista {
            sqlx::query("INSERT INTO resultados VALUES (?, ?, ?, ?, ?, ?, ?)")
                .bind(partida)
                .bind(r.usuario_id)
                .bind(&r.nombre)
                .bind(r.robot)
                .bind(r.patrimonio)
                .bind(r.quebrado)
                .bind(r.gano)
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await
    }

    pub async fn anotar_jugada(&self, partida: &str, jugador: &str, accion: &str) -> Result<(), sqlx::Error> {
        sqlx::query("INSERT INTO jugadas (partida_id, jugador, accion) VALUES (?, ?, ?)")
            .bind(partida)
            .bind(jugador)
            .bind(accion)
            .execute(&self.0)
            .await?;
        Ok(())
    }

    pub async fn guardar_eventos(&self, partida: &str, lista: &[Evento]) -> Result<(), sqlx::Error> {
        if lista.is_empty() {
            return Ok(());
        }
        let mut tx = self.0.begin().await?;
        for e in lista {
            sqlx::query("INSERT INTO eventos (partida_id, ronda, tipo, jugador, robot, casilla, monto, detalle) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                .bind(partida)
                .bind(e.ronda)
                .bind(&e.tipo)
                .bind(&e.jugador)
                .bind(e.robot)
                .bind(e.casilla.map(|c| c as i64))
                .bind(e.monto)
                .bind(&e.detalle)
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await
    }

    pub async fn borrar_simulaciones(&self) -> Result<(), sqlx::Error> {
        sqlx::query("DELETE FROM eventos WHERE partida_id LIKE 'sim-%'").execute(&self.0).await?;
        Ok(())
    }

    pub async fn eventos(&self, simuladas: bool) -> Result<Vec<(String, Evento)>, sqlx::Error> {
        let filas = sqlx::query("SELECT * FROM eventos WHERE (partida_id LIKE 'sim-%') = ? ORDER BY id")
            .bind(simuladas)
            .fetch_all(&self.0)
            .await?;
        Ok(filas
            .iter()
            .map(|f| {
                let evento = Evento {
                    ronda: f.get("ronda"),
                    tipo: f.get("tipo"),
                    jugador: f.get("jugador"),
                    robot: f.get("robot"),
                    casilla: f.get::<Option<i64>, _>("casilla").map(|c| c as usize),
                    monto: f.get("monto"),
                    detalle: f.get("detalle"),
                };
                (f.get("partida_id"), evento)
            })
            .collect())
    }

    /// Solo cuentan las personas con cuenta.
    pub async fn ranking(&self) -> Result<Vec<Puesto>, sqlx::Error> {
        let filas = sqlx::query(
            "SELECT u.nombre, COUNT(*) AS partidas, SUM(r.gano) AS victorias, MAX(r.patrimonio) AS mejor
             FROM resultados r JOIN usuarios u ON u.id = r.usuario_id
             GROUP BY u.id ORDER BY victorias DESC, mejor DESC LIMIT 10",
        )
        .fetch_all(&self.0)
        .await?;
        Ok(filas
            .iter()
            .map(|f| Puesto {
                nombre: f.get("nombre"),
                partidas: f.get("partidas"),
                victorias: f.get("victorias"),
                mejor_patrimonio: f.get("mejor"),
            })
            .collect())
    }
}

fn fallo(e: impl std::fmt::Display) -> String {
    eprintln!("Base de datos: {e}");
    "No se pudo acceder a la base de datos".into()
}
