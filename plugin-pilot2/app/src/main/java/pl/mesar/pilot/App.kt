package pl.mesar.pilot

import android.app.Application
import android.content.Context

class App : Application() {
    override fun attachBaseContext(base: Context?) {
        super.attachBaseContext(base)
        com.cySdkyc.clx.Helper.install(this)      // wymagane przez SDK DJI (zabezpieczone biblioteki) przed czymkolwiek innym
    }

    override fun onCreate() {
        super.onCreate()
        Drone.init(this)
        if (St.code(this).isNotEmpty()) LinkService.start(this)
    }
}
