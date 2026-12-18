//! Ember Design's desktop shell. The whole editor (FigCraft's engine as WebAssembly plus the React
//! UI) runs in the webview; the shell gives it native file dialogs, file access, updates, and
//! Google sign-in for projects saved to Google Drive.

mod google;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![google::google_has_client, google::google_sign_in, google::google_refresh, google::google_revoke, google::google_fetch]);
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    if let Err(e) = builder.run(tauri::generate_context!()) {
        eprintln!("Ember Design failed to start: {e}");
    }
}
