package io.github.boarnasia.dashboard.process

import io.github.boarnasia.dashboard.slots.PortProbe
import io.github.boarnasia.dashboard.web.ApiException
import jakarta.annotation.PreDestroy
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import java.io.File
import java.nio.file.Files
import java.nio.file.Path
import java.security.SecureRandom
import java.time.Duration
import java.time.Instant
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

enum class ServiceState(val key: String) { OFF("off"), STARTING("starting"), ON("on"), STOPPING("stopping"), FAILED("failed") }

enum class ServiceAction(val key: String) {
    START("start"), STOP("stop"), RESTART("restart");

    companion object {
        fun parse(value: String?): ServiceAction? = entries.firstOrNull { it.key == value }
    }
}

/**
 * managed は dashboard が起動して今も持っているプロセス。external は dashboard の外で起動され、ポートだけが待ち受けているもの。
 * version は状態が変わるたびに増える。画面が古い応答で状態を巻き戻さないため。
 */
data class ServiceView(
    val id: String, val port: Int, val state: String, val managed: Boolean, val external: Boolean,
    val version: Long, val runId: String?, val message: String?, val hasLog: Boolean,
)

data class OperationTarget(val key: ServiceKey, val worktree: Path)

data class OperationItemView(val id: String, val result: String, val code: String?, val message: String?, val service: ServiceView)
data class OperationView(val id: String, val slot: Int, val action: String, val createdAt: String, val done: Boolean, val items: List<OperationItemView>)

data class LogView(
    val id: String, val slot: Int, val runId: String, val command: String, val state: String,
    val lines: List<String>, val truncated: Boolean, val updatedAt: String,
)

