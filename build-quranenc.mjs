// Noor Quran — translations and short tafsirs from QuranEnc.com (King Fahd Complex project).
// QuranEnc terms: no change to the text, credit the publisher and QuranEnc.com, keep to the latest version, no ads.
// Called from build-packs.mjs. Every translation is optional: one that fails is skipped, the build goes on.
export async function buildQuranEnc({ CFG, chIds, verseCount, get, pool, writePack }) {
  const QE = process.env.NQ_QE || "https://quranenc.com/api/v1";
  const keys = CFG.quranenc || [], tkeys = CFG.quranencTafsir || [], skeys = CFG.quranencSaadi || [];
  if (!keys.length && !tkeys.length && !skeys.length) return;
  let list = [];
  try { const r = await get(`${QE}/translations/list`); list = Array.isArray(r) ? r : (r?.translations || []); } catch (e) { console.warn("QuranEnc list failed:", e.message); }
  const meta = Object.fromEntries(list.map(t => [t.key, t]));
  const dn = new Intl.DisplayNames(["en"], { type: "language" });
  const total = chIds.reduce((s, ch) => s + (verseCount[ch] || 0), 0);
  const one = async (key, type) => {
    try {
      // quick probe: a key QuranEnc does not have is skipped without 114 requests
      const pr = await get(`${QE}/translation/aya/${key}/1/1`);
      if (!pr || !(pr.result || pr).translation) { console.warn(`QuranEnc ${key}: not available — skipped`); return; }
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
      // a tafsir explains some ayahs together: point those ayahs at the one that carries the text
      if (type === "tafsir") for (const ch of chIds) { let last = null; for (let a = 1; a <= (verseCount[ch] || 0); a++) { const k = `${ch}:${a}`; if (data[k]) last = k; else if (last) data[k] = "@" + last; } }
      const n = Object.keys(data).length;
      if (n < total * (type === "tafsir" ? 0.9 : 0.98)) { console.warn(`QuranEnc ${key}: only ${n}/${total} ayahs — skipped`); return; }
      const title = String(m.title || "");
      const name = (title.replace(/^.*?(Translation|translation)\s*(\([^)]*\))?\s*-\s*/, "").trim() || (type === "tafsir" ? "Al-Mukhtasar" : key)) ;
      const Lang = lang[0].toUpperCase() + lang.slice(1);
      // app shows "author" as the title and "name" under it — translator first, then language + source credit
      await writePack({ id: (type === "tafsir" ? "qt-" : "qe-") + key, type, name: `${Lang} — ${name} · QuranEnc.com`, author: name, lang, source: "QuranEnc.com", sourceVersion: m.version || "", sourceKey: key, translator: m.description || "" }, data);
    } catch (e) { console.warn("QuranEnc failed:", key, e.message); }
  };
  for (const k of keys) await one(k, "translation");
  for (const k of tkeys) await one(k, "tafsir");
  // As-Sa'di's tafsir — QuranEnc tafsir API: blocks {sura, from_aya, to_aya, type, text}; from_aya 0 = the surah's introduction
  let slist = [];
  try { const r = await get(`${QE}/tafsirs/list`); slist = Array.isArray(r) ? r : (r?.tafsirs || r?.result || []); } catch (e) {}
  const smeta = Object.fromEntries(slist.map(t => [t.key, t]));
  for (const key of skeys) {
    try {
      const m = smeta[key] || {}; const iso = m.language_iso_code || key.split("_")[0];
      let lang = key.split("_")[0]; try { const nm = dn.of(iso); if (nm && nm !== iso) lang = nm.toLowerCase(); } catch (e) {}
      const data = {};
      await pool(chIds, 4, async ch => {
        const d = await get(`${QE}/tafsir/sura/${key}/${ch}`);
        const intro = [], by = {};
        for (const b of d?.result || []) {
          const t = String(b.text || "").replace(/\s+\n/g, "\n").trim(); if (!t) continue;
          const fa = +b.from_aya || 0, ta = Math.max(fa, +b.to_aya || fa);
          if (!fa) { if (!/البسملة|بسملة/.test(b.type || "")) intro.push(t); continue; }
          (by[fa] ||= []).push(t);
          for (let a = fa + 1; a <= ta; a++) if (!by[a]) data[`${ch}:${a}`] = `@${ch}:${fa}`;
        }
        for (const a in by) data[`${ch}:${a}`] = by[a].join("\n\n");
        if (intro.length) data[`${ch}:1`] = "## " + intro.join("\n") + (data[`${ch}:1`] && !data[`${ch}:1`].startsWith("@") ? "\n\n" + data[`${ch}:1`] : "");
      });
      for (const ch of chIds) { let last = null; for (let a = 1; a <= (verseCount[ch] || 0); a++) { const k = `${ch}:${a}`; if (data[k]) last = k; else if (last) data[k] = "@" + last; } }
      const n = Object.keys(data).length;
      if (n < total * 0.9) { console.warn(`QuranEnc tafsir ${key}: only ${n}/${total} ayahs — skipped`); continue; }
      const Lang = lang[0].toUpperCase() + lang.slice(1);
      await writePack({ id: "qs-" + key, type: "tafsir", name: `${Lang} — Tafsir As-Sa'di · QuranEnc.com`, author: "Tafsir As-Sa'di", lang, source: "QuranEnc.com", sourceVersion: m.version || "", sourceKey: key }, data);
    } catch (e) { console.warn("QuranEnc tafsir failed:", key, e.message); }
  }
}
