package io.github.boarnasia.dashboard.web

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter
import tools.jackson.databind.json.JsonMapper

/**
 * ログインが無いので、DNS の付け替えで別のサイトから届いた要求（Host が別の名前になる）を断る。
 * Vite のプロキシは changeOrigin を付けないので、web 経由の要求は Host が 127.0.0.1:5190 のまま届く。
 */
@Component
class HostCheckFilter(private val jsonMapper: JsonMapper) : OncePerRequestFilter() {
    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
        val host = request.getHeader("Host")?.lowercase()
        if (host in ALLOWED_HOSTS) {
            chain.doFilter(request, response)
            return
        }
        response.status = HttpStatus.FORBIDDEN.value()
        response.contentType = MediaType.APPLICATION_JSON_VALUE
        response.characterEncoding = "UTF-8"
        jsonMapper.writeValue(response.outputStream, errorBody("FORBIDDEN_HOST", "Host が 127.0.0.1 か localhost の 8090・5190 でない要求は受け付けません"))
    }

    companion object {
        val ALLOWED_HOSTS = setOf("127.0.0.1:8090", "localhost:8090", "127.0.0.1:5190", "localhost:5190")
    }
}
