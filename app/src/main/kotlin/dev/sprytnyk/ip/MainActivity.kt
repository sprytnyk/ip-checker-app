package dev.sprytnyk.ip

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Bundle
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import dev.sprytnyk.ip.domain.*
import dev.sprytnyk.ip.ui.Home

class MainActivity : ComponentActivity() {
    private val model by viewModels<HomeModel> {
        viewModelFactory {
            initializer { HomeModel(createIpService(), createStore()) }
        }
    }
    private val connectivity by lazy { getSystemService(ConnectivityManager::class.java) }
    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
            val transport = when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> 4
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> 1
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> 0
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> 3
                else -> 5
            }
            runOnUiThread { if (!isDestroyed) model.triggers.network(transport) }
        }

        override fun onLost(network: Network) {
            runOnUiThread { if (!isDestroyed) model.triggers.network(-1) }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (BuildConfig.BUILD_TYPE == "sample" && intent.hasExtra("theme")) {
            WindowCompat.getInsetsController(window, window.decorView).hide(WindowInsetsCompat.Type.systemBars())
        }
        if (connectivity.activeNetwork == null) model.triggers.network(-1)
        connectivity.registerDefaultNetworkCallback(callback)
        setContent {
            val state = model.lookup.screen.collectAsState().value
            state.preferences?.let { Home(state, it, model.lookup, window) }
        }
    }

    override fun onPause() {
        model.triggers.paused(SystemClock.elapsedRealtime())
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        model.triggers.resumed(SystemClock.elapsedRealtime())
    }

    override fun onDestroy() {
        connectivity.unregisterNetworkCallback(callback)
        super.onDestroy()
    }
}

private class HomeModel(api: IpService, store: LocalStore) : ViewModel() {
    val lookup = Lookup(viewModelScope, api, store)
    val triggers = RefreshTriggers(lookup::checkDevice)
}
