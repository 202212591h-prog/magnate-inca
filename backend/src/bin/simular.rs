//! `npm run simular -- 300`: juega partidas de robots y guarda sus estadísticas.

use magnate_inca::{db::Db, juego::Azar, simulacion};
use std::path::Path;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cuantas: u64 = std::env::args().nth(1).and_then(|n| n.parse().ok()).unwrap_or(300);
    let archivo = std::env::var("BASE_DE_DATOS")
        .unwrap_or_else(|_| Path::new(env!("CARGO_MANIFEST_DIR")).join("../magnate.db").to_string_lossy().into_owned());
    let db = Db::abrir(&archivo).await?;
    // Las simulaciones anteriores pueden ser de otras reglas: se reemplazan.
    db.borrar_simulaciones().await?;
    let inicio = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)?.as_nanos() as u64;
    let mut azar = Azar::Semilla(inicio);
    for n in 0..cuantas {
        let juego = simulacion::partida(inicio.wrapping_add(n), 4, &mut azar)?;
        db.guardar_eventos(&format!("sim-{inicio}-{n}"), &juego.eventos).await?;
        if (n + 1) % 50 == 0 || n + 1 == cuantas {
            println!("  {} de {cuantas} partidas", n + 1);
        }
    }
    println!("\n  Listo. Mira los resultados en la página de estadísticas del juego.");
    Ok(())
}
