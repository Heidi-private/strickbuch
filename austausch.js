// ---------- Muster laden, Sicherung speichern und laden, Programmstart ----------
// Auf dem Mac stehen die Anleitungen im Ordner "Muster". In der iPad-Fassung werden sie als Datei geladen
// und nur auf dem Gerät gespeichert, nie im Internet.

const MUSTERBANK = (() => {
  let db;
  const oeffnen = () => db ||= new Promise((ja, nein) => {
    const r = indexedDB.open("strumpf-app-muster", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("muster");
    r.onsuccess = () => ja(r.result); r.onerror = r.onblocked = () => nein(r.error);
  });
  const tu = async (art, f) => { const d = await oeffnen();
    return new Promise((ja, nein) => { const t = d.transaction("muster", art), r = f(t.objectStore("muster"));
      t.oncomplete = () => ja(r.result); t.onerror = t.onabort = () => nein(t.error); }); };
  return { alle: () => tu("readonly", s => s.getAll()), lege: x => tu("readwrite", s => s.put(x, x.id)), loesche: id => tu("readwrite", s => s.delete(id)) };
})();
const geladen = new Set();                // Kennungen der als Datei geladenen Muster
function nimmMuster(x) {
  const i = MUSTER.findIndex(k => k.id === x.id);
  if (i < 0) MUSTER.push(x); else MUSTER[i] = x;
  geladen.add(x.id);
}

// ---------- Dateien prüfen ----------
const istBild = b => typeof b === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b);
const istKennung = k => typeof k === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(k);
const istZahl = n => Number.isInteger(n) && n >= 0 && n < 1000;
const FEHLER = { muster: "Diese Musterdatei ist beschädigt oder passt nicht zur App.", art: "Das ist weder ein Muster noch eine Sicherung aus dem Strickbuch." };
const istFolge = f => Array.isArray(f) && f.every(z => Object.hasOwn(ZEICHEN, z));
const istText = t => t === undefined || typeof t === "string" && /^[\p{L}\p{N} .,:;„“()\/+-]{0,200}$/u.test(t);
// Muster über vier Nadeln (Vorderseite, Rückseite je Socke)
function pruefeNadeln(x) {
  const s = x.strickschrift, runden = r => r && Object.entries(r).every(([k, f]) => /^\d+$/.test(k) && istFolge(f));
  return runden(s.vorn) && s.rueck.length === 2 && s.rueck.every(runden) && Array.isArray(x.socken) && x.socken.length === 2 && x.socken.every(n => /^[\p{L} ]{1,30}$/u.test(n))
    && Object.entries(s.groessen).every(([k, n]) => /^\d+$/.test(k) && /^[\p{L}\p{N}]{1,5}$/u.test(n)) && (x.oberfussAb === undefined || istZahl(x.oberfussAb))
    && x.teile.every(t => [t.muster, t.passt, t.hinweis, t.vorher].every(istText)
      && (t.typ !== "bund" || istFolge(t.vorn) && istFolge(t.rueck)) && (t.typ !== "uebergang" || runden(t.vorn) && t.rueck.length === 2 && t.rueck.every(runden)));
}
function pruefeMuster(x) {
  const gut = x && istKennung(x.id) && typeof x.name === "string" && istBild(x.foto) && Array.isArray(x.original) && x.original.every(istBild)
    && Array.isArray(x.teile) && x.teile.every(t => istKennung(t.id) && BAU[t.typ] && /^[\p{L} ]{1,30}$/u.test(t.name)
      && ["anzahl", "saetze", "maschen", "rand", "aufnahme", "abRunde", "jede", "bis"].every(k => t[k] === undefined || istZahl(t[k])))
    && istZahl(x.maschen) && x.strickschrift && istZahl(x.strickschrift.runden) && (x.strickschrift.vorn ? pruefeNadeln(x)
      : istZahl(x.strickschrift.breite) && /^[\p{L} ]{0,60}$/u.test(x.strickschrift.auffuellen.ort) && Object.values(x.strickschrift.notiert).every(istFolge))
    && x.groessen && x.groessen.tabelle.every(z => typeof z.quelle === "string");
  if (!gut) throw new Error(FEHLER.muster);
  try { strickplan(fuerStrumpf(x, { maschen: x.maschen, start: {} }), {}); } catch (e) { throw new Error(FEHLER.muster); }
  return x;
}
const nurZahlen = o => Object.fromEntries(Object.entries(o || {}).filter(([k, n]) => istKennung(k) && istZahl(n)));
const nurTexte = o => Object.fromEntries(Object.entries(o || {}).filter(([k, t]) => istKennung(k) && typeof t === "string"));
function pruefeStrumpf(s) {
  if (!s || !istKennung(s.id) || !istKennung(s.muster) || !istZahl(s.maschen) || !Array.isArray(s.socken) || s.socken.length !== 2) return null;
  const o = s.optionen || {};
  return { id: s.id, muster: s.muster, groesse: String(s.groesse).slice(0, 20), name: String(s.name || "").slice(0, 100), maschen: s.maschen, angelegt: +s.angelegt || Date.now(),
    socke: s.socke === 1 ? 1 : 0, socken: s.socken.map(x => ({ fertig: nurZahlen(x.fertig), teil: String(x.teil), geaendert: +x.geaendert || 0, ...([1, 2, 3, 4].includes(x.nadel) && { nadel: x.nadel }) })), start: nurZahlen(s.start),
    optionen: { reihen: nurZahlen(o.reihen), ...(istZahl(o.aufnahme) && { aufnahme: o.aufnahme }), ...(Object.hasOwn(BUNDMUSTER, o.bundmuster) && { bundmuster: o.bundmuster }), ...(["muster", "glatt"].includes(o.oberfuss) && { oberfuss: o.oberfuss }) },
    notizen: nurTexte(s.notizen), optionenGeaendert: +s.optionenGeaendert || 0, notizGeaendert: +s.notizGeaendert || 0, nameGeaendert: +s.nameGeaendert || 0 };
}

