package io.github.boarnasia.dashboard.db

import io.github.boarnasia.dashboard.slots.DbEntry
import io.github.boarnasia.dashboard.slots.DbFiles
import io.github.boarnasia.dashboard.slots.SlotScanner
import io.github.boarnasia.dashboard.web.ApiException
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.nio.file.Files

@RestController
class DbController(private val scanner: SlotScanner) {
    @GetMapping("/api/db/sources/{dbId}/tables")
    fun tables(@PathVariable dbId: String): Map<String, Any?> {
        val db = find(dbId)
        val items = reader(db).tables()
        return mapOf(
            "id" to db.id, "app" to db.app.key, "kind" to db.kind.key, "slot" to db.slot, "branch" to db.branch,
            "path" to db.path.toString(), "source" to db.source,
            "file" to mapOf("sizeBytes" to Files.size(db.path), "modifiedAt" to DbFiles.modifiedAt(db.path)?.toString()),
            "items" to items,
        )
    }

    @GetMapping("/api/db/sources/{dbId}/tables/{name}/rows")
    fun rows(
        @PathVariable dbId: String,
        @PathVariable name: String,
        @RequestParam(defaultValue = "100") limit: Int,
        @RequestParam(defaultValue = "0") offset: Long,
        @RequestParam(required = false) sort: String?,
        @RequestParam(required = false) order: String?,
    ): TableRows = reader(find(dbId)).rows(name, limit, offset, sort, order)

    private fun find(id: String): DbEntry =
        scanner.findDb(id) ?: throw ApiException(HttpStatus.NOT_FOUND, "UNKNOWN_DB", "DB の一覧に $id はありません。スロットの画面で読み直してください")

    private fun reader(db: DbEntry) = SqliteReader(db.path, "${db.app.key} の ${db.kind.file}")
}
