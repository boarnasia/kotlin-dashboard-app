package io.github.boarnasia.dashboard.settings

import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.mock.env.MockEnvironment

class LocalSlotTest {
    @Test
    fun `未設定と空と空白だけは 1`() {
        listOf(null, "", "  ").forEach { LocalSlot.parse(it).number shouldBe 1 }
    }

    @Test
    fun `前後の空白は外す`() {
        LocalSlot.parse(" 2 ").number shouldBe 2
        LocalSlot.parse("3").number shouldBe 3
        LocalSlot.parse("5").number shouldBe 5
    }

    @Test
    fun `1 から 5 の 1 文字でなければ止める`() {
        listOf("0", "6", "01", "abc", "1.5", "-1", "１").forEach { value ->
            shouldThrow<InvalidLocalSlotException> { LocalSlot.parse(value) }.message shouldBe "LOCAL_SLOT は 1〜5 にしてください（今の値: $value）"
        }
    }

    @Test
    fun `slot からポートとホスト名と許す Host を求める`() {
        val slot = LocalSlot.parse("2")
        slot.apiPort shouldBe 8302
        slot.webPort shouldBe 5302
        slot.hostname shouldBe "local2.kotlin-dashboard.yamashita109.com"
        slot.allowedHosts shouldContainExactlyInAnyOrder listOf(
            "local2.kotlin-dashboard.yamashita109.com", "127.0.0.1:8302", "localhost:8302", "127.0.0.1:5302", "localhost:5302",
        )
    }

    @Test
    fun `Environment から読む`() {
        LocalSlot.from(MockEnvironment()).number shouldBe 1
        LocalSlot.from(MockEnvironment().withProperty("LOCAL_SLOT", "4")).number shouldBe 4
    }
}
