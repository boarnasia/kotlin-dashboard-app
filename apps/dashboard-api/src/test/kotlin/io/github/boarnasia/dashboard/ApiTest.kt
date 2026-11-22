package io.github.boarnasia.dashboard

import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager
import io.github.boarnasia.dashboard.slots.GitRepos

@SpringBootTest
@AutoConfigureMockMvc
class ApiTest {
    @Autowired
    lateinit var mvc: MockMvc

    @Autowired
    lateinit var json: JsonMapper

    companion object {
        val root: Path = Files.createTempDirectory("dashboard-api-test")
        val cliDir: Path = Files.createDirectories(root.resolve("cli"))
        val dataDir: Path = Files.createDirectories(root.resolve("data"))
        val seedDir: Path = Files.createDirectories(root.resolve("seed"))
        val repos: Path = Files.createDirectories(root.resolve("repos")).toRealPath()
        val selfRepo: Path = GitRepos.init(repos.resolve("kotlin-dashboard-app"), "LOCAL_SLOT=1\n")
        val mypageRepo: Path = GitRepos.init(repos.resolve("kotlin-mypage-app"), "LOCAL_SLOT=1\n")
        val adminRepo: Path = GitRepos.init(repos.resolve("kotlin-admin-app"), "LOCAL_SLOT=2\nADMIN_DB_PATH=./data/admin.db\n")

        @JvmStatic
        @DynamicPropertySource
        fun props(registry: DynamicPropertyRegistry) {
            registry.add("CORE_CLI_PATH") { cliDir.resolve("core-cli").toString() }
            registry.add("CORE_DB_PATH") { dataDir.resolve("core.db").toString() }
            registry.add("CORE_SEED_DIR") { seedDir.toString() }
            registry.add("dashboard.self-dir") { selfRepo.toString() }
        }
    }

    @BeforeEach
    fun clean() {
        Files.deleteIfExists(cliDir.resolve("args.txt"))
        Files.deleteIfExists(dataDir.resolve("core.db"))
        FakeCli.write(cliDir, FakeCli.ok("db status", """{"path":"x","currentVersion":"7","pendingCount":0,"migrations":[]}"""))
    }

    private fun MockHttpServletRequestBuilder.local() = header("Host", "127.0.0.1:5301")

    private fun call(builder: MockHttpServletRequestBuilder): Pair<MockHttpServletResponse, JsonNode> {
        val response = mvc.perform(builder).andReturn().response
        response.characterEncoding = "UTF-8"
        return response to json.readTree(response.contentAsString.ifEmpty { "{}" })
    }

    private fun run(id: String, body: String = "{}") =
        call(post("/api/cli/commands/$id/runs").local().contentType(MediaType.APPLICATION_JSON).content(body))

    @Test
    fun `Host が違う要求は 403 で断り、CLI を実行しない`() {
        listOf(
            "evil.example:8301", "127.0.0.1:9999", "192.168.0.2:8301",
            "local2.kotlin-dashboard.yamashita109.com", "local1.kotlin-admin.yamashita109.com", "local1.kotlin-mypage.yamashita109.com",
            "local1.kotlin-dashboard.yamashita109.com:443", "127.0.0.1:8090", "127.0.0.1:5190", "localhost:8090", "localhost:5190",
        ).forEach { host ->
            val (res, body) = call(post("/api/cli/commands/db-reset/runs").header("Host", host).contentType(MediaType.APPLICATION_JSON).content("""{"confirm":true}"""))
            res.status shouldBe 403
            body["error"]["code"].asString() shouldBe "FORBIDDEN_HOST"
            body["error"]["message"].asString() shouldContain "local1.kotlin-dashboard.yamashita109.com"
        }
        call(get("/api/settings")).first.status shouldBe 403
        call(get("/api/slots").header("Host", "evil.example:8301")).first.status shouldBe 403
        listOf("local1.kotlin-dashboard.yamashita109.com", "LOCAL1.kotlin-dashboard.yamashita109.com", "127.0.0.1:8301", "localhost:8301", "127.0.0.1:5301", "localhost:5301").forEach {
            call(get("/api/settings").header("Host", it)).first.status shouldBe 200
        }
        FakeCli.ran(cliDir) shouldBe false
    }

