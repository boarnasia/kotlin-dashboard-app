package io.github.boarnasia.dashboard.slots

import java.nio.file.Files
import java.nio.file.Path
import java.security.MessageDigest

/** パスを含めずに、起動し直しても変わらない ID にする。URL に残してもパスを書き換えて別のファイルを指せないように。 */
object DbIds {
    private val FORM = Regex("[a-z]+-[0-9a-f]{10}-[a-z]+")

    fun of(app: SlotApp, worktree: Path, kind: DbKind): String = "${app.key}-${hash(worktree)}-${kind.key}"

    fun looksValid(id: String): Boolean = FORM.matches(id)

    private fun hash(worktree: Path): String {
        val n = worktree.toAbsolutePath().normalize()
        val p = if (Files.exists(n)) n.toRealPath() else n
        val digest = MessageDigest.getInstance("SHA-256").digest(p.toString().toByteArray())
        return digest.joinToString("") { "%02x".format(it) }.take(10)
    }
}
