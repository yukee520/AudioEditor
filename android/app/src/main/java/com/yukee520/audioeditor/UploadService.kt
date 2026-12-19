package com.yukee520.audioeditor

import android.app.*
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.asRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

class UploadService : Service() {

    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(300, TimeUnit.SECONDS)
        .writeTimeout(300, TimeUnit.SECONDS)
        .build()

    private val baseUrl = "https://yukeemc-audio-processor-backend.hf.space"
    private val channelId = "upload_service_channel"
    private val notificationId = 1001

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val jobId = intent?.getStringExtra("jobId") ?: return START_NOT_STICKY
        val audioPath = intent?.getStringExtra("audioPath") ?: return START_NOT_STICKY
        val fileName = intent?.getStringExtra("fileName") ?: "audio.m4a"

        createNotificationChannel()
        startForeground(notificationId, buildNotification("Preparing…", 0))

        Thread {
            try {
                runJob(jobId, audioPath, fileName)
            } catch (e: Exception) {
                Log.e("UploadService", "Job failed", e)
                saveResult(jobId, "failed", null, null, e.message ?: "Unknown error")
                notify("Processing failed", e.message ?: "Unknown error")
            } finally {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }.start()

        return START_NOT_STICKY
    }

    private fun runJob(jobId: String, audioPath: String, fileName: String) {
        saveResult(jobId, "uploading", null, null, null)
        updateNotification("Uploading $fileName…", 5)

        val file = File(audioPath)
        if (!file.exists()) {
            throw IllegalStateException("Audio file not found: $audioPath")
        }

        val formBody = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart(
                "file",
                fileName,
                file.asRequestBody("audio/mp4".toMediaType()),
            )
            .addFormDataPart("mode", "song")
            .build()

        val uploadReq = Request.Builder()
            .url("$baseUrl/api/separate")
            .post(formBody)
            .build()

        val uploadResp = client.newCall(uploadReq).execute()
        val uploadBody = uploadResp.body?.string() ?: ""
        if (!uploadResp.isSuccessful) {
            throw IllegalStateException("Upload failed: HTTP ${uploadResp.code} $uploadBody")
        }

        val uploadJson = JSONObject(uploadBody)
        val remoteJobId = uploadJson.getString("jobId")
        Log.d("UploadService", "localJobId=$jobId remoteJobId=$remoteJobId")
        saveResult(jobId, "separating", null, null, null)
        updateNotification("Separating stems…", 20)

        var attempts = 0
        var foundVocals: String? = null
        var foundAcc: String? = null

        while (attempts < 180) {
            Thread.sleep(10000)
            attempts++

            try {
                val listReq = Request.Builder().url("$baseUrl/api/jobs").get().build()
                val listResp = client.newCall(listReq).execute()
                val listBody = listResp.body?.string() ?: ""
                if (!listResp.isSuccessful) {
                    Log.w("UploadService", "poll HTTP ${listResp.code}")
                    continue
                }

                val tasks = JSONObject(listBody).optJSONArray("tasks")
                if (tasks == null) {
                    Log.w("UploadService", "no tasks array in response")
                    continue
                }

                val found = findTask(tasks, remoteJobId)
                if (found == null) {
                    Log.w("UploadService", "remoteJobId $remoteJobId not found in ${tasks.length()} tasks")
                    continue
                }

                val status = if (found.isNull("status")) "" else found.optString("status", "")
                Log.d("UploadService", "poll attempt=$attempts status=$status")

                if (status == "separated" || status == "review_ready") {
                    val v = if (found.isNull("vocalsUrl")) "" else found.optString("vocalsUrl", "")
                    val a = if (found.isNull("accompanimentUrl")) "" else found.optString("accompanimentUrl", "")
                    Log.d("UploadService", "status=$status vocalsUrl=$v accUrl=$a")
                    if (v.isNotEmpty() && a.isNotEmpty() && v != "null" && a != "null") {
                        foundVocals = v
                        foundAcc = a
                        break
                    }
                } else if (status == "failed") {
                    val err = if (found.isNull("error")) "Unknown error" else found.optString("error", "Unknown error")
                    saveResult(jobId, "failed", null, null, err)
                    notify("Processing failed", err)
                    return
                }
            } catch (e: Exception) {
                Log.w("UploadService", "poll exception: ${e.message}")
            }

            val progress = 20 + minOf(attempts * 2, 45)
            updateNotification("Separating stems… (${attempts * 10}s)", progress)
        }

        if (foundVocals == null || foundAcc == null) {
            saveResult(jobId, "failed", null, null, "Timed out waiting for separation")
            notify("Processing failed", "Timed out")
            return
        }

        updateNotification("Downloading stems…", 70)
        val vocalsLocal = downloadFile(foundVocals, jobId, "vocals.wav")
        val accLocal = downloadFile(foundAcc, jobId, "accompaniment.wav")
        saveResult(jobId, "review_ready", vocalsLocal, accLocal, null)
        notify("Ready to review", "$fileName is ready for narration marking.")
    }

