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
    fun startJob(jobId: String, audioPath: String, fileName: String, promise: Promise) {
        try {
            val intent = Intent(reactApplicationContext, UploadService::class.java).apply {
                putExtra("jobId", jobId)
                putExtra("audioPath", audioPath)
                putExtra("fileName", fileName)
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
            val result = JSONArray()
            for (key in prefs.all.keys) {
                val value = prefs.getString(key, null) ?: continue
                result.put(JSONObject(value))
            }
            promise.resolve(result.toString())
        } catch (e: Exception) {
            promise.reject("E_READ", e.message ?: "Failed to read jobs", e)
        }
    }
}