// ---------- Laden ----------
// Beim Laden einer Sicherung wird nichts überschrieben, was hier neuer ist. Verglichen wird je Socke, Einstellung, Notiz und Beschreibung.
async function ladeSicherung(x) {
  if (!x.daten || !Array.isArray(x.daten.struempfe)) throw new Error(FEHLER.art);
  let neu = 0, aktuell = 0;
  for (const muster of x.muster || []) await ladeMuster(muster);
  const ausDatei = { derReiheNach: x.daten.derReiheNach === true, struempfe: x.daten.struempfe.map(pruefeStrumpf).filter(Boolean) };
  bereinige(ausDatei);
  for (const s of ausDatei.struempfe) {
    const h = daten.struempfe.find(k => k.id === s.id);
    if (!h) { daten.struempfe.push(s); neu++; continue; }
    const vorher = JSON.stringify(h);
    s.socken.forEach((k, i) => { if (k.geaendert > (h.socken[i].geaendert || 0)) h.socken[i] = k; });
    if (s.optionenGeaendert > (h.optionenGeaendert || 0)) { h.optionen = s.optionen; h.optionenGeaendert = s.optionenGeaendert; }
    if (s.notizGeaendert > (h.notizGeaendert || 0)) { h.notizen = s.notizen; h.notizGeaendert = s.notizGeaendert; }
    if (s.nameGeaendert > (h.nameGeaendert || 0)) { h.name = s.name; h.groesse = s.groesse; h.nameGeaendert = s.nameGeaendert; }
    if (JSON.stringify(h) !== vorher) aktuell++;
  }
  let texte = 0;
  daten.beschreibungen ||= {};
  for (const [z, b] of Object.entries(x.daten.beschreibungen || {})) {
    if (!(z in ERKLAERUNG) || (daten.beschreibungen[z]?.geaendert || 0) >= (+b.geaendert || 1)) continue;
    const ids = (b.bilder || []).filter(id => istKennung(id) && istBild(x.bilder?.[id]));
    for (const id of ids) await BILDER.lege(id, x.bilder[id]);
    daten.beschreibungen[z] = { text: String(b.text || ""), bilder: ids, geaendert: +b.geaendert || 1 };
    texte++;
  }
  sichern();
  const teile = [neu && `${neu} ${neu === 1 ? "Strumpf" : "Strümpfe"} neu`, aktuell && `${aktuell} ${aktuell === 1 ? "Strumpf" : "Strümpfe"} aktualisiert`, texte && `${texte} ${texte === 1 ? "Beschreibung" : "Beschreibungen"} übernommen`].filter(Boolean);
  return `Sicherung geladen: ${teile.join(", ") || "alles war schon aktuell"}.`;
}
async function ladeMuster(x) {
  pruefeMuster(x);
  await MUSTERBANK.lege(x);
  nimmMuster(x);
  return `Muster „${esc(x.name)}“ geladen.`;
}
async function ladeDateien(dateien) {
  const zeilen = [];
  for (const d of dateien) {
    try {
      let x;
      try { x = JSON.parse(await d.text()); } catch (e) { throw new Error(FEHLER.art); }
      if (x?.art === "strumpf-muster") zeilen.push(await ladeMuster(x.muster));
      else if (x?.art === "strumpf-sicherung") zeilen.push(await ladeSicherung(x));
      else throw new Error(FEHLER.art);
    } catch (e) { zeilen.push(`<span class="abn">${esc(d.name)}: ${Object.values(FEHLER).includes(e.message) ? e.message : "Konnte nicht gespeichert werden."}</span>`); }
  }
  const fehlt = daten.struempfe.filter(s => !MUSTER.some(k => k.id === s.muster)).length;
  if (fehlt) zeilen.push(`Zu ${fehlt} ${fehlt === 1 ? "Strumpf" : "Strümpfen"} fehlt noch das Muster. Lade bitte auch die Musterdatei.`);
  return zeilen.join("<br>");
}

