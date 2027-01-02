package dev.sprytnyk.ip.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.widget.Toast
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import dev.sprytnyk.ip.R
import dev.sprytnyk.ip.domain.*

private const val CHECKING = "Checking…"

@Composable
private fun Modifier.copyAddress(ip: String?, inset: Int = 3): Modifier {
    if (ip == null) return this
    val context = LocalContext.current
    val interactions = remember(ip) { MutableInteractionSource() }
    val pressed by interactions.collectIsPressedAsState()
    val hovered by interactions.collectIsHoveredAsState()
    val focused by interactions.collectIsFocusedAsState()
    val tint = LocalColors.current.pressed
    return drawBehind {
        if (pressed || hovered || focused) {
            val x = 8.dp.toPx()
            val y = inset.dp.toPx()
            drawRoundRect(tint, Offset(-x, -y), Size(size.width + x * 2, size.height + y * 2),
                CornerRadius(8.dp.toPx()))
        }
    }.clickable(interactionSource = interactions, indication = null,
        role = Role.Button, onClickLabel = "Copy $ip") {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("IP", ip))
        Toast.makeText(context, "Copied $ip", Toast.LENGTH_SHORT).show()
    }
}

@Composable
private fun Protocol(version: Int) {
    Text("IPv$version", color = LocalColors.current.muted, fontFamily = FontFamily.Monospace,
        fontSize = 14.sp, lineHeight = 1.5.em, fontWeight = FontWeight.Medium)
}

@Composable
private fun Address(ip: String, modifier: Modifier = Modifier, primary: Int? = null) {
    val width = LocalWindowInfo.current.containerDpSize.width.value
    val c = LocalColors.current
    val size = when (primary) {
        4 -> minOf((width * .064f).coerceIn(20f, 56f),
            (minOf(896f, width) - if (LocalWide.current) 166 else 146) /
                (ip.length * .58f * LocalDensity.current.fontScale)).coerceAtLeast(12f)
        6 -> (width * .035f).coerceIn(18f, 30f)
        else -> if (LocalWide.current) 18f else 16f
    }
    Text(ip.replace(":", ":\u200b"), modifier, color = if (primary != null) c.link else c.ink,
        fontFamily = FontFamily.Monospace, fontSize = size.sp,
        fontWeight = if (primary == null) FontWeight.Medium else bold,
        letterSpacing = if (primary == 4) (-.03f).em else 0.sp,
        lineHeight = if (primary == null) 1.4.em else 1.15.em,
        style = LocalTextStyle.current.copy(lineBreak = LineBreak.Heading))
}

@Composable
private fun AddressLine(version: Int, ip: String?, primary: Boolean, pending: Boolean = true) {
    Row(Modifier.fillMaxWidth().copyAddress(ip), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(if (LocalWide.current) 16.dp else 12.dp)) {
        Protocol(version)
        if (ip != null) {
            Address(ip, Modifier.weight(1f, fill = false), if (primary) version else null)
            if (primary) Icon(painterResource(R.drawable.ic_copy), null, tint = LocalColors.current.muted)
        } else {
            Detail(if (pending) CHECKING else "Not detected")
        }
    }
}

@Composable
internal fun LocationPanel(card: ResultCard, retry: () -> Unit) {
    val c = LocalColors.current
    val error = card.error
    if (error != null) {
        Panel {
            Heading("IP lookup failed")
            Row(Modifier.fillMaxWidth().background(c.badBg, control).padding(16.dp, 12.dp)
                .semantics { liveRegion = LiveRegionMode.Assertive },
                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                error.status?.let { Text("$it", color = c.bad, fontFamily = FontFamily.Monospace, fontSize = 14.sp, fontWeight = FontWeight.Medium) }
                Text(error.message, fontSize = 16.sp, lineHeight = 1.5.em)
            }
            Action("Try again", onClick = retry)
        }
        return
    }
    val location = card.location
    val device = card.query == null
    val version = location?.version ?: if (card.query?.contains(':') == true) 6 else 4
    Panel {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Heading(if (device) "Your IP address" else "Lookup result")
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AddressLine(version, location?.ip ?: card.query, true)
                if (device) AddressLine(location?.otherVersion ?: 6, card.otherAddress, false, card.probing)
            }
        }
        HorizontalDivider(color = c.line)
        val facts = listOf("Country" to location?.let { "${it.country} (${it.isoCode})" },
            "City" to location?.city, "Organisation" to location?.org)
        if (LocalWide.current) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                facts.forEach { (name, value) ->
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Detail(name)
                        Fact(value)
                    }
                }
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                facts.forEach { (name, value) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Detail(name)
                        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) { Fact(value) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Fact(value: String?) {
    val wide = LocalWide.current
    SelectionContainer {
        Text(value ?: CHECKING, color = if (value == null) LocalColors.current.muted else LocalColors.current.ink,
            fontWeight = bold, fontSize = if (wide) 16.sp else 15.sp,
            lineHeight = 1.5.em, textAlign = if (wide) TextAlign.Start else TextAlign.End)
    }
}

@Composable
internal fun DnsPanel(dns: DnsResult?, failed: Boolean) {
    Panel {
        Heading("DNS resolvers", "These servers look up domain names for you. We compare their networks with yours. " +
            "A resolver can use IPv6 even if you only have IPv4.")
        when {
            failed -> Detail("Test failed")
            dns == null -> Detail(CHECKING)
            dns.resolvers.isEmpty() -> Detail("No resolvers detected")
            else -> {
                Verdict(dns)
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    dns.resolvers.forEachIndexed { index, resolver ->
                        if (index > 0) HorizontalDivider(color = LocalColors.current.line)
                        ResolverLine(resolver)
                    }
                }
            }
        }
    }
}

