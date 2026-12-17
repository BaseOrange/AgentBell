package app.agentbell.mobile.standby

import android.app.Activity
import android.view.WindowManager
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

    @Command
    fun setKeepAwake(invoke: Invoke) {
        val enabled = invoke.getArgs().getBoolean("enabled", false)
        activity.runOnUiThread {
            try {
                if (enabled) {
                    activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
                invoke.resolve()
            } catch (error: Exception) {
                invoke.reject(error.message ?: "set keep awake failed")
            }
        }
    }
}
