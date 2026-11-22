package io.github.boarnasia.dashboard.cli

import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.io.InputStream
import java.nio.file.Path
import java.time.Duration
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

data class CliStepResult(
    val args: List<String>,
    val exitCode: Int,
    val durationMs: Long,
    val output: JsonNode,
    val stderr: String,
)

data class CliTarget(val id: String?, val app: String, val slot: Int?, val branch: String?, val path: String)

/** 今の画面の読み方を壊さないよう、上の欄は最後に実行したものにし、全ての実行は steps に入れる。 */
data class CliRunResult(
    val commandId: String,
    val args: List<String>,
    val exitCode: Int,
    val durationMs: Long,
    val output: JsonNode,
    val stderr: String,
    val steps: List<CliStepResult>,
    val target: CliTarget? = null,
)

class CliRunner(private val jsonMapper: JsonMapper) {
    private val running = AtomicReference<String?>(null)

    fun run(commandId: String, cli: Path, dbPath: Path, args: List<String>, timeout: Duration): CliRunResult =
        runSteps(commandId, cli, dbPath, listOf(args), timeout)

    fun runSteps(commandId: String, cli: Path, dbPath: Path, steps: List<List<String>>, timeout: Duration): CliRunResult {
        // 待たせると、押した覚えの無い reset が後から走ることがあるので、すぐに断る
        if (!running.compareAndSet(null, commandId)) {
            val current = running.get()
            throw ApiException(HttpStatus.CONFLICT, "CLI_BUSY", "別のコマンド（$current）を実行中です。終わってから実行してください", mapOf("runningCommandId" to current))
        }
        try {
            val done = mutableListOf<CliStepResult>()
            for (args in steps) {
                val step = execute(cli, dbPath, args, timeout)
                done += step
                // 作り直しが失敗したまま seed を入れると、半端な DB に入るので止める
                if (step.exitCode != 0) break
            }
            val last = done.last()
            return CliRunResult(commandId, last.args, last.exitCode, done.sumOf { it.durationMs }, last.output, last.stderr, done)
        } finally {
            running.set(null)
        }
    }

    private fun execute(cli: Path, dbPath: Path, args: List<String>, timeout: Duration): CliStepResult {
        val builder = ProcessBuilder(listOf(cli.toString()) + args)
            .directory(dbPath.parent.toFile())
        builder.environment()["CORE_DB_PATH"] = dbPath.toString()
        builder.environment()["CORE_APP_ID"] = CLI_APP_ID
        val started = System.nanoTime()
        val process = builder.start()
        process.outputStream.close()
        // 片方のパイプが詰まると CLI が止まるので、標準出力と標準エラーを別々に読む
        Executors.newVirtualThreadPerTaskExecutor().use { executor ->
            val stdout = CompletableFuture.supplyAsync({ readCapped(process.inputStream) }, executor)
            val stderr = CompletableFuture.supplyAsync({ readCapped(process.errorStream) }, executor)
            if (!process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS)) {
                kill(process)
                throw ApiException(HttpStatus.GATEWAY_TIMEOUT, "CLI_TIMEOUT", "${timeout.seconds} 秒で終わらなかったので止めました（CORE_CLI_TIMEOUT_SECONDS で変えられます）")
            }
            val durationMs = (System.nanoTime() - started) / 1_000_000
            val out = stdout.get(5, TimeUnit.SECONDS)
            val err = stderr.get(5, TimeUnit.SECONDS)
            val json = parseObject(out) ?: throw ApiException(
                HttpStatus.BAD_GATEWAY, "CLI_BAD_OUTPUT", "CLI の標準出力が JSON のオブジェクトではありません",
                mapOf("exitCode" to process.exitValue(), "stdout" to out.take(HEAD), "stderr" to err.take(HEAD)),
            )
            return CliStepResult(args, process.exitValue(), durationMs, json, err)
        }
    }

    private fun parseObject(text: String): JsonNode? = try {
        jsonMapper.readTree(text).takeIf { it.isObject }
    } catch (_: Exception) {
        null
    }

    // 起動スクリプトが子のプロセスで java を動かす場合も残さないよう、子から止める
    private fun kill(process: Process) {
        process.descendants().forEach { it.destroyForcibly() }
        process.destroyForcibly()
        process.waitFor(5, TimeUnit.SECONDS)
    }

    private fun readCapped(stream: InputStream): String {
        val bytes = stream.use { s ->
            val buffer = s.readNBytes(MAX_OUTPUT_BYTES)
            s.transferTo(java.io.OutputStream.nullOutputStream())
            buffer
        }
        return bytes.toString(Charsets.UTF_8)
    }

    companion object {
        // kotlin-core-app の docs/ids.md で CLI に割り当てた app-id。内部 ID を作るのは CLI なので CLI の値を渡す
        const val CLI_APP_ID = "3"
        const val MAX_OUTPUT_BYTES = 1 shl 20
        const val HEAD = 2000
    }
}