@Composable
private fun ResolverLine(resolver: Resolver) {
    val r = resolver.location
    val wide = LocalWide.current
    Row(Modifier.fillMaxWidth().copyAddress(r.ip, inset = 8),
        horizontalArrangement = Arrangement.spacedBy(if (wide) 16.dp else 12.dp)) {
        Protocol(r.version)
        Column(Modifier.weight(1f)) {
            Address(r.ip)
            Detail("${r.city}, ${r.country} (${r.isoCode}) · ${r.org}")
            if (!wide) NetworkLabel(resolver.sameNetwork)
        }
        if (wide) Box(Modifier.align(Alignment.CenterVertically)) { NetworkLabel(resolver.sameNetwork) }
    }
}

@Composable
private fun NetworkLabel(same: Boolean?) {
    if (same == null) return
    Text(if (same) "Your network" else "Other network", fontWeight = FontWeight.Medium,
        fontSize = 14.sp, lineHeight = 1.5.em, color = if (same) LocalColors.current.ok else LocalColors.current.bad)
}

@Composable
private fun Verdict(dns: DnsResult) {
    val c = LocalColors.current
    val background = when (dns.leak) { true -> c.badBg; false -> c.okBg; null -> c.bg }
    val color = when (dns.leak) { true -> c.bad; false -> c.ok; null -> c.ink }
    val (title, text) = when (dns.leak) {
        true -> {
            val outside = dns.resolvers.filter { it.sameNetwork == false }
            val orgs = outside.map { it.location.org }.distinct().joinToString()
            "Possible DNS leak" to ("We found ${outside.size} of ${dns.resolvers.size} resolvers outside your network ($orgs). " +
                "If you use a VPN, check whether you or your VPN provider chose these resolvers. " +
                "If neither of you did, DNS queries may bypass your VPN and reveal the sites you visit.")
        }
        false -> "No apparent DNS leak" to ("Your IP address and all detected resolvers belong to the same organisation. " +
            "That doesn't prove DNS queries take the same route as your other traffic.")
        null -> "Can't tell whether DNS leaks" to
            "Some addresses aren't in the GeoIP database, so their networks can't be compared."
    }
    Column(Modifier.fillMaxWidth().background(background, control).padding(16.dp, 12.dp)
        .semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, Modifier.semantics { heading() }, color = color, fontSize = 16.sp,
            lineHeight = 1.5.em, fontWeight = bold)
        Detail(text, c.ink)
    }
}

@Composable
internal fun History(items: List<String>, search: (String) -> Unit, remove: (String) -> Unit, clear: () -> Unit) {
    Panel {
        Heading("Recent lookups", "Saved only on this phone") {
            Text("Clear all", Modifier.clickable(role = Role.Button, onClick = clear),
                color = LocalColors.current.link, fontSize = 14.sp, fontWeight = bold)
        }
        Column {
            items.forEachIndexed { index, ip ->
                if (index > 0) HorizontalDivider(color = LocalColors.current.line)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f).heightIn(min = 48.dp)
                        .clickable(onClickLabel = "Look up $ip", role = Role.Button) { search(ip) },
                        contentAlignment = Alignment.CenterStart) { Address(ip) }
                    Clear("Remove $ip from history") { remove(ip) }
                }
            }
        }
    }
}
