package io.github.boarnasia.dashboard.process

import io.github.boarnasia.dashboard.slots.SlotApp
import java.nio.file.Path

enum class ServiceKind(val key: String) { API("api"), WEB("web") }

data class ServiceKey(val app: SlotApp, val slot: Int, val kind: ServiceKind) {
    val id: String get() = "${app.key}.${kind.key}"
    val port: Int get() = if (kind == ServiceKind.API) app.apiPort(slot) else app.webPort(slot)
}

/** 起動するコマンド。display はログの先頭に出す、ホームのパスを含まない形。 */
data class Launch(val command: List<String>, val dir: Path, val display: String, val required: Path)

/**
 * dashboard が起動できるのは、この固定のコマンドだけ。画面からはサービスの ID しか受け取らない。
 * dashboard 自身は、止めると画面ごと消えるので操作の対象にしない。
 */
object ServiceCommands {
    val OPERABLE_APPS = listOf(SlotApp.MYPAGE, SlotApp.ADMIN)

    fun parse(id: String): Pair<SlotApp, ServiceKind>? {
        val (app, kind) = id.split('.').takeIf { it.size == 2 } ?: return null
        return (SlotApp.entries.firstOrNull { it.key == app } ?: return null) to
            (ServiceKind.entries.firstOrNull { it.key == kind } ?: return null)
    }

    fun launch(app: SlotApp, kind: ServiceKind, worktree: Path, npm: String): Launch {
        require(app in OPERABLE_APPS) { "${app.key} は操作の対象ではありません" }
        return when (kind) {
            ServiceKind.API -> {
                // mypage は api と web が同じ Gradle のプロジェクトにあるので、api を名指しする（各リポジトリの README のとおり）
                val task = if (app == SlotApp.MYPAGE) ":apps:mypage-api:bootRun" else "bootRun"
                // デーモンに任せると bootRun のアプリが gradlew の子孫にならず、停止で後始末できないため
                val args = listOf("--no-daemon", "--console=plain", task)
                val gradlew = worktree.resolve("gradlew")
                Launch(listOf(gradlew.toString()) + args, worktree, "./gradlew ${args.joinToString(" ")}", gradlew)
            }
            ServiceKind.WEB -> {
                val dir = worktree.resolve("apps/${app.key}-web")
                Launch(listOf(npm, "run", "dev"), dir, "npm run dev", dir.resolve("package.json"))
            }
        }
    }

    /**
     * dashboard の環境変数がそのまま渡ると、OS の環境変数が .env より優先されるため、
     * 相手の worktree の LOCAL_SLOT や DB のパスが dashboard の値で上書きされる。
     */
    private val INHERITED_BLOCKLIST = Regex("^(LOCAL_SLOT|CORE_.*|MYPAGE_.*|ADMIN_.*|DASHBOARD_.*|SPRING_.*|SERVER_.*)$")

    fun scrub(env: MutableMap<String, String>) {
        env.keys.removeIf { INHERITED_BLOCKLIST.matches(it) }
        // 色の制御文字をログに残さないため
        env["NO_COLOR"] = "1"
        env["FORCE_COLOR"] = "0"
    }
}
