package io.github.boarnasia.dashboard.slots

import java.nio.file.Path

data class GitWorktree(
    val path: Path,
    val head: String?,
    val branch: String?,
    val detached: Boolean,
    val prunable: Boolean,
)

/** git worktree list --porcelain の出力を読む。項目は空行で区切られ、1 行目が worktree <パス>。 */
object WorktreePorcelain {
    fun parse(text: String): List<GitWorktree> =
        text.split(Regex("\n\\s*\n")).mapNotNull { block ->
            val lines = block.lines().filter { it.isNotBlank() }
            val path = lines.firstOrNull { it.startsWith("worktree ") }?.removePrefix("worktree ") ?: return@mapNotNull null
            fun value(key: String) = lines.firstOrNull { it == key || it.startsWith("$key ") }
            if (value("bare") != null) return@mapNotNull null
            GitWorktree(
                path = Path.of(path),
                head = value("HEAD")?.removePrefix("HEAD ")?.trim(),
                branch = value("branch")?.removePrefix("branch ")?.trim()?.removePrefix("refs/heads/"),
                detached = value("detached") != null,
                prunable = value("prunable") != null,
            )
        }
}
