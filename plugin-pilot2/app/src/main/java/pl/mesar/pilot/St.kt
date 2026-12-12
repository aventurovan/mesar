package pl.mesar.pilot

import android.content.Context
import android.os.Handler
import android.os.Looper

/** Wspólny stan wtyczki: SDK DJI, połączenie z Pilot 2, dron, łącze MeSAR. Ekran (MainActivity) i usługa (LinkService) go czytają. */
object St {
    @Volatile var sdk = "uruchamianie SDK…"       // aktywacja SDK DJI
    @Volatile var registered = false
    @Volatile var pilot = "czekam na DJI Pilot 2…"  // stan połączenia z Pilot 2 (ServerState)
    @Volatile var pilotOk = false
    @Volatile var product: String? = null           // model drona, null = brak drona

    // telemetria drona (null = brak odczytu)
    @Volatile var lat: Double? = null
    @Volatile var lon: Double? = null
    @Volatile var h: Double? = null                 // wysokość nad punktem startu, m
    @Volatile var takeoffAlt: Double? = null        // wysokość punktu startu n.p.m., m
    @Volatile var vn: Double? = null                // prędkość północ / wschód / dół, m/s
    @Volatile var ve: Double? = null
    @Volatile var vd: Double? = null
    @Volatile var heading: Double? = null
    @Volatile var bat: Int? = null
    @Volatile var gp: Double? = null                // gimbal: pochylenie i kurs, °
    @Volatile var gy: Double? = null
    @Volatile var flying = false
    @Volatile var sats: Int? = null
    @Volatile var sn: String? = null
    @Volatile var homeLat: Double? = null
    @Volatile var homeLon: Double? = null
    @Volatile var telAt = 0L

    /** punkt z dalmierza laserowego: nowy trafia do kolejki i idzie z najbliższą paczką (także po powrocie łącza) */
    data class Laser(val lat: Double, val lon: Double, val alt: Double?, val dist: Double?, val at: Long)
    @Volatile var laser: Laser? = null
    @Volatile var laserSent: Long = 0

    /** samoloty z DJI AirSense (ADS-B) */
    data class Plane(val icao: String, val lat: Double, val lon: Double, val alt: Double?, val hd: Double?, val lvl: Int?, val dist: Int?)
    @Volatile var planes: List<Plane> = emptyList()
    @Volatile var planesAt = 0L

    // łącze z serwerem MeSAR
    @Volatile var net = "nie sparowano"
    @Volatile var netOk = false
    @Volatile var lastOk = 0L

    private val main = Handler(Looper.getMainLooper())
    private val subs = mutableListOf<() -> Unit>()
    fun on(f: () -> Unit) { synchronized(subs) { subs += f } }
    fun off(f: () -> Unit) { synchronized(subs) { subs -= f } }
    fun changed() { val l = synchronized(subs) { subs.toList() }; main.post { l.forEach { it() } } }

    // ustawienia: kod parowania i adres serwera
    private const val PREF = "mesar"
    fun code(c: Context): String = c.getSharedPreferences(PREF, 0).getString("code", "") ?: ""
    fun setCode(c: Context, v: String) = c.getSharedPreferences(PREF, 0).edit().putString("code", v).apply()
    fun api(c: Context): String = c.getSharedPreferences(PREF, 0).getString("api", BuildConfig.MESAR_API) ?: BuildConfig.MESAR_API

    /** kod od dowódcy: 16 znaków hex, myślniki i spacje dowolne */
    fun normCode(s: String): String? = s.lowercase().filter { it.isLetterOrDigit() }.takeIf { it.length == 16 && it.all { ch -> ch in '0'..'9' || ch in 'a'..'f' } }
    fun fmtCode(s: String) = s.chunked(4).joinToString("-")
}
