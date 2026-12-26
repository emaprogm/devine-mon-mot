//! Devine mon mot : l'appli Tauri ne fait qu'afficher le jeu (dossier web/dist).
//! Seuls deux modules sont ouverts : la fenêtre « Enregistrer sous » et l'écriture
//! du fichier choisi, pour exporter la sauvegarde .json.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("Devine mon mot n'a pas pu démarrer");
}
