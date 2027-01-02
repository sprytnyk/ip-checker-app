package dev.sprytnyk.ip.data

import dev.sprytnyk.ip.domain.*
import java.io.IOException
import java.net.InetAddress
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLEncoder
import java.security.SecureRandom
import javax.net.ssl.HttpsURLConnection
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

const val HOST = "ip.sprytnyk.dev"
private const val REQUEST = 10_000
private const val PROBE = 5_000
private const val TIMEOUT = "The request timed out."
private const val FAILURE = "Request failed."

data class Response(val status: Int, val body: String)

class IpApi(
    private val request: (String, Int) -> Response = ::get,
    private val resolve: (String) -> Unit = { InetAddress.getAllByName(it) },
    private val random: SecureRandom = SecureRandom()
) : IpService {
    override suspend fun location(query: String?): Location {
        val path = query?.let { URLEncoder.encode(it, "UTF-8") + "/" }.orEmpty()
        return fetch("https://$HOST/api/ip/$path", REQUEST) { it.location() }
    }

    override suspend fun probe(version: Int) =
        fetch("https://ipv$version.$HOST/api/address/", PROBE) {
            if (it.getInt("version") == version) it.getString("ip") else null
        }

    override suspend fun dns(): DnsResult {
        val id = withContext(Dispatchers.IO) {
            ByteArray(16).also(random::nextBytes).toHexString()
        }
        coroutineScope {
            repeat(6) { n ->
                launch {
                    try {
                        timed(PROBE) { resolve("$id-$n.dns.$HOST") }
                    } catch (_: IOException) {
                    }
                }
            }
        }
        return fetch("https://$HOST/api/dns/$id/", REQUEST) { body ->
            val rows = body.getJSONArray("resolvers")
            DnsResult(body.opt("leak") as? Boolean, List(rows.length()) { i ->
                val row = rows.getJSONObject(i)
                Resolver(row.location(), row.opt("same_network") as? Boolean)
            })
        }
    }

    private suspend fun <T> fetch(url: String, timeout: Int, parse: (JSONObject) -> T): T {
        try {
            return timed(timeout) {
                val response = request(url, timeout)
                val body = try {
                    JSONObject(response.body)
                } catch (_: JSONException) {
                    null
                }
                if (response.status !in 200..299) {
                    val message = when (val detail = body?.opt("detail")) {
                        is String -> detail
                        is JSONArray -> detail.optJSONObject(0)?.opt("msg") as? String
                        else -> null
                    }
                    throw LookupError(message ?: FAILURE, response.status)
                }
                parse(body ?: throw LookupError(FAILURE))
            }
        } catch (_: SocketTimeoutException) {
            throw LookupError(TIMEOUT)
        } catch (_: IOException) {
            throw LookupError("Couldn't reach the server. Check your connection.")
        } catch (_: JSONException) {
            throw LookupError(FAILURE)
        }
    }
}

private fun JSONObject.location() = Location(
    getString("ip"), getInt("version"), getString("country"),
    getString("iso_code"), getString("city"), getString("org")
)

private suspend fun <T> timed(timeout: Int, action: () -> T): T {
    val result = withTimeoutOrNull(timeout.toLong()) {
        suspendCancellableCoroutine<Result<T>> { continuation ->
            Dispatchers.IO.dispatch(continuation.context) {
                if (continuation.isActive) continuation.resumeWith(Result.success(runCatching(action)))
            }
        }
    }
    return (result ?: throw SocketTimeoutException()).getOrThrow()
}

private fun get(url: String, timeout: Int): Response {
    val connection = URL(url).openConnection() as HttpsURLConnection
    return try {
        connection.connectTimeout = timeout
        connection.readTimeout = timeout
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("Cache-Control", "no-cache")
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        Response(status, stream?.bufferedReader()?.use { it.readText() }.orEmpty())
    } finally {
        connection.disconnect()
    }
}
