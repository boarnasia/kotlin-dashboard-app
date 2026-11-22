package io.github.boarnasia.dashboard.cli

import io.github.boarnasia.dashboard.web.ApiException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test

class CliCommandsTest {
    @Test
    fun `実行できるのは決めた 11 個で staff-list は無い`() {
        CliCommands.all.map { it.id } shouldContainExactly listOf(
            "db-reset-seed", "db-migrate", "db-status", "db-reset", "seed-all", "user-list", "item-list", "order-list", "notice-list", "notice-visible", "stock-history",
        )
        CliCommands.all.filter { it.requiresConfirm }.map { it.id } shouldContainExactly listOf("db-reset-seed", "db-reset")
        shouldThrow<ApiException> { CliCommands.find("staff-list") }.code shouldBe "UNKNOWN_COMMAND"
        shouldThrow<ApiException> { CliCommands.find("user-suspend") }.code shouldBe "UNKNOWN_COMMAND"
    }

    @Test
    fun `DB と seed は引数を取らず actor を付けない`() {
        CliCommands.find("db-migrate").args(emptyMap()) shouldContainExactly listOf("db", "migrate", "--json")
        CliCommands.find("db-status").args(emptyMap()) shouldContainExactly listOf("db", "status", "--json")
        CliCommands.find("db-reset").args(emptyMap()) shouldContainExactly listOf("db", "reset", "--yes", "--json")
        CliCommands.find("seed-all").args(emptyMap()) shouldContainExactly listOf("seed", "all", "--json")
        CliCommands.find("seed-all").steps(emptyMap()) shouldContainExactly listOf(listOf("seed", "all", "--json"))
    }

    @Test
    fun `作り直して seed を入れるは db reset と seed all を続ける`() {
        val c = CliCommands.find("db-reset-seed")
        c.steps(emptyMap()) shouldContainExactly listOf(listOf("db", "reset", "--yes", "--json"), listOf("seed", "all", "--json"))
        c.writes shouldBe true
        c.group shouldBe "flow"
        shouldThrow<ApiException> { c.steps(mapOf("limit" to 1)) }.code shouldBe "BAD_PARAMS"
    }

    @Test
    fun `一覧は S-000006 で読み limit と offset を渡す`() {
        CliCommands.find("user-list").args(mapOf("limit" to 10, "offset" to "10")) shouldContainExactly
            listOf("user", "list", "--actor", "S-000006", "--limit", "10", "--offset", "10", "--json")
        CliCommands.find("order-list").args(emptyMap()) shouldContainExactly
            listOf("order", "list", "--actor", "S-000006", "--limit", "50", "--offset", "0", "--json")
        CliCommands.find("notice-visible").args(emptyMap()) shouldContainExactly
            listOf("notice", "visible", "--actor", "S-000006", "--json")
        CliCommands.find("stock-history").args(mapOf("item" to "I-000001")) shouldContainExactly
            listOf("stock", "history", "I-000001", "--actor", "S-000006", "--limit", "50", "--offset", "0", "--json")
    }

    @Test
    fun `誤った引数は BAD_PARAMS`() {
        val bad = listOf(
            "user-list" to mapOf("limit" to 501),
            "user-list" to mapOf("limit" to 0),
            "user-list" to mapOf("offset" to -1),
            "user-list" to mapOf("limit" to "10; rm"),
            "user-list" to mapOf("limit" to 1.5),
            "user-list" to mapOf("query" to "a"),
            "db-status" to mapOf("limit" to 1),
            "stock-history" to emptyMap(),
            "stock-history" to mapOf("item" to "I-000001; rm -rf ~"),
            "stock-history" to mapOf("item" to "M-000001"),
        )
        bad.forEach { (id, params) ->
            shouldThrow<ApiException> { CliCommands.find(id).args(params) }.code shouldBe "BAD_PARAMS"
        }
        CliCommands.find("user-list").args(mapOf("limit" to 500)).contains("500") shouldBe true
    }
}
