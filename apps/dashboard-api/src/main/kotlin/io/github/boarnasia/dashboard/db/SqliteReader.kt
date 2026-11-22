package io.github.boarnasia.dashboard.db

import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import org.sqlite.SQLiteConfig
import org.sqlite.SQLiteOpenMode
import java.nio.file.Files
import java.nio.file.Path
import java.sql.Connection
import java.sql.SQLException

data class ColumnInfo(val name: String, val type: String, val masked: Boolean)
data class TableInfo(val name: String, val rowCount: Long, val columns: List<ColumnInfo>)
data class SortInfo(val column: String?, val order: String)
data class TableRows(
    val table: String, val columns: List<ColumnInfo>, val rows: List<List<Any?>>,
    val total: Long, val limit: Int, val offset: Long, val sort: SortInfo,
)

/** 読み取り専用で SQLite のファイルを読む。label はエラーの文言に出す名前（例 mypage.db）。 */
class SqliteReader(private val dbPath: Path, private val label: String = dbPath.fileName.toString()) {
    fun tables(): List<TableInfo> = read { c -> tableNames(c).map { info(c, it) } }

    fun rows(table: String, limit: Int, offset: Long, sort: String? = null, order: String? = null): TableRows {
        if (limit !in 1..MAX_LIMIT || offset < 0) {
            throw ApiException(HttpStatus.BAD_REQUEST, "BAD_PARAMS", "limit は 1〜$MAX_LIMIT、offset は 0 以上で指定してください")
        }
        val direction = when (order?.lowercase()) {
            null, "", "asc" -> "asc"
            "desc" -> "desc"
            else -> throw ApiException(HttpStatus.BAD_REQUEST, "BAD_PARAMS", "order は asc か desc で指定してください")
        }
        return read { c ->
            // 表と列の名前は SQL に埋め込むしかないので、実在する名前と一致したものだけを使う
            if (table !in tableNames(c)) throw ApiException(HttpStatus.NOT_FOUND, "TABLE_NOT_FOUND", "$label に表 $table はありません")
            val info = info(c, table)
            val sortColumn = sort?.takeIf { it.isNotEmpty() }?.let { name ->
                info.columns.firstOrNull { it.name == name && !it.masked }?.name
                    ?: throw ApiException(HttpStatus.BAD_REQUEST, "BAD_PARAMS", "表 $table に並べ替えに使える列 $name はありません")
            }
            val tiebreak = naturalOrder(c, table)
            val orderBy = (listOfNotNull(sortColumn?.let { "${quote(it)} ${direction.uppercase()}" }) + tiebreak).joinToString(", ")
            val rows = c.prepareStatement("SELECT * FROM ${quote(table)} ORDER BY $orderBy LIMIT ? OFFSET ?").use { st ->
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
            TableRows(table, info.columns, rows, info.rowCount, limit, offset, SortInfo(sortColumn, if (sortColumn == null) "asc" else direction))
        }
    }

    private fun <T> read(block: (Connection) -> T): T {
        if (!Files.isRegularFile(dbPath)) {
            throw ApiException(HttpStatus.NOT_FOUND, "DB_FILE_NOT_FOUND", "$label の $dbPath にファイルがありません")
        }
        return try {
            connect().use(block)
        } catch (e: SQLException) {
            throw ApiException(HttpStatus.SERVICE_UNAVAILABLE, "DB_OPEN_FAILED", "$label（$dbPath）を読めませんでした: ${e.message}")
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

    /** rowid の無い表（WITHOUT ROWID）は主キーの順で並べ、同じ値の行の順を決める。 */
    private fun naturalOrder(c: Connection, table: String): List<String> {
        val withoutRowid = c.prepareStatement("SELECT wr FROM pragma_table_list WHERE schema = 'main' AND name = ?").use { st ->
            st.setString(1, table)
            st.executeQuery().use { rs -> rs.next() && rs.getInt(1) == 1 }
        }
        if (!withoutRowid) return listOf("rowid")
        return c.createStatement().use { st ->
            st.executeQuery("PRAGMA table_info(${quote(table)})").use { rs ->
                buildList { while (rs.next()) if (rs.getInt("pk") > 0) add(rs.getInt("pk") to rs.getString("name")) }
            }
        }.sortedBy { it.first }.map { quote(it.second) }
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
