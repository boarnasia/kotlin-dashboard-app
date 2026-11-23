package io.github.boarnasia.dashboard.slots

import io.github.boarnasia.dashboard.settings.DashboardSettingsProvider
import io.github.boarnasia.dashboard.settings.LocalSlot
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import org.springframework.mock.env.MockEnvironment
import java.nio.file.Files
import java.nio.file.Path

class SlotScannerTest {
    @TempDir
    lateinit var tmp: Path

    private fun scanner(selfDir: Path, coreDb: Path? = null): SlotScanner {
        val env = MockEnvironment().apply { coreDb?.let { setProperty("CORE_DB_PATH", it.toString()) } }
        return SlotScanner(DashboardSettingsProvider(env), LocalSlot(1), selfDir.toString())
    }

    @Test
    fun `3 つのリポジトリの worktree と slot と DB と警告を返す`() {
        val root = tmp.toRealPath()
        val dash = GitRepos.init(root.resolve("kotlin-dashboard-app"), "LOCAL_SLOT=1\n")
        val mypage = GitRepos.init(root.resolve("kotlin-mypage-app"), "LOCAL_SLOT=1\nMYPAGE_DB_PATH=./data/m.db\n")
        GitRepos.addWorktree(mypage, root.resolve("kotlin-mypage-app-wt/points"), "feature/points", "LOCAL_SLOT=1\n")
        GitRepos.addWorktree(mypage, root.resolve("kotlin-mypage-app-wt/two"), "feature/two", "LOCAL_SLOT=2\n")
        GitRepos.init(root.resolve("kotlin-admin-app"), "LOCAL_SLOT=6\n")
        val coreDb = Files.createDirectories(dash.resolve("var")).resolve("core.db")

        val view = scanner(dash, coreDb).scan()

        view.self.worktreePath shouldBe dash.toString()
        view.worktrees.map { Triple(it.app, it.branch, it.slot) } shouldContainExactly listOf(
            Triple("mypage", "main", 1), Triple("mypage", "feature/points", 1), Triple("mypage", "feature/two", 2),
            Triple("admin", "main", null), Triple("dashboard", "main", 1),
        )
        view.worktrees.map { it.main } shouldContainExactly listOf(true, false, false, true, true)
        view.worktrees.first { it.app == "admin" }.let {
            it.slotValid shouldBe false
            it.slotRaw shouldBe "6"
            it.api shouldBe null
            it.databases.map { d -> d.kind } shouldContainExactly listOf("core", "admin")
        }
        view.worktrees[2].let {
            it.api?.port shouldBe 8102
            it.web?.port shouldBe 5102
            it.url shouldBe "https://local2.kotlin-mypage.yamashita109.com/"
        }
        view.worktrees[0].databases.map { it.path to it.source } shouldContainExactly listOf(
            mypage.resolve("var/core.db").toString() to "default", mypage.resolve("data/m.db").toString() to "env",
        )
        view.worktrees.last().let {
            it.self shouldBe true
            it.databases.single().path shouldBe coreDb.toString()
        }
        view.warnings.map { it.code } shouldContainExactly listOf("DUPLICATE_SLOT")
        view.warnings.single().let {
            it.app shouldBe "mypage"
            it.slot shouldBe 1
            it.paths shouldContainExactlyInAnyOrder listOf(mypage.toString(), root.resolve("kotlin-mypage-app-wt/points").toString())
        }
        view.caddy.port shouldBe 443
        Files.exists(coreDb) shouldBe false
        Files.exists(mypage.resolve("var")) shouldBe false
    }

    @Test
    fun `リポジトリが無いアプリは空にして警告を出す`() {
        val root = tmp.toRealPath()
        val dash = GitRepos.init(root.resolve("kotlin-dashboard-app"))
        GitRepos.init(root.resolve("kotlin-mypage-app"))

        val view = scanner(dash).scan()

        view.worktrees.map { it.app } shouldContainExactly listOf("mypage", "dashboard")
        view.warnings.single().let {
            it.code shouldBe "REPO_NOT_FOUND"
            it.paths shouldContainExactly listOf(root.resolve("kotlin-admin-app").toString())
        }
        view.apps.map { it.found } shouldContainExactly listOf(true, false, true)
    }

    @Test
    fun `DB は ID で引け、パスや知らない ID では引けない`() {
        val root = tmp.toRealPath()
        val dash = GitRepos.init(root.resolve("kotlin-dashboard-app"))
        val admin = GitRepos.init(root.resolve("kotlin-admin-app"))
        val s = scanner(dash)
        val view = s.scan()
        val adminDb = view.worktrees.first { it.app == "admin" }.databases.first { it.kind == "admin" }

        s.findDb(adminDb.id)?.path shouldBe admin.resolve("var/admin.db")
        s.findDb("../../etc/passwd") shouldBe null
        s.findDb("admin-0000000000-admin") shouldBe null
        s.selfCoreDb()?.path shouldBe dash.resolve("var/core.db")

        val later = GitRepos.addWorktree(admin, root.resolve("kotlin-admin-app-wt/new"), "new")
        s.findDb(DbIds.of(SlotApp.ADMIN, later, DbKind.ADMIN)) shouldNotBe null
        scanner(dash).scan().worktrees.first { it.app == "admin" }.databases.first().id shouldBe view.worktrees.first { it.app == "admin" }.databases.first().id
    }

    @Test
    fun `Mailpit の SMTP と画面のポートを確かめる`() {
        val dash = GitRepos.init(tmp.toRealPath().resolve("kotlin-dashboard-app"))

        val view = scanner(dash).scan()

        view.mailpit.smtp.port shouldBe 1025
        view.mailpit.web.port shouldBe 8025
    }

    @Test
    fun `シンボリックリンクで同じファイルを指す core の DB は実体のパスが同じになる`() {
        val root = tmp.toRealPath()
        val shared = Files.createDirectories(root.resolve("shared/slot1"))
        Files.createSymbolicLink(root.resolve("link"), root.resolve("shared"))
        val dash = GitRepos.init(root.resolve("kotlin-dashboard-app"), "LOCAL_SLOT=1\n")
        val mypage = GitRepos.init(root.resolve("kotlin-mypage-app"), "LOCAL_SLOT=1\nCORE_DB_PATH=${root.resolve("link/slot1/core.db")}\n")
        val admin = GitRepos.init(root.resolve("kotlin-admin-app"), "LOCAL_SLOT=1\nCORE_DB_PATH=${shared.resolve("core.db")}\n")

        val view = scanner(dash, shared.resolve("core.db")).scan()

        val core = view.worktrees.associate { it.app to it.databases.first { d -> d.kind == "core" } }
        core.getValue("mypage").path shouldBe root.resolve("link/slot1/core.db").toString()
        core.values.map { it.realPath }.distinct() shouldContainExactly listOf(shared.resolve("core.db").toString())
        core.getValue("mypage").exists shouldBe false
        view.worktrees.first { it.app == "admin" }.databases.first { it.kind == "admin" }.realPath shouldBe admin.resolve("var/admin.db").toString()
        mypage shouldNotBe admin
    }
}
