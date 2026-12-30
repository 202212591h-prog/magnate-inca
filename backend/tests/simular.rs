//! Juega muchas partidas al azar para detectar errores en las reglas.

use magnate_inca::datos::{Sorpresa, DATOS};
use magnate_inca::juego::{Azar, Fase, Game, Propiedad};
use magnate_inca::robot::jugadas_de_robots;
use serde_json::{json, Value};

fn prop(g: &mut Game, i: usize, j: usize, nivel: u8) {
    let dueno = g.jugadores[j].id.clone();
    g.props.insert(i, Propiedad { dueno, nivel, hipotecada: false });
}

fn dos(azar: Azar) -> Game {
    let mut g = Game::new(1);
    g.azar = azar;
    g.unir("a", "A", false).unwrap();
    g.unir("b", "B", false).unwrap();
    g.accion("a", &json!({ "tipo": "empezar" })).unwrap();
    g
}

fn probar(g: &mut Game, id: &str, accion: Value) -> bool {
    g.accion(id, &accion).is_ok()
}

#[test]
fn partidas_completas_al_azar() {
    let mut azar = Azar::Semilla(1);
    for n in 0..2000u64 {
        let mut g = Game::new(n + 1);
        for i in 0..2 + n % 5 {
            g.unir(&format!("p{i}"), &format!("J{i}"), false).unwrap();
        }
        g.config.cartas = (n % 4) as usize;
        g.config.dados = ["2d6", "2d8", "3d4", "1d12", "1d20"][n as usize % 5].into();
        g.config.uso = if n % 2 == 1 { "una".into() } else { "recarga".into() };
        g.accion("p0", &json!({ "tipo": "empezar" })).unwrap();

        let mut paso = 0;
        while g.fase != Fase::Terminado {
            paso += 1;
            assert!(paso < 20000, "partida {n} atascada en {:?}", g.fase);
            g.ahora += 100;
            let t = g.turno;
            let j = g.jugadores[t].clone();
            let id = j.id.as_str();
            if matches!(g.fase, Fase::Tirar | Fase::Fin) && !j.cartas.is_empty() && azar.siguiente() < 0.2 && probar(&mut g, id, json!({ "tipo": "carta", "indice": 0 })) {
                continue;
            }
            match g.fase {
                Fase::Tirar => {
                    if azar.siguiente() < 0.3 && g.clone().accion(id, &json!({ "tipo": "viajar", "casilla": 5 })).is_ok() {
                        probar(&mut g, id, json!({ "tipo": "viajar", "casilla": 5 }));
                        continue;
                    }
                    for i in g.suyas(t) {
                        if azar.siguiente() < 0.1 {
                            probar(&mut g, id, json!({ "tipo": "hipotecar", "casilla": i }));
                        }
                        if azar.siguiente() < 0.2 {
                            probar(&mut g, id, json!({ "tipo": "redimir", "casilla": i }));
                        }
                        let otro = (t + 1) % g.jugadores.len();
                        let para = g.jugadores[otro].id.clone();
                        let pide: Vec<usize> = g.suyas(otro).into_iter().take(1).collect();
                        if azar.siguiente() < 0.05 && probar(&mut g, id, json!({ "tipo": "proponer", "para": para, "doy": [i], "pido": pide, "pidoDinero": 20 })) {
                            let num = g.tratos.last().unwrap().num;
                            probar(&mut g, &para, json!({ "tipo": "responder", "num": num, "aceptar": true }));
                        }
                    }
                    for i in g.suyas(t) {
                        if azar.siguiente() < 0.5 {
                            probar(&mut g, id, json!({ "tipo": "construir", "casilla": i }));
                        }
                    }
                    if j.carcel > 0 && azar.siguiente() < 0.5 {
                        probar(&mut g, id, json!({ "tipo": "fianza" }));
                    }
                    assert!(probar(&mut g, id, json!({ "tipo": "tirar" })));
                }
                Fase::Comprar => {
                    if !(azar.siguiente() < 0.8 && probar(&mut g, id, json!({ "tipo": "comprar" }))) {
                        assert!(probar(&mut g, id, json!({ "tipo": "rechazar" })));
                    }
                }
                Fase::Ruleta => assert!(probar(&mut g, id, json!({ "tipo": "girar" }))),
                Fase::Girando | Fase::Duelo => g.vencer(),
                Fase::Reto => {
                    g.ahora += 4000;
                    for x in g.vivos() {
                        let otro = g.jugadores[x].id.clone();
                        probar(&mut g, &otro, json!({ "tipo": "toque" }));
                        probar(&mut g, &otro, json!({ "tipo": "apostar", "cuy": azar.indice(4) }));
                    }
                    g.vencer();
                }
                Fase::Elegir => {
                    let otro = g.vivos().into_iter().find(|&x| x != t).unwrap();
                    let otro = g.jugadores[otro].id.clone();
                    assert!(probar(&mut g, id, json!({ "tipo": "elegir", "id": otro })));
                }
                Fase::Subasta => {
                    for x in g.vivos() {
                        let otro = g.jugadores[x].id.clone();
                        if azar.siguiente() < 0.5 {
                            probar(&mut g, &otro, json!({ "tipo": "pujar", "monto": 50 }));
                        }
                    }
                    g.cerrar_subasta();
                }
                Fase::Renta => {
                    if !(azar.siguiente() < 0.2 && probar(&mut g, id, json!({ "tipo": "duelo" }))) {
                        assert!(probar(&mut g, id, json!({ "tipo": "pagar" })));
                    }
                }
                _ if azar.siguiente() < 0.05 => g.pasar_por_tiempo(),
                _ => {
                    let mia = g.suyas(t).into_iter().find(|i| g.props[i].nivel == 0);
                    if let Some(mia) = mia {
                        if azar.siguiente() < 0.1 && probar(&mut g, id, json!({ "tipo": "subastar", "casilla": mia })) {
                            continue;
                        }
                    }
                    assert!(probar(&mut g, id, json!({ "tipo": "terminar" })), "no termina en {:?}", g.fase);
                }
            }
            for x in &g.jugadores {
                assert!(x.dinero >= 0, "dinero negativo en partida {n}");
            }
            for p in g.props.values() {
                assert!(!g.jugador(&p.dueno).unwrap().quebrado, "propiedad de quebrado en partida {n}");
            }
            if g.fase != Fase::Terminado {
                assert!(!g.actual().unwrap().quebrado, "turno de un quebrado en partida {n}");
            }
        }
        assert!(g.ganador.is_some());
    }
}

