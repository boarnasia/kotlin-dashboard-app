package io.github.boarnasia.dashboard.slots

import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import io.kotest.matchers.string.shouldNotContain
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.net.InetAddress
import java.net.ServerSocket
import java.nio.file.Path

class DbIdsAndPortsTest {
    @TempDir
    lateinit var tmp: Path

    @Test
    fun `同じパスなら同じ ID で、パスを含まない`() {
        val id = DbIds.of(SlotApp.MYPAGE, tmp, DbKind.CORE)

        id shouldBe DbIds.of(SlotApp.MYPAGE, tmp.resolve("x/.."), DbKind.CORE)
        id shouldNotBe DbIds.of(SlotApp.MYPAGE, tmp, DbKind.MYPAGE)
        id shouldNotBe DbIds.of(SlotApp.MYPAGE, tmp.resolve("other"), DbKind.CORE)
        id shouldNotContain tmp.fileName.toString()
        DbIds.looksValid(id) shouldBe true
        Regex("mypage-[0-9a-f]{10}-core").matches(id) shouldBe true
        DbIds.looksValid("../../etc/passwd") shouldBe false
    }

    @Test
    fun `開いたポートは待ち受け中、閉じたポートは待ち受けていない`() {
        val open = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        val closed = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1")).let { val p = it.localPort; it.close(); p }
        open.use {
            val probe = PortProbe()
            probe.listening(it.localPort) shouldBe true
            probe.listening(closed) shouldBe false
        }
    }

    @Test
    fun `届かない宛先は 1 秒以内に打ち切って待ち受けていないとする`() {
        // TEST-NET-1 は経路が無いので、ネットワークによっては打ち切りまで待たずにすぐ失敗する。そのため下限は見ない
        val started = System.nanoTime()

        val result = PortProbe(host = "192.0.2.1").listening(8101)

        result shouldBe false
        ((System.nanoTime() - started) / 1_000_000 < 1000) shouldBe true
    }

    @Test
    fun `30 個を並べて確かめても 1 秒かからない`() {
        val ports = (1..30).map { ServerSocket(0, 50, InetAddress.getByName("127.0.0.1")).let { s -> val p = s.localPort; s.close(); p } }
        val started = System.nanoTime()

        val result = PortProbe().listening(ports)

        result.values.all { !it } shouldBe true
        ((System.nanoTime() - started) / 1_000_000 < 1000) shouldBe true
    }
}
