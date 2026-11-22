package io.github.boarnasia.dashboard.slots

import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class SlotsController(private val scanner: SlotScanner) {
    @GetMapping("/api/slots")
    fun slots(): SlotsView = scanner.scan()
}
