package com.btx.mp3rip

import android.app.Activity
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import java.io.File
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private lateinit var link: EditText
    private lateinit var convert: Button
    private lateinit var update: Button
    private lateinit var bar: ProgressBar
    private lateinit var status: TextView
    private lateinit var percent: TextView

    private val limit = BuildConfig.LIMITE_DOWNLOADS
    private val prefs by lazy { getSharedPreferences("teste", MODE_PRIVATE) }
    private lateinit var remaining: TextView

    private fun used() = prefs.getInt("downloads", 0)

    private fun limitReached() = limit > 0 && used() >= limit

    private fun showRemaining() {
        remaining.text = if (limitReached()) {
            "Teste encerrado. Obtenha a versão completa."
        } else {
            "Versão de teste: restam ${limit - used()} de $limit downloads"
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()

        convert.setOnClickListener { download() }
        update.setOnClickListener {
            runTask("Atualizando...") {
                YoutubeDL.getInstance()
                    .updateYoutubeDL(applicationContext, YoutubeDL.UpdateChannel.STABLE)
                "Motor verificado."
            }
        }
        runTask("Preparando...") {
            YoutubeDL.getInstance().init(applicationContext)
            FFmpeg.getInstance().init(applicationContext)
            "Pronto para usar."
        }
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    private fun rounded(color: String, border: String? = null) = GradientDrawable().apply {
        setColor(Color.parseColor(color))
        cornerRadius = dp(16).toFloat()
        if (border != null) setStroke(dp(1), Color.parseColor(border))
    }

    private fun label(value: String, size: Float, color: String) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(Color.parseColor(color))
        gravity = Gravity.CENTER
    }

    private fun button(value: String, fill: String, border: String? = null) = Button(this).apply {
        text = value
        textSize = 16f
        isAllCaps = false
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(Color.WHITE)
        background = RippleDrawable(
            ColorStateList.valueOf(Color.parseColor("#40FFFFFF")), rounded(fill, border), null
        )
        stateListAnimator = null
    }

    private fun LinearLayout.add(view: View, top: Int = 0, height: Int = -2) {
        addView(view, LinearLayout.LayoutParams(-1, height).apply { topMargin = dp(top) })
    }

    private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

    private fun buildScreen() {
        link = EditText(this).apply {
            hint = "Cole o link do vídeo"
            setSingleLine()
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            textSize = 16f
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#7D8294"))
            background = rounded("#10121A", "#343949")
            setPadding(dp(16), 0, dp(16), 0)
        }
        val paste = button("Colar link", "#1A1D27", "#7C4DFF")
        paste.setOnClickListener {
            val clipboard = getSystemService(ClipboardManager::class.java)
            val copied = clipboard.primaryClip?.getItemAt(0)?.text?.toString()?.trim()
            if (copied.isNullOrEmpty()) {
                Toast.makeText(this, "Nada para colar", Toast.LENGTH_SHORT).show()
            } else {
                link.setText(copied)
                link.setSelection(link.length())
            }
        }
        convert = button("Baixar MP3", "#7C4DFF")
        update = button("Atualizar motor", "#0F1117", "#343949")
        bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            progressTintList = ColorStateList.valueOf(Color.parseColor("#7C4DFF"))
        }
        percent = label("0%", 13f, "#A9AEC1")
        status = label("Preparando...", 15f, "#E4E6EE")

        val card = column().apply {
            background = rounded("#1A1D27")
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        card.add(link, height = dp(56))
        card.add(paste, 10, dp(48))
        card.add(convert, 10, dp(56))

        val progressCard = column().apply {
            background = rounded("#1A1D27")
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        progressCard.add(bar)
        progressCard.add(percent, 4)
        progressCard.add(status, 8)

        val content = column().apply { setPadding(dp(20), dp(28), dp(20), dp(24)) }
        val icon = ImageView(this).apply { setImageResource(R.drawable.ic_logo) }
        content.add(icon, height = dp(72))
        content.add(label("BTX MP3 Rip", 28f, "#FFFFFF").apply {
            typeface = Typeface.DEFAULT_BOLD
        }, 12)
        content.add(label("Salve o áudio em MP3", 15f, "#A9AEC1"), 4)
        if (limit > 0) {
            remaining = label("", 14f, "#FFC857")
            showRemaining()
            content.add(remaining, 12)
        }
        content.add(card, 24)
        content.add(progressCard, 14)
        content.add(update, 14, dp(48))
        content.add(label("Baixe apenas conteúdo seu, de licença livre ou autorizado.", 12f, "#7D8294"), 20)

        val root = ScrollView(this).apply {
            fitsSystemWindows = true
            isFillViewport = true
            setBackgroundColor(Color.parseColor("#0F1117"))
            addView(content)
        }
        window.statusBarColor = Color.parseColor("#0F1117")
        window.navigationBarColor = Color.parseColor("#0F1117")
        setContentView(root)
    }

    // Executa fora da tela principal, um trabalho por vez
    private fun runTask(message: String, work: () -> String) {
        setBusy(true)
        status.text = message
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        thread {
            val result = try {
                work()
            } catch (e: Exception) {
                "Erro: ${e.message?.takeLast(400)}"
            }
            runOnUiThread {
                status.text = result
                setBusy(false)
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    private fun setBusy(busy: Boolean) {
        listOf(convert, update).forEach {
            it.isEnabled = !busy
            it.alpha = if (busy) 0.5f else 1f
        }
    }

    private fun download() {
        val url = link.text.toString().trim()
        if (!url.startsWith("https://")) {
            status.text = "Cole um link que comece com https://"
            return
        }
        if (limitReached()) {
            status.text = "Limite de $limit downloads atingido. Obtenha a versão completa."
            return
        }
        getSystemService(InputMethodManager::class.java)
            .hideSoftInputFromWindow(link.windowToken, 0)
        link.clearFocus()
        bar.progress = 0
        percent.text = "0%"
        runTask("Baixando...") {
            val dir = File(cacheDir, "rip")
            dir.deleteRecursively()
            check(dir.mkdirs()) { "Não foi possível criar a pasta temporária" }
            try {
                val request = YoutubeDLRequest(url)
                request.addOption("--no-playlist")
                request.addOption("-x")
                request.addOption("--audio-format", "mp3")
                request.addOption("--audio-quality", "0")
                request.addOption("-o", "${dir.absolutePath}/%(title).80B.%(ext)s")
                YoutubeDL.getInstance().execute(request, "btx") { progress, _, _ ->
                    runOnUiThread {
                        val value = progress.toInt().coerceIn(0, 100)
                        bar.progress = value
                        percent.text = "$value%"
                    }
                }
                val mp3 = dir.listFiles()?.firstOrNull { it.extension == "mp3" }
                    ?: error("O MP3 não foi gerado")
                save(mp3)
                if (limit > 0) {
                    prefs.edit().putInt("downloads", used() + 1).commit()
                    runOnUiThread { showRemaining() }
                }
                "Salvo em Música/BTX: ${mp3.name}"
            } finally {
                dir.deleteRecursively()
            }
        }
    }

    private fun save(file: File) {
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
            put(MediaStore.MediaColumns.MIME_TYPE, "audio/mpeg")
            put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_MUSIC}/BTX")
        }
        val uri = contentResolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, values)
            ?: error("Não foi possível salvar")
        try {
            val output = contentResolver.openOutputStream(uri) ?: error("Não foi possível salvar")
            output.use { out -> file.inputStream().use { it.copyTo(out) } }
        } catch (e: Exception) {
            contentResolver.delete(uri, null, null)
            throw e
        }
    }
}
