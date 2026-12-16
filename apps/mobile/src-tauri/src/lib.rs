/// Persists the app-level orientation preference on the web side. The mobile shells hook
/// their orientation mask (Android `setRequestedOrientation`, iOS supported orientations)
/// into this command; desktop windows simply keep their resizable size.
#[tauri::command]
fn set_screen_orientation(orientation: String) -> Result<(), String> {
    match orientation.as_str() {
        "system" | "portrait" | "landscape" => Ok(()),
        other => Err(format!("unsupported orientation: {other}")),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![set_screen_orientation])
        .run(tauri::generate_context!())
        .expect("error while running AgentBell");
}
