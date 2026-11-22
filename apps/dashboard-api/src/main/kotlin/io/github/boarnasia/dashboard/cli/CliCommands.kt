package io.github.boarnasia.dashboard.cli

import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus

sealed interface ParamSpec {
    val name: String
    val required: Boolean

    data class IntRange(override val name: String, val min: Int, val max: Int?, val default: Int) : ParamSpec {
        override val required = false
    }

    data class Pattern(override val name: String, val regex: Regex, val example: String) : ParamSpec {
        override val required = true
    }
}

data class CliCommand(
    val id: String,
    val label: String,
    val group: String,
    val params: List<ParamSpec>,
    val requiresConfirm: Boolean,
    val writes: Boolean,
    // 1 回の排他の中で、build の後に続けて実行する引数の並び（作り直して seed を入れる、のため）
    private val then: List<List<String>> = emptyList(),
    private val build: (Map<String, String>) -> List<String>,
) {
    fun steps(raw: Map<String, Any?>): List<List<String>> = listOf(args(raw)) + then

    fun args(raw: Map<String, Any?>): List<String> {
        val unknown = raw.keys - params.map { it.name }.toSet()
        if (unknown.isNotEmpty()) throw badParams("知らない引数です: ${unknown.sorted().joinToString()}")
        val values = params.associate { spec -> spec.name to validate(spec, raw[spec.name]) }
        return build(values)
    }

    private fun validate(spec: ParamSpec, value: Any?): String = when (spec) {
        is ParamSpec.IntRange -> {
            val n = when (value) {
                null -> spec.default.toLong()
                is Int, is Long -> (value as Number).toLong()
                is String -> value.takeIf { it.matches(Regex("\\d{1,9}")) }?.toLong()
                else -> null
            } ?: throw badParams("${spec.name} は整数で指定してください")
            if (n < spec.min || (spec.max != null && n > spec.max)) {
                throw badParams("${spec.name} は ${spec.min}〜${spec.max ?: ""} で指定してください")
            }
            n.toString()
        }
        is ParamSpec.Pattern -> {
            val s = value as? String ?: throw badParams("${spec.name} を指定してください（例 ${spec.example}）")
            if (!spec.regex.matches(s)) throw badParams("${spec.name} の形が違います（例 ${spec.example}）")
            s
        }
    }

    private fun badParams(message: String) = ApiException(HttpStatus.BAD_REQUEST, "BAD_PARAMS", message)
}

/**
 * dashboard から実行できるコマンドはこの一覧だけ。staff list は staff:admin が要り、読む管理者 S-000006 では
 * 必ず FORBIDDEN になるので入れない（上原の判断。管理者は core.db とアカウントのタブで見る）。
 */
object CliCommands {
    const val READ_ACTOR = "S-000006"

    private val limit = ParamSpec.IntRange("limit", 1, 500, 50)
    private val offset = ParamSpec.IntRange("offset", 0, null, 0)
    private val item = ParamSpec.Pattern("item", Regex("I-\\d{6}"), "I-000001")

    private fun list(id: String, label: String, noun: String) =
        CliCommand(id, label, "list", listOf(limit, offset), requiresConfirm = false, writes = false) {
            listOf(noun, "list", "--actor", READ_ACTOR, "--limit", it.getValue("limit"), "--offset", it.getValue("offset"), "--json")
        }

    private val seedAll = listOf("seed", "all", "--json")

    val all: List<CliCommand> = listOf(
        CliCommand(
            "db-reset-seed", "作り直して seed を入れる", "flow", emptyList(), requiresConfirm = true, writes = true, then = listOf(seedAll),
        ) { listOf("db", "reset", "--yes", "--json") },
        CliCommand("db-migrate", "db migrate", "db", emptyList(), requiresConfirm = false, writes = true) { listOf("db", "migrate", "--json") },
        CliCommand("db-status", "db status", "db", emptyList(), requiresConfirm = false, writes = false) { listOf("db", "status", "--json") },
        CliCommand("db-reset", "db reset --yes", "db", emptyList(), requiresConfirm = true, writes = true) { listOf("db", "reset", "--yes", "--json") },
        CliCommand("seed-all", "seed all", "seed", emptyList(), requiresConfirm = false, writes = true) { seedAll },
        list("user-list", "会員の一覧（user list）", "user"),
        list("item-list", "商品の一覧（item list）", "item"),
        list("order-list", "注文の一覧（order list）", "order"),
        list("notice-list", "お知らせの一覧（notice list）", "notice"),
        CliCommand("notice-visible", "公開中のお知らせ（notice visible）", "list", emptyList(), requiresConfirm = false, writes = false) {
            listOf("notice", "visible", "--actor", READ_ACTOR, "--json")
        },
        CliCommand("stock-history", "在庫の履歴（stock history）", "list", listOf(item, limit, offset), requiresConfirm = false, writes = false) {
            listOf("stock", "history", it.getValue("item"), "--actor", READ_ACTOR, "--limit", it.getValue("limit"), "--offset", it.getValue("offset"), "--json")
        },
    )

    fun find(id: String): CliCommand =
        all.firstOrNull { it.id == id } ?: throw ApiException(HttpStatus.NOT_FOUND, "UNKNOWN_COMMAND", "実行できるコマンドの一覧に $id はありません")
}
