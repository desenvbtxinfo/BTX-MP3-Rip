package com.btx.mp3rip

import android.app.Activity
import android.content.ContentValues
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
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

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (24 * resources.displayMetrics.density).toInt()
        link = EditText(this).apply { hint = "Cole o link do vídeo"; setSingleLine() }
        convert = Button(this).apply { text = "Baixar MP3" }
        update = Button(this).apply { text = "Atualizar motor" }
        bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal)
        status = TextView(this).apply { text = "Preparando..." }
        val title = TextView(this).apply { text = "BTX MP3 Rip"; textSize = 28f }
        val notice = TextView(this).apply {
            text = "Baixe apenas conteúdo seu, de licença livre ou autorizado."
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
            setPadding(pad, pad * 2, pad, pad)
        }
        listOf(title, notice, link, convert, bar, status, update).forEach { root.addView(it) }
        setContentView(root)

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

    // Executa fora da tela principal, um trabalho por vez
    private fun runTask(message: String, work: () -> String) {
        convert.isEnabled = false
        update.isEnabled = false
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
                convert.isEnabled = true
                update.isEnabled = true
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    private fun download() {
        val url = link.text.toString().trim()
        if (!url.startsWith("https://")) {
            status.text = "Cole um link que comece com https://"
            return
        }
        bar.progress = 0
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
                        bar.progress = progress.toInt().coerceIn(0, 100)
                    }
                }
                val mp3 = dir.listFiles()?.firstOrNull { it.extension == "mp3" }
                    ?: error("O MP3 não foi gerado")
                save(mp3)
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