    private fun findTask(tasks: JSONArray, jobId: String): JSONObject? {
        for (i in 0 until tasks.length()) {
            val obj = tasks.optJSONObject(i) ?: continue
            if (obj.optString("jobId") == jobId) return obj
        }
        return null
    }

    private fun resolveUrl(url: String): String {
        val trimmed = url.trim()
        if (trimmed.isEmpty() || trimmed == "null") {
            throw IllegalStateException("Invalid download URL: $url")
        }
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            return trimmed
        }
        val path = if (trimmed.startsWith("/")) trimmed else "/$trimmed"
        return "$baseUrl$path"
    }

    private fun downloadFile(url: String, jobId: String, fileName: String): String {
        val fullUrl = resolveUrl(url)
        Log.d("UploadService", "downloading $fullUrl -> $fileName")
        val dir = File(filesDir, "job_$jobId")
        if (!dir.exists()) dir.mkdirs()
        val outFile = File(dir, fileName)
        val req = Request.Builder().url(fullUrl).get().build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                throw IllegalStateException("Download failed: HTTP ${resp.code} for $fullUrl")
            }
            resp.body?.byteStream()?.use { input ->
                FileOutputStream(outFile).use { output ->
                    input.copyTo(output)
                }
            }
        }
        val size = outFile.length()
        if (size < 1024) {
            throw IllegalStateException("Downloaded $fileName is too small: $size bytes")
        }
        return "file://${outFile.absolutePath}"
    }

    private fun saveResult(jobId: String, status: String, vocalsUrl: String?, accUrl: String?, error: String?) {
        val prefs = getSharedPreferences("upload_service_jobs", Context.MODE_PRIVATE)
        val json = JSONObject()
        json.put("jobId", jobId)
        json.put("status", status)
        if (vocalsUrl != null) json.put("vocalsUrl", vocalsUrl)
        if (accUrl != null) json.put("accompanimentUrl", accUrl)
        if (error != null) json.put("error", error)
        json.put("updatedAt", System.currentTimeMillis())
        prefs.edit().putString(jobId, json.toString()).apply()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Audio Processing",
                NotificationManager.IMPORTANCE_LOW,
            )
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String, progress: Int): Notification {
        val intent = Intent(this, MainActivity::class.java)
        val pending = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return NotificationCompat.Builder(this, channelId)
            .setContentTitle("Audio Processor")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(pending)
            .setProgress(100, progress, progress <= 0)
            .setOngoing(true)
            .build()
    }

    private fun updateNotification(text: String, progress: Int) {
        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(notificationId, buildNotification(text, progress))
    }

    private fun notify(text: String, detail: String) {
        val nm = getSystemService(NotificationManager::class.java)
        val notif = NotificationCompat.Builder(this, channelId)
            .setContentTitle("Audio Processor")
            .setContentText(text)
            .setSubText(detail)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setAutoCancel(true)
            .build()
        nm.notify(notificationId + 1, notif)
    }
}
