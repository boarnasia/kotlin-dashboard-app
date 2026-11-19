package io.github.boarnasia.dashboard

import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import tools.jackson.databind.json.JsonMapper

/** .env も環境変数も無いまま起動したとき。起動はして、何が足りないかを返す。 */
@SpringBootTest
@AutoConfigureMockMvc
class UnconfiguredApiTest {
    @Autowired
    lateinit var mvc: MockMvc

    @Autowired
    lateinit var json: JsonMapper

    @Test
    fun `設定が無くても起動し、足りない設定を示す`() {
        val settings = json.readTree(mvc.perform(get("/api/settings").header("Host", "127.0.0.1:8301")).andReturn().response.contentAsString)
        settings["items"].values().take(2).map { it["status"].asString() } shouldContainExactly listOf("missing", "missing")

        val res = mvc.perform(
            post("/api/cli/commands/db-status/runs").header("Host", "127.0.0.1:8301").contentType(MediaType.APPLICATION_JSON).content("{}"),
        ).andReturn().response
        res.characterEncoding = "UTF-8"
        res.status shouldBe 503
        val body = json.readTree(res.contentAsString)
        body["error"]["code"].asString() shouldBe "SETTINGS_MISSING"
        body["error"]["message"].asString() shouldContain "CORE_DB_PATH"

        mvc.perform(get("/api/db/tables").header("Host", "127.0.0.1:8301")).andReturn().response.status shouldBe 503
    }
}
