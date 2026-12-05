package io.github.hongshuzhu.app

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

object ImageSaver {
    private val ioExecutor = Executors.newSingleThreadExecutor()

    fun saveToGallery(
        context: Context,
        imageUrl: String,
        userAgent: String,
        onResult: (Boolean) -> Unit
    ) {
        val appContext = context.applicationContext
        ioExecutor.execute {
            val success = runCatching {
                val connection = (URL(imageUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15_000
                    readTimeout = 20_000
                    instanceFollowRedirects = true
                    setRequestProperty("User-Agent", userAgent)
                    setRequestProperty("Referer", "https://www.xiaohongshu.com/")
                }

                try {
                    if (connection.responseCode !in 200..299) {
                        return@runCatching false
                    }
                    val contentType = connection.contentType?.lowercase() ?: "image/jpeg"
                    val (mimeType, ext) = when {
                        contentType.contains("png") -> "image/png" to "png"
                        contentType.contains("webp") -> "image/webp" to "webp"
                        contentType.contains("gif") -> "image/gif" to "gif"
                        else -> "image/jpeg" to "jpg"
                    }
                    val fileName = "HSZ_${System.currentTimeMillis()}.$ext"
                    val bytes = connection.inputStream.use { it.readBytes() }
                    if (bytes.isEmpty()) return@runCatching false

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = ContentValues().apply {
                            put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                            put(MediaStore.Images.Media.MIME_TYPE, mimeType)
                            put(
                                MediaStore.Images.Media.RELATIVE_PATH,
                                "${Environment.DIRECTORY_PICTURES}/HongShuZhu"
                            )
                            put(MediaStore.Images.Media.IS_PENDING, 1)
                        }
                        val resolver = appContext.contentResolver
                        val uri = resolver.insert(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                            values
                        ) ?: return@runCatching false

                        resolver.openOutputStream(uri)?.use { out ->
                            out.write(bytes)
                        } ?: return@runCatching false

                        values.clear()
                        values.put(MediaStore.Images.Media.IS_PENDING, 0)
                        resolver.update(uri, values, null, null)
                        true
                    } else {
                        @Suppress("DEPRECATION")
                        val dir = File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                            "HongShuZhu"
                        )
                        if (!dir.exists()) dir.mkdirs()
                        val target = File(dir, fileName)
                        FileOutputStream(target).use { it.write(bytes) }
                        true
                    }
                } finally {
                    connection.disconnect()
                }
            }.getOrDefault(false)

            onResult(success)
        }
    }
}
