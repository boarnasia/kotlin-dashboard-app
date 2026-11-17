package io.github.boarnasia.dashboard.web

import org.springframework.http.HttpStatus

class ApiException(
    val status: HttpStatus,
    val code: String,
    override val message: String,
    val extra: Map<String, Any?> = emptyMap(),
) : RuntimeException(message)

fun errorBody(code: String, message: String, extra: Map<String, Any?> = emptyMap()): Map<String, Any?> =
    mapOf("error" to linkedMapOf<String, Any?>("code" to code, "message" to message).apply { putAll(extra) })
