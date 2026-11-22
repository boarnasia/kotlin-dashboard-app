package io.github.boarnasia.dashboard.slots

import io.github.boarnasia.dashboard.settings.DashboardSettings
import io.github.boarnasia.dashboard.settings.LocalSlot
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.time.Duration

class WorktreeEnvTest {
    @TempDir
    lateinit var wt: Path

    @Test
    fun `env が無ければ slot 1 で DB は既定のパス`() {
        val c = WorktreeEnv.config(SlotApp.ADMIN, wt)

        c.slot shouldBe SlotValue(1, null)
        c.databases.map { Triple(it.kind, it.path, it.source) } shouldContainExactly listOf(
            Triple(DbKind.CORE, wt.resolve("var/core.db"), "default"),
            Triple(DbKind.ADMIN, wt.resolve("var/admin.db"), "default"),
        )
    }

    @Test
    fun `LOCAL_SLOT の値`() {
        WorktreeEnv.slot("6") shouldBe SlotValue(null, "6")
        WorktreeEnv.slot("01").valid shouldBe false
        WorktreeEnv.slot("abc").valid shouldBe false
        WorktreeEnv.slot(" 2 ") shouldBe SlotValue(2, " 2 ")
        WorktreeEnv.slot("") shouldBe SlotValue(1, "")
    }

    @Test
    fun `env のパスは worktree の根と HOME から解き、書いていない DB は既定にする`() {
        Files.writeString(wt.resolve(".env"), "LOCAL_SLOT=2\nCORE_DB_PATH=~/x/core.db\nMYPAGE_DB_PATH=./data/m.db\n")

        val c = WorktreeEnv.config(SlotApp.MYPAGE, wt)

        c.slot shouldBe SlotValue(2, "2")
        c.databases.map { it.path to it.source } shouldContainExactly listOf(
            Path.of(System.getProperty("user.home"), "x/core.db") to "env",
            wt.resolve("data/m.db") to "env",
        )
        Files.writeString(wt.resolve(".env"), "LOCAL_SLOT=6\n")
        WorktreeEnv.config(SlotApp.ADMIN, wt).let {
            it.slot shouldBe SlotValue(null, "6")
            it.databases[1].source shouldBe "default"
        }
    }

    @Test
    fun `動いている dashboard は自分の設定を使う`() {
        Files.writeString(wt.resolve(".env"), "LOCAL_SLOT=4\nCORE_DB_PATH=./var/from-env-file.db\n")
        val settings = DashboardSettings(null, Path.of("/elsewhere/override.db"), wt, Duration.ofSeconds(60))

        val c = WorktreeEnv.selfConfig(wt, settings, LocalSlot(1))

        c.slot.value shouldBe 1
        c.databases.single().path shouldBe Path.of("/elsewhere/override.db")
        WorktreeEnv.selfConfig(wt, settings.copy(dbPath = null), LocalSlot(1)).databases.single().source shouldBe "default"
    }
}
