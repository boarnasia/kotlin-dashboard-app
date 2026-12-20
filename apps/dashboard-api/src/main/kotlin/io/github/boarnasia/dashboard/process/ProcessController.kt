package io.github.boarnasia.dashboard.process

import io.github.boarnasia.dashboard.settings.LocalSlot
import io.github.boarnasia.dashboard.slots.SlotApp
import io.github.boarnasia.dashboard.slots.SlotScanner
import io.github.boarnasia.dashboard.web.ApiException
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import java.net.URI
import java.nio.file.Path

/** worktrees は画面が見ていた worktree の絶対パス。見ている間に worktree が変わっていたら、別のものを動かさないよう断る。 */
data class OperationRequest(val action: String? = null, val targets: List<String>? = null, val worktrees: Map<String, String>? = null)

@RestController
class ProcessController(
    private val supervisor: ProcessSupervisor,
    private val scanner: SlotScanner,
    private val localSlot: LocalSlot,
) {
    @PostMapping("/api/slots/{slot}/operations", consumes = [MediaType.APPLICATION_JSON_VALUE])
    fun submit(@PathVariable slot: String, @RequestBody body: OperationRequest, request: HttpServletRequest): ResponseEntity<OperationView> {
        checkOrigin(request)
        val n = parseSlot(slot)
        val action = ServiceAction.parse(body.action)
            ?: throw ApiException(HttpStatus.BAD_REQUEST, "BAD_ACTION", "action は start・stop・restart のどれかにしてください")
        val ids = body.targets?.distinct().orEmpty()
        if (ids.isEmpty() || ids.size > 4) throw ApiException(HttpStatus.BAD_REQUEST, "BAD_TARGET", "targets に 1〜4 つのサービス（例 mypage.api）を入れてください")
        val parsed = ids.map { id ->
            val (app, kind) = ServiceCommands.parse(id) ?: throw ApiException(HttpStatus.BAD_REQUEST, "BAD_TARGET", "知らないサービスです: $id")
            if (app !in ServiceCommands.OPERABLE_APPS) {
                throw ApiException(HttpStatus.BAD_REQUEST, "BAD_TARGET", "${app.key} は表示だけで、起動や停止はできません")
            }
            ServiceKey(app, n, kind)
        }
        val view = scanner.freshScan()
        val worktrees = parsed.map { it.app }.distinct().associateWith { app ->
            val list = view.worktrees.filter { it.app == app.key && it.slotValid && it.slot == n }
            when {
                list.isEmpty() -> throw ApiException(HttpStatus.NOT_FOUND, "NO_WORKTREE", "slot $n に ${app.key} の worktree がありません")
                list.size > 1 -> throw ApiException(
                    HttpStatus.CONFLICT, "DUPLICATE_SLOT", "slot $n に ${app.key} の worktree が ${list.size} つあるので、どれを動かすか決められません",
                    mapOf("paths" to list.map { it.path }),
                )
                !list[0].exists -> throw ApiException(HttpStatus.CONFLICT, "WORKTREE_MISSING", "slot $n の ${app.key} の worktree のディレクトリがありません")
            }
            val expected = body.worktrees?.get(app.key)
                ?: throw ApiException(HttpStatus.BAD_REQUEST, "BAD_PARAMS", "worktrees に ${app.key} の worktree のパスを入れてください")
            if (expected != list[0].path) {
                throw ApiException(HttpStatus.CONFLICT, "WORKTREE_CHANGED", "slot $n の ${app.key} の worktree が変わりました。画面を読み直してください")
            }
            Path.of(list[0].path)
        }
        val op = supervisor.submit(n, action, parsed.map { OperationTarget(it, worktrees.getValue(it.app)) })
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(op)
    }

    @GetMapping("/api/operations/{id}")
    fun operation(@PathVariable id: String): OperationView {
        if (!ProcessSupervisor.ID_FORM.matches(id)) throw ApiException(HttpStatus.NOT_FOUND, "UNKNOWN_OPERATION", "操作 $id は見つかりません")
        return supervisor.operation(id)
    }

    @GetMapping("/api/slots/{slot}/services/{id}/log")
    fun log(@PathVariable slot: String, @PathVariable id: String): LogView {
        val n = parseSlot(slot)
        val (app, kind) = ServiceCommands.parse(id) ?: throw ApiException(HttpStatus.BAD_REQUEST, "BAD_TARGET", "知らないサービスです: $id")
        if (app == SlotApp.DASHBOARD) throw ApiException(HttpStatus.BAD_REQUEST, "BAD_TARGET", "dashboard のログはここでは読めません")
        return supervisor.log(ServiceKey(app, n, kind))
    }

    private fun parseSlot(value: String): Int =
        value.takeIf { it.length == 1 && it[0] in '1'..'5' }?.toInt()
            ?: throw ApiException(HttpStatus.BAD_REQUEST, "BAD_SLOT", "slot は 1〜5 にしてください")

    /**
     * Host の確かめ（HostCheckFilter）と JSON に限ることに加え、ブラウザが付ける Origin も確かめる。
     * プロセスを起動する要求なので、別のサイトのページから送らせないため。
     */
    private fun checkOrigin(request: HttpServletRequest) {
        val origin = request.getHeader("Origin") ?: return
        val host = runCatching { URI(origin) }.getOrNull()?.let { uri ->
            val h = uri.host?.lowercase() ?: return@let null
            if (uri.port == -1) h else "$h:${uri.port}"
        }
        if (host == null || host !in localSlot.allowedHosts) {
            throw ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN_ORIGIN", "この dashboard の画面からの要求ではないので断りました")
        }
    }
}
