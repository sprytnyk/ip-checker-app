package dev.sprytnyk.ip.domain

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class ResultCard(
    val query: String? = null,
    val location: Location? = null,
    val error: LookupError? = null,
    val otherAddress: String? = null,
    val probing: Boolean = true
) {
    val loading get() = location == null && error == null
}

data class Screen(
    val device: ResultCard = ResultCard(),
    val search: ResultCard? = null,
    val dns: DnsResult? = null,
    val dnsFailed: Boolean = false,
    val refreshingDevice: Boolean = false,
    val preferences: Preferences? = null
) {
    val visible get() = search ?: device
    val refreshing get() = search?.loading ?: (refreshingDevice && !device.loading)
}

class Lookup(
    private val scope: CoroutineScope,
    private val service: IpService,
    private val store: LocalStore
) {
    private val state = MutableStateFlow(Screen())
    val screen = state.asStateFlow()
    private var current by state::value
    private var searchJob: Job? = null
    private var deviceJob: Job? = null
    private val writes = Channel<Preferences>(Channel.CONFLATED)

    init {
        scope.launch {
            val preferences = store.load()
            current = current.copy(preferences = preferences)
            for (value in writes) store.save(value)
        }
        checkDevice()
    }

    private fun edit(change: (Preferences) -> Preferences) {
        val updated = change(current.preferences ?: return)
        current = current.copy(preferences = updated)
        writes.trySend(updated)
    }

    fun setTheme(theme: Theme) = edit { it.copy(theme = theme) }
    fun clearHistory() = edit { it.copy(history = emptyList()) }
    fun remove(ip: String) = edit { it.copy(history = it.history - ip) }

    fun home() {
        searchJob?.cancel()
        current = current.copy(search = null)
    }

    fun refresh() {
        val query = current.search?.query
        if (query == null) checkDevice() else search(query, remember = false)
    }

    fun search(query: String, remember: Boolean = true) {
        searchJob?.cancel()
        current = current.copy(search = ResultCard(query))
        searchJob = scope.launch {
            try {
                val result = service.location(query)
                current = current.copy(search = ResultCard(query, result))
                if (remember) edit { prefs ->
                    prefs.copy(history = (listOf(result.ip) + (prefs.history - result.ip)).take(20))
                }
            } catch (error: LookupError) {
                current = current.copy(search = ResultCard(query, error = error))
            }
        }
    }

    fun checkDevice() {
        deviceJob?.cancel()
        current = current.copy(refreshingDevice = true, dns = null, dnsFailed = false)
        deviceJob = scope.launch {
            launch {
                try {
                    val result = service.dns()
                    current = current.copy(dns = result)
                } catch (_: LookupError) {
                    current = current.copy(dnsFailed = true)
                }
            }
            val location = try {
                service.location()
            } catch (error: LookupError) {
                current = current.copy(device = ResultCard(error = error), refreshingDevice = false)
                return@launch
            }
            val card = ResultCard(location = location)
            current = current.copy(device = card, refreshingDevice = false)
            val other = try {
                service.probe(location.otherVersion)
            } catch (_: LookupError) {
                null
            }
            current = current.copy(device = card.copy(otherAddress = other, probing = false))
        }
    }
}

class RefreshTriggers(private val refresh: () -> Unit) {
    private var leftAt: Long? = null
    private var lastNetwork: Int? = null

    fun paused(now: Long) {
        if (leftAt == null) leftAt = now
    }

    fun resumed(now: Long) {
        val left = leftAt ?: return
        leftAt = null
        if (now - left >= 30_000) refresh()
    }

    fun network(transport: Int) {
        val previous = lastNetwork
        lastNetwork = transport
        if (previous != null && previous != transport && transport >= 0) refresh()
    }
}
