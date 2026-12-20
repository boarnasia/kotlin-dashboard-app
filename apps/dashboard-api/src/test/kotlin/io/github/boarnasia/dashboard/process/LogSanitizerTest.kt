package io.github.boarnasia.dashboard.process

import io.github.boarnasia.dashboard.slots.SlotApp
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.kotest.matchers.string.shouldNotContain
import org.junit.jupiter.api.Test
import java.nio.file.Path

class LogSanitizerTest {
    private fun clean(s: String) = LogSanitizer.clean(s, "/Users/someone")

    @Test
    fun `パスワード・トークン・メール・URL の認証情報・ホームのパスを伏せる`() {
        clean("Using generated security password: 1b2c3d4e") shouldBe "Using generated security password: ***"
        clean("spring.datasource.password=hunter2 next") shouldBe "spring.datasource.password=*** next"
        clean("API_TOKEN=\"abc def\"") shouldBe "API_TOKEN=***"
        clean("Authorization: Bearer abcdefghijkl") shouldNotContain "abcdefghijkl"
        clean("login member01@example.com ok") shouldBe "login ***@*** ok"
        clean("jdbc:postgresql://user:pass@db/x") shouldBe "jdbc:postgresql://***@db/x"
        clean("token eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2QT4f") shouldNotContain "eyJ"
        clean("at /Users/someone/dev/app/build") shouldBe "at ~/dev/app/build"
        clean("\u001B[32mVITE\u001B[0m ready") shouldBe "VITE ready"
        clean("ab ".repeat(1000)).length shouldBe LogSanitizer.MAX_LINE + 1
    }

    @Test
    fun `普通の行とパスは変えない`() {
        val line = "Tomcat started on port 8101 (http) with context path '/' in ~/dev/kotlin-mypage-app/apps/mypage-api/build/classes"
        clean(line) shouldBe line
        clean("Local:   http://127.0.0.1:5101/") shouldBe "Local:   http://127.0.0.1:5101/"
        val onlook = "core.db: /tmp/workspaces/github-com-boarnasia-kotlin-dashboard-app/copper-osprey/var/core.db"
        clean(onlook) shouldBe onlook
        clean("key 3f9a1c0e7b2d4a6f8e1c3b5d7f9a2c4e6b8d0f1a2b") shouldBe "key ***"
    }

    @Test
    fun `ログは古い行から捨て、伏せてから溜める`() {
        val log = ServiceLog("run-1", "npm run dev", maxLines = 2)
        log.append("a password=x")
        log.append("b")
        log.append("c")
        val (lines, truncated) = log.snapshot()
        lines shouldContainExactly listOf("b", "c")
        truncated shouldBe true
        ServiceLog("run-2", "x").apply { append("password=secret") }.snapshot().first.single() shouldNotContain "secret"
    }

    @Test
    fun `サービスの ID と固定のコマンド`() {
        ServiceCommands.parse("mypage.api") shouldBe (SlotApp.MYPAGE to ServiceKind.API)
        ServiceCommands.parse("admin.web") shouldBe (SlotApp.ADMIN to ServiceKind.WEB)
        ServiceCommands.parse("dashboard.api") shouldBe (SlotApp.DASHBOARD to ServiceKind.API)
        listOf("mypage", "mypage.db", "x.api", "mypage.api.x", "").forEach { ServiceCommands.parse(it) shouldBe null }

        val wt = Path.of("/repos/kotlin-mypage-app-wt/my slot")
        ServiceCommands.launch(SlotApp.MYPAGE, ServiceKind.API, wt, "npm").command shouldContainExactly
            listOf("/repos/kotlin-mypage-app-wt/my slot/gradlew", "--no-daemon", "--console=plain", ":apps:mypage-api:bootRun")
        ServiceCommands.launch(SlotApp.ADMIN, ServiceKind.API, wt, "npm").command.last() shouldBe "bootRun"
        ServiceCommands.launch(SlotApp.ADMIN, ServiceKind.WEB, wt, "npm").let {
            it.command shouldContainExactly listOf("npm", "run", "dev")
            it.dir shouldBe wt.resolve("apps/admin-web")
        }
        ServiceKey(SlotApp.ADMIN, 2, ServiceKind.WEB).port shouldBe 5202
    }

    @Test
    fun `dashboard の LOCAL_SLOT や DB のパスを子に渡さない`() {
        val env = mutableMapOf("PATH" to "/bin", "LOCAL_SLOT" to "4", "CORE_DB_PATH" to "/x", "MYPAGE_DB_PATH" to "/y", "SPRING_PROFILES_ACTIVE" to "a", "HOME" to "/h")
        ServiceCommands.scrub(env)
        env.keys.sorted() shouldContainExactly listOf("FORCE_COLOR", "HOME", "NO_COLOR", "PATH")
        env.toString() shouldContain "NO_COLOR=1"
    }
}
