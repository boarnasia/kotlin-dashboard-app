package io.github.boarnasia.dashboard.slots

import io.github.boarnasia.dashboard.process.ProcessSupervisor
import io.github.boarnasia.dashboard.process.ServiceKey
import io.github.boarnasia.dashboard.process.ServiceKind
import io.github.boarnasia.dashboard.process.ServiceView
import io.github.boarnasia.dashboard.settings.DashboardSettingsProvider
import io.github.boarnasia.dashboard.settings.LocalSlot
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.nio.file.Files
import java.nio.file.Path
import java.time.Clock
import java.time.Instant

data class PortView(val port: Int, val listening: Boolean)
data class DbView(
    val id: String, val kind: String, val file: String, val path: String, val realPath: String,
    val source: String, val exists: Boolean, val modifiedAt: String?,
)
data class WorktreeView(
    val app: String, val path: String, val exists: Boolean, val main: Boolean, val self: Boolean,
    val branch: String?, val head: String?,
    val slot: Int?, val slotRaw: String?, val slotValid: Boolean,
    val api: PortView?, val web: PortView?, val url: String?,
    val databases: List<DbView>,
    val services: List<ServiceView> = emptyList(),
)
data class AppView(val app: String, val number: Int, val repo: String, val repoPath: String, val found: Boolean)
data class SelfView(val app: String, val slot: Int, val worktreePath: String)
data class SlotWarning(val code: String, val message: String, val app: String? = null, val slot: Int? = null, val paths: List<String> = emptyList())
data class MailpitPorts(val smtp: PortView, val web: PortView)
data class SlotsView(
    val checkedAt: String, val self: SelfView, val caddy: PortView, val mailpit: MailpitPorts,
    val apps: List<AppView>, val worktrees: List<WorktreeView>, val warnings: List<SlotWarning>,
)

/** DB のビューワーと CLI が、ID から引いた DB。 */
data class DbEntry(
    val id: String, val app: SlotApp, val kind: DbKind, val path: Path, val source: String,
    val worktreePath: Path, val slot: Int?, val branch: String?,
)

