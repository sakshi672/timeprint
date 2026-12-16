// The command boundary exposes no paths, SQL, arbitrary source reads or network access.
use crate::store::{Snapshot, Store};
use std::sync::Mutex;
use tauri::{Manager, State};

pub struct AppStore(Mutex<Store>);

#[tauri::command]
pub fn load_workspace(store: State<AppStore>) -> Result<Snapshot, String> {
    store.0.lock().map_err(|_| "Store unavailable")?.snapshot()
}

#[tauri::command]
pub fn save_workspace(
    payload: String,
    expected_revision: u64,
    store: State<AppStore>,
) -> Result<u64, String> {
    store
        .0
        .lock()
        .map_err(|_| "Store unavailable")?
        .save(&payload, expected_revision)
}

#[tauri::command]
pub fn clear_workspace(expected_revision: u64, store: State<AppStore>) -> Result<u64, String> {
    store
        .0
        .lock()
        .map_err(|_| "Store unavailable")?
        .clear(expected_revision)
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let directory = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&directory)?;
            let store =
                Store::open(&directory.join("timeprint.db")).map_err(std::io::Error::other)?;
            app.manage(AppStore(Mutex::new(store)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            save_workspace,
            clear_workspace
        ])
        .run(tauri::generate_context!())
        .expect("TimePrint could not start");
}
