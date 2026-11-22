package io.github.boarnasia.dashboard.slots

import java.nio.file.Files
import java.nio.file.Path
import java.util.concurrent.TimeUnit

/** テストで一時ディレクトリに、主の worktree と別の worktree を持つ本物の git のリポジトリを作る。 */
object GitRepos {
    fun git(dir: Path, vararg args: String) {
        val p = ProcessBuilder(listOf("git", "-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "init.defaultBranch=main", "-C", dir.toString()) + args)
            .redirectErrorStream(true).start()
        val out = p.inputStream.bufferedReader().readText()
        check(p.waitFor(30, TimeUnit.SECONDS) && p.exitValue() == 0) { "git ${args.joinToString(" ")}: $out" }
    }

    fun init(dir: Path, env: String? = null): Path {
        Files.createDirectories(dir)
        git(dir, "init", "-q")
        git(dir, "commit", "-q", "--allow-empty", "-m", "init")
        env?.let { Files.writeString(dir.resolve(".env"), it) }
        return dir
    }

    fun addWorktree(repo: Path, path: Path, branch: String, env: String? = null): Path {
        git(repo, "worktree", "add", "-q", "-b", branch, path.toString())
        env?.let { Files.writeString(path.resolve(".env"), it) }
        return path
    }
}
