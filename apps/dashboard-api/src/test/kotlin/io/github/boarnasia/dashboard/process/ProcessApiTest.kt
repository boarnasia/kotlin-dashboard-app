package io.github.boarnasia.dashboard.process

import io.github.boarnasia.dashboard.slots.GitRepos
import io.github.boarnasia.dashboard.slots.PortProbe
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.kotest.matchers.string.shouldNotContain
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermissions
import java.util.concurrent.TimeUnit

/**
 * 本物のプロセスで、起動・停止・失敗・時間切れ・外で起動したものを確かめる。gradlew と npm は、
 * 子のプロセス（python3 の http.server）でポートを待ち受けるシェルスクリプトに置き換える。
 * ポートは手元の slot 1〜4 とぶつからないよう slot 5 を使い、使われていれば飛ばす。
 */
@SpringBootTest
@AutoConfigureMockMvc
class ProcessApiTest {
    @Autowired
    lateinit var mvc: MockMvc

    @Autowired
    lateinit var json: JsonMapper

    @Autowired
    lateinit var supervisor: ProcessSupervisor

    companion object {
        const val SLOT = 5
        val PORTS = listOf(8105, 5105, 8205, 5205)
        val python: String = listOf("/opt/homebrew/bin/python3", "/usr/local/bin/python3", "/usr/bin/python3").first { Files.isExecutable(Path.of(it)) }
        val root: Path = Files.createTempDirectory("dashboard-process-test").toRealPath()
        val repos: Path = Files.createDirectories(root.resolve("repos with space"))
        val selfRepo: Path = GitRepos.init(repos.resolve("kotlin-dashboard-app"), "LOCAL_SLOT=1\n")
        val mypage: Path = GitRepos.init(repos.resolve("kotlin-mypage-app"), "LOCAL_SLOT=$SLOT\n")
        val admin: Path = GitRepos.init(repos.resolve("kotlin-admin-app"), "LOCAL_SLOT=$SLOT\n")
        val npm: Path = root.resolve("fake-npm")
        val external = mutableListOf<Process>()

        // fake-mode の 1 語目で振る舞いを決める。listen は子で待ち受け、slow は少し待ってから、fail はすぐ失敗、hang は待ち受けない
        private fun script(port: Int) = """
            |#!/bin/sh
            |set -- ${'$'}(cat "${'$'}PWD/fake-mode" 2>/dev/null || echo listen)
            |echo "starting with password=hunter2 for member01@example.com"
            |case "${'$'}1" in
            |  fail) echo "ERROR Address already in use: $port"; exit 3 ;;
            |  hang) sleep 300 & echo ${'$'}! > "${'$'}PWD/child.pid"; wait ;;
            |  slow) sleep 1.5; $python -I -m http.server $port --bind 127.0.0.1 & echo ${'$'}! > "${'$'}PWD/child.pid"; wait ;;
            |  *) $python -I -m http.server $port --bind 127.0.0.1 & echo ${'$'}! > "${'$'}PWD/child.pid"; wait ;;
            |esac
            |""".trimMargin()

        private fun executable(path: Path, text: String) {
            Files.createDirectories(path.parent)
            Files.writeString(path, text)
            Files.setPosixFilePermissions(path, PosixFilePermissions.fromString("rwxr-xr-x"))
        }

        @JvmStatic
        @BeforeAll
        fun setUp() {
            executable(mypage.resolve("gradlew"), script(8105))
            executable(admin.resolve("gradlew"), script(8205))
            listOf(mypage to 5105, admin to 5205).forEach { (repo, port) ->
                val web = Files.createDirectories(repo.resolve("apps/${repo.fileName.toString().removePrefix("kotlin-").removeSuffix("-app")}-web"))
                Files.writeString(web.resolve("package.json"), "{}")
                executable(web.resolve("run-dev"), script(port))
            }
            // npm run dev の代わりに、そのディレクトリの run-dev を動かす
            executable(npm, "#!/bin/sh\nexec \"${'$'}PWD/run-dev\"\n")
        }

        @JvmStatic
        @AfterAll
        fun tearDown() {
            external.forEach { it.destroyForcibly() }
        }

        @JvmStatic
        @DynamicPropertySource
        fun props(registry: DynamicPropertyRegistry) {
            registry.add("dashboard.self-dir") { selfRepo.toString() }
            registry.add("dashboard.process.npm-command") { npm.toString() }
            registry.add("dashboard.process.api-start-timeout") { "3s" }
            registry.add("dashboard.process.web-start-timeout") { "3s" }
            registry.add("dashboard.process.stop-timeout") { "3s" }
            registry.add("dashboard.process.poll-interval") { "100ms" }
        }
    }

