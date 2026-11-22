package io.github.boarnasia.dashboard.cli

import io.github.boarnasia.dashboard.settings.DashboardSettingsProvider
import io.github.boarnasia.dashboard.settings.LocalSlot
import io.github.boarnasia.dashboard.slots.DbKind
import io.github.boarnasia.dashboard.slots.SlotApp
import io.github.boarnasia.dashboard.slots.SlotScanner
import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files
import java.nio.file.Path

data class RunRequest(val params: Map<String, Any?>? = null, val confirm: Boolean? = null, val target: String? = null)

@RestController
class CliController(
    private val settings: DashboardSettingsProvider,
    private val scanner: SlotScanner,
    private val localSlot: LocalSlot,
    jsonMapper: JsonMapper,
) {
    private val runner = CliRunner(jsonMapper)

    @GetMapping("/api/cli/commands")
    fun commands(): Map<String, Any?> = mapOf("items" to CliCommands.all.map { c ->
        mapOf(
            "id" to c.id, "label" to c.label, "group" to c.group,
            "requiresConfirm" to c.requiresConfirm, "writes" to c.writes,
            "params" to c.params.map { p ->
                when (p) {
                    is ParamSpec.IntRange -> mapOf("name" to p.name, "kind" to "int", "min" to p.min, "max" to p.max, "default" to p.default, "required" to false)
                    is ParamSpec.Pattern -> mapOf("name" to p.name, "kind" to "pattern", "pattern" to p.regex.pattern, "example" to p.example, "required" to true)
                }
            },
        )
    })

    @PostMapping("/api/cli/commands/{id}/runs", consumes = [MediaType.APPLICATION_JSON_VALUE])
    fun run(@PathVariable id: String, @RequestBody(required = false) body: RunRequest?): CliRunResult {
        val command = CliCommands.find(id)
        val steps = command.steps(body?.params ?: emptyMap())
        if (command.requiresConfirm && body?.confirm != true) {
            throw ApiException(HttpStatus.BAD_REQUEST, "CONFIRM_REQUIRED", "${command.label} は core.db の全てのデータを消すので、\"confirm\": true が要ります")
        }
        val target = target(body?.target)
        val dbPath = Path.of(target.path)
        if (!Files.isDirectory(dbPath.parent)) {
            throw ApiException(HttpStatus.CONFLICT, "TARGET_DIR_NOT_FOUND", "${dbPath.parent} がありません。先にディレクトリを作ってください（mkdir -p ${dbPath.parent}）")
        }
        val s = settings.settings
        val cli = s.requireCli()
        return runner.runSteps(command.id, cli, dbPath, steps, s.cliTimeout).copy(target = target)
    }

    // パスは受け取らず、/api/slots が返した core の DB の ID だけで選ぶ
    private fun target(id: String?): CliTarget {
        if (id == null) {
            val path = settings.settings.requireDbPath()
            val self = scanner.selfCoreDb()?.takeIf { it.path == path }
            return CliTarget(self?.id, SlotApp.DASHBOARD.key, localSlot.number, self?.branch, path.toString())
        }
        val db = scanner.findDb(id) ?: throw ApiException(HttpStatus.BAD_REQUEST, "UNKNOWN_TARGET", "DB の一覧に $id はありません。スロットの画面で読み直してください")
        if (db.kind != DbKind.CORE) {
            throw ApiException(HttpStatus.BAD_REQUEST, "BAD_TARGET", "CLI の対象にできるのは core.db だけです（${db.app.key} の ${db.kind.file} は選べません）")
        }
        return CliTarget(db.id, db.app.key, db.slot, db.branch, db.path.toString())
    }
}
