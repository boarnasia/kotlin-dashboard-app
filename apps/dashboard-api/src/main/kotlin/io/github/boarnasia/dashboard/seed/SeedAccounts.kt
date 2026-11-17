package io.github.boarnasia.dashboard.seed

import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files
import java.nio.file.Path

data class SeedStaff(
    val displayNumber: String, val email: String, val name: String, val password: String,
    val permissions: List<String>, val status: String, val suspendReason: String?,
)

data class SeedUser(
    val displayNumber: String, val email: String, val name: String, val password: String,
    val status: String, val suspendReason: String?,
)

data class SeedAccountList(val dir: String, val notes: List<String>, val staff: List<SeedStaff>, val users: List<SeedUser>)

class SeedAccounts(private val jsonMapper: JsonMapper) {
    fun read(dir: Path): SeedAccountList {
        val staffJson = load(dir.resolve("staff.json"))
        val userJson = load(dir.resolve("user.json"))
        val bootstrap = staffJson.path("bootstrap")
        val staff = buildList {
            add(SeedStaff(number("S", 1), text(bootstrap, "email"), text(bootstrap, "name"), text(bootstrap, "password"), ALL_PERMISSIONS, "active", null))
            staffJson.path("staff").forEachIndexed { i, s ->
                add(SeedStaff(
                    number("S", i + 2), text(s, "email"), text(s, "name"), text(s, "password"),
                    s.path("permissions").values().map { it.asString() }, s.path("status").asString("active"), s.optString("suspendReason"),
                ))
            }
        }
        val users = userJson.path("users").values().mapIndexed { i, u ->
            SeedUser(number("M", i + 1), text(u, "email"), text(u, "name"), text(u, "password"), u.path("status").asString("active"), u.optString("suspendReason"))
        }
        return SeedAccountList(dir.toString(), NOTES, staff, users)
    }

    private fun load(file: Path): JsonNode {
        if (!Files.isRegularFile(file)) throw ApiException(HttpStatus.SERVICE_UNAVAILABLE, "SEED_NOT_FOUND", "seed の定義 $file がありません")
        return try {
            jsonMapper.readTree(file.toFile())
        } catch (e: Exception) {
            throw ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "SEED_INVALID", "seed の定義 $file を JSON として読めません")
        }
    }

    private fun text(node: JsonNode, field: String): String =
        node.get(field)?.takeIf { it.isString }?.asString() ?: throw ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "SEED_INVALID", "seed の定義に $field がありません")

    private fun JsonNode.optString(field: String): String? = get(field)?.takeIf { it.isString }?.asString()

    private fun number(prefix: String, n: Int) = "%s-%06d".format(prefix, n)

    companion object {
        // core-staff の 8 種類の権限と、その決めた順
        val ALL_PERMISSIONS = listOf("member:read", "member:write", "order:read", "order:write", "order:cancel-approve", "item:write", "notice:write", "staff:admin")

        val NOTES = listOf(
            "番号は定義の順に振ったもので、空の core.db に seed all を入れたときの番号です。手で登録したり、空でない core.db に入れたりすると実際の番号とずれます",
            "定義は kotlin-cli-app のソースから読んでいます。CLI を作り直していない（installDist していない）と、実際に入る seed とずれることがあります",
        )
    }
}
