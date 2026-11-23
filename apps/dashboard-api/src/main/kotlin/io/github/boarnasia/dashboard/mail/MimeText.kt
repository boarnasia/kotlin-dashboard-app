package io.github.boarnasia.dashboard.mail

import java.nio.charset.Charset
import java.util.Base64

/**
 * Mailpit の raw から、ヘッダーと最初の text/plain の本文だけを読む。
 * 本文を返す Mailpit の API（/api/v1/message/{ID} と /view/{ID}.txt）はメールを既読にするため、raw を自分で読む。
 */
class MimeText private constructor(private val headers: Map<String, String>, val text: String?) {
    fun header(name: String): String? = headers[name.lowercase()]

    companion object {
        private const val MAX_DEPTH = 5

        fun parse(raw: ByteArray): MimeText {
            // 8bit の本文を壊さずに区切るため、1 バイトを 1 文字にして扱い、解くときにバイトに戻す
            val part = split(String(raw, Charsets.ISO_8859_1))
            return MimeText(part.headers, text(part, 0))
        }

        private class Part(val headers: Map<String, String>, val body: String)

        private fun split(s: String): Part {
            val m = Regex("\r?\n\r?\n").find(s)
            val head = if (m == null) s else s.substring(0, m.range.first)
            val body = if (m == null) "" else s.substring(m.range.last + 1)
            val headers = linkedMapOf<String, String>()
            // 折り返しは CRLF だけを外し、続きの行の空白は残す（RFC 5322 の unfolding）
            head.replace(Regex("\r?\n(?=[ \t])"), "").split(Regex("\r?\n")).forEach { line ->
                val i = line.indexOf(':')
                if (i > 0) headers.putIfAbsent(line.substring(0, i).trim().lowercase(), line.substring(i + 1).trim())
            }
            return Part(headers, body)
        }

        private fun param(value: String, name: String): String? =
            Regex(";\\s*${Regex.escape(name)}\\s*=\\s*(\"([^\"]*)\"|[^;\\s]+)", RegexOption.IGNORE_CASE).find(value)
                ?.let { it.groupValues[2].ifEmpty { it.groupValues[1] } }

        private fun text(part: Part, depth: Int): String? {
            val type = part.headers["content-type"].orEmpty()
            val mime = type.substringBefore(';').trim().lowercase()
            if (mime.startsWith("multipart/")) {
                if (depth >= MAX_DEPTH) return null
                val boundary = param(type, "boundary") ?: return null
                return children(part.body, boundary).firstNotNullOfOrNull { text(split(it), depth + 1) }
            }
            if (mime.isNotEmpty() && mime != "text/plain") return null
            val bytes = decode(part.body, part.headers["content-transfer-encoding"].orEmpty().trim().lowercase())
            val charset = param(type, "charset")?.let { runCatching { Charset.forName(it) }.getOrNull() } ?: Charsets.UTF_8
            return String(bytes, charset).replace("\r\n", "\n")
        }

        private fun children(body: String, boundary: String): List<String> {
            val delimiter = Regex("(?m)^--${Regex.escape(boundary)}(--)?[ \t]*\r?$")
            val result = mutableListOf<String>()
            var start: Int? = null
            for (m in delimiter.findAll(body)) {
                start?.let { result += body.substring(it, m.range.first).removeSuffix("\n").removeSuffix("\r") }
                if (m.groupValues[1] == "--") break
                start = (m.range.last + 1).let { if (body.startsWith("\r\n", it)) it + 2 else if (body.startsWith("\n", it)) it + 1 else it }
            }
            return result
        }

        private fun decode(body: String, encoding: String): ByteArray {
            val bytes = body.toByteArray(Charsets.ISO_8859_1)
            return when (encoding) {
                "base64" -> runCatching { Base64.getMimeDecoder().decode(bytes) }.getOrDefault(bytes)
                "quoted-printable" -> quotedPrintable(body)
                else -> bytes
            }
        }

        private fun quotedPrintable(s: String): ByteArray {
            val text = s.replace(Regex("=\r?\n"), "")
            val out = java.io.ByteArrayOutputStream()
            var i = 0
            while (i < text.length) {
                val c = text[i]
                val hex = if (c == '=' && i + 2 < text.length) text.substring(i + 1, i + 3).toIntOrNull(16) else null
                if (hex != null) {
                    out.write(hex)
                    i += 3
                } else {
                    out.write(c.code)
                    i++
                }
            }
            return out.toByteArray()
        }
    }
}
