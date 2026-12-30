use magnate_inca::{db::Db, servidor};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::Path;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let puerto: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(3000);
    let tiempo_turno: u64 = std::env::var("TIEMPO_TURNO").ok().and_then(|p| p.parse().ok()).unwrap_or(40_000);
    let cable = std::env::args().any(|a| a == "--cable");
    // Carpeta del proyecto: la que contiene `backend`, `public` y `node_modules`.
    let raiz = std::env::var("RAIZ")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| Path::new(env!("CARGO_MANIFEST_DIR")).join(".."));

    let ip = if cable {
        match servidor::direccion_cable() {
            Some(ip) => ip,
            None => {
                println!("\n  No encontré una conexión Ethernet activa. Revisa el cable y vuelve a intentar.\n");
                std::process::exit(1);
            }
        }
    } else {
        IpAddr::V4(Ipv4Addr::UNSPECIFIED)
    };

    let oyente = match tokio::net::TcpListener::bind((ip, puerto)).await {
        Ok(o) => o,
        Err(e) if e.kind() == std::io::ErrorKind::AddrInUse => {
            println!("\n  El juego ya está abierto en otra ventana (puerto {puerto} ocupado).");
            println!("  Cierra esa ventana y vuelve a iniciar.\n");
            std::process::exit(1);
        }
        Err(e) => return Err(e.into()),
    };

    let archivo = std::env::var("BASE_DE_DATOS")
        .unwrap_or_else(|_| raiz.join("magnate.db").to_string_lossy().into_owned());
    let app = servidor::App::new(Db::abrir(&archivo).await?, puerto, cable, tiempo_turno);

    println!("\n  MAGNATE INCA está en marcha\n");
    if cable {
        println!("  Solo por cable Ethernet:  http://{ip}:{puerto}\n");
    } else {
        println!("  En esta PC:        http://localhost:{puerto}");
        for (nombre, ip) in servidor::direcciones() {
            println!("  Para tus amigos:   http://{ip}:{puerto}   ({nombre})");
        }
    }
    println!("\n  Partidas guardadas en: {archivo}");
    println!("  Para cerrar: Ctrl + C\n");

    if cfg!(windows) && (cable || std::env::var_os("ABRIR_NAVEGADOR").is_some()) {
        let host = if cable { ip.to_string() } else { "localhost".to_string() };
        let url = format!("http://{host}:{puerto}");
        if let Err(e) = std::process::Command::new("cmd").args(["/C", "start", "", &url]).spawn() {
            eprintln!("No se pudo abrir el navegador: {e}");
        }
    }

    tokio::spawn(servidor::relojes(app.clone()));
    let rutas = servidor::rutas(app, &raiz).into_make_service_with_connect_info::<SocketAddr>();
    axum::serve(oyente, rutas)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
            std::process::exit(0);
        })
        .await?;
    Ok(())
}
