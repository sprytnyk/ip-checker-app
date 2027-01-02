package dev.sprytnyk.ip

import dev.sprytnyk.ip.data.*
import dev.sprytnyk.ip.domain.*
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.util.concurrent.ConcurrentLinkedQueue
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class ApiTest {
    private val fields = """"ip":"2001:db8::10","version":6,"country":"Ukraine","city":"Kyiv","org":"Example","iso_code":"UA""""
    private val location = Location("2001:db8::10", 6, "Ukraine", "UA", "Kyiv", "Example")

    @Test fun ownAndEncodedAddresses() = runBlocking {
        val requests = mutableListOf<String>()
        val api = IpApi(request = { url, timeout ->
            assertEquals(10_000, timeout)
            requests.add(url)
            Response(200, "{$fields}")
        })
        assertEquals(location, api.location())
        assertEquals(location, api.location(location.ip))
        assertEquals(listOf("https://$HOST/api/ip/", "https://$HOST/api/ip/2001%3Adb8%3A%3A10/"), requests)
    }

    @Test fun oppositeFamilyOnly() = runBlocking {
        val urls = mutableListOf<String>()
        val api = IpApi(request = { url, timeout ->
            assertEquals(5_000, timeout)
            urls.add(url)
            Response(200, "{$fields}")
        })
        assertNull(api.probe(4))
        assertEquals(location.ip, api.probe(6))
        assertEquals(listOf("https://ipv4.$HOST/api/address/", "https://ipv6.$HOST/api/address/"), urls)
    }

    @Test fun sixSystemQueriesBeforeReport() = runBlocking {
        val hosts = ConcurrentLinkedQueue<String>()
        val ids = mutableSetOf<String>()
        for (value in listOf(null, false, true)) {
            hosts.clear()
            val api = IpApi(request = { url, timeout ->
                assertEquals(10_000, timeout)
                val id = url.removePrefix("https://$HOST/api/dns/").removeSuffix("/")
                assertTrue(id.matches(Regex("[a-f0-9]{32}")))
                assertTrue(ids.add(id))
                assertEquals((0..5).map { "$id-$it.dns.$HOST" }, hosts.sorted())
                Response(200, """{"leak":$value,"resolvers":[{$fields,"same_network":$value}]}""")
            }, resolve = { host ->
                hosts.add(host)
                throw UnknownHostException()
            })
            assertEquals(DnsResult(value, listOf(Resolver(location, value))), api.dns())
        }
    }

    private fun failure(response: () -> Response): LookupError =
        assertThrows(LookupError::class.java) {
            runBlocking { IpApi(request = { _, _ -> response() }).location() }
        }

    @Test fun readableHttpErrors() {
        for ((status, body, text) in listOf(
            Triple(400, """{"detail":"Bad address"}""", "Bad address"),
            Triple(422, """{"detail":[{"msg":"Invalid IP"}]}""", "Invalid IP"),
            Triple(500, "unreadable", "Request failed.")
        )) {
            val error = failure { Response(status, body) }
            assertEquals(text, error.message)
            assertEquals(status, error.status)
        }
    }

    @Test fun malformedSuccess() {
        assertEquals("Request failed.", failure { Response(200, "invalid") }.message)
        assertEquals("Request failed.", failure { Response(200, "{}") }.message)
    }

    @Test fun distinctNetworkErrors() {
        assertEquals("The request timed out.", failure { throw SocketTimeoutException() }.message)
        assertEquals("Couldn't reach the server. Check your connection.", failure { throw IOException() }.message)
    }
}
