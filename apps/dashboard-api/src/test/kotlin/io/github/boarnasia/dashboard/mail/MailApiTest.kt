package io.github.boarnasia.dashboard.mail

import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.kotest.matchers.string.shouldNotContain
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.InetAddress
import java.net.ServerSocket

@SpringBootTest
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension::class)
class MailApiTest {
    @Autowired
    lateinit var mvc: MockMvc

    @Autowired
    lateinit var json: JsonMapper

    companion object {
        val fake = FakeMailpit()

        @JvmStatic
        @DynamicPropertySource
        fun props(registry: DynamicPropertyRegistry) {
            registry.add("dashboard.mailpit-port") { fake.port }
        }

        @JvmStatic
        @AfterAll
        fun stop() = fake.close()
    }

    @BeforeEach
    fun reset() {
        FakeMailpit.standard(fake)
        fake.requests.clear()
    }

    private fun call(path: String): Pair<Int, JsonNode> {
        val res = mvc.perform(get(path).header("Host", "127.0.0.1:5301")).andReturn().response
        res.characterEncoding = "UTF-8"
        return res.status to json.readTree(res.contentAsString.ifEmpty { "{}" })
    }

    @Test
    fun `一覧は新しい順に、タグから求めた slot・アプリ・種類・ジョブとともに返す`() {
        val (status, body) = call("/api/mail/messages")

        status shouldBe 200
        body["total"].asInt() shouldBe 3
        val list = body["messages"].values().toList()
        list.map { it["id"].asString() } shouldContainExactly listOf(FakeMailpit.ORDER_ID, FakeMailpit.MEMBER_ID, "abc123")
        list[0].let {
            it["slot"].asInt() shouldBe 2
            it["app"].asString() shouldBe "mypage"
            it["kind"].asString() shouldBe "order-placed"
            it["subject"].asString() shouldContain "O-000016"
            it["to"].values().single()["address"].asString() shouldBe "hanako.test@example.com"
            it["from"]["address"].asString() shouldBe "no-reply@kotlin-sample.invalid"
            it["receivedAt"].asString() shouldBe "2026-11-23T20:13:00.5Z"
            it["tags"].values().map { t -> t.asString() } shouldContainExactly listOf("mypage", "order-placed", "slot-2")
        }
        list[1]["job"]["type"].asString() shouldBe "member-registered-mail"
        list[1]["job"]["targetPublicId"].asString() shouldBe FakeMailpit.PUBLIC_ID
        list[1]["to"].values().single()["name"].asString() shouldBe "試験 花子"
        list[2]["slot"].isNull shouldBe true
        list[2]["job"].isNull shouldBe true
        fake.requests shouldContainExactly listOf("GET /api/v1/messages?limit=500")
    }

    @Test
    fun `詳しい内容は raw から読み、既読にする API を呼ばない`() {
        val (status, body) = call("/api/mail/messages/${FakeMailpit.MEMBER_ID}")

        status shouldBe 200
        body["id"].asString() shouldBe FakeMailpit.MEMBER_ID
        body["xTags"].asString() shouldBe "mypage, slot-1, member-registered"
        body["messageId"].asString() shouldBe "<member-registered.${FakeMailpit.PUBLIC_ID}@kotlin-sample.invalid>"
        body["text"].asString() shouldContain "会員番号: M-000012"
        fake.requests shouldContainExactly listOf("GET /api/v1/message/${FakeMailpit.MEMBER_ID}/raw")
    }

    @Test
    fun `形の違う ID は Mailpit に問い合わせずに 400 で断る`() {
        listOf("abc-1", "a".repeat(65), "abc.raw").forEach {
            val (status, body) = call("/api/mail/messages/$it")
            status shouldBe 400
            body["error"]["code"].asString() shouldBe "BAD_MAIL_ID"
        }
        fake.requests shouldBe emptyList()
    }

    @Test
    fun `Mailpit に無い ID は 404`() {
        val (status, body) = call("/api/mail/messages/zzz")

        status shouldBe 404
        body["error"]["code"].asString() shouldBe "MAIL_NOT_FOUND"
    }

    @Test
    fun `Mailpit がエラーを返したら 502 で、ログに宛先を出さない`(out: CapturedOutput) {
        fake.routes = mapOf("GET /api/v1/messages?limit=500" to FakeMailpit.Reply(500, "boom hanako.test@example.com"))

        val (status, body) = call("/api/mail/messages")

        status shouldBe 502
        body["error"]["code"].asString() shouldBe "MAILPIT_BAD_RESPONSE"
        body["error"]["message"].asString() shouldNotContain "hanako"
        out.all shouldContain "MAILPIT_BAD_RESPONSE"
        out.all shouldNotContain "hanako"
    }

    @Test
    fun `応答しない Mailpit は 2 秒以内に 503 の MAILPIT_TIMEOUT にする`() {
        fake.routes = mapOf("GET /api/v1/messages?limit=500" to FakeMailpit.Reply(200, FakeMailpit.LIST, delayMs = 5000))
        val started = System.nanoTime()

        val (status, body) = call("/api/mail/messages")

        ((System.nanoTime() - started) / 1_000_000 < 2000) shouldBe true
        status shouldBe 503
        body["error"]["code"].asString() shouldBe "MAILPIT_TIMEOUT"
    }

    @Test
    fun `待ち受けていない Mailpit は 503 の MAILPIT_UNREACHABLE にする`() {
        val closed = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1")).use { it.localPort }

        val e = runCatching { MailpitClient(closed).list() }.exceptionOrNull() as io.github.boarnasia.dashboard.web.ApiException

        e.status.value() shouldBe 503
        e.code shouldBe "MAILPIT_UNREACHABLE"
        e.message shouldContain "127.0.0.1:$closed"
    }

    @Test
    fun `別のサイトの Host では Mailpit を読まない`() {
        mvc.perform(get("/api/mail/messages").header("Host", "evil.example")).andReturn().response.status shouldBe 403
        fake.requests shouldBe emptyList()
    }
}
