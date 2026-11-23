package io.github.boarnasia.dashboard.mail

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test

class MailTagsTest {
    @Test
    fun `slot とアプリと種類はタグから、公開 ID は Message-ID から求める`() {
        val tags = listOf("member-registered", "mypage", "slot-1")
        val r = MailTags.read(tags, "member-registered.${FakeMailpit.PUBLIC_ID}@kotlin-sample.invalid")

        r shouldBe MailTags.Read(slot = 1, app = "mypage", kind = "member-registered", job = MailJob("member-registered-mail", FakeMailpit.PUBLIC_ID))
    }

    @Test
    fun `角括弧つきの Message-ID と注文確認メール`() {
        val r = MailTags.read(listOf("admin", "slot-5", "order-placed"), "<order-placed.D4351A3E-1486-4F89-A9B8-2FBBCF1A863F@kotlin-sample.invalid>")

        r.slot shouldBe 5
        r.app shouldBe "admin"
        r.job shouldBe MailJob("order-placed-mail", "D4351A3E-1486-4F89-A9B8-2FBBCF1A863F")
    }

    @Test
    fun `知らないタグや形の違う Message-ID は推し量らない`() {
        MailTags.read(listOf("test", "slot-6", "slot-1x"), "x@example.com") shouldBe MailTags.Read(null, null, null, null)
        // 種類は分かるが Message-ID の種類が違うので、対象は分からない
        MailTags.read(listOf("member-registered"), "order-placed.${FakeMailpit.PUBLIC_ID}@kotlin-sample.invalid").job shouldBe
            MailJob("member-registered-mail", null)
        MailTags.read(listOf("member-registered"), "member-registered.${FakeMailpit.PUBLIC_ID}@evil.example").job?.targetPublicId shouldBe null
    }
}
