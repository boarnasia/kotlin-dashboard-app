package io.github.boarnasia.dashboard.cli

import io.github.boarnasia.dashboard.FakeCli
import io.github.boarnasia.dashboard.web.ApiException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.longs.shouldBeLessThan
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldStartWith
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files
import java.nio.file.Path
import java.time.Duration
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

class CliRunnerTest {
    @TempDir
    lateinit var dir: Path

    private val runner = CliRunner(JsonMapper.builder().build())
    private val timeout = Duration.ofSeconds(10)

    private fun dbPath(): Path = Files.createDirectories(dir.resolve("data")).resolve("core.db")

    @Test
    fun `引数を配列のまま渡し、core db と app-id を環境変数で渡す`() {
        val db = dbPath()
        // 作業ディレクトリに別の .env があっても、環境変数が優先されることを CLI は保証する。dashboard は環境変数を必ず渡す
        Files.writeString(db.parent.resolve(".env"), "CORE_DB_PATH=other.db\n")
        val cli = FakeCli.write(dir, FakeCli.ok("user list"))
        val args = listOf("user", "list", "--actor", "S-000006", "a b", "\$HOME", "--json")

        val result = runner.run("user-list", cli, db, args, timeout)

        FakeCli.args(dir) shouldContainExactly args
        FakeCli.env(dir) shouldContainExactly listOf(db.toString(), "3", db.parent.toRealPath().toString())
        result.exitCode shouldBe 0
        result.args shouldContainExactly args
        result.output.get("ok").asBoolean() shouldBe true
    }

    @Test
    fun `終了コードが 0 以外でも結果を包んで返す`() {
        val cli = FakeCli.write(dir, FakeCli.fail("user list", "FORBIDDEN"), exitCode = 7, stderr = "権限がありません")

        val result = runner.run("user-list", cli, dbPath(), listOf("user", "list"), timeout)

        result.exitCode shouldBe 7
        result.output.get("error").get("code").asString() shouldBe "FORBIDDEN"
        result.stderr shouldBe "権限がありません"

        val missing = FakeCli.write(dir, FakeCli.fail("db status", "DB_NOT_FOUND"), exitCode = 3)
        runner.run("db-status", missing, dbPath(), listOf("db", "status"), timeout).exitCode shouldBe 3
    }

    @Test
    fun `標準出力が JSON のオブジェクトでなければ CLI_BAD_OUTPUT`() {
        listOf("Exception in thread main", "[1,2]", "").forEach { out ->
            val cli = FakeCli.write(dir, out, exitCode = 1, stderr = "boom")
            val e = shouldThrow<ApiException> { runner.run("db-status", cli, dbPath(), emptyList(), timeout) }
            e.code shouldBe "CLI_BAD_OUTPUT"
            e.status.value() shouldBe 502
            (e.extra["stdout"] as String) shouldStartWith out
            e.extra["stderr"] shouldBe "boom"
            e.extra["exitCode"] shouldBe 1
        }
    }

    @Test
    fun `終わらない CLI は打ち切り、子のプロセスも残さない`() {
        val cli = FakeCli.write(dir, "{}", extra = """
            |echo $$ > '${dir.resolve("pid.txt")}'
            |sleep 30 &
            |echo $! > '${dir.resolve("child.txt")}'
            |wait
            |""".trimMargin())
        val started = System.nanoTime()

        val e = shouldThrow<ApiException> { runner.run("db-status", cli, dbPath(), emptyList(), Duration.ofSeconds(1)) }

        e.code shouldBe "CLI_TIMEOUT"
        e.status.value() shouldBe 504
        TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - started) shouldBeLessThan 10
        listOf("pid.txt", "child.txt").forEach { f ->
            val pid = Files.readString(dir.resolve(f)).trim().toLong()
            val handle = ProcessHandle.of(pid)
            handle.ifPresent { it.onExit().get(5, TimeUnit.SECONDS) }
            ProcessHandle.of(pid).map { it.isAlive }.orElse(false) shouldBe false
        }
    }

    @Test
    fun `実行中に別の実行を求めたら待たせずに CLI_BUSY`() {
        val started = dir.resolve("started")
        val slow = FakeCli.write(dir, FakeCli.ok("seed all"), extra = "touch '$started'; sleep 2")
        val first = CompletableFuture.supplyAsync { runner.run("seed-all", slow, dbPath(), listOf("seed", "all"), timeout) }
        while (!Files.exists(started)) Thread.sleep(20)

        val e = shouldThrow<ApiException> { runner.run("db-status", slow, dbPath(), emptyList(), timeout) }

        e.code shouldBe "CLI_BUSY"
        e.status.value() shouldBe 409
        e.extra["runningCommandId"] shouldBe "seed-all"
        first.get(10, TimeUnit.SECONDS).exitCode shouldBe 0
        // 終わったら次を実行できる
        runner.run("db-status", slow, dbPath(), emptyList(), timeout).exitCode shouldBe 0
    }

    @Test
    fun `続けて実行し、結果は最後のものと全ての steps`() {
        val cli = FakeCli.write(dir, FakeCli.ok("x"))

        val result = runner.runSteps("db-reset-seed", cli, dbPath(), listOf(listOf("db", "reset", "--yes", "--json"), listOf("seed", "all", "--json")), timeout)

        FakeCli.calls(dir) shouldContainExactly listOf("db reset --yes --json", "seed all --json")
        result.steps.size shouldBe 2
        result.args shouldContainExactly listOf("seed", "all", "--json")
        result.durationMs shouldBe result.steps.sumOf { it.durationMs }
    }

    @Test
    fun `作り直しが失敗したら seed を入れない`() {
        val cli = FakeCli.write(
            dir, FakeCli.ok("seed all"),
            extra = "if [ \"${'$'}1\" = db ]; then printf '%s' '${FakeCli.fail("db reset", "DB_NOT_FOUND")}'; exit 3; fi",
        )

        val result = runner.runSteps("db-reset-seed", cli, dbPath(), listOf(listOf("db", "reset"), listOf("seed", "all")), timeout)

        FakeCli.calls(dir) shouldContainExactly listOf("db reset")
        result.exitCode shouldBe 3
        result.output["error"]["code"].asString() shouldBe "DB_NOT_FOUND"
        result.steps.size shouldBe 1
    }

    @Test
    fun `続けての実行の間も CLI_BUSY で、runningCommandId は db-reset-seed`() {
        val seeding = dir.resolve("seeding")
        val cli = FakeCli.write(dir, FakeCli.ok("x"), extra = "if [ \"${'$'}1\" = seed ]; then touch '$seeding'; sleep 1; fi")
        val first = CompletableFuture.supplyAsync {
            runner.runSteps("db-reset-seed", cli, dbPath(), listOf(listOf("db", "reset"), listOf("seed", "all")), timeout)
        }
        while (!Files.exists(seeding)) Thread.sleep(20)

        val e = shouldThrow<ApiException> { runner.run("db-status", cli, dbPath(), emptyList(), timeout) }

        e.extra["runningCommandId"] shouldBe "db-reset-seed"
        first.get(10, TimeUnit.SECONDS).steps.size shouldBe 2
    }
}
