package io.github.boarnasia.dashboard.seed

import io.github.boarnasia.dashboard.web.ApiException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldHaveSize
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files
import java.nio.file.Path

class SeedAccountsTest {
    @TempDir
    lateinit var dir: Path

    private val accounts = SeedAccounts(JsonMapper.builder().build())

    private fun write(staff: String, user: String) {
        Files.writeString(dir.resolve("staff.json"), staff)
        Files.writeString(dir.resolve("user.json"), user)
    }

    @Test
    fun `番号は定義の順に振り、bootstrap は全ての権限を持つ`() {
        write(
            """{"bootstrap":{"email":"a@example.com","name":"A","password":"demo-pass-1"},
               "staff":[{"email":"b@example.com","name":"B","password":"demo-pass-2","permissions":["order:read"]},
                        {"email":"c@example.com","name":"C","password":"demo-pass-3","permissions":[],"status":"suspended","suspendReason":"異動","unknown":1}]}""",
            """{"users":[{"email":"m1@example.com","name":"M1","password":"demo-pass-101"},
                         {"email":"m2@example.com","name":"M2","password":"demo-pass-102","status":"suspended"}]}""",
        )

        val list = accounts.read(dir)

        list.staff.map { it.displayNumber } shouldContainExactly listOf("S-000001", "S-000002", "S-000003")
        list.staff[0].permissions shouldBe SeedAccounts.ALL_PERMISSIONS
        list.staff[0].status shouldBe "active"
        list.staff[1].permissions shouldContainExactly listOf("order:read")
        list.staff[2].status shouldBe "suspended"
        list.staff[2].suspendReason shouldBe "異動"
        list.users.map { it.displayNumber to it.status } shouldContainExactly listOf("M-000001" to "active", "M-000002" to "suspended")
        list.users[1].suspendReason shouldBe null
        list.notes shouldHaveSize 2
        list.notes[0] shouldContain "空の core.db に seed all"
        list.notes[1] shouldContain "作り直していない"
    }

    @Test
    fun `定義が無い・読めないときは断る`() {
        shouldThrow<ApiException> { accounts.read(dir) }.code shouldBe "SEED_NOT_FOUND"
        write("{", "{}")
        shouldThrow<ApiException> { accounts.read(dir) }.code shouldBe "SEED_INVALID"
        write("""{"bootstrap":{"name":"A"},"staff":[]}""", """{"users":[]}""")
        shouldThrow<ApiException> { accounts.read(dir) }.code shouldBe "SEED_INVALID"
    }

    @Test
    fun `同梱の定義を読む`() {
        val bundled = Path.of("../../../kotlin-cli-app/apps/cli/src/main/resources/seed").toAbsolutePath().normalize()
        assumeTrue(Files.isDirectory(bundled), "kotlin-cli-app が隣に無い")

        val list = accounts.read(bundled)

        list.staff shouldHaveSize 7
        list.users shouldHaveSize 10
        list.staff[0].let { listOf(it.displayNumber, it.email, it.password) } shouldContainExactly listOf("S-000001", "admin@example.com", "demo-pass-001")
        list.staff[5].let { Triple(it.displayNumber, it.email, it.permissions) } shouldBe Triple("S-000006", "dashboard@example.com", listOf("member:read", "order:read"))
        list.staff[6].status shouldBe "suspended"
        list.users[9].let { Triple(it.displayNumber, it.status, it.suspendReason) } shouldBe Triple("M-000010", "suspended", "テスト用に停止")
    }
}
