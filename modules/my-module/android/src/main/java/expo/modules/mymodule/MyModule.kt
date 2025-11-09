package expo.modules.mymodule

import android.content.ContentValues
import android.net.Uri
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.text.Spannable
import android.util.Log
import android.widget.Toast
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import android.text.SpannableString
import android.text.style.ForegroundColorSpan
import android.text.style.AbsoluteSizeSpan
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.TextOverlay
import androidx.media3.effect.OverlaySettings
import com.google.common.collect.ImmutableList
import androidx.media3.effect.TextureOverlay
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import androidx.core.net.toUri

@UnstableApi
class MyModule : Module(), Transformer.Listener {

  private val context get() = requireNotNull(appContext.reactContext)
  private val activity get() = requireNotNull(appContext.activityProvider?.currentActivity)

  private var fileName: String? = null
  private var filePath: File? = null
  private val handler = Handler(Looper.getMainLooper())
  private val progressHolder = ProgressHolder()
  private var transformer: Transformer? = null

  private fun createExternalFile(): File? {
    return try {
      fileName = "${System.currentTimeMillis()}_MediaFileTrans.mp4"
      val file = File(context.externalCacheDir, fileName!!)
      if (file.exists()) file.delete()
      file.createNewFile()
      Log.d("MyModule", "✅ Created output file at: ${file.absolutePath}")
      file
    } catch (e: IOException) {
      Log.e("MyModule", "❌ Failed to create file", e)
      Toast.makeText(context, "Failed to create file: ${e.message}", Toast.LENGTH_SHORT).show()
      null
    }
  }

  private suspend fun addVideoToGalleryAPI29(file: File, displayName: String): Uri =
    withContext(Dispatchers.IO) {
      try {
        val cv = ContentValues().apply {
          put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES)
          put(MediaStore.Video.Media.DISPLAY_NAME, "$displayName.mp4")
          put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
          put(MediaStore.Video.Media.IS_PENDING, 1)
        }

        val resolver = context.contentResolver
        val uriSavedVideo = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv)

        uriSavedVideo?.let { uri ->
          resolver.openFileDescriptor(uri, "w")?.use { pfd ->
            FileInputStream(file).use { input ->
              FileOutputStream(pfd.fileDescriptor).use { output ->
                val buffer = ByteArray(8192)
                var bytes: Int
                while (input.read(buffer).also { bytes = it } != -1) {
                  output.write(buffer, 0, bytes)
                }
              }
            }
          }

          cv.clear()
          cv.put(MediaStore.Video.Media.IS_PENDING, 0)
          resolver.update(uri, cv, null, null)
        }

