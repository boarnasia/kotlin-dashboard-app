package io.github.boarnasia.dashboard.web

import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.web.HttpMediaTypeNotSupportedException
import org.springframework.web.bind.MethodArgumentNotValidException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException
import org.springframework.web.servlet.resource.NoResourceFoundException

@RestControllerAdvice
class ApiExceptionHandler {
    private val log = LoggerFactory.getLogger(javaClass)

    @ExceptionHandler(ApiException::class)
    fun api(e: ApiException): ResponseEntity<Map<String, Any?>> =
        ResponseEntity.status(e.status).body(errorBody(e.code, e.message, e.extra))

    @ExceptionHandler(HttpMediaTypeNotSupportedException::class)
    fun mediaType(e: HttpMediaTypeNotSupportedException): ResponseEntity<Map<String, Any?>> =
        ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
            .body(errorBody("UNSUPPORTED_MEDIA_TYPE", "Content-Type は application/json にしてください"))

    @ExceptionHandler(HttpMessageNotReadableException::class, MethodArgumentTypeMismatchException::class, MethodArgumentNotValidException::class)
    fun badRequest(e: Exception): ResponseEntity<Map<String, Any?>> =
        ResponseEntity.badRequest().body(errorBody("BAD_PARAMS", "要求の形が正しくありません"))

    @ExceptionHandler(NoResourceFoundException::class)
    fun notFound(e: NoResourceFoundException): ResponseEntity<Map<String, Any?>> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody("NOT_FOUND", "そのパスはありません"))

    @ExceptionHandler(Exception::class)
    fun internal(e: Exception): ResponseEntity<Map<String, Any?>> {
        log.error("想定外のエラー", e)
        return ResponseEntity.internalServerError().body(errorBody("INTERNAL", e.message ?: e.javaClass.simpleName))
    }
}
