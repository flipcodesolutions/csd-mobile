package com.csdmobile

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class WhatsAppHelperModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "WhatsAppHelper"

  override fun getConstants(): Map<String, Any> {
    val version = try {
      reactContext.packageManager.getPackageInfo(reactContext.packageName, 0).versionName ?: "1.0.1"
    } catch (_: Exception) {
      "1.0.1"
    }
    return mapOf("appVersion" to version)
  }

  private fun isPackageInstalled(pm: PackageManager, packageName: String): Boolean {
    return try {
      pm.getPackageInfo(packageName, 0)
      true
    } catch (_: Exception) {
      false
    }
  }

  @ReactMethod
  fun getInstalledApps(promise: Promise) {
    try {
      val pm = reactContext.packageManager
      val result = Arguments.createArray()

      val candidates = listOf(
        "com.whatsapp" to "WhatsApp",
        "com.whatsapp.w4b" to "WhatsApp Business",
      )

      for ((pkg, label) in candidates) {
        if (isPackageInstalled(pm, pkg)) {
          val map = Arguments.createMap()
          map.putString("packageName", pkg)
          map.putString("label", label)
          result.pushMap(map)
        }
      }

      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("WHATSAPP_CHECK_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun openChat(packageName: String, url: String, promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
        setPackage(packageName)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("WHATSAPP_OPEN_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun sharePdfToWhatsApp(
    packageName: String,
    filePath: String,
    phone: String?,
    text: String?,
    promise: Promise
  ) {
    try {
      val cleanPath = filePath.removePrefix("file://")
      val file = File(cleanPath)
      if (!file.exists()) {
        promise.reject("FILE_NOT_FOUND", "PDF file does not exist at $cleanPath")
        return
      }
      val authority = "${reactContext.packageName}.fileprovider"
      val contentUri = FileProvider.getUriForFile(reactContext, authority, file)
      val intent = Intent(Intent.ACTION_SEND).apply {
        type = "application/pdf"
        putExtra(Intent.EXTRA_STREAM, contentUri)
        if (!text.isNullOrBlank()) {
          putExtra(Intent.EXTRA_TEXT, text)
        }
        if (!phone.isNullOrBlank()) {
          putExtra("jid", "$phone@s.whatsapp.net")
        }
        setPackage(packageName)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("WHATSAPP_SHARE_PDF_ERROR", e.message, e)
    }
  }
}