#[test]
fn los_robots_terminan_sus_partidas() {
    let mut azar = Azar::Semilla(7);
    for n in 0..500u64 {
        let mut g = Game::new(n + 1);
        g.unir("humano", "Ana", false).unwrap();
        for _ in 0..1 + n % 5 {
            g.agregar_robot().unwrap();
        }
        g.jugadores[0].robot = true; // en la prueba también juega solo
        g.aplicar_ajustes();
        g.fase = Fase::Tirar;
        let mut paso = 0;
        while g.fase != Fase::Terminado {
            paso += 1;
            assert!(paso < 40000, "robots atascados en {:?}", g.fase);
            for (id, a) in jugadas_de_robots(&g, 5000, &mut azar) {
                g.accion(&id, &a).unwrap_or_else(|e| panic!("jugada rechazada {a}: {e}"));
            }
            g.ahora += 500;
            match g.plazo() {
                Some(p) if g.fase == Fase::Girando || g.ahora >= p => g.vencer(),
                _ => g.ahora += 500,
            }
        }
    }
}

#[test]
fn todos_los_premios_de_la_ruleta_hacen_algo() {
    for op in &DATOS.ruleta {
        let mut g = dos(Azar::Fijo(0.3));
        prop(&mut g, 1, 0, 2);
        g.jugadores[1].dinero = 900;
        g.rueda = Some(magnate_inca::juego::Rueda {
            clase: "ruleta".into(),
            titulo: String::new(),
            opciones: vec![op.clone()],
            elegido: Some(0),
            num: None,
            jugador: None,
        });
        g.fase = Fase::Fin;
        let foto = |g: &Game| json!([g.fase, g.jugadores, g.props, g.pozo, g.avisos.len()]).to_string();
        let antes = foto(&g);
        g.fase = Fase::Girando;
        g.resolver_giro();
        assert_ne!(foto(&g), antes, "el premio \"{}\" no hace nada", op.corto);
    }
}

