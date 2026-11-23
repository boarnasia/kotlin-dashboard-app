package io.github.boarnasia.dashboard.mail

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test

class MimeTextTest {
    private fun parse(s: String) = MimeText.parse(s.toByteArray(Charsets.UTF_8))

    @Test
    fun `base64 の本文と折り返したヘッダーを読む`() {
        val m = parse(FakeMailpit.RAW)

        m.header("x-tags") shouldBe "mypage, slot-1, member-registered"
        m.header("Message-ID") shouldBe "<member-registered.${FakeMailpit.PUBLIC_ID}@kotlin-sample.invalid>"
        m.text shouldBe "試験 花子 様\n\n会員登録が完了しました。\n会員番号: M-000012\n"
    }

    @Test
    fun `quoted-printable と charset`() {
        val qp = "Content-Type: text/plain; charset=\"ISO-8859-1\"\nContent-Transfer-Encoding: quoted-printable\n\nCaf=E9 =\nau lait\n"
        MimeText.parse(qp.toByteArray(Charsets.ISO_8859_1)).text shouldBe "Café au lait\n"
    }

    @Test
    fun `8bit で Content-Type が無いものは UTF-8 の text とする`() {
        parse("Subject: x\n\n日本語の本文\n").text shouldBe "日本語の本文\n"
    }

    @Test
    fun `multipart は入れ子もたどり最初の text plain を返す`() {
        val raw = """
            |Content-Type: multipart/mixed; boundary=outer
            |
            |preamble
            |--outer
            |Content-Type: multipart/alternative; boundary="inner"
            |
            |--inner
            |Content-Type: text/html; charset=UTF-8
            |
            |<p>html</p>
            |--inner
            |Content-Type: text/plain; charset=UTF-8
            |Content-Transfer-Encoding: 8bit
            |
            |本文です
            |--inner--
            |--outer
            |Content-Type: application/pdf
            |
            |xxx
            |--outer--
            |epilogue
        """.trimMargin()

        parse(raw).text shouldBe "本文です"
    }

    @Test
    fun `text の部分が無ければ null`() {
        parse("Content-Type: text/html\n\n<p>x</p>").text shouldBe null
        parse("Content-Type: multipart/mixed; boundary=b\n\n--b\nContent-Type: image/png\n\nxx\n--b--\n").text shouldBe null
    }
}
