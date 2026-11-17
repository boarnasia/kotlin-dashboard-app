package io.github.boarnasia.dashboard.db

import io.github.boarnasia.dashboard.settings.DashboardSettingsProvider
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
class DbController(private val settings: DashboardSettingsProvider) {
    @GetMapping("/api/db/tables")
    fun tables(): Map<String, Any?> {
        val path = settings.settings.requireExistingDb()
        return mapOf("path" to path.toString(), "items" to CoreDbReader(path).tables())
    }

    @GetMapping("/api/db/tables/{name}/rows")
    fun rows(
        @PathVariable name: String,
        @RequestParam(defaultValue = "100") limit: Int,
        @RequestParam(defaultValue = "0") offset: Long,
    ): TableRows = CoreDbReader(settings.settings.requireExistingDb()).rows(name, limit, offset)
}
