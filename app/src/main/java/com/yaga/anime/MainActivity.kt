package com.yaga.anime

import android.app.DownloadManager
import android.content.Context
import android.content.ContentValues
import android.os.Build
import android.provider.MediaStore
import java.io.FileInputStream
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.json.JSONArray
import java.io.File

private data class Source(val id: String, val name: String)
private data class Anime(val id: String, val title: String, val type: String, val provider: String)
private data class Episode(val number: String, val title: String, val url: String)
private data class StreamOption(val url: String, val quality: String, val headers: Map<String, String>)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!Python.isStarted()) Python.start(AndroidPlatform(this))
        setContent { YagaApp() }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun YagaApp() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val engine = remember { Python.getInstance().getModule("yaga_engine") }
    var sources by remember { mutableStateOf(listOf<Source>()) }
    var selectedSource by remember { mutableStateOf("all") }
    var activeProvider by remember { mutableStateOf("all") }
    var query by remember { mutableStateOf("") }
    var animeResults by remember { mutableStateOf(listOf<Anime>()) }
    var episodes by remember { mutableStateOf(listOf<Episode>()) }
    var streams by remember { mutableStateOf(listOf<StreamOption>()) }
    var selectedTitle by remember { mutableStateOf("") }
    var playingUrl by remember { mutableStateOf("") }
    var playingHeaders by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Choose a source and search for anime.") }
    var error by remember { mutableStateOf("") }
    var showPlayer by remember { mutableStateOf(false) }
    var downloadBusy by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        try {
            val raw = withContext(Dispatchers.IO) { engine.callAttr("sources").toString() }
            val arr = JSONArray(raw)
            sources = (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i); Source(o.getString("id"), o.getString("name"))
            }
        } catch (e: Exception) { error = "Engine startup: ${e.message}" }
    }

    fun search() {
        if (query.isBlank() || busy) return
        busy = true; error = ""; episodes = emptyList(); streams = emptyList(); showPlayer = false
        status = "Searching ${selectedSource}…"
        scope.launch {
            try {
                val raw = withContext(Dispatchers.IO) { engine.callAttr("search", selectedSource, query.trim()).toString() }
                val obj = JSONObject(raw)
                if (obj.has("error")) error = obj.optString("error")
                val arr = obj.optJSONArray("items") ?: JSONArray()
                animeResults = (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i)
                    Anime(o.getString("id"), o.optString("title", "Unknown"), o.optString("type", "Anime"), o.optString("provider", selectedSource))
                }
                status = if (animeResults.isEmpty()) "No results from this source. Try another source." else "${animeResults.size} results found."
            } catch (e: Exception) { error = e.message ?: "Search failed"; status = "Search failed." }
            finally { busy = false }
        }
    }

    fun loadEpisodes(anime: Anime) {
        busy = true; error = ""; streams = emptyList(); showPlayer = false
        selectedTitle = anime.title; activeProvider = anime.provider; status = "Loading episodes for ${anime.title}…"
        scope.launch {
            try {
                val raw = withContext(Dispatchers.IO) { engine.callAttr("episodes", anime.provider, anime.id).toString() }
                val obj = JSONObject(raw)
                if (obj.has("error")) error = obj.optString("error")
                val arr = obj.optJSONArray("items") ?: JSONArray()
                episodes = (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i)
                    Episode(o.optString("number"), o.optString("title"), o.optString("url"))
                }
                status = if (episodes.isEmpty()) "No episodes returned by this source." else "${episodes.size} episodes available."
            } catch (e: Exception) { error = e.message ?: "Could not load episodes" }
            finally { busy = false }
        }
    }

    fun resolveEpisode(ep: Episode) {
        busy = true; error = ""; streams = emptyList(); status = "Finding video streams for episode ${ep.number}…"
        scope.launch {
            try {
                val raw = withContext(Dispatchers.IO) { engine.callAttr("resolve", activeProvider, ep.url).toString() }
                val obj = JSONObject(raw)
                if (obj.has("error")) error = obj.optString("error")
                val arr = obj.optJSONArray("streams") ?: JSONArray()
                streams = (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i); val h = o.optJSONObject("headers") ?: JSONObject()
                    val headers = buildMap { val it = h.keys(); while (it.hasNext()) { val k = it.next(); put(k, h.optString(k)) } }
                    StreamOption(o.getString("url"), o.optString("quality", "auto"), headers)
                }.sortedByDescending { it.quality.filter(Char::isDigit).toIntOrNull() ?: 0 }
                status = if (streams.isEmpty()) "No playable stream was found." else "${streams.size} stream options found."
            } catch (e: Exception) { error = e.message ?: "Stream resolution failed" }
            finally { busy = false }
        }
    }

    fun play(option: StreamOption) {
        playingUrl = option.url; playingHeaders = option.headers; showPlayer = true
    }

    fun download(option: StreamOption) {
        if (downloadBusy) return
        downloadBusy = true; error = ""; status = "Preparing download…"
        scope.launch {
            try {
                val headerObject = JSONObject(); option.headers.forEach { (k, v) -> headerObject.put(k, v) }; val headers = headerObject.toString()
                val folder = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Yaga").absolutePath
                val safeName = (selectedTitle.ifBlank { "Anime" } + "_" + System.currentTimeMillis())
                val raw = withContext(Dispatchers.IO) { engine.callAttr("download_stream", option.url, headers, folder, safeName).toString() }
                val obj = JSONObject(raw)
                if (obj.has("error")) throw IllegalStateException(obj.optString("error"))
                val savedPath = obj.optString("path")
                val visibleLocation = publishToDownloads(context, savedPath)
                status = "Download saved to Downloads/Yaga: $visibleLocation"
            } catch (e: Exception) { error = e.message ?: "Download failed"; status = "Download failed." }
            finally { downloadBusy = false }
        }
    }

    MaterialTheme(colorScheme = darkColorScheme(
        primary = androidx.compose.ui.graphics.Color(0xFFB79CFF),
        secondary = androidx.compose.ui.graphics.Color(0xFF8CE5D2),
        background = androidx.compose.ui.graphics.Color(0xFF101018),
        surface = androidx.compose.ui.graphics.Color(0xFF191925)
    )) {
        Scaffold(topBar = {
            TopAppBar(title = {
                Column {
                    Text("YAGA", fontWeight = FontWeight.Black, style = MaterialTheme.typography.titleLarge)
                    Text("ANIME • DISCOVER • WATCH", style = MaterialTheme.typography.labelSmall)
                }
            })
        }) { padding ->
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding).padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                contentPadding = PaddingValues(top = 12.dp, bottom = 32.dp)
            ) {
                item {
                    Card(shape = RoundedCornerShape(20.dp)) {
                        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text("Find your next anime", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                            var expanded by remember { mutableStateOf(false) }
                            ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = !expanded }) {
                                OutlinedTextField(
                                    value = sources.firstOrNull { it.id == selectedSource }?.name ?: selectedSource,
                                    onValueChange = {}, readOnly = true, label = { Text("Anime source") },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
                                    modifier = Modifier.menuAnchor().fillMaxWidth()
                                )
                                ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                                    sources.forEach { src ->
                                        DropdownMenuItem(text = { Text(src.name) }, onClick = { selectedSource = src.id; expanded = false })
                                    }
                                }
                            }
                            OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Anime title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            Button(onClick = { search() }, enabled = !busy && query.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
                                Text(if (busy) "Please wait…" else "Search anime")
                            }
                        }
                    }
                }
                item {
                    Text(status, style = MaterialTheme.typography.bodyMedium)
                    if (busy) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp))
                    if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
                if (showPlayer && playingUrl.isNotBlank()) {
                    item {
                        YagaPlayer(playingUrl, playingHeaders)
                    }
                }
                if (animeResults.isNotEmpty()) item { Text("SEARCH RESULTS", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold) }
                items(animeResults, key = { "${it.provider}:${it.id}" }) { anime ->
                    Card(Modifier.fillMaxWidth().clickable { loadEpisodes(anime) }, shape = RoundedCornerShape(14.dp)) {
                        Column(Modifier.padding(14.dp)) {
                            Text(anime.title, fontWeight = FontWeight.SemiBold)
                            Text(anime.type, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                        }
                    }
                }
                if (episodes.isNotEmpty()) item { Text("EPISODES • $selectedTitle", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold) }
                items(episodes, key = { "${it.url}:${it.number}" }) { ep ->
                    Card(Modifier.fillMaxWidth().clickable { resolveEpisode(ep) }, shape = RoundedCornerShape(12.dp)) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(ep.number, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold, modifier = Modifier.width(48.dp))
                            Text(ep.title, modifier = Modifier.weight(1f))
                            Text("OPEN", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
                if (streams.isNotEmpty()) {
                    item { Text("AVAILABLE STREAMS", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold) }
                    items(streams) { stream ->
                        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${stream.quality} • ${if (stream.url.contains(".m3u8")) "HLS" else "Video"}", fontWeight = FontWeight.SemiBold)
                                    Text("Tap Watch to play", style = MaterialTheme.typography.labelSmall)
                                }
                                TextButton(onClick = { play(stream) }) { Text("WATCH") }
                                TextButton(onClick = { download(stream) }, enabled = !downloadBusy) { Text("SAVE") }
                            }
                        }
                    }
                }
                item {
                    Text("Yaga uses the provider modules included with your AnimeDL source. Availability depends on each provider's servers and regional access.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun YagaPlayer(url: String, headers: Map<String, String>) {
    val context = LocalContext.current
    val player = remember(url) {
        val factory = DefaultHttpDataSource.Factory().setUserAgent("Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36").setDefaultRequestProperties(headers)
        ExoPlayer.Builder(context).setMediaSourceFactory(androidx.media3.exoplayer.source.DefaultMediaSourceFactory(factory)).build().apply {
            val item = MediaItem.Builder().setUri(url).apply {
                if (url.contains(".m3u8", ignoreCase = true)) setMimeType(MimeTypes.APPLICATION_M3U8)
            }.build()
            setMediaItem(item); prepare(); playWhenReady = true
        }
    }
    DisposableEffect(player) { onDispose { player.release() } }
    AndroidView(factory = { ctx -> PlayerView(ctx).apply { this.player = player } }, modifier = Modifier.fillMaxWidth().height(230.dp))
}


private fun publishToDownloads(context: Context, sourcePath: String): String {
    val source = File(sourcePath)
    require(source.exists() && source.length() > 0) { "Downloaded file is missing or empty" }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, source.name)
            put(MediaStore.MediaColumns.MIME_TYPE, if (source.extension.equals("ts", true)) "video/mp2t" else "video/mp4")
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Yaga")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: error("Android could not create the download file")
        context.contentResolver.openOutputStream(uri)?.use { output ->
            FileInputStream(source).use { input -> input.copyTo(output) }
        } ?: error("Android could not open the download destination")
        val complete = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
        context.contentResolver.update(uri, complete, null, null)
        source.delete()
        return source.name
    }
    val directory = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Yaga")
    if (!directory.exists()) directory.mkdirs()
    val destination = File(directory, source.name)
    source.copyTo(destination, overwrite = true)
    source.delete()
    return destination.absolutePath
}
