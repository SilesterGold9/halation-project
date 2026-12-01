use std::sync::Mutex;
use tauri::{Emitter, Manager};

/// Ficheiro de projeto passado pelo Windows quando se faz duplo clique num .halation.
struct Pending(Mutex<Option<String>>);

fn project_arg(args: &[String]) -> Option<String> {
    args.iter()
        .skip(1)
        .find(|a| {
            let l = a.to_lowercase();
            l.ends_with(".halation") || l.ends_with(".trippy")
        })
        .cloned()
}

fn read_project(path: &str) -> Option<(String, String)> {
    let text = std::fs::read_to_string(path).ok()?;
    let name = std::path::Path::new(path).file_name()?.to_string_lossy().to_string();
    Some((name, text))
}

/// O frontend chama isto no arranque: devolve (nome, conteúdo) do projeto com que a app foi aberta, se houver.
#[tauri::command]
fn take_opened_file(state: tauri::State<Pending>) -> Option<(String, String)> {
    let path = state.0.lock().ok()?.take()?;
    read_project(&path)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    let mut b = tauri::Builder::default();

    // 2.ª abertura (duplo clique noutro .halation com a app já aberta): envia o ficheiro à janela existente
    #[cfg(desktop)]
    {
        b = b.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(p) = project_arg(&argv) {
                if let Some(payload) = read_project(&p) {
                    let _ = app.emit("open-file", payload);
                }
            }
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }));
    }

    b = b
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Pending(Mutex::new(project_arg(&args))))
        .invoke_handler(tauri::generate_handler![take_opened_file]);

    #[cfg(desktop)]
    {
        b = b
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_process::init());
    }

    b.run(tauri::generate_context!())
        .expect("erro ao iniciar o Halation");
}
