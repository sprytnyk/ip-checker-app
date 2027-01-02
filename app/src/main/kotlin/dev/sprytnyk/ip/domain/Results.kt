package dev.sprytnyk.ip.domain

data class Location(
    val ip: String,
    val version: Int,
    val country: String,
    val isoCode: String,
    val city: String,
    val org: String
) {
    val otherVersion get() = if (version == 4) 6 else 4
}

data class Resolver(val location: Location, val sameNetwork: Boolean?)
data class DnsResult(val leak: Boolean?, val resolvers: List<Resolver>)
class LookupError(override val message: String, val status: Int? = null) : Exception(message)

interface IpService {
    suspend fun location(query: String? = null): Location
    suspend fun probe(version: Int): String?
    suspend fun dns(): DnsResult
}

enum class Theme { System, Light, Dark }

data class Preferences(val theme: Theme = Theme.System, val history: List<String> = emptyList())

interface LocalStore {
    suspend fun load(): Preferences
    suspend fun save(preferences: Preferences)
}

private val ipv4 = Regex("""(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}""")
private val ipv6Chars = Regex("[0-9a-fA-F:.]+")

fun looksLikeIp(value: String) = ipv4.matches(value) ||
    (':' in value && value.length <= 45 && ipv6Chars.matches(value))