@Component
class ProcessSupervisor(
    @Value("\${dashboard.process.api-start-timeout:240s}") private val apiStartTimeout: Duration,
    @Value("\${dashboard.process.web-start-timeout:90s}") private val webStartTimeout: Duration,
    @Value("\${dashboard.process.stop-timeout:15s}") private val stopTimeout: Duration,
    @Value("\${dashboard.process.poll-interval:500ms}") private val pollInterval: Duration,
    @Value("\${dashboard.process.npm-command:npm}") private val npmCommand: String,
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val probe = PortProbe()
    private val versions = AtomicLong()
    private val random = SecureRandom()
    private val records = ConcurrentHashMap<ServiceKey, Record>()
    private val operations = object : LinkedHashMap<String, Operation>() {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Operation>?) = size > MAX_OPERATIONS
    }
    private val acceptLock = Any()

    private class Record(val key: ServiceKey) {
        var state = ServiceState.OFF
        var process: Process? = null
        var worktree: Path? = null
        var log: ServiceLog? = null
        var message: String? = null
        var version = 0L
        var busy = false
        var settled: CompletableFuture<Unit>? = null
    }

    private class Item(val target: OperationTarget, @Volatile var result: String, @Volatile var code: String? = null, @Volatile var message: String? = null)

    private class Operation(val id: String, val slot: Int, val action: ServiceAction, val createdAt: Instant, val items: List<Item>)

    private fun record(key: ServiceKey) = records.computeIfAbsent(key) { Record(it) }

    private fun Record.set(state: ServiceState, message: String? = this.message) {
        this.state = state
        this.message = message
        version = versions.incrementAndGet()
    }

    private fun Record.alive() = process?.isAlive == true

    fun view(key: ServiceKey, listening: Boolean): ServiceView {
        val r = records[key] ?: return ServiceView(key.id, key.port, if (listening) "on" else "off", false, listening, 0, null, null, false)
        synchronized(r) {
            val managed = r.alive()
            val state = when {
                r.busy || managed -> r.state
                listening -> ServiceState.ON
                r.state == ServiceState.FAILED -> ServiceState.FAILED
                else -> ServiceState.OFF
            }
            return ServiceView(key.id, key.port, state.key, managed, listening && !managed, r.version, r.log?.runId, r.message, r.log != null)
        }
    }

    fun submit(slot: Int, action: ServiceAction, targets: List<OperationTarget>): OperationView {
        val listening = probe.listening(targets.map { it.key.port })
        val operation: Operation
        val accepted = mutableListOf<Item>()
        synchronized(acceptLock) {
            val busy = targets.filter { t -> record(t.key).let { synchronized(it) { it.busy } } }
            if (busy.isNotEmpty()) {
                throw ApiException(
                    HttpStatus.CONFLICT, "SERVICE_BUSY", "${busy.joinToString("・") { it.key.id }} は操作中です。終わってから操作してください",
                    mapOf("busy" to busy.map { it.key.id }),
                )
            }
            val items = targets.map { t ->
                val r = record(t.key)
                synchronized(r) {
                    val managed = r.alive()
                    val port = listening.getValue(t.key.port)
                    val sameWorktree = r.worktree == null || !managed || r.worktree == t.worktree
                    val (result, code, message) = when {
                        !sameWorktree -> Triple("rejected", "WORKTREE_MISMATCH", "別の worktree から起動したプロセスが動いているので操作しません")
                        action == ServiceAction.START && (managed || port) -> Triple("skipped", "ALREADY_RUNNING", "すでに起動しています")
                        action != ServiceAction.START && !managed && port ->
                            Triple("rejected", "EXTERNAL_PROCESS", "dashboard の外で起動したプロセスなので止めません。起動した端末で止めてください")
                        action == ServiceAction.STOP && !managed -> Triple("skipped", "ALREADY_STOPPED", "すでに止まっています")
                        else -> Triple("accepted", null, null)
                    }
                    val item = Item(t, result, code, message)
                    if (result == "accepted") {
                        r.busy = true
                        r.set(if (action == ServiceAction.START || !managed) ServiceState.STARTING else ServiceState.STOPPING, null)
                        accepted += item
                    }
                    item
                }
            }
            operation = Operation(newId("op"), slot, action, Instant.now(), items)
            synchronized(operations) { operations[operation.id] = operation }
        }
        accepted.forEach { item -> Thread.ofVirtual().name("service-op-${item.target.key.id}").start { perform(action, item) } }
        return view(operation)
    }

    fun operation(id: String): OperationView {
        val op = synchronized(operations) { operations[id] }
            ?: throw ApiException(HttpStatus.NOT_FOUND, "UNKNOWN_OPERATION", "操作 $id は見つかりません。dashboard を起動し直したか、古い操作です")
        return view(op)
    }

    fun log(key: ServiceKey): LogView {
        val r = records[key] ?: throw noLog(key)
        val (l, state) = synchronized(r) { (r.log ?: throw noLog(key)) to r.state }
        val (lines, truncated) = l.snapshot()
        return LogView(key.id, key.slot, l.runId, l.command, state.key, lines, truncated, l.updatedAt.toString())
    }

    private fun noLog(key: ServiceKey) =
        ApiException(HttpStatus.NOT_FOUND, "NO_LOG", "slot ${key.slot} の ${key.id} は、この dashboard から起動していないのでログがありません")

    private fun view(op: Operation): OperationView {
        val listening = probe.listening(op.items.map { it.target.key.port })
        val items = op.items.map { OperationItemView(it.target.key.id, it.result, it.code, it.message, view(it.target.key, listening.getValue(it.target.key.port))) }
        val done = op.items.none { it.result == "accepted" || it.result == "running" }
        return OperationView(op.id, op.slot, op.action.key, op.createdAt.toString(), done, items)
    }

    private fun perform(action: ServiceAction, item: Item) {
        val r = record(item.target.key)
        item.result = "running"
        try {
            val managed = synchronized(r) { r.alive() }
            if (action == ServiceAction.STOP && !managed) {
                // 受け付けてから動き出すまでに、プロセスが自分で終わっていた
                synchronized(r) { if (r.state == ServiceState.STOPPING) r.set(ServiceState.OFF, null) }
                finish(item, true, null, null)
                return
            }
            if (action != ServiceAction.START && managed) {
                val stopped = stop(r)
                if (!stopped.first || action == ServiceAction.STOP) {
                    finish(item, stopped.first, if (stopped.first) null else "STOP_FAILED", stopped.second)
                    return
                }
                synchronized(r) { r.set(ServiceState.STARTING, null) }
            }
            val started = start(r, item.target.worktree)
            finish(item, started.first, if (started.first) null else "START_FAILED", started.second)
        } catch (e: Exception) {
            log.error("サービスの操作に失敗しました: {}", item.target.key.id, e)
            synchronized(r) { r.set(ServiceState.FAILED, "dashboard の内部で失敗しました: ${e.message}") }
            finish(item, false, "INTERNAL", e.message)
        } finally {
            synchronized(r) { r.busy = false }
        }
    }

    private fun finish(item: Item, ok: Boolean, code: String?, message: String?) {
        item.code = code
        item.message = message
        item.result = if (ok) "succeeded" else "failed"
    }

    /** 待ち受けが始まるか、プロセスが終わるか、時間切れまで待つ。 */
    private fun start(r: Record, worktree: Path): Pair<Boolean, String?> {
        val key = r.key
        val launch = ServiceCommands.launch(key.app, key.kind, worktree, npmCommand)
        val runLog = ServiceLog(newId("run"), launch.display)
        runLog.note("slot ${key.slot} の ${key.id} を起動します（ポート ${key.port}）")
        runLog.note("$ ${launch.display}")
        if (!Files.isRegularFile(launch.required)) {
            val message = "${launch.required.fileName} が ${LogSanitizer.clean(launch.required.parent.toString())} にありません"
            runLog.note(message)
            synchronized(r) {
                r.log = runLog
                r.set(ServiceState.FAILED, message)
            }
            return false to message
        }
        val builder = ProcessBuilder(launch.command)
            .directory(launch.dir.toFile())
            .redirectErrorStream(true)
            .redirectInput(ProcessBuilder.Redirect.from(File("/dev/null")))
        ServiceCommands.scrub(builder.environment())
        val process = try {
            builder.start()
        } catch (e: Exception) {
            val message = "起動できませんでした: ${LogSanitizer.clean(e.message ?: e.javaClass.simpleName)}"
            runLog.note(message)
            synchronized(r) {
                r.log = runLog
                r.set(ServiceState.FAILED, message)
            }
            return false to message
        }
        val settled = CompletableFuture<Unit>()
        synchronized(r) {
            r.process = process
            r.worktree = worktree
            r.log = runLog
            r.settled = settled
            r.set(ServiceState.STARTING, null)
        }
        Thread.ofVirtual().name("service-log-${key.id}").start { pump(process, runLog) }
        Thread.ofVirtual().name("service-watch-${key.id}").start { watch(r, process, runLog, settled) }
        settled.join()
        return synchronized(r) { (r.state == ServiceState.ON) to r.message }
    }

    private fun pump(process: Process, runLog: ServiceLog) {
        try {
            process.inputStream.bufferedReader().useLines { lines -> lines.forEach(runLog::append) }
        } catch (_: Exception) {
            // 止めたときに読み口が閉じられる
        }
    }

    private fun watch(r: Record, process: Process, runLog: ServiceLog, settled: CompletableFuture<Unit>) {
        val timeout = if (r.key.kind == ServiceKind.API) apiStartTimeout else webStartTimeout
        val startedAt = System.nanoTime()
        try {
            while (true) {
                Thread.sleep(pollInterval.toMillis())
                val alive = process.isAlive
                val listening = alive && probe.listening(r.key.port)
                synchronized(r) {
                    if (r.process !== process) return
                    when (r.state) {
                        ServiceState.STARTING -> when {
                            !alive -> {
                                val message = "待ち受けが始まる前に終了しました（終了コード ${process.exitValue()}）。ログを見てください"
                                runLog.note(message)
                                r.process = null
                                r.set(ServiceState.FAILED, message)
                                return
                            }
                            listening -> {
                                runLog.note("ポート ${r.key.port} の待ち受けを確かめました")
                                r.set(ServiceState.ON, null)
                                settled.complete(Unit)
                            }
                            System.nanoTime() - startedAt > timeout.toNanos() -> {
                                val message = "${timeout.seconds} 秒で待ち受けが始まらなかったので止めました"
                                runLog.note(message)
                                r.set(ServiceState.FAILED, message)
                                r.process = null
                                Thread.ofVirtual().start { killTree(process, Duration.ofSeconds(5)) }
                                return
                            }
                        }
                        ServiceState.ON -> if (!alive) {
                            val message = "プロセスが終了しました（終了コード ${process.exitValue()}）。ログを見てください"
                            runLog.note(message)
                            r.process = null
                            r.set(ServiceState.FAILED, message)
                            return
                        }
                        // 停止は stop() が後始末をするので、ここでは見守るのをやめる
                        else -> if (!alive) return
                    }
                }
            }
        } finally {
            settled.complete(Unit)
        }
    }

    private fun stop(r: Record): Pair<Boolean, String?> {
        val (process, runLog) = synchronized(r) {
            r.set(ServiceState.STOPPING, null)
            r.process to r.log
        }
        if (process == null) {
            synchronized(r) { r.set(ServiceState.OFF, null) }
            return true to null
        }
        runLog?.note("停止します")
        killTree(process, stopTimeout)
        synchronized(r) { r.process = null }
        r.settled?.join()
        val deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos()
        while (probe.listening(r.key.port) && System.nanoTime() < deadline) Thread.sleep(200)
        if (probe.listening(r.key.port)) {
            val message = "プロセスは止めましたが、ポート ${r.key.port} がまだ待ち受けています。ほかのプロセスが使っていないか確かめてください"
            runLog?.note(message)
            synchronized(r) { r.set(ServiceState.FAILED, message) }
            return false to message
        }
        runLog?.note("停止しました")
        synchronized(r) { r.set(ServiceState.OFF, null) }
        return true to null
    }

    /**
     * 先に子孫を集めておく。親が先に終わると子孫は親から外れ、あとから辿れなくなるため。
     * gradlew・npm は子のプロセスでアプリを動かすので、子孫にも直接止める合図を送る。
     */
    private fun killTree(process: Process, grace: Duration) {
        val tree = process.descendants().toList() + process.toHandle()
        tree.forEach { it.destroy() }
        val deadline = System.nanoTime() + grace.toNanos()
        while (tree.any { it.isAlive } && System.nanoTime() < deadline) Thread.sleep(100)
        (tree + process.descendants().toList()).filter { it.isAlive }.forEach { it.destroyForcibly() }
        process.waitFor(5, TimeUnit.SECONDS)
    }

    /** dashboard が終わると子の出力の読み口が閉じ、ログも停止もできないプロセスが残るので、起動したものは止める。 */
    @PreDestroy
    fun shutdown() {
        val alive = records.values.mapNotNull { r ->
            synchronized(r) {
                r.process?.takeIf { it.isAlive }?.also {
                    r.process = null
                    r.set(ServiceState.OFF, null)
                }
            }
        }
        if (alive.isEmpty()) return
        log.info("dashboard が起動した {} 個のプロセスを止めます", alive.size)
        alive.map { p -> Thread.ofVirtual().start { killTree(p, Duration.ofSeconds(5)) } }.forEach { it.join() }
    }

    private fun newId(prefix: String): String {
        val bytes = ByteArray(8).also(random::nextBytes)
        return prefix + "-" + bytes.joinToString("") { "%02x".format(it) }
    }

    companion object {
        const val MAX_OPERATIONS = 100
        val ID_FORM = Regex("op-[0-9a-f]{16}")
    }
}
