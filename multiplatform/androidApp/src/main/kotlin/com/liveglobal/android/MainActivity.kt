package com.liveglobal.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.liveglobal.domain.LiveRoom

private val DarkObsidian = Color(0xFF070812)
private val ElevatedSurface = Color(0xFF101224)
private val ElectricViolet = Color(0xFF8B5CF6)
private val ElectricBlue = Color(0xFF3B82F6)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = DarkObsidian,
                    surface = ElevatedSurface,
                    primary = ElectricViolet,
                    secondary = ElectricBlue
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize(), color = DarkObsidian) {
                    LiveGlobalAndroidHome(rooms = emptyList())
                }
            }
        }
    }
}

@Composable
fun LiveGlobalAndroidHome(rooms: List<LiveRoom>) {
    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        Text(
            text = "LIVE GLOBAL",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = Color.White
        )
        Spacer(modifier = Modifier.height(16.dp))
        LazyVerticalGrid(
            columns = GridCells.Adaptive(minSize = 160.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            items(rooms, key = { it.id }) { room ->
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = ElevatedSurface)
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(room.title, color = Color.White, fontWeight = FontWeight.SemiBold)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            "${room.hostName} · ${room.country} · ${room.viewerCount}",
                            color = Color(0xFF94A3B8),
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
        }
    }
}
