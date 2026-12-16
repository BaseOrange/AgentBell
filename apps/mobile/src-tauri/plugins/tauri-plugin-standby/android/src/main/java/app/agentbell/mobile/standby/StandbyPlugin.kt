package app.agentbell.mobile.standby

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@TauriPlugin
class StandbyPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun start(invoke: Invoke) {
        try {
            StandbyService.start(activity.applicationContext)
            invoke.resolve()
        } catch (error: Exception) {
            invoke.reject(error.message ?: "start standby failed")
        }
    }

    @Command
    fun stop(invoke: Invoke) {
        try {
            StandbyService.stop(activity.applicationContext)
            invoke.resolve()
        } catch (error: Exception) {
            invoke.reject(error.message ?: "stop standby failed")
        }
    }

    @Command
    fun status(invoke: Invoke) {
        val result = JSObject()
        result.put("running", StandbyService.running)
        invoke.resolve(result)
    }
}