    @Test
    fun `POST は JSON でなければ 415 で、CORS のヘッダーを返さない`() {
        val (res, body) = call(post("/api/cli/commands/db-reset/runs").local().contentType(MediaType.APPLICATION_FORM_URLENCODED).content("confirm=true"))
        res.status shouldBe 415
        body["error"]["code"].asString() shouldBe "UNSUPPORTED_MEDIA_TYPE"
        FakeCli.ran(cliDir) shouldBe false

        val preflight = mvc.perform(
            options("/api/cli/commands/db-status/runs").local()
                .header("Origin", "http://evil.example")
                .header("Access-Control-Request-Method", "POST"),
        ).andReturn().response
        preflight.getHeader("Access-Control-Allow-Origin") shouldBe null
        run("db-status").first.getHeader("Access-Control-Allow-Origin") shouldBe null
    }

    @Test
    fun `settings は設定の状態を返し core db を作らない`() {
        val (res, body) = call(get("/api/settings").local())

        res.status shouldBe 200
        body["items"].values().map { it["name"].asString() to it["status"].asString() } shouldContainExactly listOf(
            "CORE_CLI_PATH" to "ok", "CORE_DB_PATH" to "not_found", "CORE_SEED_DIR" to "ok",
        )
        body["cliTimeoutSeconds"].asInt() shouldBe 60
        Files.exists(dataDir.resolve("core.db")) shouldBe false
    }

    @Test
    fun `コマンドの一覧`() {
        val (_, body) = call(get("/api/cli/commands").local())
        val items = body["items"].values()
        items.map { it["id"].asString() } shouldContainExactly listOf(
            "db-reset-seed", "db-migrate", "db-status", "db-reset", "seed-all", "user-list", "item-list", "order-list", "notice-list", "notice-visible", "stock-history",
        )
        items.first { it["id"].asString() == "stock-history" }["params"].values().map { it["name"].asString() } shouldContainExactly listOf("item", "limit", "offset")
    }

    @Test
    fun `実行の結果は CLI の json を包んで返す`() {
        val (res, body) = run("user-list", """{"params":{"limit":10,"offset":10}}""")

        res.status shouldBe 200
        body["commandId"].asString() shouldBe "user-list"
        body["args"].values().map { it.asString() } shouldContainExactly listOf("user", "list", "--actor", "S-000006", "--limit", "10", "--offset", "10", "--json")
        FakeCli.args(cliDir) shouldContainExactly body["args"].values().map { it.asString() }
        body["exitCode"].asInt() shouldBe 0
        body["output"]["data"]["currentVersion"].asString() shouldBe "7"
        body.has("durationMs") shouldBe true
    }

    @Test
    fun `CLI が失敗しても 200 で終了コードを返す`() {
        FakeCli.write(cliDir, FakeCli.fail("user list", "FORBIDDEN"), exitCode = 7)

        val (res, body) = run("user-list")

        res.status shouldBe 200
        body["exitCode"].asInt() shouldBe 7
        body["output"]["ok"].asBoolean() shouldBe false
        body["output"]["error"]["code"].asString() shouldBe "FORBIDDEN"
    }