// ---------- Sicherung speichern ----------
async function baueSicherung() {
  const ids = Object.values(daten.beschreibungen || {}).flatMap(b => b.bilder), bilder = {};
  for (const id of ids) { const b = await BILDER.hole(id); if (b) bilder[id] = b; }
  const text = JSON.stringify({ art: "strumpf-sicherung", version: 1, erstellt: new Date().toISOString(), daten, bilder, muster: MUSTER.filter(x => geladen.has(x.id)) });
  const t = new Date(), zwei = n => String(n).padStart(2, "0");
  return new File([text], `Strickbuch-Sicherung ${t.getFullYear()}-${zwei(t.getMonth() + 1)}-${zwei(t.getDate())} ${zwei(t.getHours())}-${zwei(t.getMinutes())}.json`, { type: "application/json" });
}
async function gibAus(datei) {
  // iPad und iPhone: über "Teilen" in der Dateien-App sichern. Mac: normal herunterladen.
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return "Sicherung übergeben."; }
    catch (e) { if (e.name === "AbortError") return "Abgebrochen. Es wurde nichts gespeichert."; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(datei); a.download = datei.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return `„${datei.name}“ liegt jetzt im Ordner Downloads.`;
}

function fensterDaten(meldung = "") {
  const liste = MUSTER.filter(x => geladen.has(x.id));
  oeffne("Laden und sichern", `<p class="hinweis ergebnis" role="status" ${meldung ? "" : "hidden"}>${meldung}</p>
    <div class="zeile"><div>Laden<small>Ein Muster oder eine Sicherung, zum Beispiel aus iCloud. Neuere Stände auf diesem Gerät bleiben erhalten.</small></div><label class="knopf bildwahl"><input type="file" accept=".json,application/json" multiple>Datei auswählen</label></div>
    <div class="zeile"><div>Sicherung speichern<small>Alle Strümpfe mit Fortschritt, Notizen und Beschreibungen in einer Datei</small></div><button class="knopf" id="sichere" disabled>Speichern</button></div>
    ${liste.map(x => `<div class="zeile"><div>${esc(x.name)}<small>Geladenes Muster</small></div><button class="knopf warn" data-weg="${x.id}">Entfernen</button></div>`).join("")}
    ${liste.length ? `<p class="hinweis">Beim Entfernen bleiben deine Strümpfe gespeichert. Sie erscheinen wieder, sobald du das Muster erneut lädst.</p>` : ""}`);
  const sage = t => { const e = $("#fenster .ergebnis"); if (e) { e.hidden = false; e.innerHTML = t; } };
  $("#fenster .bildwahl input").onchange = async e => { const d = [...e.target.files]; if (!d.length) return; sage("Wird geladen …"); const t = await ladeDateien(d); zeigeUebersicht(); fensterDaten(t); };
  // Die Datei wird vorab gebaut, weil das Teilen auf dem iPad direkt auf den Fingertipp folgen muss.
  let datei; const knopf = $("#sichere");
  baueSicherung().then(d => { datei = d; knopf.disabled = false; }, () => sage("Die Sicherung konnte nicht erstellt werden."));
  knopf.onclick = async () => sage(esc(await gibAus(datei)));
  fenster.querySelectorAll("[data-weg]").forEach(b => b.onclick = async () => { const id = b.dataset.weg;
    await MUSTERBANK.loesche(id); geladen.delete(id); MUSTER.splice(MUSTER.findIndex(x => x.id === id), 1); zeigeUebersicht(); fensterDaten("Muster entfernt."); });
}

// ---------- Start ----------
(async () => {
  try { (await MUSTERBANK.alle()).forEach(nimmMuster); } catch (e) { /* ohne Datenbank gibt es nur die Muster aus dem Ordner */ }
  try { if (!daten.derReiheNach) { localStorage.setItem(SCHLUESSEL + ".sicherung2", JSON.stringify(daten)); bereinige(daten); sichern(); } } catch (e) { /* dann bleibt alles, wie es ist */ }
  route();
  if (location.protocol === "https:" || location.hostname === "localhost") {
    navigator.serviceWorker?.register("offline.js").catch(() => {});
    navigator.storage?.persist?.().catch(() => {});       // Browser bitten, die Daten nicht von selbst aufzuräumen
  }
})();
