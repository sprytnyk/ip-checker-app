package dev.sprytnyk.ip.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.view.Window
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import androidx.core.view.WindowCompat
import dev.sprytnyk.ip.BuildConfig
import dev.sprytnyk.ip.R
import dev.sprytnyk.ip.data.HOST
import dev.sprytnyk.ip.domain.*
import kotlinx.coroutines.launch

private const val DOCS = "https://$HOST/docs/"

@Composable
fun Home(state: Screen, preferences: Preferences, lookup: Lookup, window: Window) {
    val dark = when (preferences.theme) {
        Theme.Dark -> true
        Theme.Light -> false
        Theme.System -> isSystemInDarkTheme()
    }
    val c = remember(dark) { Palette(dark) }
    val scheme = remember(dark) {
        (if (dark) darkColorScheme() else lightColorScheme()).copy(
            primary = c.accent, surface = c.panel, onSurface = c.ink, background = c.bg,
            surfaceContainer = c.panel, onBackground = c.ink
        )
    }
    SideEffect {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }
    val wide = LocalWindowInfo.current.containerDpSize.width.value > 704 * LocalDensity.current.fontScale
    MaterialTheme(colorScheme = scheme) {
        CompositionLocalProvider(LocalColors provides c, LocalWide provides wide, LocalContentColor provides c.ink,
            LocalTextStyle provides TextStyle(
                fontFamily = FontFamily.SansSerif,
                fontSize = 16.sp,
                lineHeight = 1.5.em,
                letterSpacing = 0.sp,
                lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)
            )) {
            Page(state, preferences, lookup, dark)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Page(state: Screen, prefs: Preferences, lookup: Lookup, dark: Boolean) {
    var text by rememberSaveable { mutableStateOf("") }
    val scroll = rememberScrollState()
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    fun top() {
        focus.clearFocus()
        scope.launch { scroll.animateScrollTo(0) }
    }
    fun home() {
        text = ""
        lookup.home()
        top()
    }
    fun search(ip: String) {
        text = ip
        lookup.search(ip)
        top()
    }
    BackHandler(enabled = state.search != null, onBack = ::home)
    Column(Modifier.fillMaxSize().background(LocalColors.current.bg).imePadding(),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Toolbar(dark, ::home, lookup::setTheme)
        PullToRefreshBox(state.refreshing, lookup::refresh, Modifier.weight(1f).widthIn(max = 896.dp)) {
            Column(Modifier.fillMaxSize().verticalScroll(scroll).navigationBarsPadding()
                .padding(horizontal = 16.dp).padding(top = if (LocalWide.current) 32.dp else 16.dp, bottom = 20.dp),
                verticalArrangement = Arrangement.SpaceBetween) {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    SearchField(text, { text = it }, state.search?.loading == true, ::search)
                    if (state.search != null) {
                        Outline(::home) {
                            Icon(painterResource(R.drawable.ic_arrowleft), null)
                            Text("Back to my IP", fontSize = 14.sp, fontWeight = bold)
                        }
                    }
                    LocationPanel(state.visible, lookup::refresh)
                    if (state.search == null) DnsPanel(state.dns, state.dnsFailed)
                    if (prefs.history.isNotEmpty()) {
                        History(prefs.history, ::search, lookup::remove, lookup::clearHistory)
                    }
                }
                Footer()
            }
        }
    }
}

@Composable
private fun browser(url: String): () -> Unit {
    val context = LocalContext.current
    return {
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri()))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(context, "No browser available", Toast.LENGTH_SHORT).show()
        }
    }
}

