package dev.sprytnyk.ip

import dev.sprytnyk.ip.data.IpApi
import dev.sprytnyk.ip.data.Response
import dev.sprytnyk.ip.domain.LocalStore
import dev.sprytnyk.ip.domain.Preferences
import dev.sprytnyk.ip.domain.Theme
import java.net.UnknownHostException
import java.net.URLDecoder

internal fun createIpService() = IpApi(request = { url, _ ->
    fun location(ip: String, extra: String = ""): String {
        val version = if (':' in ip) 6 else 4
        return """{"ip":"$ip","version":$version,"country":"Ukraine","iso_code":"UA","city":"Kyiv","org":"Example ISP"$extra}"""
    }
    val data = when {
        "/api/dns/" in url -> {
            val resolver = location("192.0.2.53", ""","same_network":true""")
            """{"leak":false,"resolvers":[$resolver]}"""
        }
        "/api/address/" in url -> location("2001:db8::10")
        url.endsWith("/api/ip/") -> location("192.0.2.10")
        else -> location(URLDecoder.decode(url.substringAfter("/api/ip/").trim('/'), "UTF-8"))
    }
    Response(200, data)
}, resolve = { throw UnknownHostException() })

internal fun MainActivity.createStore(): LocalStore {
    val theme = if (intent.getStringExtra("theme") == "dark") Theme.Dark else Theme.Light
    return object : LocalStore {
        override suspend fun load() = Preferences(theme)
        override suspend fun save(preferences: Preferences) = Unit
    }
}
