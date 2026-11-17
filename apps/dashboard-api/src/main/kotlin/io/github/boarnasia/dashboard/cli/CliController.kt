package io.github.boarnasia.dashboard.cli

import io.github.boarnasia.dashboard.settings.DashboardSettingsProvider
import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.json.JsonMapper

data class RunRequest(val params: Map<String, Any?>? = null, val confirm: Boolean? = null)

@RestController
class CliController(private val settings: DashboardSettingsProvider, jsonMapper: JsonMapper) {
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
        val args = command.args(body?.params ?: emptyMap())
        if (command.requiresConfirm && body?.confirm != true) {
            throw ApiException(HttpStatus.BAD_REQUEST, "CONFIRM_REQUIRED", "${command.label} は core.db の全てのデータを消すので、\"confirm\": true が要ります")
        }
        val s = settings.settings
        val dbPath = s.requireDbPath()
        val cli = s.requireCli()
        return runner.run(command.id, cli, dbPath, args, s.cliTimeout)
    }
}
