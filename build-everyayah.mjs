// Noor Quran — extra reciters from EveryAyah.com (one MP3 per ayah).
// Joins each surah's ayah files into ONE file per surah and records where every ayah starts and ends,
// so the app plays them like its other reciters (offline download, Bismillah, repeat, ayah highlight).
// Run by .github/workflows/audio.yml (manual). Needs ffmpeg/ffprobe and the GitHub CLI (gh) with GH_TOKEN.
//   node build-everyayah.mjs            → every reciter in packs-config.json "everyayah" that is not built yet
//   node build-everyayah.mjs maher,ghamdi   → only these ids (rebuilds them even if they exist)
import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";

const CFG = JSON.parse(await fs.readFile("packs-config.json", "utf8"));
const REPO = process.env.GITHUB_REPOSITORY;
if (!REPO) throw new Error("GITHUB_REPOSITORY is not set");
const EA = process.env.NQ_EA || "https://everyayah.com/data";
const MAXCH = +process.env.NQ_MAXCH || 114, DRY = !!process.env.NQ_DRY; // test hooks
const PACKS = `https://github.com/${REPO}/releases/download/packs`;
const pad3 = n => String(n).padStart(3, "0");
const only = (process.argv[2] || "").split(",").map(s => s.trim()).filter(Boolean);
const list = (CFG.everyayah || []).filter(r => !only.length || only.includes(r.id));

// ayah counts per surah — from the app's own core text if present, else Quran.com
let vc = null;
try { const core = JSON.parse(await fs.readFile("bundle/core.json", "utf8")); vc = Object.fromEntries(core.chapters.map(c => [c.id, c.vc])); } catch (e) {}
if (!vc) { const r = await (await fetch("https://api.quran.com/api/v4/chapters")).json(); vc = Object.fromEntries(r.chapters.map(c => [c.id, c.verses_count])); }

async function dl(url, file) {
  for (let i = 0; i < 6; i++) {
    try { const r = await fetch(url); if (r.ok) { await fs.writeFile(file, Buffer.from(await r.arrayBuffer())); return; } if (r.status === 404) throw new Error("404 " + url); }
    catch (e) { if (String(e.message).startsWith("404")) throw e; }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error("download failed " + url);
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const x = items[i++]; await fn(x); } })); }
const dur = f => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
const gh = (...a) => DRY ? console.log("  [dry] gh", a.slice(0, 3).join(" ")) : execFileSync("gh", a, { stdio: "inherit" });

for (const r of list) {
  const id = "ea-" + r.id, tag = "audio-" + id;
  if (!only.length) { const h = await fetch(`${PACKS}/tm-${id}.json`, { method: "HEAD" }); if (h.ok) { console.log("already built:", r.name); continue; } }
  console.log("building", r.name, "from", r.folder);
  const out = `ea/${r.id}`, tmp = `ea/${r.id}/tmp`;
  await fs.rm(out, { recursive: true, force: true }); await fs.mkdir(tmp, { recursive: true });
  const surahs = {}; let audioBytes = 0;
  for (let ch = 1; ch <= MAXCH; ch++) {
    const n = vc[ch]; const files = [];
    for (let a = 1; a <= n; a++) files.push(`${tmp}/${pad3(ch)}${pad3(a)}.mp3`);
    await pool(files.map((f, i) => [f, i + 1]), 8, ([f, a]) => dl(`${EA}/${r.folder}/${pad3(ch)}${pad3(a)}.mp3`, f));
    // ayah boundaries = running total of each file's length (the join copies the audio frames unchanged)
    let t = 0; const v = [];
    for (const f of files) { const d = Math.round(dur(f) * 1000); v.push([t, t + d, []]); t += d; }
    await fs.writeFile(`${tmp}/list.txt`, files.map(f => `file '${f.split("/").pop()}'`).join("\n"));
    const mp3 = `${out}/${pad3(ch)}.mp3`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", `${tmp}/list.txt`, "-map_metadata", "-1", "-c", "copy", mp3]);
    const b = (await fs.stat(mp3)).size; audioBytes += b;
    surahs[ch] = { u: `https://github.com/${REPO}/releases/download/${tag}/${pad3(ch)}.mp3`, b, v };
    for (const f of files) await fs.rm(f, { force: true });
    if (ch % 10 === 0) console.log(" ", r.name, "surah", ch);
  }
  // publish the 114 surah files, then the reciter pack (build-packs.mjs adds it to the app's catalog)
  try { gh("release", "view", tag, "--repo", REPO); } catch (e) { gh("release", "create", tag, "--repo", REPO, "--title", `Audio · ${r.name} (EveryAyah.com)`, "--notes", `Surah files joined from EveryAyah.com (${r.folder}) for the Noor Quran app.`, "--latest=false"); }
  const mp3s = []; for (let ch = 1; ch <= MAXCH; ch++) mp3s.push(`${out}/${pad3(ch)}.mp3`);
  for (let i = 0; i < mp3s.length; i += 20) gh("release", "upload", tag, ...mp3s.slice(i, i + 20), "--repo", REPO, "--clobber");
  const manifest = { id: "tm-" + id, type: "timing", reciter: id, name: r.name, style: r.style || "Murattal", words: false, audioBytes, source: "EveryAyah.com", sourceKey: r.folder };
  await fs.writeFile(`${out}/tm-${id}.json`, JSON.stringify({ manifest, data: { surahs } }));
  gh("release", "upload", "packs", `${out}/tm-${id}.json`, "--repo", REPO, "--clobber");
  if (!DRY) await fs.rm(out, { recursive: true, force: true });
  console.log("done:", r.name, (audioBytes / 1048576).toFixed(0) + " MB");
}
