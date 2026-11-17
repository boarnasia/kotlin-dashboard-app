package io.github.boarnasia.dashboard.db

import io.github.boarnasia.dashboard.web.ApiException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager

class CoreDbReaderTest {
    @TempDir
    lateinit var dir: Path
    private lateinit var db: Path

    @BeforeEach
    fun setUp() {
        db = dir.resolve("core.db")
        DriverManager.getConnection("jdbc:sqlite:$db").use { c ->
            c.createStatement().use { st ->
                st.executeUpdate("CREATE TABLE staff (id INTEGER PRIMARY KEY, email TEXT NOT NULL, password_hash TEXT NOT NULL, avatar BLOB, score REAL)")
                st.executeUpdate("CREATE TABLE member (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT)")
                st.executeUpdate("INSERT INTO staff VALUES (115575700000000123, 'admin@example.com', '\$argon2id\$v=19\$xxx', x'00010203', 1.5)")
                st.executeUpdate("INSERT INTO staff VALUES (2, 'b@example.com', 'h', NULL, NULL)")
                for (i in 1..10) st.executeUpdate("INSERT INTO member (email) VALUES ('member$i@example.com')")
            }
        }
    }

    @Test
    fun `表の一覧は内部の表を除き、行数と列を返す`() {
        val tables = CoreDbReader(db).tables()

        tables.map { it.name } shouldContainExactly listOf("member", "staff")
        tables.first { it.name == "member" }.rowCount shouldBe 10
        tables.first { it.name == "staff" }.columns.map { it.name to it.masked } shouldContainExactly listOf(
            "id" to false, "email" to false, "password_hash" to true, "avatar" to false, "score" to false,
        )
    }

    @Test
    fun `行は rowid の順に上限つきで返す`() {
        val rows = CoreDbReader(db).rows("member", 3, 3)

        rows.total shouldBe 10
        rows.rows.map { it[1] } shouldContainExactly listOf("member4@example.com", "member5@example.com", "member6@example.com")
    }

    @Test
    fun `ハッシュの列は隠し、整数は文字列、BLOB はバイト数にする`() {
        val rows = CoreDbReader(db).rows("staff", 100, 0)

        // id が rowid なので、id の小さい行が先に来る
        rows.rows[0] shouldContainExactly listOf("2", "b@example.com", null, null, null)
        rows.rows[1] shouldContainExactly listOf("115575700000000123", "admin@example.com", null, "<BLOB 4 バイト>", 1.5)
    }

    @Test
    fun `知らない表の名前と範囲の外は断る`() {
        val reader = CoreDbReader(db)
        shouldThrow<ApiException> { reader.rows("member;DROP TABLE member", 10, 0) }.code shouldBe "TABLE_NOT_FOUND"
        shouldThrow<ApiException> { reader.rows("sqlite_sequence", 10, 0) }.code shouldBe "TABLE_NOT_FOUND"
        shouldThrow<ApiException> { reader.rows("member", 501, 0) }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("member", 0, 0) }.code shouldBe "BAD_PARAMS"
        shouldThrow<ApiException> { reader.rows("member", 10, -1) }.code shouldBe "BAD_PARAMS"
        reader.rows("member", 1, 0).total shouldBe 10
    }

    @Test
    fun `読んでも core db は変わらない`() {
        val before = Files.readAllBytes(db)
        val modified = Files.getLastModifiedTime(db)
        val reader = CoreDbReader(db)

        reader.tables().forEach { reader.rows(it.name, 500, 0) }

        Files.readAllBytes(db) shouldBe before
        Files.getLastModifiedTime(db) shouldBe modified
    }

    @Test
    fun `接続は読み取り専用で書き込めない`() {
        val method = CoreDbReader::class.java.getDeclaredMethod("connect").apply { isAccessible = true }
        (method.invoke(CoreDbReader(db)) as java.sql.Connection).use { c ->
            shouldThrow<java.sql.SQLException> { c.createStatement().use { it.executeUpdate("DELETE FROM member") } }
        }
        CoreDbReader(db).rows("member", 1, 0).total shouldBe 10
    }
}
