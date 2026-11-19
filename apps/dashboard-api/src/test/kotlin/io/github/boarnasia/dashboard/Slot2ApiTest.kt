package io.github.boarnasia.dashboard

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get

/** LOCAL_SLOT=2 で起動したとき、許す Host は slot 2 のものだけになる。 */
@SpringBootTest
@AutoConfigureMockMvc
class Slot2ApiTest {
    @Autowired
    lateinit var mvc: MockMvc

    companion object {
        @JvmStatic
        @DynamicPropertySource
        fun props(registry: DynamicPropertyRegistry) {
            registry.add("LOCAL_SLOT") { "2" }
        }
    }

    private fun status(host: String) = mvc.perform(get("/api/settings").header("Host", host)).andReturn().response.status

    @Test
    fun `slot 2 の名前とポートだけを許す`() {
        listOf("local2.kotlin-dashboard.yamashita109.com", "127.0.0.1:8302", "localhost:8302", "127.0.0.1:5302", "localhost:5302").forEach {
            status(it) shouldBe 200
        }
        listOf("local1.kotlin-dashboard.yamashita109.com", "127.0.0.1:8301", "127.0.0.1:5301").forEach {
            status(it) shouldBe 403
        }
    }
}
