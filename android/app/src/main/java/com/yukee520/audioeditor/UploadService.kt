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
import java.net.UnknownHostException
import java.nio.ByteBuffer
import java.util.concurrent.TimeUnit

class UploadService : Service() {

    companion object {
        private val pendingJobs: MutableList<JobSpec> = mutableListOf()
        private var isRunning: Boolean = false
    }

    data class JobSpec(
        val jobId: String,
        val audioPath: String,
        val fileName: String,
        val mode: String,
        val loudnessTarget: Double,
        val compression: String,
    )

    private val client = OkHttpClient.Builder()
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(600, TimeUnit.SECONDS)
        .writeTimeout(600, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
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
        val mode = intent?.getStringExtra("mode") ?: "song"
        val loudnessTarget = intent?.getDoubleExtra("loudnessTarget", -14.0) ?: -14.0
        val compression = intent?.getStringExtra("compression") ?: "light"

        logDebug("onStartCommand localJobId=$localJobId mode=$mode loudness=$loudnessTarget compression=$compression")

        createNotificationChannel()
        startForeground(notificationId, buildNotification("Preparing…", 0))

        val spec = JobSpec(localJobId, audioPath, fileName, mode, loudnessTarget, compression)
        synchronized(this@UploadService) {
            if (isRunning) {
                pendingJobs.add(spec)
                logDebug("queued behind current job: $localJobId (pending=${pendingJobs.size})")
                return START_NOT_STICKY
            }
            isRunning = true
        }

        Thread {
            try {
                runJobWithQueue(spec)
            } finally {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }.start()

        return START_NOT_STICKY
    }

    private fun runJobWithQueue(first: JobSpec) {
        var current: JobSpec? = first
        while (current != null) {
            val job = current
            try {
                runJob(job)
            } catch (e: Exception) {
                logDebug("Job failed ${job.jobId}: ${e.javaClass.simpleName}: ${e.message}")
                saveResult(job.jobId, "failed", null, null, e.message ?: "Unknown error")
                notify("Processing failed", e.message ?: "Unknown error")
            }
            synchronized(this@UploadService) {
                current = if (pendingJobs.isNotEmpty()) pendingJobs.removeAt(0) else {
                    isRunning = false
                    null
                }
            }
            val next = current
            if (next != null) {
                logDebug("starting next queued job: ${next.jobId} mode=${next.mode}")
            }
        }
    }

    private fun cleanPath(uri: String): String {
        return if (uri.startsWith("file://")) uri.removePrefix("file://") else uri
    }

    private fun runJob(spec: JobSpec) {
        saveResult(spec.jobId, "uploading", null, null, null)
        updateNotification("Preparing…", 3)

        val audioPath = cleanPath(spec.audioPath)
        val file = File(audioPath)
        if (!file.exists()) {
            throw IllegalStateException("Audio file not found: $audioPath")
        }
        logDebug("file size = ${file.length()} bytes, mode=${spec.mode}")

        wakeSpace()

        if (spec.mode == "normalize_only" || spec.mode == "voice") {
            uploadSingleAndWait(spec, file)
        } else {
            uploadChunksAndWait(spec, file)
        }
    }

    private fun wakeSpace() {
        try {
            logDebug("waking space via /api/health …")
            val req = Request.Builder().url("$baseUrl/api/health").get().build()
            client.newCall(req).execute().use { resp ->
                logDebug("health check HTTP ${resp.code}")
            }
        } catch (e: Exception) {
            logDebug("health check error: ${e.message}")
        }
    }

    private fun uploadSingleAndWait(spec: JobSpec, file: File) {
        updateNotification("Uploading ${spec.fileName}…", 10)
        val formBody = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("file", file.name, file.asRequestBody("audio/mp4".toMediaType()))
            .addFormDataPart("mode", spec.mode)
            .addFormDataPart("loudness_target", spec.loudnessTarget.toString())
            .addFormDataPart("compression", spec.compression)
            .build()
        val req = Request.Builder().url("$baseUrl/api/separate").post(formBody).build()
        val resp = client.newCall(req).execute()
        val body = resp.body?.string() ?: ""
        if (!resp.isSuccessful) {
            throw IllegalStateException("Upload failed: HTTP ${resp.code} $body")
        }
        val remoteJobId = JSONObject(body).getString("jobId")
        logDebug("single upload -> remoteJobId=$remoteJobId")

        var attempts = 0
        var completedUrl: String? = null
        while (attempts < 360) {
            Thread.sleep(15000)
            attempts++
            try {
                val listReq = Request.Builder().url("$baseUrl/api/jobs").get().build()
                val listResp = client.newCall(listReq).execute()
                val listBody = listResp.body?.string() ?: ""
                if (!listResp.isSuccessful) continue
                val tasks = JSONObject(listBody).optJSONArray("tasks") ?: continue
                val found = findTask(tasks, remoteJobId) ?: continue
                val status = if (found.isNull("status")) "" else found.optString("status", "")
                if (status == "completed") {
                    completedUrl = if (found.isNull("outputUrl")) null else found.optString("outputUrl", "")
                    break
                } else if (status == "failed") {
                    val err = if (found.isNull("error")) "unknown" else found.optString("error")
                    throw IllegalStateException("job failed: $err")
                }
                val pct = 10 + minOf(attempts, 80)
                updateNotification("Processing ${pct}%…", pct)
            } catch (e: UnknownHostException) {
                logDebug("poll DNS error (attempt $attempts): ${e.message}")
                Thread.sleep(5000)
            } catch (e: Exception) {
                logDebug("poll error: ${e.message}")
            }
        }
        if (completedUrl.isNullOrEmpty()) {
            throw IllegalStateException("Timed out waiting for job")
        }
        val localFinal = downloadFile(completedUrl, remoteJobId, "final.m4a")
        saveResult(spec.jobId, "completed", null, null, null, remoteJobId, localFinal)
        notify("Complete", "${spec.fileName} is ready.")
    }

    private fun uploadChunksAndWait(spec: JobSpec, file: File) {
        updateNotification("Preparing chunks…", 3)
        val chunkDir = File(filesDir, "chunks_${spec.jobId}")
        if (chunkDir.exists()) chunkDir.deleteRecursively()
        chunkDir.mkdirs()

        val chunks = splitAudioIntoChunks(file.absolutePath, chunkDir.path, chunkSec)
        logDebug("split into ${chunks.size} chunks")
        for ((i, c) in chunks.withIndex()) {
            logDebug("chunk[$i] ${File(c).name} size=${File(c).length()}")
        }
        if (chunks.isEmpty()) throw IllegalStateException("Failed to split audio")

        val remoteJobIds = mutableListOf<String>()
        var chunkIdx = 0
        for (chunk in chunks) {
            chunkIdx++
            val chunkFile = File(chunk)
            if (!chunkFile.exists() || chunkFile.length() < 1024) continue
            updateNotification("Uploading chunk $chunkIdx/${chunks.size}…", 5 + chunkIdx * 50 / chunks.size)
            val rj = uploadChunkWithRetry(chunkFile, chunkIdx, chunks.size)
            if (rj != null) {
                remoteJobIds.add(rj)
                logDebug("chunk $chunkIdx -> remoteJobId=$rj")
            }
        }
        if (remoteJobIds.isEmpty()) throw IllegalStateException("No chunks uploaded")
        saveSubJobs(spec.jobId, remoteJobIds)

        val totalChunks = remoteJobIds.size
        val separatedCount = mutableSetOf<String>()
        var attempts = 0
        while (attempts < 360 && separatedCount.size < totalChunks) {
            Thread.sleep(15000)
            attempts++
            try {
                val listReq = Request.Builder().url("$baseUrl/api/jobs").get().build()
                val listResp = client.newCall(listReq).execute()
                val listBody = listResp.body?.string() ?: ""
                if (!listResp.isSuccessful) continue
                val tasks = JSONObject(listBody).optJSONArray("tasks") ?: continue
                for (rj in remoteJobIds) {
                    if (rj in separatedCount) continue
                    val found = findTask(tasks, rj) ?: continue
                    val status = if (found.isNull("status")) "" else found.optString("status", "")
                    if (status == "separated") {
                        separatedCount.add(rj)
                        logDebug("chunk $rj separated (${separatedCount.size}/$totalChunks)")
                    } else if (status == "failed") {
                        val err = if (found.isNull("error")) "unknown" else found.optString("error")
                        logDebug("chunk $rj failed: $err")
                    }
                }
            } catch (e: UnknownHostException) {
                logDebug("poll DNS error (attempt $attempts): ${e.message}")
                Thread.sleep(5000)
            } catch (e: Exception) {
                logDebug("poll error: ${e.message}")
            }
            val pct = 55 + separatedCount.size * 30 / totalChunks
            updateNotification("Separating ${separatedCount.size}/$totalChunks…", pct)
        }
        if (separatedCount.size < totalChunks) {
            throw IllegalStateException("Timed out waiting for chunks (${separatedCount.size}/$totalChunks)")
        }

        updateNotification("Merging chunks…", 88)
        val mergePayload = JSONObject().apply {
            put("jobIds", JSONArray(remoteJobIds))
            put("name", spec.fileName)
        }
        val mergeReq = Request.Builder()
            .url("$baseUrl/api/merge")
            .post(RequestBody.create("application/json".toMediaType(), mergePayload.toString()))
            .build()
        val mergeResp = client.newCall(mergeReq).execute()
        val mergeBody = mergeResp.body?.string() ?: ""
        if (!mergeResp.isSuccessful) throw IllegalStateException("Merge failed HTTP ${mergeResp.code}")
        val mergedId = JSONObject(mergeBody).getString("jobId")
        logDebug("merged jobId=$mergedId")

        var mergedVocalsMp3: String? = null
        var mergedAccMp3: String? = null
        var mergeAttempts = 0
        while (mergeAttempts < 60) {
            Thread.sleep(5000)
            mergeAttempts++
            try {
                val listReq = Request.Builder().url("$baseUrl/api/jobs").get().build()
                val listResp = client.newCall(listReq).execute()
                val listBody = listResp.body?.string() ?: ""
                if (!listResp.isSuccessful) continue
                val tasks = JSONObject(listBody).optJSONArray("tasks") ?: continue
                val found = findTask(tasks, mergedId) ?: continue
                val status = if (found.isNull("status")) "" else found.optString("status", "")
                if (status == "separated") {
                    mergedVocalsMp3 = if (found.isNull("vocalsUrl")) null else found.optString("vocalsUrl", "")
                    mergedAccMp3 = if (found.isNull("accompanimentUrl")) null else found.optString("accompanimentUrl", "")
                    break
                } else if (status == "failed") {
                    throw IllegalStateException("merge failed")
                }
            } catch (e: UnknownHostException) {
                logDebug("merge poll DNS error: ${e.message}")
            } catch (e: Exception) {
                logDebug("merge poll error: ${e.message}")
            }
        }
        if (mergedVocalsMp3.isNullOrEmpty() || mergedAccMp3.isNullOrEmpty()) {
            throw IllegalStateException("merge timed out")
        }

        updateNotification("Downloading for review…", 95)
        val vocalsLocal = downloadFile(mergedVocalsMp3, mergedId, "vocals_review.mp3")
        val accLocal = downloadFile(mergedAccMp3, mergedId, "acc_review.mp3")
        saveResult(spec.jobId, "review_ready", vocalsLocal, accLocal, null, mergedId)
        notify("Ready to review", "${spec.fileName} is ready for marking.")
    }

    private fun uploadChunkWithRetry(chunkFile: File, chunkIdx: Int, total: Int): String? {
        for (attempt in 1..3) {
            try {
                val formBody = MultipartBody.Builder()
                    .setType(MultipartBody.FORM)
                    .addFormDataPart("file", chunkFile.name, chunkFile.asRequestBody("audio/mp4".toMediaType()))
                    .addFormDataPart("mode", "song")
                    .build()
                val req = Request.Builder().url("$baseUrl/api/separate").post(formBody).build()
                val resp = client.newCall(req).execute()
                val body = resp.body?.string() ?: ""
                if (resp.isSuccessful) return JSONObject(body).getString("jobId")
                logDebug("chunk $chunkIdx attempt $attempt HTTP ${resp.code}")
            } catch (e: Exception) {
                logDebug("chunk $chunkIdx attempt $attempt error: ${e.message}")
            }
            if (attempt < 3) Thread.sleep(5000)
        }
        return null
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
            extractor.release()
            return emptyList()
        }
        val durationUs = if (audioFormat.containsKey(MediaFormat.KEY_DURATION)) {
            audioFormat.getLong(MediaFormat.KEY_DURATION)
        } else 0L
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
        }

