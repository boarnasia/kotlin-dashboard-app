package io.github.boarnasia.dashboard.slots

import java.net.InetSocketAddress
import java.net.Socket
import java.time.Duration
import java.util.concurrent.Executors

/** HTTP で叩くと起動中の api のログを汚し Host の確認で 403 にもなるので、TCP の接続だけで確かめる。 */
class PortProbe(
    private val timeout: Duration = Duration.ofMillis(200),
    private val host: String = "127.0.0.1",
) {
    fun listening(port: Int): Boolean = try {
        Socket().use { it.connect(InetSocketAddress(host, port), timeout.toMillis().toInt()); true }
    } catch (_: Exception) {
        false
    }

    fun listening(ports: Collection<Int>): Map<Int, Boolean> {
        val unique = ports.distinct()
        Executors.newVirtualThreadPerTaskExecutor().use { executor ->
            val futures = unique.associateWith { port -> executor.submit<Boolean> { listening(port) } }
            return futures.mapValues { it.value.get() }
        }
    }
}