    @Test
    fun `dashboard の失敗は error の形で返す`() {
        run("staff-list").let { (res, body) -> res.status shouldBe 404; body["error"]["code"].asString() shouldBe "UNKNOWN_COMMAND" }
        run("user-list", """{"params":{"limit":501}}""").let { (res, body) -> res.status shouldBe 400; body["error"]["code"].asString() shouldBe "BAD_PARAMS" }
        run("user-list", """{"params":"x"}""").let { (res, body) -> res.status shouldBe 400; body["error"]["code"].asString() shouldBe "BAD_PARAMS" }
        FakeCli.ran(cliDir) shouldBe false

        FakeCli.write(cliDir, "not json", exitCode = 1)
        run("db-status").let { (res, body) ->
            res.status shouldBe 502
            body["error"]["code"].asString() shouldBe "CLI_BAD_OUTPUT"
            body["error"]["stdout"].asString() shouldBe "not json"
        }

        Files.delete(cliDir.resolve("core-cli"))
        run("db-status").let { (res, body) ->
            res.status shouldBe 503
            body["error"]["code"].asString() shouldBe "CLI_NOT_FOUND"
            body["error"]["message"].asString() shouldContain "CORE_CLI_PATH"
        }
    }

    @Test
    fun `db reset は confirm が無ければ CLI を実行しない`() {
        run("db-reset").let { (res, body) -> res.status shouldBe 400; body["error"]["code"].asString() shouldBe "CONFIRM_REQUIRED" }
        run("db-reset", """{"confirm":false}""").first.status shouldBe 400
        call(post("/api/cli/commands/db-reset/runs").local().contentType(MediaType.APPLICATION_JSON)).first.status shouldBe 400
        FakeCli.ran(cliDir) shouldBe false

        run("db-reset", """{"confirm":true}""").first.status shouldBe 200
        FakeCli.args(cliDir) shouldContainExactly listOf("db", "reset", "--yes", "--json")
    }

    private fun dbId(app: String, kind: String): String =
        call(get("/api/slots").local()).second["worktrees"].values().first { it["app"].asString() == app }["databases"].values()
            .first { it["kind"].asString() == kind }["id"].asString()

    private fun sqlite(path: Path, vararg sql: String) {
        Files.createDirectories(path.parent)
        DriverManager.getConnection("jdbc:sqlite:$path").use { c -> c.createStatement().use { st -> sql.forEach { st.executeUpdate(it) } } }
    }

    @Test
    fun `DB の ID で表と行を読む`() {
        val core = dbId("dashboard", "core")
        call(get("/api/db/sources/$core/tables").local()).let { (res, body) -> res.status shouldBe 404; body["error"]["code"].asString() shouldBe "DB_FILE_NOT_FOUND" }
        Files.exists(dataDir.resolve("core.db")) shouldBe false

        sqlite(
            dataDir.resolve("core.db"),
            "CREATE TABLE staff (id INTEGER PRIMARY KEY, email TEXT, password_hash TEXT)",
            "INSERT INTO staff VALUES (115575700000000123, 'admin@example.com', 'secret-hash')",
            "CREATE TABLE member (id INTEGER PRIMARY KEY, email TEXT)",
            *(1..10).map { "INSERT INTO member (email) VALUES ('member$it@example.com')" }.toTypedArray(),
        )
        call(get("/api/db/sources/$core/tables").local()).let { (res, body) ->
            res.status shouldBe 200
            body["id"].asString() shouldBe core
            body["app"].asString() shouldBe "dashboard"
            body["path"].asString() shouldBe dataDir.resolve("core.db").toString()
            body["file"]["sizeBytes"].asLong() shouldBe Files.size(dataDir.resolve("core.db"))
            body["file"].has("modifiedAt") shouldBe true
            body["items"].values().map { it["name"].asString() } shouldContainExactly listOf("member", "staff")
        }
        call(get("/api/db/sources/$core/tables/staff/rows").local()).let { (res, body) ->
            res.status shouldBe 200
            body["limit"].asInt() shouldBe 100
            body["rows"][0].values().map { if (it.isNull) null else it.asString() } shouldContainExactly listOf("115575700000000123", "admin@example.com", null)
            body["columns"][2]["masked"].asBoolean() shouldBe true
            res.contentAsString.contains("secret-hash") shouldBe false
        }
        call(get("/api/db/sources/$core/tables/member/rows?limit=3&offset=3").local()).second.let { body ->
            body["rows"].values().map { it[1].asString() } shouldContainExactly listOf("member4@example.com", "member5@example.com", "member6@example.com")
            body["total"].asInt() shouldBe 10
        }
        call(get("/api/db/sources/$core/tables/member/rows?sort=email&order=desc&limit=1").local()).second.let { body ->
            body["rows"][0][1].asString() shouldBe "member9@example.com"
            body["sort"]["column"].asString() shouldBe "email"
            body["sort"]["order"].asString() shouldBe "desc"
        }
        call(get("/api/db/sources/$core/tables/staff/rows?sort=password_hash").local()).first.status shouldBe 400
        call(get("/api/db/sources/$core/tables/nothing/rows").local()).let { (res, body) -> res.status shouldBe 404; body["error"]["code"].asString() shouldBe "TABLE_NOT_FOUND" }
        call(get("/api/db/sources/$core/tables/member%3BDROP%20TABLE%20member/rows").local()).first.status shouldBe 404
        call(get("/api/db/sources/$core/tables/staff/rows?limit=501").local()).first.status shouldBe 400
        call(get("/api/db/sources/$core/tables/staff/rows?limit=abc").local()).first.status shouldBe 400
        call(get("/api/db/sources/$core/tables/member/rows").local()).second["total"].asInt() shouldBe 10
    }

