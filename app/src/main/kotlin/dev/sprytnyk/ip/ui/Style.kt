package dev.sprytnyk.ip.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import dev.sprytnyk.ip.R

internal class Palette(dark: Boolean) {
    val bg = if (dark) Color(0xff101724) else Color(0xfff1f5fc)
    val panel = if (dark) Color(0xff151f32) else Color.White
    val ink = if (dark) Color(0xfff1f5fd) else Color(0xff111d34)
    val muted = if (dark) Color(0xffb6c4da) else Color(0xff4a5b74)
    val line = if (dark) Color(0xff303f55) else Color(0xffdce3ed)
    val accent = if (dark) Color(0xff3364e2) else Color(0xff1d4ed8)
    val link = if (dark) Color(0xff8cb4ff) else accent
    val pressed = if (dark) Color(0xff293d60) else Color(0xffeaf1ff)
    val ok = if (dark) Color(0xff7dd3ae) else Color(0xff047857)
    val okBg = if (dark) Color(0xff122e31) else Color(0xffeffaf5)
    val bad = if (dark) Color(0xfffda4af) else Color(0xffbe123c)
    val badBg = if (dark) Color(0xff372230) else Color(0xfffff1f2)
}

internal val LocalColors = staticCompositionLocalOf { Palette(false) }
internal val LocalWide = staticCompositionLocalOf { false }
internal val control = RoundedCornerShape(8.dp)
internal val bold = FontWeight.SemiBold

@Composable
internal fun Panel(content: @Composable ColumnScope.() -> Unit) {
    val c = LocalColors.current
    val shape = RoundedCornerShape(12.dp)
    Column(
        Modifier.fillMaxWidth().background(c.panel, shape).border(1.dp, c.line, shape)
            .padding(if (LocalWide.current) 25.dp else 17.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        content = content
    )
}

@Composable
internal fun Heading(title: String, note: String? = null, action: @Composable () -> Unit = {}) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f).semantics { heading() }, fontSize = 18.sp,
                lineHeight = 1.35.em, fontWeight = bold)
            action()
        }
        if (note != null) Detail(note)
    }
}

@Composable
internal fun Detail(value: String, color: Color = LocalColors.current.muted) {
    Text(value, color = color, fontSize = 14.sp, lineHeight = 1.5.em)
}

@Composable
internal fun Action(title: String, enabled: Boolean = true, onClick: () -> Unit) {
    val c = LocalColors.current
    Box(Modifier.heightIn(min = 46.dp).clip(control).background(if (enabled) c.accent else c.line)
        .clickable(enabled, role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center) {
        Text(title, color = if (enabled) Color.White else c.muted, fontSize = 16.sp, fontWeight = bold)
    }
}

@Composable
internal fun Outline(onClick: () -> Unit, label: String? = null, content: @Composable RowScope.() -> Unit) {
    Row(Modifier.sizeIn(minWidth = 36.dp, minHeight = 36.dp).clip(control)
        .background(LocalColors.current.panel).border(1.dp, LocalColors.current.line, control)
        .clickable(role = Role.Button, onClick = onClick)
        .semantics { if (label != null) contentDescription = label }.padding(horizontal = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically, content = content)
}

@Composable
internal fun Clear(label: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clip(control).clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center) {
        Icon(painterResource(R.drawable.ic_x), label, tint = LocalColors.current.muted)
    }
}
