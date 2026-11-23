package io.github.boarnasia.dashboard.settings

import io.github.boarnasia.dashboard.DashboardApplication
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.junit.jupiter.api.io.TempDir
import org.springframework.boot.WebApplicationType
import org.springframework.boot.builder.SpringApplicationBuilder
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import java.nio.file.Files
import java.nio.file.Path

@ExtendWith(OutputCaptureExtension::class)
class DotEnvTest {
    @TempDir
    lateinit var dir: Path

    private fun start(vararg args: String) =
        SpringApplicationBuilder(DashboardApplication::class.java).web(WebApplicationType.NONE).run(*args)

    @Test
    fun `env を設定として読み、より優先される値があればそちらを使う`() {
        val env = Files.writeString(dir.resolve(".env"), "# コメント\nCORE_DB_PATH=${dir.resolve("a.db")}\nCORE_CLI_TIMEOUT_SECONDS=9\n")
        val import = "--spring.config.import=optional:file:$env[.properties]"

        start(import).use { ctx ->
            val s = ctx.getBean(DashboardSettingsProvider::class.java).settings
            s.dbPath shouldBe dir.resolve("a.db")
            s.cliTimeout.seconds shouldBe 9
        }
        // OS の環境変数はテストの中で変えられないので、同じく設定ファイルより優先されるコマンドラインの値で確かめる
        start(import, "--CORE_DB_PATH=${dir.resolve("b.db")}").use { ctx ->
            ctx.getBean(DashboardSettingsProvider::class.java).settings.dbPath shouldBe dir.resolve("b.db")
        }
    }

    @Test
    fun `env が無くても起動する`() {
        start("--spring.config.import=optional:file:${dir.resolve("none.env")}[.properties]").use { ctx ->
            ctx.getBean(DashboardSettingsProvider::class.java).settings.dbPath shouldBe null
        }
    }

    @Test
    fun `空白を含む ~ のパスを引用符なしで書くと、展開した絶対パスを使い、起動のログに出す`(output: CapturedOutput) {
        val env = Files.writeString(dir.resolve(".env"), "CORE_DB_PATH=~/Library/Application Support/kotlin-sample/slot9/core.db\n")
        val expected = Path.of(System.getProperty("user.home"), "Library", "Application Support", "kotlin-sample", "slot9", "core.db")

        start("--spring.config.import=optional:file:$env[.properties]").use { ctx ->
            ctx.getBean(DashboardSettingsProvider::class.java).settings.dbPath shouldBe expected
        }
        output.out shouldContain "core.db: $expected"
    }

    @Test
    fun `CORE_DB_PATH が未設定なら、未設定だと起動のログに出す`(output: CapturedOutput) {
        start("--spring.config.import=optional:file:${dir.resolve("none.env")}[.properties]").close()
        output.out shouldContain "CORE_DB_PATH が未設定"
    }
}
