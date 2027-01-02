package dev.sprytnyk.ip

import dev.sprytnyk.ip.domain.*
import dev.sprytnyk.ip.data.readHistory
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

class LookupTest {
    @Test fun validation() {
        assertTrue(looksLikeIp("192.0.2.10"))
        assertTrue(looksLikeIp("::ffff:192.0.2.10"))
        assertFalse(looksLikeIp("192.0.02.10"))
        assertFalse(looksLikeIp("256.0.0.1"))
        assertFalse(looksLikeIp("example.com"))
        assertFalse(looksLikeIp("::" + "0".repeat(44)))
    }

    private val v4 = Location("192.0.2.10", 4, "Ukraine", "UA", "Kyiv", "Example")
    private val v6 = v4.copy(ip = "2001:db8::10", version = 6)
    private val report = DnsResult(null, emptyList())

    private inner class Fixture : IpService, LocalStore {
        var prefs = Preferences()
        var address: suspend (String?) -> Location = { v4 }
        var probeResult: suspend (Int) -> String? = { v6.ip }
        var dnsResult: suspend () -> DnsResult = { report }
        override suspend fun load() = prefs
        override suspend fun save(preferences: Preferences) { prefs = preferences }
        override suspend fun location(query: String?) = address(query)
        override suspend fun probe(version: Int) = probeResult(version)
        override suspend fun dns() = dnsResult()
        val scope = CoroutineScope(Job() + Dispatchers.Unconfined)
        val lookup by lazy { Lookup(scope, this, this) }
        val state get() = lookup.screen.value
    }

    private fun scenario(test: Fixture.() -> Unit) {
        val fixture = Fixture()
        try {
            fixture.test()
        } finally {
            fixture.scope.cancel()
        }
    }

    @Test fun onlyLatestSearchWins() = scenario {
        val pending = CompletableDeferred<Location>()
        address = { if (it == v4.ip) pending.await() else v6 }
        lookup.search(v4.ip)
        lookup.search("2001:db8:0:0:0:0:0:10")
        pending.complete(v4)
        assertEquals(v6, state.visible.location)
        assertEquals(listOf(v6.ip), prefs.history)
    }

    @Test fun homeRestoresDeviceAndKeepsHistory() = scenario {
        address = { if (it == null) v4 else v6 }
        lookup.search(v6.ip)
        assertEquals(v6, state.visible.location)
        lookup.home()
        assertNull(state.search)
        assertEquals(v4, state.visible.location)
        assertEquals(listOf(v6.ip), prefs.history)
    }

    @Test fun homeCancelsPendingError() = scenario {
        val pending = CompletableDeferred<Location>()
        address = { if (it == null) v4 else pending.await() }
        lookup.search(v6.ip)
        lookup.home()
        pending.completeExceptionally(LookupError("Late"))
        assertNull(state.search)
        assertEquals(v4, state.visible.location)
        assertTrue(prefs.history.isEmpty())
    }

    @Test fun retryDoesNotSave() = scenario {
        address = { if (it == null) v4 else throw LookupError("Bad address", 400) }
        lookup.search(v6.ip)
        assertEquals(400, state.visible.error?.status)
        address = { v6 }
        lookup.refresh()
        assertEquals(v6, state.visible.location)
        assertEquals(v6.ip, state.visible.query)
        assertTrue(prefs.history.isEmpty())
    }

    @Test fun clearingWhilePendingDoesNotRestoreHistory() = scenario {
        prefs = Preferences(Theme.Dark, listOf(v4.ip))
        val pending = CompletableDeferred<Location>()
        address = { if (it == null) v4 else pending.await() }
        lookup.search(v6.ip)
        lookup.clearHistory()
        pending.complete(v6)
        assertEquals(Preferences(Theme.Dark, listOf(v6.ip)), prefs)
    }

    @Test fun historyLimitOrderAndRemoval() = scenario {
        address = { v4.copy(ip = it ?: v4.ip) }
        for (i in 1..21) lookup.search("192.0.2.$i")
        lookup.search(v4.ip)
        assertEquals(20, prefs.history.size)
        assertEquals(v4.ip, prefs.history.first())
        assertEquals("192.0.2.21", prefs.history[1])
        assertEquals("192.0.2.2", prefs.history.last())
        lookup.remove(v4.ip)
        assertFalse(v4.ip in prefs.history)
        lookup.setTheme(Theme.Light)
        assertEquals(Theme.Light, prefs.theme)
    }

    @Test fun oldJson() {
        assertEquals(listOf(v4.ip, v6.ip), readHistory("""[null,"192.0.2.10",3,"2001:db8::10"]"""))
        for (invalid in listOf(null, "{", "{}")) assertTrue(readHistory(invalid).isEmpty())
    }

    @Test fun spinnerEndsWithPrimary() = scenario {
        val probe = CompletableDeferred<String?>()
        val dns = CompletableDeferred<DnsResult>()
        probeResult = { assertEquals(6, it); probe.await() }
        dnsResult = { dns.await() }
        lookup.checkDevice()
        assertEquals(v4, state.device.location)
        assertFalse(state.refreshing)
        assertTrue(state.device.probing)
        probe.completeExceptionally(LookupError("Probe"))
        dns.completeExceptionally(LookupError("DNS"))
        assertFalse(state.device.probing)
        assertNull(state.device.otherAddress)
        assertTrue(state.dnsFailed)
    }

    @Test fun obsoleteDeviceChecksIgnored() = scenario {
        val probe = CompletableDeferred<String?>()
        val dns = CompletableDeferred<DnsResult>()
        probeResult = { probe.await() }
        dnsResult = { dns.await() }
        assertTrue(state.device.probing)
        address = { v6 }
        probeResult = { assertEquals(4, it); v4.ip }
        dnsResult = { report }
        lookup.checkDevice()
        probe.complete(v6.ip)
        dns.completeExceptionally(LookupError("Late"))
        assertEquals(v4.ip, state.device.otherAddress)
        assertEquals(v6, state.device.location)
        assertEquals(report, state.dns)
        assertFalse(state.dnsFailed)
    }

    @Test fun primaryFailureDoesNotBlockDns() = scenario {
        address = { throw LookupError("Failed") }
        probeResult = { error("Unexpected probe") }
        assertEquals("Failed", state.device.error?.message)
        assertEquals(report, state.dns)
        assertFalse(state.refreshing)
    }

    @Test fun cleanupStopsWork() = scenario {
        val pending = CompletableDeferred<Location>()
        address = { pending.await() }
        val before = state
        scope.cancel()
        pending.complete(v4)
        assertEquals(before, state)
    }

    @Test fun changedConnectedNetworks() {
        var count = 0
        val triggers = RefreshTriggers { count++ }
        listOf(1, 1, -1).forEach(triggers::network)
        assertEquals(0, count)
        listOf(1, 0).forEach(triggers::network)
        assertEquals(2, count)
    }

    @Test fun resumeAfterThirtySeconds() {
        var count = 0
        val triggers = RefreshTriggers { count++ }
        triggers.paused(0)
        triggers.resumed(29_999)
        assertEquals(0, count)
        triggers.paused(40_000)
        triggers.paused(41_000)
        triggers.resumed(70_000)
        triggers.resumed(110_000)
        assertEquals(1, count)
    }
}
