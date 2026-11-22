package io.github.boarnasia.dashboard.slots

import java.nio.file.Files
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

class GitException(message: String) : RuntimeException(message)

class Git(private val timeout: Duration = Duration.ofSeconds(5)) {
    fun run(dir: Path, vararg args: String): String {
        val process = try {
            ProcessBuilder(listOf("git", "-C", dir.toString()) + args)
                .redirectErrorStream(true)
                .apply { environment()["GIT_TERMINAL_PROMPT"] = "0" }
                .start()
        } catch (e: Exception) {
            throw GitException("git を起動できません: ${e.message}")
        }
        process.outputStream.close()
        val out = process.inputStream.bufferedReader().readText()
        if (!process.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS)) {
            process.destroyForcibly()
            throw GitException("git ${args.joinToString(" ")} が ${timeout.seconds} 秒で終わりませんでした")
        }
        if (process.exitValue() != 0) throw GitException("git ${args.joinToString(" ")} が失敗しました: ${out.trim().take(300)}")
        return out
    }
}

/**
 * 3 つのリポジトリは dashboard の主の worktree の隣にある。dashboard を別の worktree で動かしても同じ場所を見るため、
 * 作業ディレクトリの .. ではなく git の共通のディレクトリから主の worktree を求める。
 */
class RepoLocator(private val git: Git, private val selfDir: Path) {
    data class Located(val selfWorktree: Path, val reposDir: Path, val problem: String?)

    fun locate(): Located {
        val start = selfDir.toAbsolutePath().normalize()
        return try {
            val top = Path.of(git.run(start, "rev-parse", "--show-toplevel").trim())
            val common = Path.of(git.run(start, "rev-parse", "--path-format=absolute", "--git-common-dir").trim())
            Located(real(top), real(common).parent.parent, null)
        } catch (e: GitException) {
            Located(start, start.parent, e.message)
        }
    }

    private fun real(p: Path): Path = if (Files.exists(p)) p.toRealPath() else p
}

/** git の起動は 5 秒ごとの読み直しで 3 回ずつになるので、リポジトリごとに少しの間使い回す。 */
class WorktreeLister(private val git: Git, private val ttl: Duration = Duration.ofSeconds(10), private val clock: Clock = Clock.systemUTC()) {
    private data class Entry(val at: Instant, val result: Result<List<GitWorktree>>)

    private val cache = ConcurrentHashMap<Path, Entry>()

    fun list(repo: Path): Result<List<GitWorktree>> {
        val now = clock.instant()
        cache[repo]?.takeIf { Duration.between(it.at, now) < ttl }?.let { return it.result }
        val result = runCatching { WorktreePorcelain.parse(git.run(repo, "worktree", "list", "--porcelain")) }
        cache[repo] = Entry(now, result)
        return result
    }

    fun clear() = cache.clear()
}