    private val probe = PortProbe()

    @AfterEach
    fun cleanUp() {
        supervisor.shutdown()
        external.forEach { it.destroyForcibly().waitFor(5, TimeUnit.SECONDS) }
        external.clear()
        listOf(mypage, admin).forEach { repo ->
            Files.walk(repo).use { s -> s.filter { it.fileName.toString() == "fake-mode" }.toList() }.forEach(Files::delete)
        }
        waitUntil { PORTS.none { probe.listening(it) } }
    }

    private fun assumePortsFree() = assumeTrue(PORTS.none { probe.listening(it) }, "slot 5 のポートが使われているので飛ばします")

    private fun MockHttpServletRequestBuilder.local() = header("Host", "127.0.0.1:5301")

    private fun call(builder: MockHttpServletRequestBuilder): Pair<Int, JsonNode> {
        val response = mvc.perform(builder).andReturn().response
        response.characterEncoding = "UTF-8"
        return response.status to json.readTree(response.contentAsString.ifEmpty { "{}" })
    }

    private fun operate(action: String, vararg targets: String, worktrees: Map<String, String>? = null, origin: String? = null): Pair<Int, JsonNode> {
        val wts = worktrees ?: mapOf("mypage" to mypage.toString(), "admin" to admin.toString())
        val body = json.writeValueAsString(mapOf("action" to action, "targets" to targets.toList(), "worktrees" to wts))
        var b = post("/api/slots/$SLOT/operations").local().contentType(MediaType.APPLICATION_JSON).content(body)
        if (origin != null) b = b.header("Origin", origin)
        return call(b)
    }

    private fun await(op: JsonNode): JsonNode {
        var current = op
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
        while (!current["done"].asBoolean()) {
            check(System.nanoTime() < deadline) { "操作が終わりません: $current" }
            Thread.sleep(100)
            current = call(get("/api/operations/${op["id"].asString()}").local()).second
        }
        return current
    }

    private fun waitUntil(condition: () -> Boolean) {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        while (!condition()) {
            check(System.nanoTime() < deadline) { "待ちきれませんでした" }
            Thread.sleep(100)
        }
    }

    private fun items(op: JsonNode) = op["items"].values().associate { it["id"].asString() to it }

    private fun services(): Map<String, JsonNode> =
        call(get("/api/slots").local()).second["worktrees"].values()
            .filter { it["slot"].asInt() == SLOT }
            .flatMap { it["services"].values() }
            .associateBy { it["id"].asString() }

    private fun mode(dir: Path, value: String) = Files.writeString(dir.resolve("fake-mode"), value)

    private fun pid(dir: Path) = Files.readString(dir.resolve("child.pid")).trim().toLong()

