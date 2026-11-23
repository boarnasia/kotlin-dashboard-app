package io.github.boarnasia.dashboard.mail

import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper

data class MailAddress(val name: String, val address: String)
data class MailSummary(
    val id: String, val receivedAt: String?, val subject: String,
    val from: MailAddress?, val to: List<MailAddress>, val messageId: String?, val tags: List<String>,
    val slot: Int?, val app: String?, val kind: String?, val job: MailJob?,
)
data class MailList(val total: Int, val messages: List<MailSummary>)
data class MailDetail(val id: String, val xTags: String?, val messageId: String?, val text: String?)

@RestController
class MailController(
    private val json: JsonMapper,
    // 試験で偽の Mailpit に向けるためだけの設定。.env には書かない
    @Value("\${dashboard.mailpit-port:${MailpitClient.DEFAULT_PORT}}") port: Int,
) {
    private val client = MailpitClient(port)

    @GetMapping("/api/mail/messages")
    fun list(): MailList {
        val text = client.list()
        val root = try {
            json.readTree(text)
        } catch (_: Exception) {
            throw ApiException(HttpStatus.BAD_GATEWAY, "MAILPIT_BAD_RESPONSE", "Mailpit（${client.base}）の一覧を JSON として読めませんでした")
        }
        val messages = root.get("messages")?.takeIf { it.isArray }?.values()?.map(::summary) ?: emptyList()
        return MailList(root.get("total")?.takeIf { it.isNumber }?.asInt() ?: messages.size, messages)
    }

    @GetMapping("/api/mail/messages/{id}")
    fun detail(@PathVariable id: String): MailDetail {
        if (!ID.matches(id)) throw ApiException(HttpStatus.BAD_REQUEST, "BAD_MAIL_ID", "メールの ID は英数字の 64 文字までです")
        val mime = MimeText.parse(client.raw(id))
        return MailDetail(id, mime.header("X-Tags"), mime.header("Message-ID"), mime.text)
    }

    private fun summary(n: JsonNode): MailSummary {
        val tags = n.get("Tags")?.takeIf { it.isArray }?.values()?.mapNotNull { it.str() } ?: emptyList()
        val messageId = n.get("MessageID").str()
        val read = MailTags.read(tags, messageId)
        return MailSummary(
            id = n.get("ID").str().orEmpty(),
            receivedAt = n.get("Created").str(),
            subject = n.get("Subject").str().orEmpty(),
            from = n.get("From")?.let(::address),
            to = n.get("To")?.takeIf { it.isArray }?.values()?.mapNotNull(::address) ?: emptyList(),
            messageId = messageId,
            tags = tags,
            slot = read.slot, app = read.app, kind = read.kind, job = read.job,
        )
    }

    private fun address(n: JsonNode): MailAddress? =
        n.get("Address").str()?.let { MailAddress(n.get("Name").str().orEmpty(), it) }

    private fun JsonNode?.str(): String? = this?.takeIf { it.isString }?.asString()

    private companion object {
        val ID = Regex("[A-Za-z0-9]{1,64}")
    }
}
