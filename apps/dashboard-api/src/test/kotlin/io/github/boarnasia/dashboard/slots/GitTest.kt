package io.github.boarnasia.dashboard.slots

import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset

class GitTest {
    @TempDir
    lateinit var tmp: Path

    @Test
    fun `worktree の中から探しても主の worktree の隣を見る`() {
        val root = tmp.toRealPath()
        val main = GitRepos.init(root.resolve("kotlin-dashboard-app"))
        val wt = GitRepos.addWorktree(main, root.resolve("elsewhere/dash-wt"), "feature/x")

        val located = RepoLocator(Git(), wt.resolve("apps")).let { Files.createDirectories(wt.resolve("apps")); it.locate() }

        located.problem shouldBe null
        located.selfWorktree shouldBe wt
        located.reposDir shouldBe root
    }

    @Test
    fun `git でないディレクトリでは理由を返す`() {
        val located = RepoLocator(Git(), tmp).locate()

        located.problem shouldNotBe null
        located.reposDir shouldBe tmp.toAbsolutePath().parent
    }

    @Test
    fun `worktree の一覧は 10 秒の間使い回す`() {
        val main = GitRepos.init(tmp.toRealPath().resolve("repo"))
        var now = Instant.parse("2026-11-22T00:00:00Z")
        val clock = object : Clock() {
            override fun getZone() = ZoneOffset.UTC
            override fun withZone(zone: java.time.ZoneId?) = this
            override fun instant() = now
        }
        val lister = WorktreeLister(Git(), Duration.ofSeconds(10), clock)

        lister.list(main).getOrThrow().map { it.branch } shouldContainExactly listOf("main")
        GitRepos.addWorktree(main, tmp.toRealPath().resolve("repo-wt"), "b2")
        now = now.plusSeconds(9)
        lister.list(main).getOrThrow().size shouldBe 1
        now = now.plusSeconds(2)
        lister.list(main).getOrThrow().map { it.branch } shouldContainExactly listOf("main", "b2")
    }

    @Test
    fun `リポジトリが無いと失敗を返す`() {
        WorktreeLister(Git()).list(tmp.resolve("none")).isFailure shouldBe true
    }
}
