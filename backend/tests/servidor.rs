//! Cuentas, guardado de partidas y ranking contra una base en memoria.

use magnate_inca::db::{Db, Resultado};

#[tokio::test]
async fn cuentas_salas_y_ranking() {
    let db = Db::abrir(":memory:").await.unwrap();
    let id = db.entrar("Ana", "secreta").await.unwrap();
    assert_eq!(db.entrar("ana", "secreta").await.unwrap(), id);
    assert!(db.entrar("Ana", "otra-clave").await.is_err());
    assert!(db.entrar("Beto", "123").await.is_err());

    db.guardar_sala("INCA", "uno").await.unwrap();
    db.guardar_sala("INCA", "dos").await.unwrap();
    assert_eq!(db.cargar_sala("INCA").await.unwrap().as_deref(), Some("dos"));
    assert_eq!(db.cargar_sala("OTRA").await.unwrap(), None);

    let fila = Resultado { usuario_id: Some(id), nombre: "Ana".into(), robot: false, patrimonio: 2300, quebrado: false, gano: true };
    db.guardar_resultado("p1", "INCA", 30, &[fila]).await.unwrap();
    let ranking = db.ranking().await.unwrap();
    assert_eq!((ranking[0].nombre.as_str(), ranking[0].victorias, ranking[0].mejor_patrimonio), ("Ana", 1, 2300));
}

#[tokio::test]
async fn fotos_de_perfil() {
    let db = Db::abrir(":memory:").await.unwrap();
    let id = db.entrar("Ana", "secreta").await.unwrap();
    assert_eq!(db.foto_de(id).await.unwrap(), None);
    db.guardar_foto("a", b"uno", Some(id)).await.unwrap();
    db.guardar_foto("b", b"dos", Some(id)).await.unwrap();
    assert_eq!(db.foto_de(id).await.unwrap().as_deref(), Some("b"));
    assert_eq!(db.cargar_foto("a").await.unwrap().as_deref(), Some(&b"uno"[..]));
    db.olvidar_foto(id).await.unwrap();
    assert_eq!(db.foto_de(id).await.unwrap(), None);
}
