const sampleRecords = [
  { title: "Midnight Highway", artist: "The Night Signals", label: "#c36c4c" },
  { title: "Neon Coast", artist: "Velvet Current", label: "#5d7893" },
  { title: "Soft Signals", artist: "June Assembly", label: "#bba34d" },
  { title: "After the Rain", artist: "Low Season", label: "#7d9a72" }
];
let featuredRecords = sampleRecords;
let musicTracks = [];
let currentFeaturedRecord = 0;
let currentTrackIndex = 0;
const audio = document.querySelector("#turntable-audio");
const turntable = document.querySelector(".turntable");
const playButton = document.querySelector("#music-play");
const previousButton = document.querySelector("#music-previous");
const nextButton = document.querySelector("#music-next");
const progress = document.querySelector("#music-progress");
const volume = document.querySelector("#music-volume");
const statusText = document.querySelector("#music-player-status");
const note = document.querySelector("#music-player-note");
const trackArtwork = document.querySelector("#music-track-artwork");

function showRecord(index) {
  currentFeaturedRecord = (index % featuredRecords.length + featuredRecords.length) % featuredRecords.length;
  const record = featuredRecords[currentFeaturedRecord];
  document.querySelector("#turntable-record-title").textContent = record.title;
  document.querySelector("#turntable-record-artist").textContent = record.artist;
  document.querySelector("#cover-title").textContent = record.title;
  document.querySelector("#cover-artist").textContent = record.artist;
  document.querySelector("#vinyl-label").style.background = record.label || "#c36c4c";
  const sleeve = document.querySelector("#album-sleeve");
  sleeve.className = `album-sleeve cover-${currentFeaturedRecord % 4}`;
  if (record.imageUrl) {
    sleeve.style.backgroundImage = `url("${record.imageUrl.replaceAll('"', '%22')}")`;
    sleeve.style.backgroundSize = "cover";
    sleeve.style.backgroundPosition = "center";
  } else {
    sleeve.style.backgroundImage = "";
  }
  document.querySelector("#featured-record-position").textContent = `${String(currentFeaturedRecord + 1).padStart(2, "0")} / ${String(featuredRecords.length).padStart(2, "0")}`;
  document.querySelector("#previous-record").disabled = featuredRecords.length < 2;
  document.querySelector("#next-record").disabled = featuredRecords.length < 2;
}
document.querySelector("#previous-record").addEventListener("click", () => showRecord(currentFeaturedRecord - 1));
document.querySelector("#next-record").addEventListener("click", () => showRecord(currentFeaturedRecord + 1));
function formatTime(seconds) { if (!Number.isFinite(seconds)) return "0:00"; return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`; }
function setPlayerEnabled(enabled) { [playButton, previousButton, nextButton, progress, volume].forEach(control => control.disabled = !enabled); }
function loadTrack(index, shouldPlay = false) {
  if (!musicTracks.length) return;
  currentTrackIndex = (index + musicTracks.length) % musicTracks.length;
  const track = musicTracks[currentTrackIndex];
  audio.src = track.audioUrl;
  document.querySelector("#music-track-title").textContent = track.title;
  document.querySelector("#music-track-artist").textContent = track.artist;
  if (trackArtwork) { trackArtwork.hidden = !track.imageUrl; trackArtwork.src = track.imageUrl || ""; trackArtwork.alt = track.imageUrl ? `Artwork for ${track.title} by ${track.artist}` : ""; }
  statusText.textContent = "READY TO PLAY";
  progress.value = 0;
  document.querySelector("#music-current-time").textContent = "0:00";
  document.querySelector("#music-duration").textContent = "0:00";
  note.textContent = "Press play to listen.";
  if (shouldPlay) playTrack();
}
async function playTrack() {
  if (!musicTracks.length) return;
  try { await audio.play(); }
  catch (error) { statusText.textContent = "PLAYBACK UNAVAILABLE"; note.textContent = "This audio file could not be played. Check its format and storage permissions."; }
}
function updatePlaybackState() {
  const playing = !audio.paused && !audio.ended;
  turntable.classList.toggle("is-playing", playing);
  playButton.textContent = playing ? "Ⅱ" : "▶";
  playButton.setAttribute("aria-label", playing ? "Pause music" : "Play music");
  statusText.textContent = playing ? "NOW PLAYING" : "PAUSED";
}
playButton.addEventListener("click", () => audio.paused ? playTrack() : audio.pause());
previousButton.addEventListener("click", () => loadTrack(currentTrackIndex - 1, true));
nextButton.addEventListener("click", () => loadTrack(currentTrackIndex + 1, true));
volume.addEventListener("input", () => audio.volume = Number(volume.value));
progress.addEventListener("input", () => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(progress.value) / 100 * audio.duration; });
audio.addEventListener("play", updatePlaybackState);
audio.addEventListener("pause", updatePlaybackState);
audio.addEventListener("ended", () => musicTracks.length > 1 ? loadTrack(currentTrackIndex + 1, true) : updatePlaybackState());
audio.addEventListener("loadedmetadata", () => document.querySelector("#music-duration").textContent = formatTime(audio.duration));
audio.addEventListener("timeupdate", () => { if (Number.isFinite(audio.duration)) { progress.value = audio.currentTime / audio.duration * 100; document.querySelector("#music-current-time").textContent = formatTime(audio.currentTime); } });
audio.addEventListener("error", () => { if (audio.src) { statusText.textContent = "TRACK NOT FOUND"; note.textContent = "This audio file could not be loaded."; } });

async function loadTurntableData() {
  try {
    const [recordsResult, tracksResult] = await Promise.all([
      window.supabaseClient.from("inventory_items").select("title,artist,cover_color,image_url,featured,row_order").eq("featured", true).order("row_order", { ascending: true }),
      window.supabaseClient.from("music_tracks").select("title,artist,audio_path,cover_image_url,sort_order").eq("is_active", true).order("sort_order", { ascending: true })
    ]);
    if (recordsResult.error) throw recordsResult.error;
    if (tracksResult.error) throw tracksResult.error;
    if (recordsResult.data?.length) featuredRecords = recordsResult.data.map(row => ({ title: row.title, artist: row.artist, label: row.cover_color || "#c36c4c", imageUrl: row.image_url || "" }));
    musicTracks = (tracksResult.data || []).map(row => ({ ...row, imageUrl: row.cover_image_url || "", audioUrl: window.supabaseClient.storage.from("music").getPublicUrl(row.audio_path).data.publicUrl }));
  } catch (error) {
    console.error("Could not load turntable content from Supabase:", error);
    note.textContent = "Music is temporarily unavailable. Please try again later.";
  }
  showRecord(0);
  if (musicTracks.length) {
    setPlayerEnabled(true);
    audio.volume = Number(volume.value);
    loadTrack(0);
  } else {
    setPlayerEnabled(false);
    document.querySelector("#music-track-title").textContent = "No track loaded yet";
    document.querySelector("#music-track-artist").textContent = "Check back for the next spin";
    note.textContent = "The shop has not added a track yet.";
    statusText.textContent = "AWAITING MUSIC";
  }
}
showRecord(0);
loadTurntableData();
