package io.github.boarnasia.dashboard.settings

import io.github.boarnasia.dashboard.DashboardApplication
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import org.springframework.boot.WebApplicationType
import org.springframework.boot.builder.SpringApplicationBuilder
import java.nio.file.Files
import java.nio.file.Path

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
}
