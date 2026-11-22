package io.github.boarnasia.dashboard.db

import io.github.boarnasia.dashboard.slots.DbFiles
import io.github.boarnasia.dashboard.web.ApiException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.FileTime
import java.sql.DriverManager
import java.time.Instant

class SqliteReaderTest {
    @TempDir
    lateinit var dir: Path
    private lateinit var db: Path

    @BeforeEach
    fun setUp() {
        db = dir.resolve("core.db")
        DriverManager.getConnection("jdbc:sqlite:$db").use { c ->
            c.createStatement().use { st ->
                st.executeUpdate("CREATE TABLE staff (id INTEGER PRIMARY KEY, email TEXT NOT NULL, password_hash TEXT NOT NULL, avatar BLOB, score REAL)")
                st.executeUpdate("CREATE TABLE member (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT, name TEXT)")
                st.executeUpdate("INSERT INTO staff VALUES (115575700000000123, 'admin@example.com', '\$argon2id\$v=19\$xxx', x'00010203', 1.5)")
                st.executeUpdate("INSERT INTO staff VALUES (2, 'b@example.com', 'h', NULL, NULL)")
                val names = listOf("青木", "石田", "上野", "江藤", "大野", "加藤", "木村", "工藤", "小林", "斎藤")
                names.forEachIndexed { i, n -> st.executeUpdate("INSERT INTO member (email, name) VALUES ('member${i + 1}@example.com', '${if (i % 2 == 0) "同じ" else n}')") }
            }
        }
    }

    @Test
    fun `表の一覧は内部の表を除き、行数と列を返す`() {
        val tables = SqliteReader(db).tables()

        tables.map { it.name } shouldContainExactly listOf("member", "staff")
        tables.first { it.name == "member" }.rowCount shouldBe 10
        tables.first { it.name == "staff" }.columns.map { it.name to it.masked } shouldContainExactly listOf(
            "id" to false, "email" to false, "password_hash" to true, "avatar" to false, "score" to false,
        )
    }

    @Test
    fun `行は rowid の順に上限つきで返す`() {
        val rows = SqliteReader(db).rows("member", 3, 3)

        rows.total shouldBe 10
        rows.rows.map { it[1] } shouldContainExactly listOf("member4@example.com", "member5@example.com", "member6@example.com")
        rows.sort shouldBe SortInfo(null, "asc")
    }

    @Test
    fun `ハッシュの列は隠し、整数は文字列、BLOB はバイト数にする`() {
        val rows = SqliteReader(db).rows("staff", 100, 0)

        // id が rowid なので、id の小さい行が先に来る
        rows.rows[0] shouldContainExactly listOf("2", "b@example.com", null, null, null)
        rows.rows[1] shouldContainExactly listOf("115575700000000123", "admin@example.com", null, "<BLOB 4 バイト>", 1.5)
    }

