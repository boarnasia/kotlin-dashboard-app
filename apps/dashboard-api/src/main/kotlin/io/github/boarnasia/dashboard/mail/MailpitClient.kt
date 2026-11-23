package io.github.boarnasia.dashboard.mail

import io.github.boarnasia.dashboard.web.ApiException
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import java.io.IOException
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.net.http.HttpTimeoutException
import java.time.Duration

/** ホストは 127.0.0.1 に固定する。変えられると dashboard-api が別のホストへの中継になるため。 */
class MailpitClient(private val port: Int = DEFAULT_PORT, private val timeout: Duration = Duration.ofSeconds(1)) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val http = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_1_1)
        .connectTimeout(timeout)
        .followRedirects(HttpClient.Redirect.NEVER)
        .build()

    val base: String get() = "127.0.0.1:$port"

    fun list(): String = String(get("/api/v1/messages?limit=$LIMIT", null), Charsets.UTF_8)

    fun raw(id: String): ByteArray = get("/api/v1/message/$id/raw", id)

    private fun get(path: String, id: String?): ByteArray {
        val request = HttpRequest.newBuilder(URI.create("http://$base$path")).timeout(timeout).GET().build()
        val response = try {
            http.send(request, HttpResponse.BodyHandlers.ofByteArray())
        } catch (_: HttpTimeoutException) {
            throw fail(HttpStatus.SERVICE_UNAVAILABLE, "MAILPIT_TIMEOUT", "Mailpit（$base）が ${timeout.toMillis()} ms で応答しませんでした", null)
        } catch (_: IOException) {
            throw fail(HttpStatus.SERVICE_UNAVAILABLE, "MAILPIT_UNREACHABLE", "Mailpit に繋がりません（$base）", null)
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            throw fail(HttpStatus.SERVICE_UNAVAILABLE, "MAILPIT_UNREACHABLE", "Mailpit を読むのを中断しました（$base）", null)
        }
        val status = response.statusCode()
        if (status == 404 && id != null) throw ApiException(HttpStatus.NOT_FOUND, "MAIL_NOT_FOUND", "メール $id は Mailpit にありません（500 通を超えて消えたかもしれません）")
        // 応答の本文はメールアドレスを含みうるので、message にもログにも入れない
        if (status !in 200..299) throw fail(HttpStatus.BAD_GATEWAY, "MAILPIT_BAD_RESPONSE", "Mailpit（$base）が $status を返しました", status)
        return response.body()
    }

    private fun fail(status: HttpStatus, code: String, message: String, mailpitStatus: Int?): ApiException {
        log.warn("Mailpit を読めません: {}{}", code, mailpitStatus?.let { " (HTTP $it)" } ?: "")
        return ApiException(status, code, message)
    }

    companion object {
        const val DEFAULT_PORT = 8025

        // ops/compose.yaml の MP_MAX_MESSAGES と同じ。1 回で全てを読む
        const val LIMIT = 500
    }
}
