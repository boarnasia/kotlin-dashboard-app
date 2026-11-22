package io.github.boarnasia.dashboard.slots

import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import java.nio.file.Path

class WorktreePorcelainTest {
    @Test
    fun `ブランチ・detached・prunable を読む`() {
        val text = """
            |worktree /repos/kotlin-mypage-app
            |HEAD 016d786db9d1b28f86681224296f1d467d545b76
            |branch refs/heads/main
            |
            |worktree /repos/kotlin-mypage-app-wt/points
            |HEAD 1111111111111111111111111111111111111111
            |branch refs/heads/feature/points
            |locked
            |
            |worktree /repos/kotlin-mypage-app-wt/detached
            |HEAD 2222222222222222222222222222222222222222
            |detached
            |
            |worktree /repos/kotlin-mypage-app-wt/gone
            |HEAD 3333333333333333333333333333333333333333
            |branch refs/heads/old
            |prunable gitdir file points to non-existent location
            |""".trimMargin()

        val list = WorktreePorcelain.parse(text)

        list.map { it.path } shouldContainExactly listOf(
            Path.of("/repos/kotlin-mypage-app"), Path.of("/repos/kotlin-mypage-app-wt/points"),
            Path.of("/repos/kotlin-mypage-app-wt/detached"), Path.of("/repos/kotlin-mypage-app-wt/gone"),
        )
        list.map { it.branch } shouldContainExactly listOf("main", "feature/points", null, "old")
        list.map { it.detached } shouldContainExactly listOf(false, false, true, false)
        list.map { it.prunable } shouldContainExactly listOf(false, false, false, true)
        list[2].head shouldBe "2222222222222222222222222222222222222222"
    }

    @Test
    fun `bare の項目は除き、空の出力は空にする`() {
        WorktreePorcelain.parse("worktree /repos/x.git\nbare\n\nworktree /repos/x\nHEAD abc\nbranch refs/heads/main\n").map { it.branch } shouldContainExactly listOf("main")
        WorktreePorcelain.parse("") shouldBe emptyList()
    }
}
