package io.github.boarnasia.dashboard.db

import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import org.sqlite.SQLiteConfig
import org.sqlite.SQLiteOpenMode
import java.nio.file.Path
import java.sql.Connection

data class ColumnInfo(val name: String, val type: String, val masked: Boolean)
data class TableInfo(val name: String, val rowCount: Long, val columns: List<ColumnInfo>)
data class TableRows(val table: String, val columns: List<ColumnInfo>, val rows: List<List<Any?>>, val total: Long, val limit: Int, val offset: Long)

class CoreDbReader(private val dbPath: Path) {
    fun tables(): List<TableInfo> = connect().use { c -> tableNames(c).map { info(c, it) } }

    fun rows(table: String, limit: Int, offset: Long): TableRows {
        if (limit !in 1..MAX_LIMIT || offset < 0) {
            throw ApiException(HttpStatus.BAD_REQUEST, "BAD_PARAMS", "limit は 1〜$MAX_LIMIT、offset は 0 以上で指定してください")
        }
        return connect().use { c ->
            // 表の名前は SQL に埋め込むしかないので、実在する表の名前と一致したものだけを使う
            if (table !in tableNames(c)) throw ApiException(HttpStatus.NOT_FOUND, "TABLE_NOT_FOUND", "core.db に表 $table はありません")
            val info = info(c, table)
            val rows = c.prepareStatement("SELECT * FROM ${quote(table)} ORDER BY rowid LIMIT ? OFFSET ?").use { st ->
                st.setInt(1, limit)
                st.setLong(2, offset)
                st.executeQuery().use { rs ->
                    buildList {
                        while (rs.next()) {
                            add(info.columns.mapIndexed { i, col -> if (col.masked) null else display(rs.getObject(i + 1)) })
                        }
                    }
                }
            }
            TableRows(table, info.columns, rows, info.rowCount, limit, offset)
        }
    }

    private fun connect(): Connection {
        val config = SQLiteConfig().apply {
            setReadOnly(true)
            setOpenMode(SQLiteOpenMode.READONLY)
        }
        return config.createConnection("jdbc:sqlite:$dbPath")
    }

    private fun tableNames(c: Connection): List<String> =
        c.createStatement().use { st ->
            st.executeQuery("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name").use { rs ->
                buildList { while (rs.next()) add(rs.getString(1)) }
            }
        }

    private fun info(c: Connection, table: String): TableInfo {
        val columns = c.createStatement().use { st ->
            st.executeQuery("PRAGMA table_info(${quote(table)})").use { rs ->
                buildList {
                    while (rs.next()) {
                        val name = rs.getString("name")
                        add(ColumnInfo(name, rs.getString("type"), isMasked(name)))
                    }
                }
            }
        }
        val count = c.createStatement().use { st -> st.executeQuery("SELECT count(*) FROM ${quote(table)}").use { rs -> rs.next(); rs.getLong(1) } }
        return TableInfo(table, count, columns)
    }

    companion object {
        const val MAX_LIMIT = 500

        fun isMasked(column: String): Boolean = column.lowercase().let { "password" in it || it.endsWith("_hash") }

        private fun quote(name: String) = "\"" + name.replace("\"", "\"\"") + "\""

        // 内部 ID は 2^53 を超えうるので、整数は全て文字列で返す
        private fun display(value: Any?): Any? = when (value) {
            null -> null
            is Int, is Long -> value.toString()
            is ByteArray -> "<BLOB ${value.size} バイト>"
            else -> value
        }
    }
}
