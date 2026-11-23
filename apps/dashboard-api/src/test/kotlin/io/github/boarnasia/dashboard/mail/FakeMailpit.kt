package io.github.boarnasia.dashboard.mail

import com.sun.net.httpserver.HttpServer
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.Base64
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors

/** 試験の中だけで 127.0.0.1 に立てる Mailpit の代わり。受けた要求を残し、決めた応答を返す。 */
class FakeMailpit : AutoCloseable {
    data class Reply(val status: Int, val body: String, val delayMs: Long = 0)

    val requests = CopyOnWriteArrayList<String>()

    @Volatile
    var routes: Map<String, Reply> = emptyMap()

    private val server = HttpServer.create(InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), 0).apply {
        executor = Executors.newVirtualThreadPerTaskExecutor()
        createContext("/") { ex ->
            val key = "${ex.requestMethod} ${ex.requestURI}"
            requests += key
            val reply = routes[key] ?: Reply(404, "not found")
            if (reply.delayMs > 0) Thread.sleep(reply.delayMs)
            val bytes = reply.body.toByteArray()
            ex.sendResponseHeaders(reply.status, bytes.size.toLong())
            ex.responseBody.use { it.write(bytes) }
        }
        start()
    }

    val port: Int get() = server.address.port

    override fun close() = server.stop(0)

    companion object {
        const val MEMBER_ID = "7mBhXFnXzKuypt2S4k5KHf"
        const val ORDER_ID = "2smfmNjVjkRZ6zJI5rpjfm"
        const val PUBLIC_ID = "951f3537-aae7-47e5-b838-c892ddd4e2c4"

        // Mailpit v1.34.0 の GET /api/v1/messages の形（swagger の MessagesSummary）
        val LIST = """
            {"total":3,"unread":1,"count":3,"messages_count":3,"messages_unread":1,"start":0,"tags":["member-registered","mypage","order-placed","slot-1","slot-2"],
             "messages":[
              {"ID":"$ORDER_ID","MessageID":"order-placed.d4351a3e-1486-4f89-a9b8-2fbbcf1a863f@kotlin-sample.invalid","Read":true,
               "From":{"Name":"","Address":"no-reply@kotlin-sample.invalid"},"To":[{"Name":"","Address":"hanako.test@example.com"}],
               "Cc":[],"Bcc":[],"ReplyTo":[],"Subject":"【Kotlin sample】ご注文を受け付けました（O-000016）","Created":"2026-11-23T20:13:00.5Z",
               "Username":"","Tags":["mypage","order-placed","slot-2"],"Size":900,"Attachments":0,"Snippet":"試験 花子 様"},
              {"ID":"$MEMBER_ID","MessageID":"member-registered.$PUBLIC_ID@kotlin-sample.invalid","Read":false,
               "From":{"Name":"","Address":"no-reply@kotlin-sample.invalid"},"To":[{"Name":"試験 花子","Address":"hanako.test@example.com"}],
               "Cc":[],"Bcc":[],"ReplyTo":[],"Subject":"【Kotlin sample】会員登録が完了しました","Created":"2026-11-23T20:12:40.367Z",
               "Username":"","Tags":["member-registered","mypage","slot-1"],"Size":800,"Attachments":0,"Snippet":"試験 花子 様"},
              {"ID":"abc123","MessageID":"x@example.com","Read":true,"From":{"Name":"","Address":"a@example.com"},"To":[],
               "Subject":"test","Created":"2026-11-23T20:00:00Z","Tags":["test"],"Size":10,"Attachments":0,"Snippet":""}
             ]}
        """.trimIndent()

        val RAW = "Return-Path: <no-reply@kotlin-sample.invalid>\r\n" +
            "Date: Tue, 24 Nov 2026 05:12:40 +0900 (JST)\r\n" +
            "From: no-reply@kotlin-sample.invalid\r\n" +
            "To: hanako.test@example.com\r\n" +
            "Message-ID: <member-registered.$PUBLIC_ID@kotlin-sample.invalid>\r\n" +
            "Subject: =?UTF-8?B?44CQS290bGluIHNhbXBs?=\r\n =?UTF-8?B?ZeOAkQ==?=\r\n" +
            "MIME-Version: 1.0\r\n" +
            "Content-Type: text/plain; charset=UTF-8\r\n" +
            "Content-Transfer-Encoding: base64\r\n" +
            "X-Tags: mypage, slot-1,\r\n member-registered\r\n" +
            "\r\n" +
            Base64.getMimeEncoder().encodeToString("試験 花子 様\n\n会員登録が完了しました。\n会員番号: M-000012\n".toByteArray()) + "\r\n"

        fun standard(fake: FakeMailpit) {
            fake.routes = mapOf(
                "GET /api/v1/messages?limit=500" to Reply(200, LIST),
                "GET /api/v1/message/$MEMBER_ID/raw" to Reply(200, RAW),
            )
        }
    }
}