@Composable
private fun Toolbar(dark: Boolean, home: () -> Unit, theme: (Theme) -> Unit) {
    val c = LocalColors.current
    Column(Modifier.fillMaxWidth().background(c.panel).statusBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Row(Modifier.widthIn(max = 896.dp).fillMaxWidth().padding(16.dp, 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.clickable(role = Role.Button, onClick = home).semantics { contentDescription = "Back to my IP" },
                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(32.dp).background(c.accent, control), contentAlignment = Alignment.Center) {
                    Icon(painterResource(R.drawable.ic_globe), null, tint = Color.White)
                }
                Text("ip", fontSize = 20.sp, fontWeight = bold)
            }
            Spacer(Modifier.weight(1f))
            Outline(browser(DOCS), "API documentation") {
                Text("API", Modifier.padding(horizontal = 4.dp), fontSize = 14.sp, fontWeight = bold)
            }
            val label = if (dark) "Switch to the light theme" else "Switch to the dark theme"
            Box(Modifier.clip(control).border(1.dp, c.line, control).size(36.dp)
                .combinedClickable(role = Role.Button, onLongClickLabel = "Use system theme",
                    onLongClick = { theme(Theme.System) },
                    onClick = { theme(if (dark) Theme.Light else Theme.Dark) }),
                contentAlignment = Alignment.Center) {
                Icon(painterResource(if (dark) R.drawable.ic_sun else R.drawable.ic_moon), label)
            }
        }
        HorizontalDivider(color = c.line)
    }
}

@Composable
private fun SearchField(value: String, change: (String) -> Unit, busy: Boolean, search: (String) -> Unit) {
    val c = LocalColors.current
    var invalid by remember(value) { mutableStateOf(false) }
    var focused by remember { mutableStateOf(false) }
    val ip = value.trim()
    val enabled = ip.isNotEmpty() && !busy
    fun submit() {
        if (!enabled) return
        if (looksLikeIp(ip)) search(ip) else invalid = true
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            val border = if (invalid) c.bad else if (focused) c.accent else c.line
            Row(Modifier.weight(1f).background(c.panel, control).border(1.dp, border, control)
                .padding(start = 13.dp), verticalAlignment = Alignment.CenterVertically) {
                BasicTextField(value, change, Modifier.weight(1f).onFocusChanged { focused = it.isFocused }
                    .semantics { contentDescription = "IP address to look up" },
                    textStyle = LocalTextStyle.current.copy(color = c.ink, fontSize = 16.sp),
                    singleLine = true, cursorBrush = SolidColor(c.accent),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri,
                        autoCorrectEnabled = false, imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { submit() }),
                    decorationBox = { input ->
                        Box(Modifier.fillMaxWidth().heightIn(min = 46.dp), contentAlignment = Alignment.CenterStart) {
                            if (value.isEmpty()) Text("IP address", color = c.muted, fontSize = 16.sp)
                            input()
                        }
                    })
                if (value.isNotEmpty()) Clear("Clear") { change("") }
            }
            Action("Look up", enabled, ::submit)
        }
        if (invalid) Detail("Enter a valid IPv4 or IPv6 address", c.bad)
    }
}

@Composable
private fun Footer() {
    val c = LocalColors.current
    FlowRow(Modifier.fillMaxWidth().padding(top = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(8.dp), maxItemsInEachRow = if (LocalWide.current) 4 else 1) {
        FooterLink("Location data from ", "MaxMind GeoLite2", "https://dev.maxmind.com/geoip/geolite2-free-geolocation-data/")
        FooterLink("", "API documentation", DOCS)
        FooterLink("Your data isn't collected. See the ", "source on GitHub", "https://github.com/sprytnyk/ip")
        Text("Version ${BuildConfig.VERSION_NAME}", fontSize = 13.sp, lineHeight = 1.5.em, color = c.muted)
    }
}

@Composable
private fun FooterLink(prefix: String, label: String, url: String) {
    val c = LocalColors.current
    val link = buildAnnotatedString {
        append(prefix)
        withStyle(SpanStyle(color = c.link, textDecoration = TextDecoration.Underline)) { append(label) }
    }
    Text(link, Modifier.clickable(onClick = browser(url)), color = c.muted, fontSize = 13.sp,
        lineHeight = 1.5.em, textAlign = TextAlign.Center)
}