@Component
class SlotScanner(
    private val settings: DashboardSettingsProvider,
    private val localSlot: LocalSlot,
    // テストで一時ディレクトリのリポジトリを見せるため。bootRun の作業ディレクトリはリポジトリの根
    @Value("\${dashboard.self-dir:.}") selfDir: String,
    private val supervisor: ProcessSupervisor? = null,
) {
    private val git = Git()
    private val locator = RepoLocator(git, Path.of(selfDir))
    private val lister = WorktreeLister(git)
    private val probe = PortProbe()
    private val clock: Clock = Clock.systemUTC()

    private val located by lazy { locator.locate() }

    @Volatile
    private var entries: Map<String, DbEntry> = emptyMap()

    fun scan(): SlotsView {
        val loc = located
        val warnings = mutableListOf<SlotWarning>()
        loc.problem?.let { warnings += SlotWarning("GIT_FAILED", "dashboard の git のリポジトリを求められませんでした: $it", SlotApp.DASHBOARD.key) }

        data class Found(val app: SlotApp, val wt: GitWorktree, val main: Boolean, val self: Boolean, val config: WorktreeConfig)

        val apps = mutableListOf<AppView>()
        val found = mutableListOf<Found>()
        for (app in SlotApp.entries) {
            val repo = loc.reposDir.resolve(app.repo)
            val repoFound = Files.isDirectory(repo)
            apps += AppView(app.key, app.number, app.repo, repo.toString(), repoFound)
            val list = if (!repoFound) {
                warnings += SlotWarning("REPO_NOT_FOUND", "${app.repo} が $repo にありません", app.key, paths = listOf(repo.toString()))
                emptyList()
            } else {
                lister.list(repo).getOrElse {
                    warnings += SlotWarning("GIT_FAILED", "${app.repo} の worktree を読めませんでした: ${it.message}", app.key, paths = listOf(repo.toString()))
                    emptyList()
                }
            }
            val withSelf = if (app == SlotApp.DASHBOARD && list.none { same(it.path, loc.selfWorktree) }) {
                list + GitWorktree(loc.selfWorktree, null, null, detached = false, prunable = false)
            } else list
            withSelf.forEachIndexed { i, wt ->
                val self = app == SlotApp.DASHBOARD && same(wt.path, loc.selfWorktree)
                val config = if (self) WorktreeEnv.selfConfig(wt.path, settings.settings, localSlot) else WorktreeEnv.config(app, wt.path)
                found += Found(app, wt, i == 0 && list.isNotEmpty(), self, config)
            }
        }

        val ports = found.flatMap { f -> f.config.slot.value?.let { listOf(f.app.apiPort(it), f.app.webPort(it)) } ?: emptyList() } + CADDY_PORT + MAILPIT_SMTP_PORT + MAILPIT_WEB_PORT
        val listening = probe.listening(ports)

        val newEntries = linkedMapOf<String, DbEntry>()
        val worktrees = found.map { f ->
            val slot = f.config.slot.value
            val dbs = f.config.databases.map { db ->
                val id = DbIds.of(f.app, f.wt.path, db.kind)
                newEntries[id] = DbEntry(id, f.app, db.kind, db.path, db.source, f.wt.path, slot, f.wt.branch)
                DbView(id, db.kind.key, db.path.fileName.toString(), db.path.toString(), DbFiles.realPath(db.path).toString(), db.source, Files.isRegularFile(db.path), DbFiles.modifiedAt(db.path)?.toString())
            }
            WorktreeView(
                app = f.app.key, path = f.wt.path.toString(), exists = Files.isDirectory(f.wt.path) && !f.wt.prunable, main = f.main, self = f.self,
                branch = f.wt.branch, head = f.wt.head,
                slot = slot, slotRaw = f.config.slot.raw, slotValid = f.config.slot.valid,
                api = slot?.let { PortView(f.app.apiPort(it), listening.getValue(f.app.apiPort(it))) },
                web = slot?.let { PortView(f.app.webPort(it), listening.getValue(f.app.webPort(it))) },
                url = slot?.let { f.app.url(it) },
                databases = dbs,
                services = slot?.let { n ->
                    ServiceKind.entries.map { kind ->
                        val key = ServiceKey(f.app, n, kind)
                        supervisor?.view(key, listening.getValue(key.port))
                            ?: ServiceView(key.id, key.port, if (listening.getValue(key.port)) "on" else "off", false, listening.getValue(key.port), 0, null, null, false)
                    }
                } ?: emptyList(),
            )
        }
        entries = newEntries

        worktrees.filter { it.slot != null }.groupBy { it.app to it.slot!! }.filter { it.value.size > 1 }.forEach { (key, list) ->
            warnings += SlotWarning("DUPLICATE_SLOT", "${key.first} の slot ${key.second} に worktree が ${list.size} つあります。ポートがぶつかり、待ち受けがどちらのものかわかりません", key.first, key.second, list.map { it.path })
        }

        return SlotsView(
            checkedAt = Instant.now(clock).toString(),
            self = SelfView(SlotApp.DASHBOARD.key, localSlot.number, loc.selfWorktree.toString()),
            caddy = PortView(CADDY_PORT, listening.getValue(CADDY_PORT)),
            mailpit = MailpitPorts(PortView(MAILPIT_SMTP_PORT, listening.getValue(MAILPIT_SMTP_PORT)), PortView(MAILPIT_WEB_PORT, listening.getValue(MAILPIT_WEB_PORT))),
            apps = apps, worktrees = worktrees, warnings = warnings,
        )
    }

    /** 操作の直前に、worktree を足したり消したりした直後でも今の姿で確かめるため、使い回しを捨てて読む。 */
    fun freshScan(): SlotsView {
        lister.clear()
        return scan()
    }

    /** 知らない ID は、使い回しを捨てて 1 回だけ探し直す。worktree を足した直後に画面から選ばれることがあるため。 */
    fun findDb(id: String): DbEntry? {
        if (!DbIds.looksValid(id)) return null
        entries[id]?.let { return it }
        lister.clear()
        scan()
        return entries[id]
    }

    fun selfCoreDb(): DbEntry? {
        if (entries.isEmpty()) scan()
        return entries.values.firstOrNull { it.app == SlotApp.DASHBOARD && it.kind == DbKind.CORE && same(it.worktreePath, located.selfWorktree) }
    }

    private fun same(a: Path, b: Path): Boolean = real(a) == real(b)

    private fun real(p: Path): Path = if (Files.exists(p)) p.toRealPath() else p.toAbsolutePath().normalize()

    companion object {
        const val CADDY_PORT = 443

        // ops/compose.yaml の Mailpit
        const val MAILPIT_SMTP_PORT = 1025
        const val MAILPIT_WEB_PORT = 8025
    }
}

object DbFiles {
    /** 共有の core.db のディレクトリがまだ無いこともあるので、あるところまでの親を解いて残りを足す。 */
    fun realPath(path: Path): Path {
        val abs = path.toAbsolutePath().normalize()
        var existing: Path? = abs
        while (existing != null && !Files.exists(existing)) existing = existing.parent
        if (existing == null) return abs
        return existing.toRealPath().resolve(existing.relativize(abs))
    }

    /** WAL では書き込みが先に -wal に入り、DB のファイルの時刻が変わらないので、新しいほうを使う。 */
    fun modifiedAt(path: Path): Instant? {
        if (!Files.isRegularFile(path)) return null
        val main = Files.getLastModifiedTime(path).toInstant()
        val wal = path.resolveSibling(path.fileName.toString() + "-wal")
        val walTime = if (Files.isRegularFile(wal)) Files.getLastModifiedTime(wal).toInstant() else null
        return if (walTime != null && walTime.isAfter(main)) walTime else main
    }
}
