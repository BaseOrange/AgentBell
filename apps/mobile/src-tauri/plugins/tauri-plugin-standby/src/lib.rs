use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

/// Handle to the Android foreground-service bridge. On every other platform the
/// bridge is a no-op so the shared app code keeps one command surface.
pub struct Standby<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _marker: std::marker::PhantomData<R>,
}

#[cfg(target_os = "android")]
impl<R: Runtime> Standby<R> {
    fn start(&self) -> Result<(), String> {
        self.handle
            .run_mobile_plugin::<serde_json::Value>("start", ())
            .map(|_| ())
            .map_err(|error| error.to_string())
    }

    fn stop(&self) -> Result<(), String> {
        self.handle
            .run_mobile_plugin::<serde_json::Value>("stop", ())
            .map(|_| ())
            .map_err(|error| error.to_string())
    }

    fn is_running(&self) -> Result<bool, String> {
        let value = self
            .handle
            .run_mobile_plugin::<serde_json::Value>("status", ())
            .map_err(|error| error.to_string())?;
        Ok(value.get("running").and_then(|v| v.as_bool()).unwrap_or(false))
    }

    fn set_keep_awake(&self, enabled: bool) -> Result<(), String> {
        self.handle
            .run_mobile_plugin::<serde_json::Value>("setKeepAwake", serde_json::json!({ "enabled": enabled }))
            .map(|_| ())
            .map_err(|error| error.to_string())
    }
}

#[cfg(not(target_os = "android"))]
impl<R: Runtime> Standby<R> {
    fn start(&self) -> Result<(), String> {
        Ok(())
    }

    fn stop(&self) -> Result<(), String> {
        Ok(())
    }

    fn is_running(&self) -> Result<bool, String> {
        Ok(false)
    }

    fn set_keep_awake(&self, _enabled: bool) -> Result<(), String> {
        Ok(())
    }
}

#[tauri::command]
async fn start<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    app.state::<Standby<R>>().start()
}

#[tauri::command]
async fn stop<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    app.state::<Standby<R>>().stop()
}

#[tauri::command]
async fn status<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    app.state::<Standby<R>>().is_running()
}

#[tauri::command]
async fn set_keep_awake<R: Runtime>(app: AppHandle<R>, enabled: bool) -> Result<(), String> {
    app.state::<Standby<R>>().set_keep_awake(enabled)
}

pub trait StandbyExt<R: Runtime> {
    fn standby(&self) -> &Standby<R>;
}

impl<R: Runtime, T: Manager<R>> StandbyExt<R> for T {
    fn standby(&self) -> &Standby<R> {
        self.state::<Standby<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("standby")
        .invoke_handler(tauri::generate_handler![start, stop, status, set_keep_awake])
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle =
                    api.register_android_plugin("app.agentbell.mobile.standby", "StandbyPlugin")?;
                app.manage(Standby { handle });
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = api;
                app.manage(Standby {
                    _marker: std::marker::PhantomData,
                });
            }
            Ok(())
        })
        .build()
}