        startMuxer()
        while (true) {
            buffer.clear()
            val sampleSize = extractor.readSampleData(buffer, 0)
            if (sampleSize < 0) break
            val ptsUs = extractor.sampleTime
            if (ptsUs >= currentEndUs) {
                muxer?.stop(); muxer?.release()
                chunkIndex++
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
        }
        muxer?.stop(); muxer?.release()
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
        if (trimmed.isEmpty() || trimmed == "null") throw IllegalStateException("Invalid URL")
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
            if (!resp.isSuccessful) throw IllegalStateException("Download failed HTTP ${resp.code}")
            resp.body?.byteStream()?.use { input ->
                FileOutputStream(outFile).use { output -> input.copyTo(output) }
            }
        }
        logDebug("downloaded $fileName size=${outFile.length()}")
        return "file://${outFile.absolutePath}"
    }

    private fun saveResult(
        jobId: String,
        status: String,
        vocalsUrl: String?,
        accUrl: String?,
        error: String?,
        mergedId: String? = null,
        outputUrl: String? = null,
    ) {
        val prefs = getSharedPreferences("upload_service_jobs", Context.MODE_PRIVATE)
        val json = JSONObject()
        json.put("jobId", jobId)
        json.put("status", status)
        if (vocalsUrl != null) json.put("vocalsUrl", vocalsUrl)
        if (accUrl != null) json.put("accompanimentUrl", accUrl)
        if (error != null) json.put("error", error)
        if (mergedId != null) json.put("mergedId", mergedId)
        if (outputUrl != null) json.put("outputUrl", outputUrl)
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
