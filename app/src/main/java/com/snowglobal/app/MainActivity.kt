package com.snowglobal.app

import android.app.Activity
import android.os.Bundle
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.InputMethodManager
import android.content.Context
import android.widget.*
import android.text.InputType
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.io.OutputStreamWriter
import java.util.concurrent.Executors
import android.os.Handler
import android.os.Looper

class MainActivity : Activity() {
    private val navy = Color.rgb(16, 27, 44)
    private val panel = Color.rgb(25, 39, 58)
    private val blue = Color.rgb(34, 158, 217)
    private val pale = Color.rgb(232, 241, 248)
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("snow_global_auth", Context.MODE_PRIVATE) }
    private var accessToken: String? = null
    private var userId: String? = null
    private var userEmail: String? = null
    private var displayName: String? = null
    private var messageList: LinearLayout? = null
    private var messageScroll: ScrollView? = null
    private var composer: EditText? = null
    private var statusLabel: TextView? = null
    private var pollTask: Runnable? = null
    private var lastMessageSignature = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = navy
        window.navigationBarColor = navy
        window.decorView.systemUiVisibility = 0
        accessToken = prefs.getString("access_token", null)
        userId = prefs.getString("user_id", null)
        userEmail = prefs.getString("email", null)
        displayName = prefs.getString("display_name", null)
        if (accessToken.isNullOrBlank()) showAuth() else showChats()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun base(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(navy)
        setPadding(dp(16), dp(12), dp(16), dp(12))
    }
    private fun text(value: String, size: Float, color: Int, bold: Boolean = false): TextView =
        TextView(this).apply {
            text = value; textSize = size; setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
        }
    private fun field(hintText: String, password: Boolean = false): EditText =
        EditText(this).apply {
            hint = hintText; textSize = 15f; setSingleLine(!password)
            setTextColor(Color.WHITE); setHintTextColor(Color.LTGRAY)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            setBackgroundColor(panel)
            if (password) inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            else if (hintText.contains("@")) inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        }
    private fun button(label: String, action: () -> Unit): Button =
        Button(this).apply { text = label; setOnClickListener { action() } }
    private fun add(parent: LinearLayout, view: View, height: Int = -2, top: Int = 8) {
        parent.addView(view, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height).apply { topMargin = dp(top) })
    }

    private fun showAuth(message: String = "") {
        stopPolling()
        val root = base()
        root.gravity = Gravity.CENTER_VERTICAL
        add(root, text("❄  SNOW GLOBAL", 27f, Color.WHITE, true), top = 0)
        add(root, text("Мессенджер для общения", 15f, pale), top = 4)
        val email = field("Электронная почта")
        val pass = field("Пароль", true)
        add(root, email, top = 28)
        add(root, pass, top = 12)
        val status = text(message, 13f, Color.rgb(255, 190, 120))
        add(root, status, top = 8)
        val login = button("Войти") {
            val e = email.text.toString().trim()
            val p = pass.text.toString()
            if (e.isBlank() || p.isBlank()) { status.text = "Введите почту и пароль"; return@button }
            setAuthBusy(true, status, "Выполняется вход…")
            worker.execute {
                try {
                    val result = request("POST", "/auth/v1/token?grant_type=password",
                        JSONObject().put("email", e).put("password", p), null)
                    saveSession(result, e)
                    main.post { showChats() }
                } catch (ex: Exception) {
                    main.post { setAuthBusy(false, status, ex.message ?: "Ошибка входа") }
                }
            }
        }
        val register = button("Создать аккаунт") {
            val e = email.text.toString().trim()
            val p = pass.text.toString()
            if (e.isBlank() || p.length < 6) { status.text = "Укажите почту и пароль от 6 символов"; return@button }
            setAuthBusy(true, status, "Создаём аккаунт…")
            worker.execute {
                try {
                    val result = request("POST", "/auth/v1/signup",
                        JSONObject().put("email", e).put("password", p), null)
                    if (result.has("access_token")) {
                        saveSession(result, e)
                        main.post { showChats() }
                    } else {
                        main.post { setAuthBusy(false, status, "Аккаунт создан. Подтвердите почту, если потребуется, затем войдите.") }
                    }
                } catch (ex: Exception) {
                    main.post { setAuthBusy(false, status, ex.message ?: "Ошибка регистрации") }
                }
            }
        }
        add(root, login, top = 16)
        add(root, register, top = 6)
        setContentView(root)
    }

    private fun setAuthBusy(busy: Boolean, label: TextView, message: String) {
        label.text = message
    }

    private fun saveSession(result: JSONObject, email: String) {
        accessToken = result.optString("access_token")
        val user = result.optJSONObject("user") ?: JSONObject()
        userId = user.optString("id")
        userEmail = email
        displayName = email.substringBefore("@").take(32)
        prefs.edit().putString("access_token", accessToken)
            .putString("user_id", userId).putString("email", email)
            .putString("display_name", displayName)
            .putString("refresh_token", result.optString("refresh_token")).apply()
    }

    private fun showChats() {
        stopPolling()
        val root = base()
        val header = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val title = text("Snow Global", 22f, Color.WHITE, true)
        header.addView(title, LinearLayout.LayoutParams(0, -2, 1f))
        val logout = button("Выйти") {
            prefs.edit().clear().apply()
            accessToken = null; userId = null
            showAuth()
        }
        header.addView(logout)
        add(root, header, top = 2)
        add(root, text("Ваши чаты", 14f, Color.LTGRAY), top = 18)
        val chatCard = TextView(this).apply {
            text = "🌐   Общий чат\n       Общение участников Snow Global"
            textSize = 16f; setTextColor(Color.WHITE); setPadding(dp(16), dp(16), dp(16), dp(16))
            setBackgroundColor(panel); setOnClickListener { showGlobalChat() }
        }
        add(root, chatCard, top = 12)
        add(root, text("Нативное приложение • данные синхронизируются с веб-версией", 12f, Color.LTGRAY), top = 18)
        setContentView(root)
    }

    private fun showGlobalChat() {
        stopPolling()
        lastMessageSignature = ""
        val root = base()
        val header = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val back = button("‹") { showChats() }
        header.addView(back, LinearLayout.LayoutParams(dp(48), dp(48)))
        val titleBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        titleBox.addView(text("Общий чат", 18f, Color.WHITE, true))
        titleBox.addView(text("Snow Global", 12f, Color.LTGRAY))
        header.addView(titleBox, LinearLayout.LayoutParams(0, -2, 1f))
        add(root, header, top = 0)
        statusLabel = text("Подключаемся…", 12f, Color.LTGRAY)
        add(root, statusLabel!!, top = 6)
        messageScroll = ScrollView(this)
        messageList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(8), 0, dp(8)) }
        messageScroll!!.addView(messageList)
        root.addView(messageScroll, LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = dp(8) })
        val sendRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        composer = EditText(this).apply {
            hint = "Сообщение"; textSize = 15f; setTextColor(Color.WHITE); setHintTextColor(Color.LTGRAY)
            setPadding(dp(12), dp(8), dp(12), dp(8)); setBackgroundColor(panel); maxLines = 4
        }
        sendRow.addView(composer, LinearLayout.LayoutParams(0, -2, 1f))
        sendRow.addView(button("➤") { sendMessage() }, LinearLayout.LayoutParams(dp(56), dp(52)))
        add(root, sendRow, top = 8)
        setContentView(root)
        loadMessages()
        startPolling()
    }

    private fun loadMessages() {
        worker.execute {
            try {
                val rows = requestArray("GET", "/rest/v1/global_messages?select=id,user_id,display_name,body,created_at&order=created_at.asc&limit=100", null, accessToken)
                val signature = if (rows.length() == 0) "empty" else rows.optJSONObject(rows.length()-1)?.optString("id") ?: rows.length().toString()
                main.post {
                    if (signature != lastMessageSignature) {
                        lastMessageSignature = signature
                        renderMessages(rows)
                    }
                    statusLabel?.text = "Подключено"
                }
            } catch (ex: Exception) {
                main.post { statusLabel?.text = "Нет связи: ${ex.message ?: "ошибка"}" }
            }
        }
    }

    private fun renderMessages(rows: JSONArray) {
        val list = messageList ?: return
        list.removeAllViews()
        for (i in 0 until rows.length()) {
            val m = rows.optJSONObject(i) ?: continue
            val mine = m.optString("user_id") == userId
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(12), dp(8), dp(12), dp(8))
                setBackgroundColor(if (mine) Color.rgb(39, 79, 111) else panel)
            }
            val name = m.optString("display_name", "Пользователь")
            card.addView(text(name, 12f, if (mine) Color.rgb(175, 220, 255) else Color.rgb(246, 216, 140), true))
            card.addView(text(m.optString("body"), 15f, Color.WHITE))
            val time = m.optString("created_at").replace("T", " ").take(16)
            card.addView(text(time, 10f, Color.LTGRAY))
            val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, -2)
            lp.bottomMargin = dp(8)
            lp.marginStart = if (mine) dp(36) else 0
            lp.marginEnd = if (mine) 0 else dp(36)
            list.addView(card, lp)
        }
        messageScroll?.post { messageScroll?.fullScroll(View.FOCUS_DOWN) }
    }

    private fun sendMessage() {
        val body = composer?.text?.toString()?.trim().orEmpty()
        if (body.isBlank()) return
        composer?.setText("")
        worker.execute {
            try {
                val payload = JSONObject().put("user_id", userId)
                    .put("display_name", displayName ?: userEmail?.substringBefore("@") ?: "Пользователь")
                    .put("body", body)
                request("POST", "/rest/v1/global_messages", payload, accessToken, "return=minimal")
                loadMessages()
            } catch (ex: Exception) {
                main.post {
                    composer?.setText(body)
                    statusLabel?.text = "Не отправлено: ${ex.message}"
                }
            }
        }
    }

    private fun startPolling() {
        val task = object : Runnable {
            override fun run() {
                loadMessages()
                main.postDelayed(this, 5000)
            }
        }
        pollTask = task
        main.postDelayed(task, 5000)
    }
    private fun stopPolling() {
        pollTask?.let { main.removeCallbacks(it) }
        pollTask = null
        messageList = null; messageScroll = null; composer = null; statusLabel = null
    }

    private fun request(method: String, path: String, body: JSONObject?, token: String?, prefer: String? = null): JSONObject {
        val conn = (URL(BuildConfig.SUPABASE_URL + path).openConnection() as HttpURLConnection)
        try {
            conn.requestMethod = method
            conn.connectTimeout = 15000; conn.readTimeout = 15000
            conn.setRequestProperty("apikey", BuildConfig.SUPABASE_ANON_KEY)
            conn.setRequestProperty("Authorization", "Bearer ${token ?: BuildConfig.SUPABASE_ANON_KEY}")
            conn.setRequestProperty("Content-Type", "application/json")
            if (prefer != null) conn.setRequestProperty("Prefer", prefer)
            if (body != null) {
                conn.doOutput = true
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body.toString()) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val detail = try { JSONObject(raw).optString("message").ifBlank { raw } } catch (_: Exception) { raw }
                throw Exception(detail.ifBlank { "HTTP $code" })
            }
            return if (raw.isBlank()) JSONObject() else JSONObject(raw)
        } finally { conn.disconnect() }
    }

    private fun requestArray(method: String, path: String, body: JSONObject?, token: String?): JSONArray {
        val conn = (URL(BuildConfig.SUPABASE_URL + path).openConnection() as HttpURLConnection)
        try {
            conn.requestMethod = method
            conn.connectTimeout = 15000; conn.readTimeout = 15000
            conn.setRequestProperty("apikey", BuildConfig.SUPABASE_ANON_KEY)
            conn.setRequestProperty("Authorization", "Bearer ${token ?: BuildConfig.SUPABASE_ANON_KEY}")
            conn.setRequestProperty("Content-Type", "application/json")
            if (body != null) {
                conn.doOutput = true
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body.toString()) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw Exception(raw.ifBlank { "HTTP $code" })
            return JSONArray(raw)
        } finally { conn.disconnect() }
    }

    override fun onDestroy() {
        stopPolling()
        worker.shutdownNow()
        super.onDestroy()
    }
}
