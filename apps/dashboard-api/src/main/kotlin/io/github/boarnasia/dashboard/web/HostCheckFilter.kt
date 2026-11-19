package io.github.boarnasia.dashboard.web

import io.github.boarnasia.dashboard.settings.LocalSlot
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
 * Vite のプロキシは changeOrigin を付けず、Caddy も Host を変えないので、web 経由の要求は開いた画面の Host のまま届く。
 */
@Component
class HostCheckFilter(private val jsonMapper: JsonMapper, private val slot: LocalSlot) : OncePerRequestFilter() {
    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
        val host = request.getHeader("Host")?.lowercase()
        if (host in slot.allowedHosts) {
            chain.doFilter(request, response)
            return
        }
        response.status = HttpStatus.FORBIDDEN.value()
        response.contentType = MediaType.APPLICATION_JSON_VALUE
        response.characterEncoding = "UTF-8"
        jsonMapper.writeValue(response.outputStream, errorBody("FORBIDDEN_HOST", "Host が ${slot.hostname} か、127.0.0.1・localhost の ${slot.apiPort}・${slot.webPort} でない要求は受け付けません"))
    }
}
