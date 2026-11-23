package io.github.boarnasia.dashboard.settings

import io.github.boarnasia.dashboard.web.ApiException
import org.slf4j.LoggerFactory
import org.springframework.core.env.Environment
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import java.nio.file.Files
import java.nio.file.Path
import java.time.Duration

data class DashboardSettings(
    val cliPath: Path?,
    val dbPath: Path?,
    val seedDir: Path,
    val cliTimeout: Duration,
) {
    fun requireCli(): Path {
        val path = cliPath ?: throw missing(CLI)
        if (!Files.isRegularFile(path) || !Files.isExecutable(path)) {
            throw ApiException(HttpStatus.SERVICE_UNAVAILABLE, "CLI_NOT_FOUND", "$CLI の $path に実行できるファイルがありません。installDist した core-cli の bin のファイルを指定してください")
        }
        return path
    }

    fun requireDbPath(): Path = dbPath ?: throw missing(DB)

    fun requireSeedDir(): Path {
        if (!Files.isDirectory(seedDir)) {
            throw ApiException(HttpStatus.SERVICE_UNAVAILABLE, "SEED_NOT_FOUND", "$SEED の $seedDir にディレクトリがありません")
        }
        return seedDir
    }

    fun status(): List<SettingStatus> = listOf(
        SettingStatus(CLI, cliPath?.toString(), when {
            cliPath == null -> "missing"
            Files.isRegularFile(cliPath) && Files.isExecutable(cliPath) -> "ok"
            else -> "not_found"
        }),
        SettingStatus(DB, dbPath?.toString(), when {
            dbPath == null -> "missing"
            Files.isRegularFile(dbPath) -> "ok"
            else -> "not_found"
        }),
        SettingStatus(SEED, seedDir.toString(), if (Files.isDirectory(seedDir)) "ok" else "not_found"),
    )

    private fun missing(name: String) =
        ApiException(HttpStatus.SERVICE_UNAVAILABLE, "SETTINGS_MISSING", "$name が設定されていません。リポジトリの根の .env か環境変数で指定してください")

    companion object {
        const val CLI = "CORE_CLI_PATH"
        const val DB = "CORE_DB_PATH"
        const val SEED = "CORE_SEED_DIR"
        const val TIMEOUT = "CORE_CLI_TIMEOUT_SECONDS"
        const val DEFAULT_SEED_DIR = "../kotlin-cli-app/apps/cli/src/main/resources/seed"

        fun from(env: Environment, baseDir: Path = Path.of("").toAbsolutePath()): DashboardSettings {
            fun path(name: String): Path? = env.getProperty(name)?.trim()?.takeIf { it.isNotEmpty() }?.let { resolve(baseDir, it) }
            return DashboardSettings(
                cliPath = path(CLI),
                dbPath = path(DB),
                seedDir = path(SEED) ?: resolve(baseDir, DEFAULT_SEED_DIR),
                cliTimeout = Duration.ofSeconds(env.getProperty(TIMEOUT)?.trim()?.toLongOrNull()?.takeIf { it > 0 } ?: 60),
            )
        }

        fun resolve(baseDir: Path, value: String): Path {
            val expanded = if (value == "~" || value.startsWith("~/")) System.getProperty("user.home") + value.substring(1) else value
            return baseDir.resolve(expanded).normalize().toAbsolutePath()
        }
    }
}

data class SettingStatus(val name: String, val value: String?, val status: String)

@Component
class DashboardSettingsProvider(env: Environment) {
    val settings: DashboardSettings = DashboardSettings.from(env)

    // 同じ slot のアプリが同じ core.db を共有しているかを、起動のログで確かめられるようにする
    init {
        val log = LoggerFactory.getLogger(javaClass)
        when (val db = settings.dbPath) {
            null -> log.info("core.db: ${DashboardSettings.DB} が未設定です")
            else -> log.info("core.db: {}{}", db, if (Files.isRegularFile(db)) "" else "（ファイルはまだありません）")
        }
    }
}
