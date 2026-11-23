package io.github.boarnasia.dashboard.mail

data class MailJob(val type: String, val targetPublicId: String?)

/** 送る側（mypage の MailSender と core の MemberMails）の決め事だけで読み、合わないものは null のままにする。 */
object MailTags {
    data class Read(val slot: Int?, val app: String?, val kind: String?, val job: MailJob?)

    private val APPS = setOf("mypage", "admin", "dashboard")

    // core の UserJobs.REGISTERED_MAIL・OrderJobs.PLACED_MAIL。知らない種類に -mail を足して推し量らない
    private val JOB_TYPES = mapOf("member-registered" to "member-registered-mail", "order-placed" to "order-placed-mail")
    private val SLOT = Regex("slot-([1-5])")
    private val UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"

    fun read(tags: List<String>, messageId: String?): Read {
        val slot = tags.firstNotNullOfOrNull { SLOT.matchEntire(it)?.groupValues?.get(1)?.toInt() }
        val app = tags.firstOrNull { it in APPS }
        val kind = tags.firstOrNull { it in JOB_TYPES }
        val job = kind?.let { k ->
            val id = messageId?.trim()?.removePrefix("<")?.removeSuffix(">")
            val publicId = id?.let { Regex("${Regex.escape(k)}\\.($UUID)@kotlin-sample\\.invalid").matchEntire(it)?.groupValues?.get(1) }
            MailJob(JOB_TYPES.getValue(k), publicId)
        }
        return Read(slot, app, kind, job)
    }
}