    @Test
    fun `起動して待ち受けを確かめ、停止すると子のプロセスまで止まる`() {
        assumePortsFree()
        val (status, accepted) = operate("start", "mypage.api", "mypage.web")
        status shouldBe 202
        items(accepted).values.map { it["service"]["state"].asString() } shouldContainExactly listOf("starting", "starting")

        val done = await(accepted)
        items(done).values.map { it["result"].asString() } shouldContainExactly listOf("succeeded", "succeeded")
        probe.listening(8105) shouldBe true
        services()["mypage.api"]!!.let {
            it["state"].asString() shouldBe "on"
            it["managed"].asBoolean() shouldBe true
            it["external"].asBoolean() shouldBe false
        }

        val child = pid(mypage)
        val log = call(get("/api/slots/$SLOT/services/mypage.api/log").local()).second
        log["command"].asString() shouldBe "./gradlew --no-daemon --console=plain :apps:mypage-api:bootRun"
        val text = log["lines"].values().joinToString("\n") { it.asString() }
        text shouldContain "ポート 8105 の待ち受けを確かめました"
        text shouldContain "password=***"
        text shouldNotContain "hunter2"
        text shouldNotContain "member01@example.com"

        val stopped = await(operate("stop", "mypage.api").second)
        items(stopped)["mypage.api"]!!["result"].asString() shouldBe "succeeded"
        items(stopped)["mypage.api"]!!["service"]["state"].asString() shouldBe "off"
        probe.listening(8105) shouldBe false
        ProcessHandle.of(child).map { it.isAlive }.orElse(false) shouldBe false
        services()["mypage.web"]!!["state"].asString() shouldBe "on"
    }

    @Test
    fun `処理中の対象を含む操作は断り、起動済みは飛ばし、状態の version は増える`() {
        assumePortsFree()
        mode(admin, "slow")
        val first = operate("start", "admin.api").second
        val before = items(first)["admin.api"]!!["service"]["version"].asLong()
        val (status, busy) = operate("start", "admin.api", "admin.web")
        status shouldBe 409
        busy["error"]["code"].asString() shouldBe "SERVICE_BUSY"
        await(first)
        probe.listening(5205) shouldBe false

        val again = await(operate("start", "admin.api", "admin.web").second)
        items(again)["admin.api"]!!["result"].asString() shouldBe "skipped"
        items(again)["admin.api"]!!["code"].asString() shouldBe "ALREADY_RUNNING"
        items(again)["admin.web"]!!["result"].asString() shouldBe "succeeded"
        (items(again)["admin.api"]!!["service"]["version"].asLong() > before) shouldBe true

        val restarted = await(operate("restart", "admin.api").second)
        items(restarted)["admin.api"]!!["result"].asString() shouldBe "succeeded"
        items(restarted)["admin.api"]!!["service"]["state"].asString() shouldBe "on"
        call(get("/api/slots/$SLOT/services/admin.api/log").local()).second["lines"].values().any { "待ち受けを確かめました" in it.asString() } shouldBe true
    }

    @Test
    fun `すぐ終わるものは起動失敗にしてログを残し、待ち受けないものは時間切れで子まで止める`() {
        assumePortsFree()
        mode(mypage, "fail")
        mode(admin, "hang")
        val done = await(operate("start", "mypage.api", "admin.api").second)
        items(done)["mypage.api"]!!.let {
            it["result"].asString() shouldBe "failed"
            it["code"].asString() shouldBe "START_FAILED"
            it["service"]["state"].asString() shouldBe "failed"
            it["message"].asString() shouldContain "終了コード 3"
        }
        items(done)["admin.api"]!!["message"].asString() shouldContain "3 秒で待ち受けが始まらなかった"
        val hung = pid(admin)
        waitUntil { !ProcessHandle.of(hung).map { it.isAlive }.orElse(false) }
        call(get("/api/slots/$SLOT/services/mypage.api/log").local()).second["lines"].values().map { it.asString() }.let { lines ->
            lines.any { "Address already in use: 8105" in it } shouldBe true
        }
        services()["mypage.api"]!!["state"].asString() shouldBe "failed"

        // 再試行は起動と同じ
        Files.delete(mypage.resolve("fake-mode"))
        items(await(operate("start", "mypage.api").second))["mypage.api"]!!["service"]["state"].asString() shouldBe "on"
    }