    @Test
    fun `知らない ID とパスを混ぜた ID は UNKNOWN_DB`() {
        listOf("no-such-db", "..%2F..%2Fetc%2Fpasswd", "dashboard-0000000000-core").forEach { id ->
            call(get("/api/db/sources/$id/tables").local()).let { (res, body) -> res.status shouldBe 404; body["error"]["code"].asString() shouldBe "UNKNOWN_DB" }
        }
        call(get("/api/db/tables").local()).first.status shouldBe 404
    }

    @Test
    fun `mypage と admin の session の token_hash は隠す`() {
        sqlite(
            mypageRepo.resolve("var/mypage.db"),
            "CREATE TABLE session (token_hash TEXT NOT NULL PRIMARY KEY, member_id INTEGER NOT NULL, created_at TEXT NOT NULL)",
            "INSERT INTO session VALUES ('mypage-secret', 1, '2026-11-22T00:00:00Z')",
        )
        sqlite(
            adminRepo.resolve("data/admin.db"),
            "CREATE TABLE session (token_hash TEXT NOT NULL PRIMARY KEY, staff_id INTEGER NOT NULL)",
            "CREATE TABLE audit_log (id INTEGER PRIMARY KEY, action TEXT)",
            "INSERT INTO session VALUES ('admin-secret', 6)",
        )
        listOf(dbId("mypage", "mypage") to "mypage-secret", dbId("admin", "admin") to "admin-secret").forEach { (id, secret) ->
            val (res, body) = call(get("/api/db/sources/$id/tables/session/rows").local())
            res.status shouldBe 200
            body["columns"][0]["name"].asString() shouldBe "token_hash"
            body["columns"][0]["masked"].asBoolean() shouldBe true
            body["rows"][0][0].isNull shouldBe true
            res.contentAsString.contains(secret) shouldBe false
        }
        call(get("/api/db/sources/${dbId("admin", "admin")}/tables").local()).second["items"].values().map { it["name"].asString() } shouldContainExactly listOf("audit_log", "session")
    }

    @Test
    fun `seed のアカウント`() {
        call(get("/api/seed-accounts").local()).let { (res, body) -> res.status shouldBe 503; body["error"]["code"].asString() shouldBe "SEED_NOT_FOUND" }
        Files.writeString(seedDir.resolve("staff.json"), """{"bootstrap":{"email":"a@example.com","name":"A","password":"demo-pass-001"},"staff":[]}""")
        Files.writeString(seedDir.resolve("user.json"), """{"users":[]}""")

        val (res, body) = call(get("/api/seed-accounts").local())

        res.status shouldBe 200
        body["staff"][0]["displayNumber"].asString() shouldBe "S-000001"
        body["notes"].size() shouldBe 2
        Files.delete(seedDir.resolve("staff.json"))
    }

