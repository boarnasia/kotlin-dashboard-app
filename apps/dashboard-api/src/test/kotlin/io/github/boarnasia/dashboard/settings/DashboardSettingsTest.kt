package io.github.boarnasia.dashboard.settings

import io.github.boarnasia.dashboard.web.ApiException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import org.springframework.mock.env.MockEnvironment
import java.nio.file.Files
import java.nio.file.Path
import java.time.Duration

class DashboardSettingsTest {
    @TempDir
    lateinit var dir: Path

    @Test
    fun `何も無ければ未設定で、seed の定義は既定の場所`() {
        val s = DashboardSettings.from(MockEnvironment(), dir)

        s.status().map { it.name to it.status } shouldContainExactly listOf(
            "CORE_CLI_PATH" to "missing", "CORE_DB_PATH" to "missing", "CORE_SEED_DIR" to "not_found",
        )
        s.seedDir shouldBe dir.resolve("../kotlin-cli-app/apps/cli/src/main/resources/seed").normalize()
        s.cliTimeout shouldBe Duration.ofSeconds(60)
        val e = shouldThrow<ApiException> { s.requireCli() }
        e.code shouldBe "SETTINGS_MISSING"
        e.status.value() shouldBe 503
        e.message shouldContain "CORE_CLI_PATH"
        shouldThrow<ApiException> { s.requireDbPath() }.message shouldContain "CORE_DB_PATH"
    }

    @Test
    fun `相対パスは基準のディレクトリから解決し、無いファイルは not_found で作らない`() {
        val env = MockEnvironment()
            .withProperty("CORE_CLI_PATH", "bin/core-cli")
            .withProperty("CORE_DB_PATH", "data/core.db")
            .withProperty("CORE_SEED_DIR", ".")
            .withProperty("CORE_CLI_TIMEOUT_SECONDS", "5")

        val s = DashboardSettings.from(env, dir)

        s.cliPath shouldBe dir.resolve("bin/core-cli")
        s.status().map { it.status } shouldContainExactly listOf("not_found", "not_found", "ok")
        s.cliTimeout shouldBe Duration.ofSeconds(5)
        shouldThrow<ApiException> { s.requireCli() }.code shouldBe "CLI_NOT_FOUND"
        shouldThrow<ApiException> { s.requireExistingDb() }.code shouldBe "CORE_DB_NOT_FOUND"
        Files.exists(dir.resolve("data/core.db")) shouldBe false
    }

    @Test
    fun `実行できないファイルは CLI として使わない`() {
        val file = Files.writeString(dir.resolve("core-cli"), "#!/bin/sh\n")
        val s = DashboardSettings.from(MockEnvironment().withProperty("CORE_CLI_PATH", file.toString()), dir)

        s.status()[0].status shouldBe "not_found"
        file.toFile().setExecutable(true)
        s.status()[0].status shouldBe "ok"
    }
}
