package com.yukee520.audioeditor

import android.app.*
import android.content.Context
import android.content.Intent
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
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
import java.nio.ByteBuffer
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
    private val chunkSec = 60

    private fun logDebug(message: String) {
        Log.d("UploadService", message)
        try {
            val prefs = getSharedPreferences("upload_service_debug", Context.MODE_PRIVATE)
            val existing = prefs.getString("log", "") ?: ""
            val ts = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(java.util.Date())
            val line = "$ts  $message\n"
            prefs.edit().putString("log", (line + existing).take(20000)).apply()
        } catch (_: Exception) {}
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val localJobId = intent?.getStringExtra("jobId") ?: return START_NOT_STICKY
        val audioPath = intent?.getStringExtra("audioPath") ?: return START_NOT_STICKY
        val fileName = intent?.getStringExtra("fileName") ?: "audio.m4a"

        logDebug("onStartCommand localJobId=$localJobId audioPath=$audioPath fileName=$fileName")

        createNotificationChannel()
        startForeground(notificationId, buildNotification("Preparing…", 0))

        Thread {
            try {
                runJob(localJobId, audioPath, fileName)
            } catch (e: Exception) {
                logDebug("Job failed: ${e.javaClass.simpleName}: ${e.message}")
                saveResult(localJobId, "failed", null, null, e.message ?: "Unknown error")
                notify("Processing failed", e.message ?: "Unknown error")
            } finally {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }.start()

        return START_NOT_STICKY
    }

    private fun cleanPath(uri: String): String {
        return if (uri.startsWith("file://")) uri.removePrefix("file://") else uri
    }

    private fun runJob(localJobId: String, audioPathRaw: String, fileName: String) {
        saveResult(localJobId, "uploading", null, null, null)
        updateNotification("Preparing chunks…", 3)

        val audioPath = cleanPath(audioPathRaw)
        val file = File(audioPath)
        if (!file.exists()) {
            throw IllegalStateException("Audio file not found: $audioPath")
        }
        logDebug("file size = ${file.length()} bytes")

        val chunkDir = File(filesDir, "chunks_$localJobId")
        if (chunkDir.exists()) chunkDir.deleteRecursively()
        chunkDir.mkdirs()

        logDebug("splitting into ${chunkSec}s chunks …")
        val chunks = splitAudioIntoChunks(audioPath, chunkDir.path, chunkSec)
        logDebug("split returned ${chunks.size} chunks")
        for ((i, c) in chunks.withIndex()) {
            val f = File(c)
            logDebug("chunk[$i] ${f.name} size=${f.length()}")
        }
        if (chunks.isEmpty()) {
            throw IllegalStateException("Failed to split audio into chunks")
        }

        val remoteJobIds = mutableListOf<String>()
        var chunkIdx = 0
        for (chunk in chunks) {
            chunkIdx++
            val chunkFile = File(chunk)
            if (!chunkFile.exists() || chunkFile.length() < 1024) {
                logDebug("chunk $chunkIdx is empty or missing: ${chunkFile.length()}")
                continue
            }
            val progress = 5 + (chunkIdx * 50 / chunks.size)
            updateNotification("Uploading chunk $chunkIdx/${chunks.size}…", progress)

            logDebug("uploading chunk $chunkIdx/${chunks.size} size=${chunkFile.length()}")
            val formBody = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("file", chunkFile.name, chunkFile.asRequestBody("audio/mp4".toMediaType()))
                .addFormDataPart("mode", "song")
                .build()
            val req = Request.Builder().url("$baseUrl/api/separate").post(formBody).build()
            val resp = client.newCall(req).execute()
            val body = resp.body?.string() ?: ""
            logDebug("chunk $chunkIdx HTTP ${resp.code} body=${body.take(120)}")
            if (!resp.isSuccessful) {
                throw IllegalStateException("Upload chunk $chunkIdx failed: HTTP ${resp.code}")
            }
            val rj = JSONObject(body).getString("jobId")
            remoteJobIds.add(rj)
            logDebug("chunk $chunkIdx -> remoteJobId=$rj")
        }

        if (remoteJobIds.isEmpty()) {
            throw IllegalStateException("No chunks uploaded successfully")
        }

        saveSubJobs(localJobId, remoteJobIds)

        // 轮询所有 chunk 直到 separated
        val totalChunks = remoteJobIds.size
        val separatedCount = mutableSetOf<String>()
        var attempts = 0
        while (attempts < 180 && separatedCount.size < totalChunks) {
            Thread.sleep(10000)
            attempts++
            try {
                val listReq = Request.Builder().url("$baseUrl/api/jobs").get().build()
                val listResp = client.newCall(listReq).execute()
                val listBody = listResp.body?.string() ?: ""
                if (!listResp.isSuccessful) {
                    logDebug("poll HTTP ${listResp.code}")
                    continue
                }
                val tasks = JSONObject(listBody).optJSONArray("tasks") ?: continue
                for (rj in remoteJobIds) {
                    if (rj in separatedCount) continue
                    val found = findTask(tasks, rj) ?: continue
                    val status = if (found.isNull("status")) "" else found.optString("status", "")
                    if (status == "separated") {
                        separatedCount.add(rj)
                        logDebug("chunk rj=$rj separated (${separatedCount.size}/$totalChunks)")
                    } else if (status == "failed") {
                        val err = if (found.isNull("error")) "unknown" else found.optString("error")
                        throw IllegalStateException("chunk $rj failed: $err")
                    }
                }
            } catch (e: Exception) {
                logDebug("poll error: ${e.message}")
            }
            val progress = 55 + (separatedCount.size * 30 / totalChunks)
            updateNotification("Separating ${separatedCount.size}/$totalChunks…", progress)
        }
        if (separatedCount.size < totalChunks) {
            throw IllegalStateException("Timed out waiting for chunks ($separatedCount/$totalChunks)")
        }

        // 调 merge
        updateNotification("Merging chunks…", 88)
        logDebug("calling /api/merge with ${remoteJobIds.size} jobs")
        val mergePayload = JSONObject().apply {
            put("jobIds", JSONArray(remoteJobIds))
            put("name", fileName)
        }
        val mergeReq = Request.Builder()
            .url("$baseUrl/api/merge")
            .post(RequestBody.create("application/json".toMediaType(), mergePayload.toString()))
            .build()
        val mergeResp = client.newCall(mergeReq).execute()
        val mergeBody = mergeResp.body?.string() ?: ""
        logDebug("merge HTTP ${mergeResp.code} body=${mergeBody.take(120)}")
        if (!mergeResp.isSuccessful) {
            throw IllegalStateException("Merge failed: HTTP ${mergeResp.code} $mergeBody")
        }
        val mergedId = JSONObject(mergeBody).getString("jobId")
        logDebug("merged jobId=$mergedId")

        // 轮询 merge 结果
        var mergedVocals: String? = null
        var mergedAcc: String? = null
        var mergeAttempts = 0
        while (mergeAttempts < 60) {
            Thread.sleep(5000)
            mergeAttempts++
            val listReq = Request.Builder().url("$baseUrl/api/jobs").get().build()
            val listResp = client.newCall(listReq).execute()
            val listBody = listResp.body?.string() ?: ""
            if (!listResp.isSuccessful) continue
            val tasks = JSONObject(listBody).optJSONArray("tasks") ?: continue
            val found = findTask(tasks, mergedId) ?: continue
            val status = if (found.isNull("status")) "" else found.optString("status", "")
            logDebug("merge poll $mergeAttempts status=$status")
            if (status == "separated") {
                mergedVocals = if (found.isNull("vocalsUrl")) null else found.optString("vocalsUrl", "")
                mergedAcc = if (found.isNull("accompanimentUrl")) null else found.optString("accompanimentUrl", "")
                break
            } else if (status == "failed") {
                throw IllegalStateException("merge failed: ${found.optString("error")}")
            }
        }
        if (mergedVocals.isNullOrEmpty() || mergedAcc.isNullOrEmpty()) {
            throw IllegalStateException("merge timed out")
        }

        updateNotification("Downloading merged stems…", 95)
        val vocalsLocal = downloadFile(mergedVocals, mergedId, "vocals.wav")
        val accLocal = downloadFile(mergedAcc, mergedId, "accompaniment.wav")

        saveResult(localJobId, "review_ready", vocalsLocal, accLocal, null, mergedId)
        notify("Ready to review", "$fileName is ready for narration marking.")
        logDebug("job $localJobId completed. mergedId=$mergedId")
    }

    private fun splitAudioIntoChunks(inputPath: String, outDir: String, chunkSec: Int): List<String> {
        val extractor = MediaExtractor()
        extractor.setDataSource(inputPath)
        var audioTrackIndex = -1
        var audioFormat: MediaFormat? = null
        for (i in 0 until extractor.trackCount) {
            val format = extractor.getTrackFormat(i)
            val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
            if (mime.startsWith("audio/")) {
                audioTrackIndex = i
                audioFormat = format
                break
            }
        }
        if (audioTrackIndex == -1 || audioFormat == null) {
            logDebug("no audio track found in input")
            extractor.release()
            return emptyList()
        }
        val durationUs = if (audioFormat.containsKey(MediaFormat.KEY_DURATION)) {
            audioFormat.getLong(MediaFormat.KEY_DURATION)
        } else 0L
        logDebug("splitAudioIntoChunks durationUs=$durationUs")
        extractor.selectTrack(audioTrackIndex)

        val chunks = mutableListOf<String>()
        var chunkIndex = 0
        var currentStartUs = 0L
        var currentEndUs = chunkSec * 1_000_000L
        var muxer: MediaMuxer? = null
        var muxerTrackIndex = -1
        val buffer = ByteBuffer.allocate(256 * 1024)
        val bufferInfo = MediaCodec.BufferInfo()

        fun startMuxer() {
            val outPath = "$outDir/chunk_${chunkIndex}.m4a"
            muxer = MediaMuxer(outPath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            muxerTrackIndex = muxer!!.addTrack(audioFormat)
            muxer!!.start()
            chunks.add(outPath)
            logDebug("started muxer for chunk $chunkIndex -> $outPath")
        }

        startMuxer()
        var sampleCount = 0
        while (true) {
            buffer.clear()
            val sampleSize = extractor.readSampleData(buffer, 0)
            if (sampleSize < 0) break
            val ptsUs = extractor.sampleTime
            if (ptsUs >= currentEndUs) {
                logDebug("chunk $chunkIndex wrote $sampleCount samples")
                muxer?.stop()
                muxer?.release()
                chunkIndex++
                sampleCount = 0
                currentStartUs = currentEndUs
                currentEndUs += chunkSec * 1_000_000L
                if (durationUs > 0 && currentStartUs >= durationUs) break
                startMuxer()
            }
            bufferInfo.offset = 0
            bufferInfo.size = sampleSize
            bufferInfo.presentationTimeUs = ptsUs - currentStartUs
            bufferInfo.flags = extractor.sampleFlags
            muxer?.writeSampleData(muxerTrackIndex, buffer, bufferInfo)
            extractor.advance()
            sampleCount++
        }
        logDebug("chunk $chunkIndex wrote $sampleCount samples (final)")
        muxer?.stop()
        muxer?.release()
        extractor.release()
        return chunks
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
        if (trimmed.isEmpty() || trimmed == "null") throw IllegalStateException("Invalid URL: $url")
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed
        return "$baseUrl${if (trimmed.startsWith("/")) trimmed else "/$trimmed"}"
    }

    private fun downloadFile(url: String, jobId: String, fileName: String): String {
        val fullUrl = resolveUrl(url)
        logDebug("downloading $fileName from $fullUrl")
        val dir = File(filesDir, "job_$jobId")
        if (!dir.exists()) dir.mkdirs()
        val outFile = File(dir, fileName)
        val req = Request.Builder().url(fullUrl).get().build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) throw IllegalStateException("Download failed: HTTP ${resp.code}")
            resp.body?.byteStream()?.use { input ->
                FileOutputStream(outFile).use { output -> input.copyTo(output) }
            }
        }
        logDebug("downloaded $fileName size=${outFile.length()}")
        return "file://${outFile.absolutePath}"
    }

    private fun saveResult(jobId: String, status: String, vocalsUrl: String?, accUrl: String?, error: String?, mergedId: String? = null) {
        val prefs = getSharedPreferences("upload_service_jobs", Context.MODE_PRIVATE)
        val json = JSONObject()
        json.put("jobId", jobId)
        json.put("status", status)
        if (vocalsUrl != null) json.put("vocalsUrl", vocalsUrl)
        if (accUrl != null) json.put("accompanimentUrl", accUrl)
        if (error != null) json.put("error", error)
        if (mergedId != null) json.put("mergedId", mergedId)
        json.put("updatedAt", System.currentTimeMillis())
        prefs.edit().putString(jobId, json.toString()).apply()
    }

    private fun saveSubJobs(localJobId: String, remoteJobIds: List<String>) {
        val prefs = getSharedPreferences("upload_service_subjobs", Context.MODE_PRIVATE)
        val arr = JSONArray()
        for (rid in remoteJobIds) arr.put(rid)
        prefs.edit().putString(localJobId, arr.toString()).apply()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(channelId, "Audio Processing", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String, progress: Int): Notification {
        val intent = Intent(this, MainActivity::class.java)
        val pending = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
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
        getSystemService(NotificationManager::class.java).notify(notificationId, buildNotification(text, progress))
    }

    private fun notify(text: String, detail: String) {
        val notif = NotificationCompat.Builder(this, channelId)
            .setContentTitle("Audio Processor")
            .setContentText(text)
            .setSubText(detail)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setAutoCancel(true)
            .build()
        getSystemService(NotificationManager::class.java).notify(notificationId + 1, notif)
    }
}