#[test]
fn la_ruleta_respeta_sus_porcentajes() {
    assert_eq!(DATOS.ruleta.iter().map(|o| o.peso).sum::<u32>(), 100);
    let mut veces = vec![0u32; DATOS.ruleta.len()];
    let mut g = dos(Azar::Semilla(7));
    for _ in 0..20_000 {
        g.rueda = Some(magnate_inca::juego::Rueda {
            clase: "ruleta".into(),
            titulo: String::new(),
            opciones: DATOS.ruleta.clone(),
            elegido: None,
            num: None,
            jugador: None,
        });
        g.fase = Fase::Ruleta;
        g.accion("a", &json!({ "tipo": "girar" })).unwrap();
        veces[g.rueda.as_ref().unwrap().elegido.unwrap()] += 1;
    }
    for (op, n) in DATOS.ruleta.iter().zip(veces) {
        let real = f64::from(n) / 200.0;
        assert!((real - f64::from(op.peso)).abs() < 1.0, "{}: salió {real} %", op.corto);
    }
}

#[test]
fn rentas_de_transporte() {
    let mut g = dos(Azar::Semilla(1));
    let t: Vec<usize> = (0..40).filter(|&i| DATOS.tablero[i].tipo == "transporte").collect();
    assert_eq!(t.len(), 4);
    for (k, renta) in [25, 50, 100, 200].into_iter().enumerate() {
        prop(&mut g, t[k], 0, 0);
        assert_eq!(g.calcular_renta(t[0]), renta);
        assert_eq!(DATOS.tablero[t[k]].precio, Some(200));
    }
}

#[test]
fn el_nino_y_cr7() {
    let mut g = dos(Azar::Fijo(0.3));
    for i in [1, 4, 6, 8, 11] {
        prop(&mut g, i, 0, 1);
    }
    g.fenomeno_del_nino();
    assert_eq!(g.props.len(), 2);
    for p in g.props.values_mut() {
        p.nivel = 0;
    }
    let antes = g.jugadores[0].dinero;
    g.aplicar(0, &Sorpresa { efecto: "vender2".into(), ..Default::default() });
    assert_eq!((g.props.len(), g.jugadores[0].dinero), (2, antes));
}

#[test]
fn la_renta_solo_pregunta_si_queda_la_ruleta_rusa() {
    for duelos in [1, 0] {
        let mut g = dos(Azar::Semilla(1));
        prop(&mut g, 1, 1, 0);
        g.jugadores[0].duelos = duelos;
        g.jugadores[0].pos = 1;
        let antes = (g.jugadores[0].dinero, g.jugadores[1].dinero);
        let monto = g.calcular_renta(1);
        g.caer(0);
        assert_eq!(g.fase, if duelos > 0 { Fase::Renta } else { Fase::Fin });
        let esperado = if duelos > 0 { antes } else { (antes.0 - monto, antes.1 + monto) };
        assert_eq!((g.jugadores[0].dinero, g.jugadores[1].dinero), esperado);
    }
}

#[test]
fn el_tablero_cubre_las_13_provincias() {
    let ciudades = DATOS.tablero.iter().filter(|c| c.tipo == "calle").count();
    assert_eq!((DATOS.tablero.len(), ciudades), (40, 21));
}

#[test]
fn una_foto_reemplaza_al_dibujo() {
    let carpeta = std::env::temp_dir().join(format!("magnate-fotos-{}", std::process::id()));
    std::fs::create_dir_all(&carpeta).unwrap();
    std::fs::write(carpeta.join("paruro.jpg"), b"foto").unwrap();
    let mut tablero = DATOS.tablero.clone();
    tablero[1].imagen = Some("paruro.svg".into());
    tablero[4].imagen = Some("acomayo.svg".into());
    magnate_inca::datos::preferir_fotos(&mut tablero, &carpeta);
    std::fs::remove_dir_all(&carpeta).unwrap();
    assert_eq!(tablero[1].imagen.as_deref(), Some("paruro.jpg"));
    assert_eq!(tablero[4].imagen.as_deref(), Some("acomayo.svg"));
}

#[test]
fn hipoteca_y_redencion() {
    let mut g = dos(Azar::Fijo(0.0));
    prop(&mut g, 1, 0, 0);
    let antes = g.jugadores[0].dinero;
    assert!(probar(&mut g, "a", json!({ "tipo": "hipotecar", "casilla": 1 })));
    assert_eq!(g.jugadores[0].dinero, antes + 30);
    assert_eq!(g.calcular_renta(1), 0);
    assert_eq!(g.patrimonio(0), antes + 30 + 30);
    assert!(!probar(&mut g, "a", json!({ "tipo": "vender", "casilla": 1 })));
    assert!(!probar(&mut g, "a", json!({ "tipo": "subastar", "casilla": 1 })));
    assert!(probar(&mut g, "a", json!({ "tipo": "redimir", "casilla": 1 })));
    assert_eq!(g.jugadores[0].dinero, antes + 30 - 33);
    assert!(g.calcular_renta(1) > 0);
}

