package io.github.boarnasia.dashboard.settings

import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class SettingsController(private val provider: DashboardSettingsProvider) {
    @GetMapping("/api/settings")
    fun settings(): Map<String, Any?> {
        val s = provider.settings
        return mapOf("items" to s.status(), "cliTimeoutSeconds" to s.cliTimeout.seconds)
    }
}
