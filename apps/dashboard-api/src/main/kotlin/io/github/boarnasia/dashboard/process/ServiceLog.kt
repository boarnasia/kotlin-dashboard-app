package io.github.boarnasia.dashboard.process

import java.time.Instant

/** ログは画面に出し、利用者がそのまま人に見せることもあるので、溜める前に伏せる。 */
object LogSanitizer {
    private val ANSI = Regex("\u001B\\[[0-9;?]*[ -/]*[@-~]|\u001B[@-Z\\\\-_]")
    private val CONTROL = Regex("[\u0000-\u0008\u000B-\u001F\u007F]")
    private val SECRET_ASSIGN = Regex(
        "(?i)\\b([A-Za-z0-9_.-]*(?:password|passwd|pwd|secret|token|api[_-]?key|credential|private[_-]?key|session[_-]?id|cookie|authorization)[A-Za-z0-9_.-]*)(\\s*[:=]\\s*)(\"[^\"]*\"|'[^']*'|\\S+)",
    )
    private val BEARER = Regex("(?i)\\b(bearer|basic)\\s+[A-Za-z0-9._~+/=-]{8,}")
    private val URL_CREDENTIALS = Regex("://[^/\\s:@]+:[^/\\s@]+@")
    private val EMAIL = Regex("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}")
    private val JWT = Regex("\\beyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}")
    // パスの区切り（例 github-com-boarnasia-kotlin-dashboard-app）を伏せないよう、/ を含めず、数字と英字の両方を含むものだけにする
    private val LONG_TOKEN = Regex("\\b(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{40,}")

    fun clean(line: String, home: String = System.getProperty("user.home")): String {
        var s = line.replace(ANSI, "").replace(CONTROL, "")
        s = s.replace(JWT, "***")
        s = s.replace(BEARER) { "${it.groupValues[1]} ***" }
        s = s.replace(SECRET_ASSIGN) { "${it.groupValues[1]}${it.groupValues[2]}***" }
        s = s.replace(URL_CREDENTIALS, "://***@")
        s = s.replace(EMAIL, "***@***")
        s = s.replace(LONG_TOKEN, "***")
        // ユーザー名を出さないため
        if (home.length > 1) s = s.replace(home, "~")
        return if (s.length > MAX_LINE) s.take(MAX_LINE) + "…" else s
    }

    const val MAX_LINE = 2000
}

/** 1 回の起動のログ。古い行から捨てる。 */
class ServiceLog(val runId: String, val command: String, private val maxLines: Int = 500) {
    private val lines = ArrayDeque<String>()
    private var dropped = 0

    @Volatile
    var updatedAt: Instant = Instant.now()
        private set

    @Synchronized
    fun append(raw: String) {
        lines.addLast(LogSanitizer.clean(raw))
        while (lines.size > maxLines) {
            lines.removeFirst()
            dropped++
        }
        updatedAt = Instant.now()
    }

    fun note(message: String) = append("[dashboard] $message")

    @Synchronized
    fun snapshot(): Pair<List<String>, Boolean> = lines.toList() to (dropped > 0)

    @Synchronized
    fun tail(n: Int): List<String> = lines.toList().takeLast(n)
}
