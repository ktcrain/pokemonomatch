/**
 * Pokémon cry player.
 *
 * Loads the pre-built name→cry mapping from public/data/pokemon-cries-map.json
 * and plays the matching MP3 from public/audio/cries/.
 */

interface CryEntry {
  name: string;
  cry: string | null;
}

// Lazily loaded map: lowercase name → cry filename
let nameMap: Map<string, string> | null = null;

async function getNameMap(): Promise<Map<string, string>> {
  if (nameMap) return nameMap;
  const res = await fetch("/data/pokemon-cries-map.json");
  const data: Record<string, CryEntry> = await res.json();
  nameMap = new Map();
  for (const entry of Object.values(data)) {
    if (entry.cry) nameMap.set(entry.name.toLowerCase(), entry.cry);
  }
  return nameMap;
}

// Keep one Audio instance per filename to avoid overlapping duplicates
const playing = new Map<string, HTMLAudioElement>();

/**
 * Play the cry for a Pokémon by its display label (e.g. "Pikachu").
 * Silently no-ops if no cry is found.
 */
export async function playCry(label: string): Promise<void> {
  const map = await getNameMap();
  const cryFile = map.get(label.toLowerCase());
  if (!cryFile) return;

  const src = `/audio/cries/${cryFile}`;

  // Stop any currently playing instance of this cry
  const prev = playing.get(src);
  if (prev) {
    prev.pause();
    prev.currentTime = 0;
  }

  const audio = new Audio(src);
  audio.volume = 0.7;
  playing.set(src, audio);
  audio.addEventListener("ended", () => playing.delete(src));
  await audio.play().catch(() => {
    /* autoplay policy – silently ignore */
  });
}

/**
 * Preload the cry map (call early to warm the cache).
 */
export function preloadCryMap(): void {
  getNameMap().catch(() => {});
}
