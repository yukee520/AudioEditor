package com.yukee520.audioeditor

import android.content.Context
import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray
import org.json.JSONObject

class UploadServiceModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "UploadService"

    @ReactMethod
    fun startJob(
        jobId: String,
        audioPath: String,
        fileName: String,
        mode: String,
        loudnessTarget: Double,
        compression: String,
        promise: Promise,
    ) {
        try {
            val intent = Intent(reactApplicationContext, UploadService::class.java).apply {
                putExtra("jobId", jobId)
                putExtra("audioPath", audioPath)
                putExtra("fileName", fileName)
                putExtra("mode", mode)
                putExtra("loudnessTarget", loudnessTarget)
                putExtra("compression", compression)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                reactApplicationContext.startForegroundService(intent)
            } else {
                reactApplicationContext.startService(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("E_START", e.message ?: "Failed to start service", e)
        }
    }

    @ReactMethod
    fun getJobs(promise: Promise) {
        try {
            val prefs = reactApplicationContext.getSharedPreferences("upload_service_jobs", Context.MODE_PRIVATE)
            val aliasPrefs = reactApplicationContext.getSharedPreferences("upload_service_job_aliases", Context.MODE_PRIVATE)
            val result = JSONArray()
            for (key in prefs.all.keys) {
                val value = prefs.getString(key, null) ?: continue
                val obj = JSONObject(value)
                val alias = aliasPrefs.getString(key, null)
                if (alias != null) obj.put("localJobId", alias)
                result.put(obj)
            }
            promise.resolve(result.toString())
        } catch (e: Exception) {
            promise.reject("E_READ", e.message ?: "Failed to read jobs", e)
        }
    }

    @ReactMethod
    fun removeJob(jobId: String, promise: Promise) {
        try {
            val prefs = reactApplicationContext.getSharedPreferences("upload_service_jobs", Context.MODE_PRIVATE)
            val aliasPrefs = reactApplicationContext.getSharedPreferences("upload_service_job_aliases", Context.MODE_PRIVATE)

            var targetKey = jobId
            val mapped = aliasPrefs.getString(jobId, null)
            if (mapped != null) targetKey = mapped

            prefs.edit().remove(jobId).remove(targetKey).apply()
            aliasPrefs.edit().remove(jobId).apply()

            val dir = java.io.File(reactApplicationContext.filesDir, "job_$targetKey")
            if (dir.exists()) dir.deleteRecursively()

            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("E_REMOVE", e.message ?: "Failed to remove job", e)
        }
    }

    @ReactMethod
    fun getDebugLog(promise: Promise) {
        try {
            val prefs = reactApplicationContext.getSharedPreferences("upload_service_debug", Context.MODE_PRIVATE)
            promise.resolve(prefs.getString("log", "") ?: "")
        } catch (e: Exception) {
            promise.reject("E_LOG", e.message ?: "Failed to read log", e)
        }
    }

    @ReactMethod
    fun clearDebugLog(promise: Promise) {
        try {
            val prefs = reactApplicationContext.getSharedPreferences("upload_service_debug", Context.MODE_PRIVATE)
            prefs.edit().putString("log", "").apply()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("E_CLEAR", e.message ?: "Failed to clear log", e)
        }
    }
}
