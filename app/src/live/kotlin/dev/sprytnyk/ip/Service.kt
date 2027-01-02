package dev.sprytnyk.ip

import dev.sprytnyk.ip.data.IpApi
import dev.sprytnyk.ip.data.SqliteStore

internal fun createIpService() = IpApi()

internal fun MainActivity.createStore() = SqliteStore(filesDir)
