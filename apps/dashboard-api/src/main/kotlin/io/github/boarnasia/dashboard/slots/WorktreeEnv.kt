package io.github.boarnasia.dashboard.slots

import io.github.boarnasia.dashboard.settings.DashboardSettings
import io.github.boarnasia.dashboard.settings.InvalidLocalSlotException
import io.github.boarnasia.dashboard.settings.LocalSlot
import java.nio.file.Files
import java.nio.file.Path
import java.util.Properties

enum class DbKind(val key: String, val file: String, val envName: String) {
    CORE("core", "core.db", "CORE_DB_PATH"),
    MYPAGE("mypage", "mypage.db", "MYPAGE_DB_PATH"),
    ADMIN("admin", "admin.db", "ADMIN_DB_PATH"),
    ;

    val defaultPath: String get() = "./var/$file"
}

/** ADR 0007 のアプリの番号。ポートは 8{番号}0{N} と 5{番号}0{N}。 */
enum class SlotApp(val key: String, val number: Int, val repo: String, val dbs: List<DbKind>) {
    MYPAGE("mypage", 1, "kotlin-mypage-app", listOf(DbKind.CORE, DbKind.MYPAGE)),
    ADMIN("admin", 2, "kotlin-admin-app", listOf(DbKind.CORE, DbKind.ADMIN)),
    DASHBOARD("dashboard", 3, "kotlin-dashboard-app", listOf(DbKind.CORE)),
    ;

    fun apiPort(slot: Int) = 8000 + number * 100 + slot
    fun webPort(slot: Int) = 5000 + number * 100 + slot
    fun url(slot: Int) = "https://local$slot.kotlin-$key.yamashita109.com/"
}

data class SlotValue(val value: Int?, val raw: String?) {
    val valid: Boolean get() = value != null
}

data class DbLocation(val kind: DbKind, val path: Path, val source: String)

data class WorktreeConfig(val slot: SlotValue, val databases: List<DbLocation>)

/** ほかの worktree のプロセスの環境変数は知りようがないので、.env だけを見る（上原の判断）。 */
object WorktreeEnv {
    const val SOURCE_ENV = "env"
    const val SOURCE_DEFAULT = "default"

    // Spring の .env[.properties] と同じ解釈にするため、properties の形で読む
    fun read(worktree: Path): Properties {
        val file = worktree.resolve(".env")
        val props = Properties()
        if (Files.isRegularFile(file)) runCatching { Files.newBufferedReader(file).use { props.load(it) } }
        return props
    }

    fun slot(raw: String?): SlotValue = try {
        SlotValue(LocalSlot.parse(raw).number, raw)
    } catch (_: InvalidLocalSlotException) {
        SlotValue(null, raw)
    }

    fun config(app: SlotApp, worktree: Path): WorktreeConfig {
        val env = read(worktree)
        val dbs = app.dbs.map { kind ->
            val value = env.getProperty(kind.envName)?.trim()?.takeIf { it.isNotEmpty() }
            DbLocation(kind, DashboardSettings.resolve(worktree, value ?: kind.defaultPath), if (value != null) SOURCE_ENV else SOURCE_DEFAULT)
        }
        return WorktreeConfig(slot(env.getProperty(LocalSlot.NAME)), dbs)
    }

    /** 動いている dashboard は、環境変数での上書きも含めた自分の設定を使い、CLI の既定の対象と合わせる。 */
    fun selfConfig(worktree: Path, settings: DashboardSettings, slot: LocalSlot): WorktreeConfig {
        val db = settings.dbPath?.let { DbLocation(DbKind.CORE, it, SOURCE_ENV) }
            ?: DbLocation(DbKind.CORE, DashboardSettings.resolve(worktree, DbKind.CORE.defaultPath), SOURCE_DEFAULT)
        return WorktreeConfig(SlotValue(slot.number, slot.number.toString()), listOf(db))
    }
}
