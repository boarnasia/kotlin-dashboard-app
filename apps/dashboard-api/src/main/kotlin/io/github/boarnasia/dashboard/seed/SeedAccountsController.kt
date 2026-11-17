package io.github.boarnasia.dashboard.seed

import io.github.boarnasia.dashboard.settings.DashboardSettingsProvider
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.json.JsonMapper

@RestController
class SeedAccountsController(private val settings: DashboardSettingsProvider, jsonMapper: JsonMapper) {
    private val accounts = SeedAccounts(jsonMapper)

    @GetMapping("/api/seed-accounts")
    fun list(): SeedAccountList = accounts.read(settings.settings.requireSeedDir())
}
