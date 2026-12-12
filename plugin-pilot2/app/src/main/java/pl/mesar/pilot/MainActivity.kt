package pl.mesar.pilot

import android.Manifest
import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import java.util.Locale
import kotlin.concurrent.thread

/** Ekran wtyczki: stan SDK, Pilot 2 i drona oraz parowanie z akcją kodem od dowódcy. */
class MainActivity : Activity() {
    private lateinit var stSdk: TextView; private lateinit var stPilot: TextView; private lateinit var stDrone: TextView; private lateinit var stNet: TextView
    private lateinit var tel: TextView; private lateinit var code: EditText; private lateinit var pairSt: TextView; private lateinit var laser: TextView
    private val refresh = { show() }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        setContentView(R.layout.activity_main)
        stSdk = findViewById(R.id.stSdk); stPilot = findViewById(R.id.stPilot); stDrone = findViewById(R.id.stDrone); stNet = findViewById(R.id.stNet)
        tel = findViewById(R.id.tel); code = findViewById(R.id.code); pairSt = findViewById(R.id.pairSt); laser = findViewById(R.id.laser)
        findViewById<TextView>(R.id.ver).text = "wersja " + BuildConfig.VERSION_NAME
        val c = St.code(this); if (c.isNotEmpty()) code.setText(St.fmtCode(c))
        findViewById<Button>(R.id.pair).setOnClickListener { pair() }
        findViewById<Button>(R.id.unpair).setOnClickListener { St.setCode(this, ""); LinkService.stop(this); St.net = "nie sparowano"; St.netOk = false; pairSt.text = "Rozłączono. Dane przestały iść do MeSAR."; show() }
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    override fun onResume() { super.onResume(); St.on(refresh); show() }
    override fun onPause() { St.off(refresh); super.onPause() }

    private fun pair() {
        val c = St.normCode(code.text.toString())
        if (c == null) { pairSt.text = "Kod ma 16 znaków (cyfry 0–9 i litery a–f)."; return }
        pairSt.text = "Sprawdzam kod…"
        val api = St.api(this)
        thread {
            val r = LinkService.check(api, c)
            runOnUiThread {
                when (r) {
                    200 -> { St.setCode(this, c); code.setText(St.fmtCode(c)); LinkService.start(this); pairSt.text = "Połączono z akcją. Dron pojawi się na mapie dowódcy." }
                    404 -> pairSt.text = "Nieznany kod — poproś dowódcę o nowy (panel BSP → Sparuj aparaturę)."
                    -1 -> pairSt.text = "Brak internetu. Włącz LTE albo Wi-Fi aparatury i spróbuj jeszcze raz."
                    else -> pairSt.text = "Serwer odpowiedział $r — spróbuj za chwilę."
                }
                show()
            }
        }
    }

    private fun n(v: Double?, d: Int = 0, u: String = "") = if (v == null) "—" else String.format(Locale("pl"), "%.${d}f", v) + u

    private fun show() {
        stSdk.text = (if (St.registered) "● " else "○ ") + St.sdk
        stPilot.text = (if (St.pilotOk) "● " else "○ ") + St.pilot
        stDrone.text = if (St.product == null) "○ dron niepołączony" else "● ${St.product}${if (St.flying) " · w powietrzu" else " · na ziemi"}"
        val paired = St.code(this).isNotEmpty()
        stNet.text = (if (St.netOk) "● " else "○ ") + (if (!paired) "nie sparowano z akcją" else St.net)
        stNet.setTextColor(getColor(if (!paired) R.color.muted else if (St.netOk) R.color.ok else R.color.warn))
        val sp = if (St.vn != null && St.ve != null) Math.hypot(St.vn!!, St.ve!!) else null
        tel.text = if (St.lat == null) "Pozycja drona: brak (dron niepołączony albo bez GPS)" else
            "Pozycja: ${n(St.lat, 6)}, ${n(St.lon, 6)}\nWysokość nad startem: ${n(St.h, 0, " m")} · prędkość ${n(sp, 1, " m/s")}\nBateria: ${St.bat?.let { "$it%" } ?: "—"} · GPS: ${St.sats ?: "—"} sat. · gimbal ${n(St.gp)}°" +
            (if (St.planes.isNotEmpty() && System.currentTimeMillis() - St.planesAt < 15000) "\nADS-B: ${St.planes.size} ${if (St.planes.size == 1) "samolot" else "samoloty"} w pobliżu" else "")
        laser.text = St.laser?.let { "Dalmierz: ${n(it.lat, 6)}, ${n(it.lon, 6)}${it.dist?.let { d -> " · " + n(d, 0, " m") } ?: ""}${if (it.at <= St.laserSent) " · wysłany" else " · czeka na wysłanie"}" } ?: ""
    }
}