#[test]
fn tratos_entre_jugadores() {
    let mut g = dos(Azar::Fijo(0.0));
    prop(&mut g, 1, 0, 0);
    prop(&mut g, 3, 1, 0);
    let (a, b) = (g.jugadores[0].dinero, g.jugadores[1].dinero);
    let oferta = json!({ "tipo": "proponer", "para": "b", "doy": [1], "doyDinero": 50, "pido": [3], "pidoDinero": 0 });
    assert!(probar(&mut g, "a", oferta.clone()));
    let num = g.tratos[0].num;
    // Solo quien recibe puede aceptar.
    assert!(!probar(&mut g, "a", json!({ "tipo": "responder", "num": num, "aceptar": true })));
    assert!(probar(&mut g, "b", json!({ "tipo": "responder", "num": num, "aceptar": true })));
    assert_eq!((g.props[&1].dueno.as_str(), g.props[&3].dueno.as_str()), ("b", "a"));
    assert_eq!((g.jugadores[0].dinero, g.jugadores[1].dinero), (a - 50, b + 50));
    // Ya no es suya: no puede volver a ofrecerla.
    assert!(!probar(&mut g, "a", oferta));
    prop(&mut g, 3, 0, 1);
    assert!(!probar(&mut g, "a", json!({ "tipo": "proponer", "para": "b", "doy": [3] })));
}

#[test]
fn los_dados_no_estan_cargados() {
    for (tipo, cantidad, caras) in [("2d6", 2, 6), ("3d4", 3, 4), ("1d20", 1, 20)] {
        let mut g = dos(Azar::Semilla(11));
        g.config.dados = tipo.into();
        let mut veces = vec![0u32; caras];
        for _ in 0..100_000 {
            g.fase = Fase::Tirar;
            g.turno = 0;
            g.dobles = 0;
            g.jugadores[0].carcel = 0;
            g.jugadores[0].dinero = 5000;
            g.accion("a", &json!({ "tipo": "tirar" })).unwrap();
            assert_eq!(g.dados.len(), cantidad);
            for &d in &g.dados {
                veces[usize::from(d) - 1] += 1;
            }
        }
        let esperado = f64::from(100_000 * cantidad as u32) / caras as f64;
        for (cara, n) in veces.iter().enumerate() {
            let desvio = (f64::from(*n) - esperado).abs() / esperado;
            assert!(desvio < 0.05, "{tipo}: la cara {} salió {n} veces (esperado {esperado})", cara + 1);
        }
    }
}

#[test]
fn tres_dobles_seguidos_mandan_a_la_carcel() {
    // Con el azar fijo los dos dados salen iguales.
    let mut g = dos(Azar::Fijo(0.0));
    for vez in 1..=3 {
        g.fase = Fase::Tirar;
        g.accion("a", &json!({ "tipo": "tirar" })).unwrap();
        assert_eq!(g.jugadores[0].carcel > 0, vez == 3, "tirada {vez}");
    }
}

#[test]
fn las_estadisticas_cuadran_con_lo_jugado() {
    let mut azar = Azar::Semilla(3);
    let mut eventos = Vec::new();
    for n in 0..20u64 {
        let g = magnate_inca::simulacion::partida(n + 1, 4, &mut azar).unwrap();
        assert_eq!(g.eventos.iter().filter(|e| e.tipo == "fin").count(), 4);
        eventos.extend(g.eventos.into_iter().map(|e| (format!("p{n}"), e)));
    }
    let r = magnate_inca::estadisticas::resumir(&eventos);
    assert_eq!(r["terminadas"], 20);
    assert_eq!(r["base"], 25);
    assert!(r["grupos"].as_array().unwrap().iter().any(|g| g["rentaPorPartida"].as_i64() > Some(0)));
    assert!(!r["sorpresas"].as_array().unwrap().is_empty());
    assert!(!r["lider"].as_array().unwrap().is_empty());
}
