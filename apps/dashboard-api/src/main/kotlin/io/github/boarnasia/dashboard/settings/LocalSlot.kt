package io.github.boarnasia.dashboard.settings

import org.springframework.boot.diagnostics.AbstractFailureAnalyzer
import org.springframework.boot.diagnostics.FailureAnalysis
import org.springframework.boot.web.server.ConfigurableWebServerFactory
import org.springframework.boot.web.server.WebServerFactoryCustomizer
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.env.Environment

/** ADR 0007 の slot。dashboard のアプリの番号は 3。 */
data class LocalSlot(val number: Int) {
    val apiPort: Int get() = 8300 + number
    val webPort: Int get() = 5300 + number
    val hostname: String get() = "local$number.kotlin-dashboard.yamashita109.com"

    // Caddy はポートなしの Host を渡す。:443 付きは許さないと 3 つのアプリで決めている
    val allowedHosts: Set<String>
        get() = setOf(hostname) + listOf("127.0.0.1", "localhost").flatMap { listOf("$it:$apiPort", "$it:$webPort") }

    companion object {
        const val NAME = "LOCAL_SLOT"

        fun parse(value: String?): LocalSlot {
            val v = value?.trim().orEmpty()
            if (v.isEmpty()) return LocalSlot(1)
            if (v.length != 1 || v[0] !in '1'..'5') throw InvalidLocalSlotException("$NAME は 1〜5 にしてください（今の値: $value）")
            return LocalSlot(v[0] - '0')
        }

        fun from(env: Environment): LocalSlot = parse(env.getProperty(NAME))
    }
}

class InvalidLocalSlotException(message: String) : IllegalStateException(message)

/** 起動を止めた理由を、Bean の作成の失敗のスタックトレースに埋もれさせずに出す。 */
class InvalidLocalSlotFailureAnalyzer : AbstractFailureAnalyzer<InvalidLocalSlotException>() {
    override fun analyze(rootFailure: Throwable, cause: InvalidLocalSlotException) =
        FailureAnalysis(cause.message, "リポジトリの根の .env か環境変数の ${LocalSlot.NAME} を 1〜5 にするか、消して 1 にしてください。", cause)
}

@Configuration(proxyBeanMethods = false)
class LocalSlotConfig {
    @Bean
    fun localSlot(env: Environment): LocalSlot = LocalSlot.from(env)

    // application.properties の式では 8300 + N を書けないため
    @Bean
    fun localSlotPort(slot: LocalSlot) = WebServerFactoryCustomizer<ConfigurableWebServerFactory> { it.setPort(slot.apiPort) }
}
