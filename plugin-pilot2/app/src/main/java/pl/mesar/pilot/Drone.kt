package pl.mesar.pilot

import android.content.Context
import android.util.Log
import dji.open.pilot.base.manager.PluginAPPConfig
import dji.open.pilot.base.ui.NavigateAction
import dji.open.pilot.client.manager.ServerState
import dji.sdk.keyvalue.key.BatteryKey
import dji.sdk.keyvalue.key.CameraKey
import dji.sdk.keyvalue.key.DJIKey
import dji.sdk.keyvalue.key.FlightControllerKey
import dji.sdk.keyvalue.key.GimbalKey
import dji.sdk.keyvalue.key.KeyTools
import dji.sdk.keyvalue.key.ProductKey
import dji.sdk.keyvalue.value.common.ComponentIndexType
import dji.v5.common.error.IDJIError
import dji.v5.common.register.DJISDKInitEvent
import dji.v5.common.register.InitSettings
import dji.v5.common.register.SDKLinKMode
import dji.v5.manager.KeyManager
import dji.v5.manager.SDKManager
import dji.v5.manager.interfaces.SDKManagerCallback

/** SDK DJI w trybie wtyczki Pilot 2 (REMOTE_PILOT) i odczyt telemetrii drona przez klucze MSDK. */
object Drone {
    private const val TAG = "MeSAR"

    fun init(ctx: Context) {
        val cfg = PluginAPPConfig().apply {
            title = "MeSAR"
            homePageOnClickAction = NavigateAction(NavigateAction.Value.SELF_DEFINE, "pl.mesar.pilot.MainActivity")
        }
        val settings = InitSettings(SDKLinKMode.REMOTE_PILOT).also { it.pluginAppConfig = cfg }
        SDKManager.getInstance().init(ctx, settings, object : SDKManagerCallback {
            override fun onInitProcess(event: DJISDKInitEvent, totalProcess: Int) {
                if (event == DJISDKInitEvent.INITIALIZE_COMPLETE) { St.sdk = "rejestracja klucza DJI…"; St.changed(); SDKManager.getInstance().registerApp() }
            }
            override fun onRegisterSuccess() { St.registered = true; St.sdk = "SDK DJI aktywne"; St.changed(); listen() }
            override fun onRegisterFailure(error: IDJIError) {
                St.registered = false
                St.sdk = "SDK DJI nieaktywne: ${error.description() ?: error.errorCode()} — pierwsze uruchomienie wymaga internetu; sprawdź App Key"
                St.changed()
            }
            override fun onRemoteServerStateUpdated(state: ServerState) {
                St.pilotOk = state == ServerState.CONNECTED
                St.pilot = if (St.pilotOk) "połączono z DJI Pilot 2" else "DJI Pilot 2: $state"
                St.changed()
            }
            override fun onRemoteServerCompatibleError(error: IDJIError) { St.pilot = "Ta wersja Pilot 2 nie obsługuje wtyczki: ${error.description()}"; St.changed() }
            override fun onProductConnect(productId: Int) { St.changed() }
            override fun onProductDisconnect(productId: Int) { St.product = null; St.changed() }
            override fun onProductChanged(productId: Int) { St.changed() }
            @Deprecated("w SDKManagerCallback") override fun onDatabaseDownloadProgress(current: Long, total: Long) {}
        })
    }

    private var listening = false
    private fun <T> on(key: DJIKey<T>, f: (T) -> Unit) {
        KeyManager.getInstance().listen(key, this) { _, v -> if (v != null) { try { f(v) } catch (e: Exception) { Log.w(TAG, "klucz: $e") }; St.changed() } }
    }

    /** nasłuch kluczy drona; wartości lądują w St, LinkService wysyła je do MeSAR */
    private fun listen() {
        if (listening) return
        listening = true
        on(KeyTools.createKey(ProductKey.KeyProductType)) { St.product = it.name.replace('_', ' ') }
        on(KeyTools.createKey(FlightControllerKey.KeyAircraftLocation3D)) {
            val la = it.latitude; val lo = it.longitude
            if (la != null && lo != null && !(la == 0.0 && lo == 0.0) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) { St.lat = la; St.lon = lo; St.h = it.altitude; St.telAt = System.currentTimeMillis() }
        }
        on(KeyTools.createKey(FlightControllerKey.KeyTakeoffLocationAltitude)) { St.takeoffAlt = it }
        on(KeyTools.createKey(FlightControllerKey.KeyAircraftVelocity)) { St.vn = it.x; St.ve = it.y; St.vd = it.z }
        on(KeyTools.createKey(FlightControllerKey.KeyCompassHeading)) { St.heading = it }
        on(KeyTools.createKey(FlightControllerKey.KeyIsFlying)) { St.flying = it }
        on(KeyTools.createKey(FlightControllerKey.KeyGPSSatelliteCount)) { St.sats = it }
        on(KeyTools.createKey(FlightControllerKey.KeySerialNumber)) { St.sn = it }
        on(KeyTools.createKey(FlightControllerKey.KeyHomeLocation)) { St.homeLat = it.latitude; St.homeLon = it.longitude }
        on(KeyTools.createKey(BatteryKey.KeyChargeRemainingInPercent)) { St.bat = it }
        on(KeyTools.createKey(GimbalKey.KeyGimbalAttitude, ComponentIndexType.LEFT_OR_MAIN)) { St.gp = it.pitch; St.gy = it.yaw }
        // dalmierz laserowy (Matrice 4T/4TD): nowy punkt celu, gdy pilot mierzy
        on(KeyTools.createKey(CameraKey.KeyLaserMeasureInformation, ComponentIndexType.LEFT_OR_MAIN)) {
            val p = it.location3D ?: return@on
            val la = p.latitude ?: return@on; val lo = p.longitude ?: return@on
            if (la == 0.0 && lo == 0.0) return@on
            val prev = St.laser
            if (prev == null || Math.abs(prev.lat - la) > 1e-6 || Math.abs(prev.lon - lo) > 1e-6) St.laser = St.Laser(la, lo, p.altitude, it.distance, System.currentTimeMillis())
        }
        // DJI AirSense: samoloty z ADS-B wokół drona
        on(KeyTools.createKey(FlightControllerKey.KeyAirSenseSystemInformation)) { info ->
            St.planes = (info.airplaneStates ?: emptyList()).mapNotNull { a ->
                val la = a.latitude ?: return@mapNotNull null; val lo = a.longitude ?: return@mapNotNull null
                St.Plane(a.code ?: "", la, lo, a.absoluteAltitude ?: a.altitude, a.heading, a.warningLevel?.name?.removePrefix("LEVEL_")?.toIntOrNull(), a.distance)
            }
            St.planesAt = System.currentTimeMillis()
        }
    }
}
