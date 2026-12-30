//! Partidas completas entre robots, sin servidor ni esperas.

use crate::juego::{Azar, Fase, Game};
use crate::robot::jugadas_de_robots;

/// Juega una partida de `jugadores` robots. Falla si se atascan.
pub fn partida(semilla: u64, jugadores: usize, azar: &mut Azar) -> Result<Game, String> {
    let mut g = Game::new(semilla);
    for i in 0..jugadores {
        g.unir(&format!("sim{i}"), &format!("Robot {}", i + 1), true)?;
    }
    g.aplicar_ajustes();
    g.fase = Fase::Tirar;
    let mut paso = 0;
    while g.fase != Fase::Terminado {
        paso += 1;
        if paso > 40_000 {
            return Err(format!("robots atascados en {:?}", g.fase));
        }
        for (id, a) in jugadas_de_robots(&g, 5000, azar) {
            g.accion(&id, &a).map_err(|e| format!("jugada rechazada {a}: {e}"))?;
        }
        g.ahora += 500;
        match g.plazo() {
            Some(p) if g.fase == Fase::Girando || g.ahora >= p => g.vencer(),
            _ => g.ahora += 500,
        }
    }
    Ok(g)
}
