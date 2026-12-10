package com.csdmobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class DownloadNotificationModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DownloadNotification"

  @ReactMethod
  fun showDownloadNotification(
    fileName: String,
    uriOrPath: String,
    mimeType: String,
    promise: Promise,
  ) {
    try {
      val channelId = "csd_downloads"
      val manager =
        reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          channelId,
          "Downloads",
          NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
          description = "Notifications for downloaded PDFs and vouchers"
        }
        manager.createNotificationChannel(channel)
      }

      val targetUri: Uri = if (uriOrPath.startsWith("content://")) {
        Uri.parse(uriOrPath)
      } else {
        val file = File(uriOrPath)
        try {
          FileProvider.getUriForFile(
            reactContext,
            "${reactContext.packageName}.provider",
            file,
          )
        } catch (_: Exception) {
          Uri.fromFile(file)
        }
      }

      val viewIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(targetUri, mimeType)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      }

      val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      } else {
        PendingIntent.FLAG_UPDATE_CURRENT
      }

      val requestCode = (System.currentTimeMillis() and 0x7FFFFFFF).toInt()
      val pendingIntent = PendingIntent.getActivity(
        reactContext,
        requestCode,
        Intent.createChooser(viewIntent, "Open $fileName").apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        },
        flags,
      )

      val notification = NotificationCompat.Builder(reactContext, channelId)
        .setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle(fileName)
        .setContentText("Downloaded successfully.")
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setAutoCancel(true)
        .setContentIntent(pendingIntent)
        .build()

      manager.notify(requestCode, notification)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("ERR_NOTIFICATION", e.localizedMessage ?: "Failed to show notification", e)
    }
  }
}
