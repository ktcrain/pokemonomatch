/**
 * build-pokemon-db.mjs
 *
 * Downloads official artwork PNGs for all 1025 Pokémon and writes
 * public/data/pokemon-db.json with rich metadata.
 *
 * Usage:  node scripts/build-pokemon-db.mjs
 *
 * Incremental: already-downloaded images and already-recorded rows are skipped
 * so you can safely rerun after interruption.
 */

import https from "https";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const IMG_DIR = path.join(ROOT, "public", "img", "pokemon");
const DB_PATH = path.join(ROOT, "public", "data", "pokemon-db.json");
const CRIES_MAP_PATH = path.join(ROOT, "public", "data", "pokemon-cries-map.json");

const POKEAPI_BASE = "https://pokeapi.co/api/v2";
const ARTWORK_BASE =
  "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork";

const TOTAL = 1025;
const BATCH = 20;       // parallel PokéAPI fetches
const IMG_CONCURRENCY = 10; // parallel image downloads

// ── Helpers ──────────────────────────────────────────────────────────────────

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "build-pokemon-db/1.0" } }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        return get(res.headers.location).then(resolve).catch(reject);
      }
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(new Error(`JSON parse error for ${url}: ${e.message}`)); }
      });
      res.on("error", reject);
    }).on("error", reject);
  });
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest)) return resolve(false); // already exists
    const tmp = dest + ".tmp";
    const file = fs.createWriteStream(tmp);
    https.get(url, { headers: { "User-Agent": "build-pokemon-db/1.0" } }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        file.close();
        fs.unlink(tmp, () => {});
        return downloadFile(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.unlink(tmp, () => {});
        return resolve(false); // no artwork available (skip)
      }
      res.pipe(file);
      file.on("finish", () => {
        file.close();
        fs.renameSync(tmp, dest);
        resolve(true);
      });
    }).on("error", (e) => {
      fs.unlink(tmp, () => {});
      reject(e);
    });
  });
}

async function runBatch(items, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += IMG_CONCURRENCY) {
    const chunk = items.slice(i, i + IMG_CONCURRENCY);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

// ── Load existing state ──────────────────────────────────────────────────────

fs.mkdirSync(IMG_DIR, { recursive: true });

const criesMap = JSON.parse(fs.readFileSync(CRIES_MAP_PATH, "utf8"));

/** @type {Record<string, object>} */
const db = fs.existsSync(DB_PATH)
  ? JSON.parse(fs.readFileSync(DB_PATH, "utf8"))
  : {};

function saveDb() {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// ── Step 1: Fetch metadata from PokéAPI ─────────────────────────────────────

const needsMeta = [];
for (let id = 1; id <= TOTAL; id++) {
  if (!db[id]) needsMeta.push(id);
}

if (needsMeta.length) {
  console.log(`Fetching metadata for ${needsMeta.length} Pokémon from PokéAPI…`);
  let fetched = 0;
  for (let i = 0; i < needsMeta.length; i += BATCH) {
    const batch = needsMeta.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (id) => {
        try {
          const data = await get(`${POKEAPI_BASE}/pokemon/${id}`);
          const cryEntry = criesMap[String(id)];
          db[id] = {
            id,
            name: data.name,
            label: data.name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
            types: data.types.map((t) => t.type.name),
            height: data.height,   // decimetres
            weight: data.weight,   // hectograms
            img: `/img/pokemon/${id}.png`,
            cry: cryEntry?.cry ?? null,
          };
        } catch (e) {
          console.warn(`  ⚠ Skipped #${id}: ${e.message}`);
        }
      }),
    );
    fetched += batch.length;
    process.stdout.write(`  ${fetched}/${needsMeta.length} metadata fetched\r`);
    saveDb(); // checkpoint after every batch
  }
  console.log(`\nMetadata complete.`);
} else {
  console.log("Metadata already up-to-date.");
}

// ── Step 2: Download images ──────────────────────────────────────────────────

const needsImg = Object.values(db).filter(
  (p) => !fs.existsSync(path.join(IMG_DIR, `${p.id}.png`))
);

if (needsImg.length) {
  console.log(`Downloading ${needsImg.length} artwork images…`);
  let done = 0;
  await runBatch(needsImg, async (p) => {
    const dest = path.join(IMG_DIR, `${p.id}.png`);
    const url = `${ARTWORK_BASE}/${p.id}.png`;
    try {
      const downloaded = await downloadFile(url, dest);
      done++;
      if (done % 50 === 0 || done === needsImg.length) {
        process.stdout.write(`  ${done}/${needsImg.length} images downloaded\r`);
      }
      return downloaded;
    } catch (e) {
      console.warn(`\n  ⚠ Image failed #${p.id}: ${e.message}`);
      return false;
    }
  });
  console.log(`\nImages complete.`);
} else {
  console.log("Images already up-to-date.");
}

// ── Summary ───────────────────────────────────────────────────────────────────

const imgCount = fs.readdirSync(IMG_DIR).filter((f) => f.endsWith(".png")).length;
const withCry = Object.values(db).filter((p) => p.cry).length;
console.log(
  `\nDone! DB: ${Object.keys(db).length} Pokémon  |  Images: ${imgCount}  |  With cry: ${withCry}`
);
console.log(`Output: public/data/pokemon-db.json`);