    @Test
    fun `slots は worktree と DB と Caddy を返す`() {
        val (res, body) = call(get("/api/slots").local())

        res.status shouldBe 200
        body["self"]["slot"].asInt() shouldBe 1
        body["caddy"]["port"].asInt() shouldBe 443
        body["worktrees"].values().map { it["app"].asString() to it["slot"].asInt() } shouldContainExactly listOf("mypage" to 1, "admin" to 2, "dashboard" to 1)
        body["worktrees"][1]["databases"][1]["source"].asString() shouldBe "env"
        val dash = body["worktrees"][2]
        dash["app"].asString() shouldBe "dashboard"
        dash["self"].asBoolean() shouldBe true
        dash["databases"][0]["path"].asString() shouldBe dataDir.resolve("core.db").toString()
        dash["databases"][0]["exists"].asBoolean() shouldBe false
        body["warnings"].size() shouldBe 0
        Files.exists(dataDir.resolve("core.db")) shouldBe false
    }

    @Test
    fun `target を省くと設定の core db、入れるとその worktree の core db を CLI に渡す`() {
        Files.deleteIfExists(cliDir.resolve("calls.txt"))
        run("db-status").second.let { body ->
            FakeCli.env(cliDir) shouldContainExactly listOf(dataDir.resolve("core.db").toString(), "3", dataDir.toRealPath().toString())
            body["target"]["app"].asString() shouldBe "dashboard"
            body["target"]["slot"].asInt() shouldBe 1
            body["target"]["id"].asString() shouldBe dbId("dashboard", "core")
            body["steps"].size() shouldBe 1
        }

        val adminCore = dbId("admin", "core")
        run("db-status", """{"target":"$adminCore"}""").let { (res, _) -> res.status shouldBe 409 }
        FakeCli.calls(cliDir).size shouldBe 1
        Files.exists(adminRepo.resolve("var")) shouldBe false

        Files.createDirectories(adminRepo.resolve("var"))
        run("seed-all", """{"target":"$adminCore"}""").let { (res, body) ->
            res.status shouldBe 200
            FakeCli.env(cliDir) shouldContainExactly listOf(adminRepo.resolve("var/core.db").toString(), "3", adminRepo.resolve("var").toString())
            body["target"]["app"].asString() shouldBe "admin"
            body["target"]["slot"].asInt() shouldBe 2
            body["target"]["branch"].asString() shouldBe "main"
            body["target"]["path"].asString() shouldBe adminRepo.resolve("var/core.db").toString()
        }
    }

    @Test
    fun `target は core の DB の ID だけ`() {
        Files.deleteIfExists(cliDir.resolve("calls.txt"))
        run("db-status", """{"target":"${dbId("mypage", "mypage")}"}""").let { (res, body) -> res.status shouldBe 400; body["error"]["code"].asString() shouldBe "BAD_TARGET" }
        run("db-status", """{"target":"/tmp/other.db"}""").let { (res, body) -> res.status shouldBe 400; body["error"]["code"].asString() shouldBe "UNKNOWN_TARGET" }
        FakeCli.calls(cliDir) shouldBe emptyList()
    }

    @Test
    fun `作り直して seed を入れるは確認があれば続けて実行する`() {
        Files.deleteIfExists(cliDir.resolve("calls.txt"))
        run("db-reset-seed").let { (res, body) -> res.status shouldBe 400; body["error"]["code"].asString() shouldBe "CONFIRM_REQUIRED" }
        FakeCli.calls(cliDir) shouldBe emptyList()

        val (res, body) = run("db-reset-seed", """{"confirm":true}""")

        res.status shouldBe 200
        FakeCli.calls(cliDir) shouldContainExactly listOf("db reset --yes --json", "seed all --json")
        body["steps"].values().map { s -> s["args"].values().joinToString(" ") { it.asString() } } shouldContainExactly listOf("db reset --yes --json", "seed all --json")
        body["args"].values().map { it.asString() } shouldContainExactly listOf("seed", "all", "--json")
    }
}