    @Test
    fun `知らない表の名前と範囲の外は断る`() {
        val reader = SqliteReader(db)
        shouldThrow<ApiException> { reader.rows("member;DROP TABLE member", 10, 0) }.code shouldBe "TABLE_NOT_FOUND"
        shouldThrow<ApiException> { reader.rows("sqlite_sequence", 10, 0) }.code shouldBe "TABLE_NOT_FOUND"
        shouldThrow<ApiException> { reader.rows("member", 501, 0) }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("member", 0, 0) }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("member", 10, -1) }.code shouldBe "BAD_PARAMS"
        reader.rows("member", 1, 0).total shouldBe 10
    }

    @Test
    fun `全ての行を並べ替えてから切り、同じ値は rowid の順にする`() {
        val desc = SqliteReader(db).rows("member", 3, 0, "name", "desc")

        desc.sort shouldBe SortInfo("name", "desc")
        desc.rows.map { it[2] } shouldContainExactly listOf("石田", "江藤", "斎藤")
        // 「同じ」が 5 行あり、その中は rowid の順になる
        SqliteReader(db).rows("member", 3, 0, "name", "asc").rows.map { it[1] } shouldContainExactly listOf(
            "member6@example.com", "member1@example.com", "member3@example.com",
        )
        SqliteReader(db).rows("member", 2, 2, "name").rows.map { it[1] } shouldContainExactly listOf("member3@example.com", "member5@example.com")
    }

    @Test
    fun `並べ替えは実在して隠していない列だけ`() {
        val reader = SqliteReader(db)
        shouldThrow<ApiException> { reader.rows("member", 10, 0, "name;DROP TABLE member") }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("member", 10, 0, "NAME") }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("staff", 10, 0, "password_hash") }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("member", 10, 0, "name", "sideways") }.code shouldBe "BAD_PARAMS"
        reader.rows("member", 1, 0).total shouldBe 10
    }

    @Test
    fun `rowid の無い表は主キーの順で並べる`() {
        DriverManager.getConnection("jdbc:sqlite:$db").use { c ->
            c.createStatement().use { st ->
                st.executeUpdate("CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID")
                st.executeUpdate("INSERT INTO kv VALUES ('c', 'x'), ('a', 'x'), ('b', 'y')")
            }
        }
        val reader = SqliteReader(db)

        reader.rows("kv", 10, 0).rows.map { it[0] } shouldContainExactly listOf("a", "b", "c")
        reader.rows("kv", 10, 0, "v", "desc").rows.map { it[0] } shouldContainExactly listOf("b", "a", "c")
    }

    @Test
    fun `読んでも DB は変わらない`() {
        val before = Files.readAllBytes(db)
        val modified = Files.getLastModifiedTime(db)
        val reader = SqliteReader(db)

        reader.tables().forEach { reader.rows(it.name, 500, 0) }

        Files.readAllBytes(db) shouldBe before
        Files.getLastModifiedTime(db) shouldBe modified
    }

    @Test
    fun `接続は読み取り専用で書き込めない`() {
        val method = SqliteReader::class.java.getDeclaredMethod("connect").apply { isAccessible = true }
        (method.invoke(SqliteReader(db)) as java.sql.Connection).use { c ->
            shouldThrow<java.sql.SQLException> { c.createStatement().use { it.executeUpdate("DELETE FROM member") } }
        }
        SqliteReader(db).rows("member", 1, 0).total shouldBe 10
    }

    @Test
    fun `ファイルが無いときと SQLite でないときのエラー`() {
        val none = dir.resolve("none.db")
        shouldThrow<ApiException> { SqliteReader(none, "admin.db").tables() }.let {
            it.code shouldBe "DB_FILE_NOT_FOUND"
            it.message.contains(none.toString()) shouldBe true
        }
        Files.exists(none) shouldBe false

        val text = Files.writeString(dir.resolve("text.db"), "これは SQLite のファイルではありません。".repeat(50))
        shouldThrow<ApiException> { SqliteReader(text).tables() }.code shouldBe "DB_OPEN_FAILED"
    }

    @Test
    fun `WAL で別の接続が書き込み中でも読め、更新時刻は -wal の新しいほう`() {
        val wal = dir.resolve("mypage.db")
        DriverManager.getConnection("jdbc:sqlite:$wal").use { writer ->
            writer.createStatement().use {
                it.executeQuery("PRAGMA journal_mode=WAL").close()
                it.executeUpdate("CREATE TABLE session (token_hash TEXT PRIMARY KEY, member_id INTEGER)")
            }
            writer.autoCommit = false
            writer.createStatement().use { it.executeUpdate("INSERT INTO session VALUES ('h1', 1)") }
            writer.commit()
            writer.createStatement().use { it.executeUpdate("INSERT INTO session VALUES ('h2', 2)") }

            SqliteReader(wal).rows("session", 10, 0).let { rows ->
                rows.total shouldBe 1
                rows.columns.first().masked shouldBe true
                rows.rows.single() shouldContainExactly listOf(null, "1")
            }
            writer.commit()

            val walFile = dir.resolve("mypage.db-wal")
            Files.exists(walFile) shouldBe true
            Files.setLastModifiedTime(wal, FileTime.from(Instant.parse("2026-11-01T00:00:00Z")))
            Files.setLastModifiedTime(walFile, FileTime.from(Instant.parse("2026-11-22T01:02:03Z")))
            DbFiles.modifiedAt(wal) shouldBe Instant.parse("2026-11-22T01:02:03Z")
        }
        Files.setLastModifiedTime(db, FileTime.from(Instant.parse("2026-11-20T00:00:00Z")))
        DbFiles.modifiedAt(db) shouldBe Instant.parse("2026-11-20T00:00:00Z")
    }
}