        Log.d("MyModule", "✅ Video added to gallery: $uriSavedVideo")
        return@withContext uriSavedVideo ?: Uri.EMPTY
      } catch (e: Exception) {
        Log.e("MyModule", "❌ Failed to save video to gallery", e)
        Uri.EMPTY
      }
    }

  override fun onCompleted(composition: Composition, exportResult: ExportResult) {
    try {
      if (fileName != null && filePath != null) {
        CoroutineScope(Dispatchers.Main).launch {
          val uri = addVideoToGalleryAPI29(filePath!!, fileName!!)
          sendEvent("onChange", mapOf("value" to uri.toString()))
        }
      }
      Toast.makeText(context, "✅ Transformation Completed", Toast.LENGTH_SHORT).show()
    } catch (e: Exception) {
      Log.e("MyModule", "❌ Error in onCompleted", e)
      Toast.makeText(context, "onCompleted error: ${e.message}", Toast.LENGTH_SHORT).show()
    }
  }

  override fun onError(
    composition: Composition,
    exportResult: ExportResult,
    exportException: ExportException
  ) {
    Log.e("MyModule", "❌ Transformation failed", exportException)
    Toast.makeText(
      context,
      "Transformation Failed: ${exportException.errorCodeName}",
      Toast.LENGTH_SHORT
    ).show()
  }

  private fun createOverlayEffectFromBundle(
    text: String,
    color: Int = android.R.color.black,
    fontSize: Float = 24f,
    x: Float = 0f,
    y: Float = 0f
  ): OverlayEffect? {
    val overlaysBuilder = ImmutableList.builder<TextureOverlay>()

    // Overlay settings with normalized position (0..1)
    val overlaySettings = OverlaySettings.Builder()
      .setAlphaScale(1f)
      .setScale(x, y)
      .build()

    val scaledSizePx = (fontSize * context.resources.displayMetrics.scaledDensity).toInt()
    val overlayText = SpannableString(text).apply {
      setSpan(ForegroundColorSpan(color), 0, length, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE)
      setSpan(AbsoluteSizeSpan(scaledSizePx), 0, length, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE)
    }

    val textOverlay = TextOverlay.createStaticTextOverlay(overlayText, overlaySettings)
    overlaysBuilder.add(textOverlay)

    val overlays = overlaysBuilder.build()
    return if (overlays.isEmpty()) null else OverlayEffect(overlays)
  }

  override fun definition() = ModuleDefinition {
    Name("MyModule")
    Constant("PI") { Math.PI }
    Events("onChange")
    Function("hello") { "Hello world! 👋" }
    AsyncFunction("setValueAsync") { value: String ->
      sendEvent("onChange", mapOf("value" to value))
    }

    View(MyModuleView::class) {
      Prop("url") { view: MyModuleView, url: String ->
        view.webView.loadUrl(url)
      }
      Events("onLoad")
    }

    AsyncFunction("transformVideo") { 
      url: String,
      start: Double,
      end: Double,
      overlayText: String?,
      color: Int?,
      fontSize: Double?,
      x: Double?,
      y: Double? ->

      activity.runOnUiThread {
        try {
          transformer = Transformer.Builder(context)
            .addListener(this@MyModule)
            .build()

          val effectsBuilder = ImmutableList.builder<Effect>()
          overlayText?.let { text ->
            createOverlayEffectFromBundle(
              text = text,
              color = color ?: android.R.color.black,
              fontSize = fontSize?.toFloat() ?: 24f,
              x = x?.toFloat() ?: 0f,
              y = y?.toFloat() ?: 0f
            )?.let { effectsBuilder.add(it) }
          }

          val inputMediaItem = MediaItem.Builder()
            .setUri(url.toUri())
            .setClippingConfiguration(
              MediaItem.ClippingConfiguration.Builder()
                .setStartPositionMs((start * 1000).toLong())
                .setEndPositionMs((end * 1000).toLong())
                .build()
            )
            .build()

          val editedMediaItem = EditedMediaItem.Builder(inputMediaItem)
            .setEffects(Effects(mutableListOf(), effectsBuilder.build()))
            .build()

          filePath = createExternalFile() ?: return@runOnUiThread
          transformer?.start(editedMediaItem, filePath!!.absolutePath)

          // Progress loop
          handler.post(object : Runnable {
            override fun run() {
              try {
                transformer?.let { t ->
                  val progressState = t.getProgress(progressHolder)
                  sendEvent(
                    "onChange",
                    mapOf("progress" to "$progressState ${progressHolder.progress}")
                  )

                  if (progressState != Transformer.PROGRESS_STATE_NOT_STARTED &&
                    progressState != Transformer.PROGRESS_STATE_UNAVAILABLE &&
                    progressState != Transformer.PROGRESS_STATE_WAITING_FOR_AVAILABILITY
                  ) {
                    handler.postDelayed(this, 500)
                  }
                }
              } catch (e: Exception) {
                Log.e("MyModule", "❌ Error updating progress", e)
              }
            }
          })

        } catch (e: Exception) {
          Log.e("MyModule", "❌ transformVideo unexpected error", e)
          Toast.makeText(context, "Unexpected error: ${e.message}", Toast.LENGTH_LONG).show()
        }
      }
    }
  }
}