    @Test
    fun `dashboard の外で起動したプロセスは止めず、起動もしない`() {
        assumePortsFree()
        external += ProcessBuilder(python, "-I", "-m", "http.server", "8205", "--bind", "127.0.0.1").redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD).start()
        waitUntil { probe.listening(8205) }
        services()["admin.api"]!!.let {
            it["state"].asString() shouldBe "on"
            it["external"].asBoolean() shouldBe true
        }
        listOf("stop", "restart").forEach { action ->
            val done = await(operate(action, "admin.api").second)
            items(done)["admin.api"]!!["result"].asString() shouldBe "rejected"
            items(done)["admin.api"]!!["code"].asString() shouldBe "EXTERNAL_PROCESS"
        }
        items(await(operate("start", "admin.api").second))["admin.api"]!!["code"].asString() shouldBe "ALREADY_RUNNING"
        external.single().isAlive shouldBe true
        call(get("/api/slots/$SLOT/services/admin.api/log").local()).first shouldBe 404
    }

    @Test
    fun `dashboard を止めると、起動したプロセスを子まで止める`() {
        assumePortsFree()
        await(operate("start", "mypage.web").second)
        val child = pid(mypage.resolve("apps/mypage-web"))
        supervisor.shutdown()
        ProcessHandle.of(child).map { it.isAlive }.orElse(false) shouldBe false
        probe.listening(5105) shouldBe false
    }

    @Test
    fun `対象・slot・worktree・Origin を確かめ、プロセスを動かさない`() {
        fun code(r: Pair<Int, JsonNode>) = r.first to r.second["error"]["code"].asString()
        code(operate("stop", "dashboard.api")) shouldBe (400 to "BAD_TARGET")
        code(operate("start", "mypage.db")) shouldBe (400 to "BAD_TARGET")
        code(operate("start")) shouldBe (400 to "BAD_TARGET")
        code(operate("launch", "mypage.api")) shouldBe (400 to "BAD_ACTION")
        code(operate("start", "mypage.api", worktrees = mapOf("mypage" to "/elsewhere"))) shouldBe (409 to "WORKTREE_CHANGED")
        code(operate("start", "mypage.api", worktrees = emptyMap())) shouldBe (400 to "BAD_PARAMS")
        code(operate("start", "mypage.api", origin = "https://evil.example")) shouldBe (403 to "FORBIDDEN_ORIGIN")
        code(call(post("/api/slots/6/operations").local().contentType(MediaType.APPLICATION_JSON).content("""{"action":"start","targets":["mypage.api"]}"""))) shouldBe (400 to "BAD_SLOT")
        code(call(post("/api/slots/4/operations").local().contentType(MediaType.APPLICATION_JSON).content("""{"action":"start","targets":["mypage.api"],"worktrees":{}}"""))) shouldBe (404 to "NO_WORKTREE")
        call(post("/api/slots/$SLOT/operations").local().contentType(MediaType.TEXT_PLAIN).content("""{"action":"start","targets":["mypage.api"]}""")).first shouldBe 415
        call(post("/api/slots/$SLOT/operations").header("Host", "evil.example:8301").contentType(MediaType.APPLICATION_JSON).content("{}")).first shouldBe 403
        code(call(get("/api/operations/op-0000000000000000").local())) shouldBe (404 to "UNKNOWN_OPERATION")
        code(call(get("/api/slots/$SLOT/services/dashboard.api/log").local())) shouldBe (400 to "BAD_TARGET")
        operate("start", "mypage.api", origin = "http://127.0.0.1:5301").first shouldBe 202
        supervisor.shutdown()
    }

    @Test
    fun `同じ slot に worktree が 2 つあれば操作しない`() {
        val wt = GitRepos.addWorktree(admin, repos.resolve("kotlin-admin-app-wt/dup"), "feature/dup", "LOCAL_SLOT=$SLOT\n")
        try {
            val (status, body) = operate("start", "admin.api")
            status shouldBe 409
            body["error"]["code"].asString() shouldBe "DUPLICATE_SLOT"
        } finally {
            GitRepos.git(admin, "worktree", "remove", "--force", wt.toString())
        }
    }
}
