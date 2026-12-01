// Noor Quran — translations and short tafsirs from QuranEnc.com (King Fahd Complex project).
// QuranEnc terms: no change to the text, credit the publisher and QuranEnc.com, keep to the latest version, no ads.
// Called from build-packs.mjs. Every translation is optional: one that fails is skipped, the build goes on.
export async function buildQuranEnc({ CFG, chIds, verseCount, get, pool, writePack }) {
  const QE = process.env.NQ_QE || "https://quranenc.com/api/v1";
  const keys = CFG.quranenc || [], tkeys = CFG.quranencTafsir || [];
  if (!keys.length && !tkeys.length) return;
  let list = [];
  try { const r = await get(`${QE}/translations/list`); list = Array.isArray(r) ? r : (r?.translations || []); } catch (e) { console.warn("QuranEnc list failed:", e.message); }
  const meta = Object.fromEntries(list.map(t => [t.key, t]));
  const dn = new Intl.DisplayNames(["en"], { type: "language" });
  const total = chIds.reduce((s, ch) => s + (verseCount[ch] || 0), 0);
  const one = async (key, type) => {
    try {
      const m = meta[key] || {};
      const iso = m.language_iso_code || key.split("_")[0];
      let lang = key.split("_")[0];
      try { const n = dn.of(iso); if (n && n !== iso) lang = n.toLowerCase(); } catch (e) {}
      const data = {};
      await pool(chIds, 6, async ch => {
        const d = await get(`${QE}/translation/sura/${key}/${ch}`);
        for (const r of d?.result || []) {
          let t = String(r.translation || "").replace(/\s+\n/g, "\n").trim();
          if (type === "tafsir") t = t.replace(/^\s*\d+\.\d+\.\s*/, "");
          const fn = String(r.footnotes || "").trim();
          if (fn) t += "\n\n" + fn;
          if (t) data[`${+r.sura || ch}:${+r.aya}`] = t;
        }
      });
      const n = Object.keys(data).length;
      if (n < total * 0.98) { console.warn(`QuranEnc ${key}: only ${n}/${total} ayahs — skipped`); return; }
      const title = String(m.title || "");
      const name = (title.replace(/^.*?(Translation|translation)\s*(\([^)]*\))?\s*-\s*/, "").trim() || (type === "tafsir" ? "Al-Mukhtasar" : key)) ;
      const Lang = lang[0].toUpperCase() + lang.slice(1);
      // app shows "author" as the title and "name" under it — translator first, then language + source credit
      await writePack({ id: (type === "tafsir" ? "qt-" : "qe-") + key, type, name: `${Lang} — ${name} · QuranEnc.com`, author: name, lang, source: "QuranEnc.com", sourceVersion: m.version || "", sourceKey: key, translator: m.description || "" }, data);
    } catch (e) { console.warn("QuranEnc failed:", key, e.message); }
  };
  for (const k of keys) await one(k, "translation");
  for (const k of tkeys) await one(k, "tafsir");
}
