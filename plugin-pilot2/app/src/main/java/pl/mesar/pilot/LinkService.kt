package pl.mesar.pilot

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Wysyłanie do serwera MeSAR (POST /plug) w tle — także gdy pilot jest w widoku lotu Pilot 2.
 *  Co 2 s w locie, co 10 s na ziemi; punkt z dalmierza idzie, aż serwer go przyjmie. Klucza kanału grupy tu nie ma. */
class LinkService : Service() {
    companion object {
        fun start(c: Context) {
            val i = Intent(c, LinkService::class.java)
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i)
        }
        fun stop(c: Context) { c.stopService(Intent(c, LinkService::class.java)) }
        /** sprawdzenie kodu: 200 = sparowany, 404 = nieznany */
        fun check(api: String, code: String): Int = try {
            val k = URL("$api/plug?t=$code").openConnection() as HttpURLConnection
            k.connectTimeout = 8000; k.readTimeout = 8000
            k.responseCode.also { k.disconnect() }
        } catch (e: Exception) { -1 }
    }

    private lateinit var th: HandlerThread
    private lateinit var h: Handler
    private var last = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel("link", "Łącze MeSAR", NotificationManager.IMPORTANCE_LOW))
        val n = (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, "link") else Notification.Builder(this))
            .setContentTitle("MeSAR").setContentText("Wysyłam pozycję drona do dowódcy").setSmallIcon(R.drawable.ic_mesar).setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(1, n)
        th = HandlerThread("mesar-link").also { it.start() }
        h = Handler(th.looper)
        h.post(tick)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_STICKY

    override fun onDestroy() { h.removeCallbacksAndMessages(null); th.quitSafely(); super.onDestroy() }

    private val tick = object : Runnable {
        override fun run() {
            val now = System.currentTimeMillis()
            val every = if (St.flying) 2000L else 10000L
            val laserNew = St.laser?.let { it.at > St.laserSent } == true
            if (now - last >= every || laserNew) { last = now; send() }
            h.postDelayed(this, 500)
        }
    }

    private fun send() {
        val code = St.code(this)
        if (code.isEmpty()) { St.net = "nie sparowano"; St.netOk = false; St.changed(); return }
        val body = packet(code)
        val res = try {
            val k = URL(St.api(this) + "/plug").openConnection() as HttpURLConnection
            k.requestMethod = "POST"; k.doOutput = true; k.connectTimeout = 8000; k.readTimeout = 8000
            k.setRequestProperty("Content-Type", "application/json")
            k.outputStream.use { it.write(body.toString().toByteArray()) }
            k.responseCode.also { k.disconnect() }
        } catch (e: Exception) { -1 }
        St.netOk = res == 200
        St.net = when (res) {
            200 -> { St.lastOk = System.currentTimeMillis(); body.optJSONObject("laser")?.let { St.laserSent = it.optLong("at") }; "wysłano do MeSAR" }
            404 -> "kod nieznany — dowódca usunął aparaturę albo akcja się skończyła"
            -1 -> "brak internetu — ponawiam"
            else -> "serwer odrzucił ($res)"
        }
        St.changed()
    }

    private fun JSONObject.opt(k: String, v: Any?) { if (v != null && !(v is Double && v.isNaN())) put(k, v) }

    private fun packet(code: String): JSONObject {
        val o = JSONObject().put("t", code)
        val tel = JSONObject()
        val la = St.lat; val lo = St.lon
        if (la != null && lo != null && System.currentTimeMillis() - St.telAt < 30000) { tel.put("lat", la); tel.put("lon", lo) }
        val alt = St.h?.let { hh -> St.takeoffAlt?.let { it + hh } }
        tel.opt("h", St.h); tel.opt("agl", St.h); tel.opt("alt", alt)
        val vn = St.vn; val ve = St.ve
        if (vn != null && ve != null) { tel.put("spd", Math.hypot(vn, ve)); if (Math.hypot(vn, ve) > 0.5) tel.put("dir", (Math.toDegrees(Math.atan2(ve, vn)) + 360) % 360) }
        St.vd?.let { tel.put("vs", -it) }
        if (!tel.has("dir")) tel.opt("dir", St.heading)
        tel.opt("bat", St.bat); tel.opt("gp", St.gp); tel.opt("gy", St.gy); tel.opt("sat", St.sats)
        tel.opt("plat", St.homeLat); tel.opt("plon", St.homeLon)
        tel.put("fly", St.flying); tel.opt("model", St.product); tel.opt("sn", St.sn); tel.put("v", BuildConfig.VERSION_NAME)
        o.put("tel", tel)
        St.laser?.let { l -> if (l.at > St.laserSent && System.currentTimeMillis() - l.at < 10 * 60000) o.put("laser", JSONObject().put("lat", l.lat).put("lon", l.lon).put("at", l.at).also { j -> j.opt("alt", l.alt); j.opt("dist", l.dist) }) }
        if (System.currentTimeMillis() - St.planesAt < 15000 && St.planes.isNotEmpty()) {
            val a = JSONArray()
            for (p in St.planes.take(20)) {
                val j = JSONObject().put("icao", p.icao).put("lat", p.lat).put("lon", p.lon)
                j.opt("alt", p.alt); j.opt("hd", p.hd); j.opt("lvl", p.lvl); j.opt("dist", p.dist)
                if (p.alt != null && alt != null) j.put("ralt", p.alt - alt)
                a.put(j)
            }
            o.put("adsb", a)
        }
        return o
    }
}
