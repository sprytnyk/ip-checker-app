package dev.sprytnyk.ip.data

import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import dev.sprytnyk.ip.domain.LocalStore
import dev.sprytnyk.ip.domain.Preferences
import dev.sprytnyk.ip.domain.Theme
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException

private const val HISTORY = "lookup-history"
private const val THEME = "theme"

internal fun readHistory(text: String?): List<String> {
    if (text == null) return emptyList()
    return try {
        val array = JSONArray(text)
        (0 until array.length()).mapNotNull { array.opt(it) as? String }
    } catch (_: JSONException) {
        emptyList()
    }
}

class SqliteStore(filesDir: File) : LocalStore {
    private val file = File(filesDir, "SQLite/ExpoSQLiteStorage")

    private fun open(): SQLiteDatabase {
        file.parentFile?.mkdirs()
        return SQLiteDatabase.openOrCreateDatabase(file, null)
    }

    override suspend fun load() = withContext(Dispatchers.IO) {
        if (!file.exists()) return@withContext Preferences()
        try {
            open().use { db ->
                val values = mutableMapOf<String, String>()
                db.rawQuery("SELECT key, value FROM storage WHERE key IN (?, ?)", arrayOf(THEME, HISTORY)).use {
                    while (it.moveToNext()) if (!it.isNull(1)) values[it.getString(0)] = it.getString(1)
                }
                val theme = when (values[THEME]) {
                    "dark" -> Theme.Dark
                    "light" -> Theme.Light
                    else -> Theme.System
                }
                Preferences(theme, readHistory(values[HISTORY]))
            }
        } catch (_: SQLiteException) {
            Preferences()
        }
    }

    override suspend fun save(preferences: Preferences) = withContext(Dispatchers.IO) {
        try {
            open().use { db ->
                db.beginTransaction()
                try {
                    db.execSQL("CREATE TABLE IF NOT EXISTS storage (key TEXT PRIMARY KEY NOT NULL, value TEXT)")
                    val sql = "INSERT OR REPLACE INTO storage (key, value) VALUES (?, ?)"
                    db.execSQL(sql, arrayOf(THEME, preferences.theme.name.lowercase()))
                    db.execSQL(sql, arrayOf(HISTORY, JSONArray(preferences.history).toString()))
                    db.setTransactionSuccessful()
                } finally {
                    db.endTransaction()
                }
            }
        } catch (_: SQLiteException) {
        }
    }
}
