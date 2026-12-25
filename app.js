window.MUSTER ||= [];

// ---------- Einstellungen ----------
const TITEL = "Heidi's Strumpf-Strickbuch";
const WOZU  = "Wähle ein Muster. Die App zeigt dir jede Runde und merkt sich, wo du aufgehört hast.";

// ---------- Speicher (auf diesem Gerät) ----------
// "geaendert" steht an jeder Socke, damit später ein Abgleich zwischen Geräten möglich ist.
const SCHLUESSEL = "strumpf-app.v1";
let speicherOk = true;
const LEER = () => ({ version: 2, struempfe: [] });
function laden() {
  try {
    const text = localStorage.getItem(SCHLUESSEL), alt = JSON.parse(text);
    if (!alt) return LEER();
    if (alt.version === 2) return alt;
    localStorage.setItem(SCHLUESSEL + ".sicherung", text);   // Stand vor der Umstellung aufheben
    return ausErsterFassung(alt);
  } catch (e) { speicherOk = false; return LEER(); }
}
// Bis Version 1 gab es je Muster genau einen Strumpf. Er wird in der Größe der Anleitung übernommen.
function ausErsterFassung(alt) {
  const neu = LEER();
  Object.entries(alt.projekte || {}).forEach(([id, p]) => {
    const m = MUSTER.find(x => x.id === id);
    if (!m) return;
    const { saetze, fussrunden, ...o } = p.optionen || {}, { notiz, ...rest } = p, notizen = p.notizen || { allgemein: notiz || "" };
    const optionen = { ...o, reihen: { ...(saetze && { schaft: saetze * m.strickschrift.runden }), ...(fussrunden && { fuss: fussrunden }), ...o.reihen } };
    const benutzt = p.socken.some(s => Object.values(s.fertig).some(n => n > 0)) || Object.keys(optionen.reihen).length || Object.values(notizen).some(n => n.trim());
    if (benutzt) neu.struempfe.push({ ...rest, id: "s1-" + id, muster: id, groesse: m.groesse, name: "", maschen: m.maschen, start: {}, angelegt: Date.now(), optionen, notizen });
  });
  return neu;
}
const daten = laden();
let gespeichert = JSON.stringify(daten);  // letzter Stand, den dieses Fenster kennt
function sichern() {
  try { gespeichert = JSON.stringify(daten); localStorage.setItem(SCHLUESSEL, gespeichert); }
  catch (e) { speicherOk = false; }
  if (!speicherOk) melde("Achtung: Der Fortschritt kann hier nicht gespeichert werden.");
}
// Reste aus der Zeit, als Zurückgehen die späteren Teile nicht mitnahm: Steht die Socke mitten in einem Teil, zählen spätere nicht.
function bereinige(d) {
  if (d.derReiheNach) return;
  d.struempfe.forEach(s => {
    const m = MUSTER.find(x => x.id === s.muster);
    if (!m) return;
    const plan = strickplan(fuerStrumpf(m, s), s.optionen);
    s.socken.forEach(x => {
      const i = plan.findIndex(t => t.id === x.teil);
      if (i >= 0 && (x.fertig[x.teil] || 0) < plan[i].reihen.length && plan.slice(0, i).every(t => (x.fertig[t.id] || 0) >= t.reihen.length)) plan.slice(i + 1).forEach(t => { delete x.fertig[t.id]; });
    });
  });
  if (d.struempfe.every(s => MUSTER.some(x => x.id === s.muster))) d.derReiheNach = true;
}
// Ist die App noch in einem anderen Fenster offen, dessen neueren Stand übernehmen
function uebernimmAnderesFenster() {
  let text = null;
  try { text = localStorage.getItem(SCHLUESSEL); } catch (e) { return; }
  if (!text || text === gespeichert) return;
  gespeichert = text;
  Object.keys(daten).forEach(k => delete daten[k]);
  Object.assign(daten, JSON.parse(text));
  route();
}
addEventListener("storage", e => { if (e.key === SCHLUESSEL) uebernimmAnderesFenster(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) uebernimmAnderesFenster(); });
const neueSocke = m => ({ fertig: {}, teil: m.teile[0].id, geaendert: 0 });
function neuerStrumpf(m, angaben) {
  const s = { id: Date.now().toString(36), muster: m.id, angelegt: Date.now(), socke: 0, socken: [neueSocke(m), neueSocke(m)], optionen: {}, notizen: {}, ...angaben };
  daten.struempfe.push(s);
  return s;
}
const sockeName = (i, muster = m) => muster.socken ? muster.socken[i] : `Socke ${i + 1}`;
const nameVon = s => `Gr. ${s.groesse}${s.name ? `, ${s.name}` : ""}`;

// ---------- Eigene Beschreibungen zu den Zeichen (gelten für alle Muster) ----------
// Texte stehen bei den übrigen Daten. Bilder sind dafür zu groß und liegen in der Bilddatenbank des Browsers.
const beschreibung = z => (daten.beschreibungen ||= {})[z] || { text: "", bilder: [] };
const hatBeschreibung = z => { const b = beschreibung(z); return !!(b.text.trim() || b.bilder.length); };
const BILDER = (() => {
  const VOR = "strumpf-app.bild.";
  let db;
  const oeffnen = () => db ||= new Promise((ja, nein) => {
    const r = indexedDB.open("strumpf-app", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("bilder");
    r.onsuccess = () => ja(r.result); r.onerror = r.onblocked = () => nein(r.error);
  });
  const tu = async (art, f) => { const d = await oeffnen();
    return new Promise((ja, nein) => { const t = d.transaction("bilder", art), r = f(t.objectStore("bilder"));
      t.oncomplete = () => ja(r.result); t.onerror = t.onabort = () => nein(t.error); }); };
  // Geht die Bilddatenbank nicht, wird der normale Speicher benutzt (dort passen nur wenige Bilder hinein).
  return {
    async lege(id, bild) { try { await tu("readwrite", s => s.put(bild, id)); } catch (e) { localStorage.setItem(VOR + id, bild); } },
    async hole(id) { let b; try { b = await tu("readonly", s => s.get(id)); } catch (e) { /* weiter unten */ } return b || localStorage.getItem(VOR + id); },
    async loesche(id) { localStorage.removeItem(VOR + id); try { await tu("readwrite", s => s.delete(id)); } catch (e) { /* nichts zu löschen */ } }
  };
})();
// Bild einlesen und auf höchstens 1600 Punkte Kantenlänge verkleinern
function verkleinere(datei) {
  return new Promise((ja, nein) => {
    const url = URL.createObjectURL(datei), bild = new Image();
    bild.onload = () => {
      const f = Math.min(1, 1600 / Math.max(bild.naturalWidth, bild.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bild.naturalWidth * f)); c.height = Math.max(1, Math.round(bild.naturalHeight * f));
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bild, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ja(c.toDataURL("image/jpeg", .85));
    };
    bild.onerror = () => { URL.revokeObjectURL(url); nein(new Error("Bild")); };
    bild.src = url;
  });
}

// ---------- Hilfen ----------
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let meldeUhr;
function melde(text, zurueck) {
  const el = $("#meldung");
  el.innerHTML = `<span>${text}</span>`;
  if (zurueck) {
    const b = document.createElement("button");
    b.textContent = "Rückgängig";
    b.onclick = () => { el.className = ""; zurueck(); };
    el.append(b);
  }
  el.className = "an";
  clearTimeout(meldeUhr);
  meldeUhr = setTimeout(() => el.className = "", 5000);
}

// ---------- Übersicht ----------
function zeigeUebersicht() {
  document.title = TITEL;
  $("#app").innerHTML = `<main class="uebersicht"><div class="oben"><h1>${TITEL}</h1><button class="knopf" id="daten">Laden und sichern</button></div><p class="wozu">${WOZU}</p>${MUSTER.length ? "" : `<div class="leer"><p>Hier ist noch kein Muster. Lade zuerst eine Musterdatei, zum Beispiel aus iCloud.</p><button class="weiter" id="erstes">Muster laden</button></div>`}<div class="karten">${
    MUSTER.map(m => `<button class="karte" data-id="${m.id}"><img src="${m.foto}" alt=""><span>${esc(m.name)}</span></button>`).join("")}</div></main>`;
  $("#daten").onclick = () => fensterDaten(); if ($("#erstes")) $("#erstes").onclick = () => fensterDaten();
  document.querySelectorAll(".karte").forEach(k => k.onclick = () => location.hash = k.dataset.id);
}

// ---------- Strümpfe zu einem Muster ----------
function zeigeListe(muster) {
  document.title = muster.name;
  const liste = daten.struempfe.filter(s => s.muster === muster.id), zuletzt = s => Math.max(s.angelegt, ...s.socken.map(x => x.geaendert || 0));
  liste.sort((a, b) => zuletzt(b) - zuletzt(a));
  const stand = s => { const plan = strickplan(fuerStrumpf(muster, s), s.optionen), alle = plan.reduce((n, t) => n + t.reihen.length, 0);
    return s.socken.map((x, i) => {
      const gestrickt = t => Math.min(x.fertig[t.id] || 0, t.reihen.length), n = plan.reduce((k, t) => k + gestrickt(t), 0);
      // Genannt wird der erste angefangene, noch offene Teil. Gibt es keinen, der letzte fertige.
      const t = plan.find(t => gestrickt(t) && gestrickt(t) < t.reihen.length) || [...plan].reverse().find(gestrickt);
      const text = n >= alle ? "fertig" : !n ? "noch nicht begonnen"
        : `<b>${t.name} ${gestrickt(t) >= t.reihen.length ? "fertig" : `${gestrickt(t)} von ${t.reihen.length} Reihen`}</b>, ganze Socke ${n} von ${alle}`;
      return `<button class="oeffnen sockenzeile" data-s="${i}"><span class="balken"><i style="width:${n / alle * 100}%"></i></span><small>${sockeName(i, muster)}: ${text}</small></button>`; }).join(""); };
  $("#app").innerHTML = `<main class="uebersicht"><button class="zurueck" id="heim">‹ Übersicht</button>
    <div class="auswahl"><img src="${muster.foto}" alt=""><div><h1>${esc(muster.name)}</h1><p class="wozu">${liste.length ? "Welchen Strumpf möchtest du stricken?" : "Lege zuerst einen Strumpf mit seiner Schuhgröße an."}</p>
    ${liste.map(s => `<div class="strumpf" data-id="${s.id}"><div class="daten"><button class="oeffnen"><b>${esc(nameVon(s))}</b><small>${s.maschen} Maschen, angelegt am ${new Date(s.angelegt).toLocaleDateString("de-DE")}</small></button>${stand(s)}</div>
      <div class="neben"><button class="knopf aendern">Umbenennen</button><button class="knopf warn loesche">Löschen</button></div></div>`).join("")}
    <button class="weiter neu" id="neu">Neuer Strumpf</button></div></div></main>`;
  $("#heim").onclick = () => location.hash = "";
  $("#neu").onclick = () => fensterNeu(muster);
  document.querySelectorAll(".strumpf").forEach(k => {
    const s = daten.struempfe.find(x => x.id === k.dataset.id);
    k.querySelectorAll(".oeffnen").forEach(b => b.onclick = () => { if (b.dataset.s) { s.socke = +b.dataset.s; sichern(); } location.hash = `${muster.id}/${s.id}`; });
    k.querySelector(".aendern").onclick = () => fensterUmbenennen(muster, s);
    k.querySelector(".loesche").onclick = () => { const i = daten.struempfe.indexOf(s);
      daten.struempfe.splice(i, 1); sichern(); zeigeListe(muster);
      melde(`${esc(nameVon(s))} gelöscht`, () => { daten.struempfe.splice(i, 0, s); sichern(); if (!m && location.hash.slice(1) === muster.id) zeigeListe(muster); }); };
  });
}
const angabenFelder = (groesse, name) => `<label class="zeile"><span>Schuhgröße</span><input class="feld kurz" id="groesse" autocomplete="off" value="${esc(groesse)}"></label>
  <label class="zeile"><span>Für wen oder welche Wolle?<small>Freiwillig, hilft bei gleicher Größe</small></span><input class="feld" id="name" autocomplete="off" value="${esc(name)}"></label>`;
function fensterNeu(muster) {
  const GR = muster.groessen || window.GROESSEN;     // geladene Muster bringen ihre Größentabelle mit
  const gr = maschenGrenzen(muster), je = muster.maschen / muster.strickschrift.breite, w = {}, namen = muster.strickschrift.groessen;
  oeffne("Neuer Strumpf", `<form>${angabenFelder(muster.groesse, "")}<p class="hinweis" id="herkunft" role="status"></p><div id="werte"></div><button class="weiter anlegen">Strumpf anlegen</button></form>`);
  const grenze = { maschen: [gr.min, gr.max, gr.schritt], fersenwand: [VARIABEL.fersenwand.min, 60, 2], fuss: [1, HOECHSTENS, 1] };
  const zeige = () => {
    const mehr = w.maschen / je - muster.strickschrift.breite, anz = Math.abs(mehr);
    const breit = namen ? `Größe ${namen[w.maschen]} in der Anleitung` : !mehr ? `${je} Mustersätze je Runde, wie in der Anleitung` : `Je Mustersatz ${anz} linke ${anz === 1 ? "Masche" : "Maschen"} ${mehr > 0 ? "mehr" : "weniger"} als in der Anleitung${mehr > 1 ? `, ${muster.strickschrift.auffuellen.ort}` : ""}`;
    const z = (k, name, hinweis) => `<div class="zeile"><div>${name}<small>${hinweis}</small></div><div class="stufe"><button type="button" class="knopf" data-k="${k}" data-d="-1" ${w[k] <= grenze[k][0] ? "disabled" : ""} aria-label="${name} weniger">−</button><output>${w[k]}</output><button type="button" class="knopf" data-k="${k}" data-d="1" ${w[k] >= grenze[k][1] ? "disabled" : ""} aria-label="${name} mehr">+</button></div></div>`;
    $("#werte").innerHTML = z("maschen", "Maschen", breit) + z("fersenwand", "Reihen Fersenwand", "Später noch änderbar") + z("fuss", "Runden Fuß", "Ohne Spickel, später noch änderbar");
    $("#werte").querySelectorAll("[data-k]").forEach(b => b.onclick = () => { w[b.dataset.k] += +b.dataset.d * grenze[b.dataset.k][2]; zeige(); });
  };
  const vorschlag = () => {
    const g = zahlAus($("#groesse").value), ok = g >= 15 && g <= 55, v = groessenVorschlag(muster, ok ? g : muster.groesse, GR);
    Object.assign(w, { maschen: v.maschen, fersenwand: v.fersenwand, fuss: v.fuss });
    $("#fenster .anlegen").disabled = !ok; $("#werte").hidden = !ok;
    $("#herkunft").classList.toggle("abn", ok && v.art === "unbekannt");
    $("#herkunft").textContent = !ok ? "Bitte eine Schuhgröße eingeben, zum Beispiel 43 oder 42/43."
      : v.art === "anleitung" ? "Alle Werte stehen so in der Anleitung."
      : v.art === "erfahrung" ? `Maschen nach ${v.quelle}. Die Fußrunden sind hochgerechnet, ${GR.fussrundenJeGroesse} Runden je Größe.`
      : `Für Gr. ${g} steht nichts in deinen Anleitungen. Bitte prüfe die Werte.${g < GR.tabelle[0].von ? ` Weniger als ${gr.min} Maschen gehen bei diesem Muster nicht.` : ""}`;
    zeige();
  };
  $("#groesse").oninput = vorschlag; vorschlag();
  $("#fenster form").onsubmit = e => { e.preventDefault();
    const s = neuerStrumpf(muster, { groesse: $("#groesse").value.trim(), name: $("#name").value.trim(), maschen: w.maschen, start: { fuss: w.fuss, fersenwand: w.fersenwand } });
    sichern(); fenster.close(); location.hash = `${muster.id}/${s.id}`; };
}
function fensterUmbenennen(muster, s) {
  oeffne("Umbenennen", `<form>${angabenFelder(s.groesse, s.name)}<p class="hinweis">Maschen und Reihen ändern sich dadurch nicht. Für eine andere Maschenzahl lege einen neuen Strumpf an.</p><button class="weiter anlegen">Speichern</button></form>`);
  $("#fenster form").onsubmit = e => { e.preventDefault();
    s.groesse = $("#groesse").value.trim() || s.groesse; s.name = $("#name").value.trim(); s.nameGeaendert = Date.now(); sichern(); fenster.close(); zeigeListe(muster); };
}

// ---------- Zeichnungen ----------
function zeichen(z, x, y, w, h) {         // Zeichen in ein Kästchen malen
  const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * .36, L = `fill="none" stroke-width="2.5"`;
  const Z = ZEICHEN[z];
  if (Z?.strich) return [-4, 4].map(d => `<path d="M${cx + d - Z.neigung * 3.4} ${cy + r * .95}L${cx + d + Z.neigung * 3.4} ${cy - r * .95}" stroke="${Z.strich}" ${L}/>`).join("");
  switch (z) {
    case "li":     return `<path d="M${cx - r * 1.15} ${cy}h${r * 2.3}" stroke="#1F2D33" ${L}/>`;
    case "reV":    return `<path d="M${cx - r} ${cy - r}L${cx} ${cy + r}L${cx + r} ${cy - r}" stroke="#1F2D33" ${L}/>`;
    case "abhU":   return `<path d="M${cx - r} ${cy + r}L${cx} ${cy - r}L${cx + r} ${cy + r}" stroke="#1F6F78" ${L}/>`;
    case "zusU":   return `<circle cx="${cx}" cy="${cy}" r="${r * .6}" fill="#1F6F78"/>`;
    case "abh":    return `<path d="M${cx} ${cy - r}v${2 * r}" stroke="#1F6F78" ${L}/>`;
    case "doppel": return `<path d="M${cx - r * .4} ${cy - r}v${2 * r}M${cx + r * .4} ${cy - r}v${2 * r}" stroke="#B3471D" ${L}/>`;
    case "ueber":  return `<path d="M${cx - r} ${cy - r}L${cx + r} ${cy + r}" stroke="#B3471D" ${L}/>`;
    case "liZus":  return `<path d="M${cx + r} ${cy - r}L${cx - r} ${cy + r}M${cx - r * 1.4} ${cy + r}h${r * 2.8}" stroke="#B3471D" ${L}/>`;
    case "reZus":  return `<path d="M${cx + r} ${cy - r}L${cx - r} ${cy + r}" stroke="#1F6F78" ${L}/>`;
    case "um":     return `<circle cx="${cx}" cy="${cy}" r="${r * .75}" stroke="#1F6F78" ${L}/>`;
    case "saum":   return `<path d="M${cx - r * .8} ${cy + r}V${cy}a${r * .8} ${r * .8} 0 0 1 ${r * 1.6} 0V${cy + r}" stroke="#B3471D" ${L}/>`;
    case "beide":  return `<path d="M${cx - r * .8} ${cy + r}L${cx} ${cy}L${cx + r * .8} ${cy + r}M${cx} ${cy}V${cy - r}" stroke="#B3471D" ${L}/>`;
    case "dreh":   return `<path d="M${x + w * .06} ${cy + r * .7}H${cx}C${cx + r * 3} ${cy - r * 1.6} ${cx - r * 3} ${cy - r * 1.6} ${cx} ${cy + r * .7}H${x + w * .94}" stroke="#B3471D" fill="none" stroke-width="2.8"/>`;
    case "zopf6L": return `<path d="M${x + w * .03} ${cy - r * .7}H${x + w * .42}L${x + w * .58} ${cy + r * .7}H${x + w * .97}" stroke="#B3471D" fill="none" stroke-width="3.2"/>`;
  }
  return "";
}
// getrennt: Reihennummern als eigenes Bild, damit sie beim seitlichen Schieben stehen bleiben (iPhone)
function raster(reihen, fertig, breite, enger, getrennt) {
  const sp = reihen[0].spalten, cw = Math.min(46, (breite - 74) / sp), ch = Math.max(19, (reihen.length > 14 ? 26 : 30) - enger);
  const W = cw * sp, H = ch * reihen.length, o = [], nummern = [];
  let rahmen = "";
  reihen.forEach((r, i) => {
    const y = H - (i + 1) * ch, akt = r.nr === fertig + 1;
    o.push(`<g class="reihe" data-nr="${r.nr}"><rect x="-4" y="${y}" width="${W + 72}" height="${ch}" fill="transparent"/>`);
    r.zellen.forEach(c => {
      const x = W - c.b * cw, w = (c.b - c.a + 1) * cw;
      o.push(`<rect x="${x}" y="${y}" width="${w}" height="${ch}" fill="${c.aus ? "#DDE6E7" : "#fff"}" stroke="#C3CED0"/>`);
      if (ZEICHEN[c.z]?.breite) for (let k = 1; k < ZEICHEN[c.z].breite; k++) o.push(`<path d="M${x + k * cw} ${y}v${ch}" stroke="#C3CED0"/>`);
      if (!c.aus) o.push(zeichen(c.z, x, y, w, ch));
    });
    const an = r.zellen.filter(c => !c.aus), x0 = W - Math.max(...an.map(c => c.b)) * cw, w0 = W - (Math.min(...an.map(c => c.a)) - 1) * cw - x0;
    if (r.nr <= fertig) o.push(`<rect x="${x0 - 4}" y="${y + 3}" width="${w0 + 8}" height="${ch - 6}" rx="5" fill="#FFE23D" opacity=".5" style="mix-blend-mode:multiply"/>`);
    const nummer = x => `<text x="${x}" y="${y + ch / 2 + 6}" font-size="17" font-weight="${akt ? 700 : 500}" fill="#1F2D33">${r.nrAnzeige || r.nr}${r.abnahme ? `<tspan fill="#B3471D" font-size="15"> Abn</tspan>` : ""}</text>`;
    o.push(`${getrennt ? "" : nummer(W + 14)}</g>`);
    if (getrennt) nummern.push(`<g class="reihe" data-nr="${r.nr}"><rect y="${y}" width="44" height="${ch}" fill="transparent"/>${nummer(12)}</g>`);
    if (akt) rahmen = `<rect id="aktuell" x="${x0 - 3}" y="${y - 1}" width="${w0 + 6}" height="${ch + 2}" rx="5" fill="none" stroke="#1F2D33" stroke-width="4" pointer-events="none"/>`;
  });
  const schritt = cw < 18 ? 2 : 1;
  for (let i = 1; i <= sp; i++) if (i % schritt === 0 || i === 1) o.push(`<text x="${W - (i - .5) * cw}" y="${H + 17}" font-size="${cw < 26 ? 11 : 13}" text-anchor="middle" fill="#50636A">${i}</text>`);
  if (getrennt) return `<div class="breit"><div class="schieb"><svg class="raster" width="${W + 12}" height="${H + 28}" viewBox="-6 -5 ${W + 12} ${H + 28}">${o.join("")}${rahmen}</svg></div>
    <svg class="raster nummern" width="44" height="${H + 28}" viewBox="0 -5 44 ${H + 28}">${nummern.join("")}</svg></div><p class="wischen">‹ zum Verschieben wischen ›</p>`;
  return `<svg class="raster" width="${W + 70}" height="${H + 28}" viewBox="-6 -5 ${W + 70} ${H + 28}">${o.join("")}${rahmen}</svg>`;
}
// Raster für Muster über mehrere Nadeln: Farben für die Zöpfe, Hilfslinien nach 5, 10 und 15 Maschen, dicke Linie zwischen den Nadeln
function nadelRaster(reihen, fertig, breite, enger, welche) {
  const je = Math.max(...reihen.map(r => breiteVon(r.nadeln[welche[0]]))), sp = je * welche.length, abn = reihen.some(r => r.abnahme);
  const cw = Math.min(30, (breite - (abn ? 74 : 40)) / sp), ch = Math.max(welche.length > 1 ? 16 : 19, (reihen.length > 14 ? 26 : 30) - enger), W = cw * sp, H = ch * reihen.length, grund = [], oben = [];
  let rahmen = "";
  reihen.forEach((r, i) => {
    const y = H - (i + 1) * ch, akt = r.nr === fertig + 1, zellen = zellenAus(welche.flatMap(k => r.nadeln[k])), w0 = zellen[zellen.length - 1].b * cw, x0 = W - w0;
    zellen.forEach(c => { const x = W - c.b * cw, w = (c.b - c.a + 1) * cw;
      grund.push(`<rect x="${x}" y="${y}" width="${w}" height="${ch}" fill="${ZEICHEN[c.z].grund || "#fff"}" stroke="#C3CED0"/>`); oben.push(zeichen(c.z, x, y, w, ch)); });
    if (r.nr <= fertig) oben.push(`<rect x="${x0 - 3}" y="${y + 2}" width="${w0 + 6}" height="${ch - 4}" rx="4" fill="#FFE23D" opacity=".5" style="mix-blend-mode:multiply"/>`);
    if (akt) rahmen = `<rect class="aktuell" x="${x0 - 3}" y="${y - 1}" width="${w0 + 6}" height="${ch + 2}" rx="4" fill="none" stroke="#1F2D33" stroke-width="3.5" pointer-events="none"/>`;
    oben.push(`<text x="${W + 10}" y="${y + ch / 2 + 5.5}" font-size="16" font-weight="${akt ? 700 : 500}" fill="#1F2D33">${r.nrAnzeige || r.nr}${r.abnahme ? `<tspan fill="#B3471D" font-size="14"> Abn</tspan>` : ""}</text><rect class="reihe" data-nr="${r.nr}" x="-3" y="${y}" width="${W + 40}" height="${ch}" fill="transparent"/>`);
  });
  welche.forEach((_, n) => {
    for (let k = 5; k < je; k += 5) { const x = W - (n * je + k) * cw; grund.push(`<path d="M${x} 0V${H + 4}" stroke="#7C9196" stroke-width="2"/><text x="${x + cw / 2}" y="${H + 16}" font-size="13" text-anchor="middle" fill="#50636A">${k}</text>`); }
    grund.push(`<text x="${W - (n * je + .5) * cw}" y="${H + 16}" font-size="13" text-anchor="middle" fill="#50636A">1</text>`);
    if (n) oben.push(`<path d="M${W - n * je * cw} -4V${H + 17}" stroke="#1F6F78" stroke-width="4"/>`);
  });
  return `<svg class="raster" width="${W + (abn ? 70 : 38)}" height="${H + 24}" viewBox="-4 -5 ${W + (abn ? 70 : 38)} ${H + 24}">${grund.join("")}${oben.join("")}${rahmen}</svg>`;
}
const zopfBild = z => `<svg class="imtext" width="${ZEICHEN[z].breite * 19}" height="20"><rect x=".5" y=".5" width="${ZEICHEN[z].breite * 19 - 1}" height="19" fill="${ZEICHEN[z].grund}" stroke="#C3CED0"/>${zeichen(z, 0, 0, ZEICHEN[z].breite * 19, 20)}</svg>`;
function nadelText(folge) {               // "5 re, [Zopf], 3 li"
  const t = [];
  for (let i = 0; i < folge.length;) { let n = 1; while (!ZEICHEN[folge[i]].breite && folge[i + n] === folge[i]) n++; t.push(ZEICHEN[folge[i]].breite ? zopfBild(folge[i]) : `${n} ${ZEICHEN[folge[i]].kurz}`); i += n; }
  return t.map((x, i) => `<span class="stueck">${x}${i < t.length - 1 ? "," : ""}</span>`).join(" ");
}
// Schaft: Leiste mit allen Mustersätzen und den einzelnen Reihen danach
function satzleiste(t, f) {
  if (t.reihen[0].abschnitt) {              // Bundmuster aus mehreren Schritten
    const teile = [];
    t.reihen.forEach((r, i) => { const x = teile[teile.length - 1]; if (x && x.name === r.abschnitt) x.bis = i + 1; else teile.push({ name: r.abschnitt, von: i, bis: i + 1 }); });
    return `<ol class="saetze" aria-label="Aufbau des Bundes">${teile.map(x => `<li class="${f >= x.bis ? "voll" : f >= x.von ? "jetzt" : ""}">${x.name}</li>`).join("")}</ol>`;
  }
  if (t.typ !== "schaft") return "";
  const S = m.strickschrift.runden, n = t.reihen.length, stuecke = [];
  for (let i = 0; i < n; i += S) stuecke.push([i, Math.min(i + S, n)]);
  return `<ol class="saetze" aria-label="Aufbau des Schafts">${stuecke.map(([von, bis], i) =>
    `<li class="${f >= bis ? "voll" : f >= von ? "jetzt" : ""}">${bis - von === S ? `Mustersatz ${i + 1}` : `${i ? "+ " : ""}${anzahlReihen(bis - von)}`}</li>`).join("")}</ol>`;
}
// Anleitungstext eines Bundmusters im eigenen Wortlaut, Schritt für Schritt. f = gestrickte Reihen, ohne f nur der Text
function bundText(b, f) {
  let bis = 0;
  return `<ol class="worte"><li${f > 0 ? ' class="voll"' : ""}>${b.beginn(m.maschen)}</li>${b.abschnitte(m.maschen).map(a => {
    const von = bis; bis += a.reihen.length;
    const lage = f === undefined ? "" : f >= bis ? "voll" : f >= von ? "jetzt" : "";
    return `<li class="${lage}">${a.worte.join("<br>")}</li>`; }).join("")}</ol>`;
}
// Alles, was in der Legende stehen kann: die Zeichen der Strickschrift und drei Sonderfälle
const ERKLAERUNG = { ...Object.fromEntries(Object.entries(ZEICHEN).map(([z, x]) => [z, x.text])),
  aus: "wird in dieser Reihe nicht gestrickt", abnSpickel: "je Seite 1 M abnehmen", abnSpitze: "auf jeder Nadel 1 M abnehmen" };
function legendenBild(z, h = 24) {
  if (z.startsWith("abn")) return `<span class="k abn">Abn</span>`;
  const w = (ZEICHEN[z]?.strich ? 22 * ZEICHEN[z].breite : ZEICHEN[z]?.breite ? 68 : 34) * h / 24;
  return `<svg width="${w}" height="${h}"><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" fill="${z === "aus" ? "#DDE6E7" : ZEICHEN[z]?.grund || "#fff"}" stroke="#C3CED0"/>${zeichen(z, 0, 0, w, h)}</svg>`;
}
function legende(teil) {
  const benutzt = new Set(teil.reihen.flatMap(r => r.zellen.map(c => c.aus ? "aus" : c.z)));
  if (teil.reihen.some(r => r.abnahme)) benutzt.add(teil.typ === "spitze" ? "abnSpitze" : "abnSpickel");
  return `<ul class="legende">${Object.keys(ERKLAERUNG).filter(z => benutzt.has(z)).map(z =>
    `<li><button data-zeichen="${z}">${legendenBild(z)}<span>${ERKLAERUNG[z]}</span>${hatBeschreibung(z) ? `<i class="info" role="img" aria-label="mit Beschreibung">i</i>` : ""}</button></li>`).join("")}</ul>`;
}
// Strumpfbild: Umriss je Teil und Füllrichtung
// [Umriss, x, y, Breite, Höhe, waagerecht füllen, Platz für das Notizzeichen]
const UMRISS = {
  bund:       ["M40 10h90v36H40z", 40, 10, 90, 36, false, 85, 28],
  schaft:     ["M40 49h90v133H40z", 40, 49, 90, 133, false, 85, 115],
  uebergang:  ["M40 49h90v24H40z", 40, 49, 90, 24, false, 85, 61],
  schaftKurz: ["M40 76h90v106H40z", 40, 76, 90, 106, false, 85, 129],         // Schaft unter einem Übergang
  fersenwand: ["M40 185h45v62H40z", 40, 185, 45, 62, false, 62, 216],
  kaeppchen:  ["M40 250h45v42H76Q42 289 40 250z", 40, 250, 45, 42, false, 67, 269],
  spickel:    ["M88 185h40v107H88z", 88, 185, 40, 107, true, 108, 250],
  fuss:       ["M131 185Q134 212 152 217L193 223V292H131z", 131, 185, 62, 107, true, 162, 257],
  spitze:     ["M196 224Q236 230 236 260Q234 292 200 292H196z", 196, 224, 40, 68, true, 215, 258]
};
const STIFT = "M-5 5l1.2-4.2L3.2-6.2 6.2-3.2-.8 3.8z";
const stift = `<svg class="stift" viewBox="-7 -7 14 14" role="img" aria-label="mit Notiz"><path d="${STIFT}"/></svg>`;
const hatNotiz = id => !!(p.notizen[id] || "").trim();
function strumpf(plan, s, aktiv) {
  const mitUebergang = plan.some(t => t.typ === "uebergang");
  return `<svg viewBox="20 0 230 300" aria-hidden="true">${plan.map(t => {
    const [d, x, y, w, h, quer, nx, ny] = UMRISS[t.typ === "schaft" && mitUebergang ? "schaftKurz" : t.typ], a = Math.min(1, (s.fertig[t.id] || 0) / t.reihen.length);
    return `<g data-teil="${t.id}"><clipPath id="c-${t.id}"><path d="${d}"/></clipPath><path d="${d}" fill="#DDE6E7"/>
      <rect clip-path="url(#c-${t.id})" x="${x}" y="${y}" width="${quer ? w * a : w}" height="${quer ? h : h * a}" fill="#FFE77A"/>
      <path d="${d}" fill="none" stroke="${t.id === aktiv ? "#1F6F78" : "#8FA1A5"}" stroke-width="${t.id === aktiv ? 5 : 1.5}"/>${hatNotiz(t.id) ? `<g transform="translate(${nx} ${ny})"><circle r="12" fill="#fff" stroke="#B3471D" stroke-width="1.5"/><path d="${STIFT}" fill="#B3471D" transform="scale(1.15)"/></g>` : ""}</g>`; }).join("")}</svg>`;
}

// ---------- Strickansicht ----------
let m, p, plan;
function zeigeStrumpf(muster, strumpf) {
  p = strumpf; m = fuerStrumpf(muster, p); plan = strickplan(m, p.optionen, p.socke);
  document.title = `${m.name}, ${nameVon(p)}`;
  $("#app").innerHTML = `<div class="stricken">
    <header class="kopf"><button class="zurueck" id="heim" aria-label="Zurück zur Auswahl">‹<span class="weit"> Auswahl</span></button><h1>${esc(m.name)} <span class="gr">${esc(nameVon(p))}</span></h1>
      <div class="wahl" id="socken">${[0, 1].map(i => `<button data-s="${i}" aria-label="${sockeName(i)}">${m.socken ? sockeName(i).replace(" ", `<span class="weit"> `) + "</span>" : `<span class="wort">Socke </span>${i + 1}`}</button>`).join("")}</div>
      <button id="menue" aria-haspopup="true" aria-expanded="false" aria-label="Menü"></button>
      <div class="werkzeug"><button class="knopf" id="original">Original</button><button class="knopf" id="notizen">Notizen</button><button class="knopf nurschmal" id="mbund">Muster wählen</button><button class="knopf nurschmal" id="mreihen">Reihen ändern</button><button class="knopf" id="anpassen">Anpassen</button></div></header><div class="schatten"></div>
    <nav class="links" aria-label="Strumpfteile"></nav>
    <main class="rechts"><div class="inhalt"></div><div class="fuss"><button class="knopf" id="minus">Zurück</button><button class="knopf" id="mehr" hidden>Reihen hinzufügen</button><button class="weiter" id="plus"></button></div></main></div>`;
  $("#heim").onclick = () => location.hash = m.id;
  $("#original").onclick = fensterOriginal; $("#notizen").onclick = fensterNotizen; $("#anpassen").onclick = fensterAnpassen;
  // iPhone: Original, Notizen, Reihen ändern und Anpassen stecken im Menü hinter den drei Punkten
  const menue = auf => { $(".stricken").classList.toggle("offen", auf); $("#menue").setAttribute("aria-expanded", auf); };
  $("#menue").onclick = () => menue(!$(".stricken").classList.contains("offen"));
  $(".werkzeug").addEventListener("click", () => menue(false)); $(".schatten").onclick = () => menue(false);
  $("#mbund").onclick = fensterBund; $("#mreihen").onclick = () => fensterReihen(teilJetzt());
  document.querySelectorAll("#socken button").forEach(b => b.onclick = () => { p.socke = +b.dataset.s; sichern(); male(true); });
  $("#mehr").onclick = () => fensterReihen(teilJetzt()); $("#plus").onclick = weiter; $("#minus").onclick = zurueck;
  const zumTeil = e => { const el = e.target.closest("[data-teil]"); if (el) { if (socke().teil !== el.dataset.teil) delete socke().nadel; socke().teil = el.dataset.teil; sichern(); male(true); } return el; };
  $(".links").onclick = zumTeil;
  $(".inhalt").onclick = e => { if (zumTeil(e)) return; const k = e.target.closest("[data-nadel]"); if (k) { if (nadelJetzt()) aufNadel(+k.dataset.nadel); return; } const l = e.target.closest("[data-zeichen]"); if (l) return fensterBeschreibung(l.dataset.zeichen); if (e.target.closest("#bundwahl")) return fensterBund(); if (e.target.closest("#reihen")) return fensterReihen(teilJetzt()); const g = e.target.closest(".reihe"); if (g) springe(+g.dataset.nr); };
  male(true);
}
const socke = () => p.socken[p.socke];
const teilJetzt = () => plan.find(t => t.id === socke().teil) || plan[0];
const stand = t => Math.min(socke().fertig[t.id] || 0, t.reihen.length);
const istFertig = t => stand(t) >= t.reihen.length;
const offen = () => { const i = plan.indexOf(teilJetzt()); return [...plan.slice(i + 1), ...plan.slice(0, i)].find(t => !istFertig(t)); };
// Eine Socke wird der Reihe nach gestrickt. Deshalb gehen die anderen Teile mit:
// Zurück in einem Teil stellt alle späteren auf 0, Weiterstricken in einem Teil macht alle früheren fertig.
// Wurde dabei etwas mitgeändert, kommt eine Meldung mit "Rückgängig".
function setze(t, n) {
  $("#meldung").className = "";
  const s = socke(), pr = p, alt = JSON.stringify(s), vorher = stand(t), i = plan.indexOf(t), mit = [];
  if (n < vorher) plan.slice(i + 1).forEach(x => { if (s.fertig[x.id]) { s.fertig[x.id] = 0; mit.push(x.name); } });
  else plan.slice(0, i).forEach(x => { if (stand(x) < x.reihen.length) { s.fertig[x.id] = x.reihen.length; mit.push(x.name); } });
  s.fertig[t.id] = n; s.teil = t.id; delete s.nadel; s.geaendert = Date.now();
  sichern();
  const rueck = () => { if (p !== pr) return; delete s.zuletzt; Object.assign(s, JSON.parse(alt), { geaendert: Date.now() }); p.socke = p.socken.indexOf(s); sichern(); male(); };
  const liste = mit.length > 1 ? `${mit.slice(0, -1).join(", ")} und ${mit[mit.length - 1]}` : mit[0];
  return { rueck, text: mit.length ? `${liste} ${mit.length > 1 ? "sind" : "ist"} jetzt ${n < vorher ? "wieder auf 0" : "als fertig markiert"}.` : "" };
}

// Auf dem iPhone geht es bei Mustern über vier Nadeln Nadel für Nadel weiter. s.nadel = aktuelle Nadel (1 bis 4)
const istSchmal = () => matchMedia("(max-width:700px)").matches;
const nadelJetzt = () => { const t = teilJetzt(), r = t.reihen[stand(t)]; return istSchmal() && r && r.nadeln ? socke().nadel || 1 : 0; };
function aufNadel(n) { const s = socke(); s.nadel = n; s.geaendert = Date.now(); sichern(); male(); }

function male(nachOben) {
  if (plan.socke !== p.socke) plan = strickplan(m, p.optionen, p.socke);      // rechte und linke Socke können verschieden sein
  const s = socke(), t = teilJetzt(), f = stand(t), n = t.reihen.length, voll = f >= n, r = t.reihen[Math.min(f, n - 1)];
  document.querySelectorAll("#socken button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.s === p.socke));
  const links = $(".links"), lx = links.scrollLeft, ly = links.scrollTop;
  const schmal = istSchmal();       // iPhone: Strumpfbild steht unter dem Raster statt links
  links.innerHTML = (schmal ? "" : strumpf(plan, s, t.id)) + `<div class="spalten"><span>Teil</span><span>Reihen</span></div>` + plan.map(x => {
    const g = stand(x), k = x.reihen.length;
    return `<button class="teil ${g >= k ? "fertig" : ""}" data-teil="${x.id}" aria-current="${x === t}"><b>${x.name}${hatNotiz(x.id) ? stift : ""}</b><span>${g >= k ? "fertig" : g ? `${g} von ${k}` : k}</span></button>`; }).join("");
  links.scrollLeft = lx; links.scrollTop = ly;
  if (schmal) { const k = links.querySelector("[aria-current=true]").getBoundingClientRect(), l = links.getBoundingClientRect();   // aktuelles Teil in die Leiste holen
    if (k.left < l.left + 10 || k.right > l.right - 10) links.scrollLeft += k.left + k.width / 2 - l.left - l.width / 2; }
  const inhalt = $(".inhalt"), cs = getComputedStyle(inhalt), breite = inhalt.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const naechster = offen(), alles = voll && !naechster;
  const kopf = alles ? `${sockeName(p.socke)} ist fertig` : voll ? `<b class="teilname">${t.name}</b> ist fertig` : `<b class="teilname">${t.name}</b> ${r.art} ${r.nrAnzeige || r.nr} von ${r.vonAnzeige || n}`;
  const gewaehlt = t.typ === "bund" && BUNDMUSTER[p.optionen.bundmuster], bund = gewaehlt && gewaehlt.abschnitte ? gewaehlt : null;   // Muster mit eigenem Anleitungstext
  const bild = t.reihen.filter(x => x.seite === r.seite), spalten = bild[0].spalten, breitesBild = schmal && spalten > 20 && !r.nadeln, nadel = nadelJetzt();
  // iPhone: breite Raster behalten große Kästchen und werden geschoben, schmale nutzen den Platz bis zum Rand
  const platz = !schmal ? breite : breitesBild ? spalten * 21 + 74 : bild.some(x => x.abnahme) ? breite : breite + 26;
  // Muster über vier Nadeln: iPad und Mac zeigen Vorder- und Rückseite untereinander, das iPhone eine Nadel
  const nadelBild = enger => schmal
    ? `<div class="nadeln" role="group" aria-label="Nadel">${[1, 2, 3, 4].map(k => `<button data-nadel="${k}" aria-pressed="${k === (nadel || 1)}" class="${nadel > k ? "voll" : ""}">Nadel ${k}</button>`).join("")}</div>${nadelRaster(bild, f, breite + 6, enger, [(nadel || 1) - 1])}`
    : r.seiten.map(x => `<section class="seitenteil"><p><b class="seitenname">${x.name}</b>${voll ? "" : `<br>${x.nadeln.map(k => `<span class="nadeltext"><b>Nadel ${k + 1}:</b> ${nadelText(r.nadeln[k])}</span>`).join(" ")}`}</p>${nadelRaster(bild, f, breite, enger, x.nadeln)}</section>`).join("");
  const seite = enger => inhalt.innerHTML = `<div class="fest ${r.nadeln ? "mitnadeln" : ""}"><div class="titel"><h2>${kopf}</h2><p>${voll ? "" : r.unter || ""}</p><span class="knoepfe">${t.typ === "bund" ? `<button class="knopf klein" id="bundwahl">Muster wählen</button>` : ""}${VARIABEL[t.typ] ? `<button class="knopf klein" id="reihen">Reihen ändern</button>` : ""}</span></div>
    <p class="anweisung">${voll ? alles ? `Alle ${plan.reduce((x, y) => x + y.reihen.length, 0)} Runden und Reihen sind gestrickt.` : `Alle ${n} ${t.art}n sind gestrickt.${VARIABEL[t.typ] ? " Noch nicht lang genug? Dann füge Reihen hinzu." : ""}` : nadel ? `${r.vorspann || ""}<b>Nadel ${nadel}:</b> ${nadelText(r.nadeln[nadel - 1])}` : r.text}</p></div>${satzleiste(t, f)}${r.nadeln ? nadelBild(enger) : ""}${bund ? `<div class="nebeneinander"><div>` : ""}${r.nadeln ? "" : raster(bild, f, bund && breite > 700 ? 490 : platz, enger, breitesBild)}${bund ? `</div><section class="anleitung"><h3>Anleitung: ${bund.name}</h3>${bundText(bund, f)}</section></div>` : ""}${legende(t)}`;
  // Passt nicht alles auf den Bildschirm, werden die Reihen etwas flacher, damit die Legende sichtbar bleibt.
  seite(0);
  // Auf dem iPhone muss nur das Raster passen, die Legende steht darunter.
  const zuViel = schmal ? $(".inhalt .raster").getBoundingClientRect().bottom + inhalt.scrollTop - inhalt.getBoundingClientRect().bottom : inhalt.scrollHeight - inhalt.clientHeight;
  if (zuViel > 0) seite(Math.ceil(zuViel / bild.length / (r.nadeln && !schmal ? r.seiten.length : 1)));
  // Erst nach dem Einpassen anhängen, damit das Bild die Reihen nicht flacher macht
  if (schmal) inhalt.insertAdjacentHTML("beforeend", `<section class="strumpfbild"><h3>Fortschritt ${m.socken ? sockeName(p.socke).replace(/^./, c => c.toLowerCase()) : sockeName(p.socke)}</h3><p>${plan.reduce((x, y) => x + Math.min(stand(y), y.reihen.length), 0)} von ${plan.reduce((x, y) => x + y.reihen.length, 0)} Reihen</p>${strumpf(plan, s, t.id)}</section>`);
  $("#plus").textContent = alles ? (p.socke === 0 ? m.socken ? `Weiter: ${sockeName(1)}` : "Weiter mit Socke 2" : "Zur Übersicht") : voll ? `Weiter: ${naechster.name}` : nadel && nadel < 4 ? `Weiter: Nadel ${nadel + 1}` : `${t.art} fertig`;
  $("#notizen").innerHTML = `Notizen${hatNotiz(t.id) || hatNotiz("allgemein") ? stift : ""}`;
  $("#menue").innerHTML = `•••${hatNotiz(t.id) || hatNotiz("allgemein") ? stift : ""}`;
  $("#mbund").hidden = t.typ !== "bund"; $("#mreihen").hidden = !VARIABEL[t.typ];
  $("#mehr").hidden = !(voll && VARIABEL[t.typ]);
  $("#minus").disabled = f === 0 && plan.indexOf(t) === 0 && nadel < 2;
  if (nachOben) inhalt.scrollTop = 0;
  const rahmen = inhalt.querySelectorAll(".aktuell, #aktuell"), a = rahmen[0], b = rahmen[rahmen.length - 1];   // zwei Raster: beide Reihen zeigen, wenn sie zusammen passen
  if (a) { const ra1 = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), ri = inhalt.getBoundingClientRect(), ra = rb.bottom - ra1.top < ri.height - 60 ? { top: ra1.top, bottom: rb.bottom } : ra1, oben = schmal ? $(".fest").getBoundingClientRect().bottom : ri.top;
    if (ra.bottom > ri.bottom - 8) inhalt.scrollTop += ra.bottom - ri.bottom + 40; else if (ra.top < oben + 8) inhalt.scrollTop -= oben - ra.top + 40; }
  const schieb = $(".schieb");
  if (schieb) {                           // seitlich dorthin schieben, wo die Reihe beginnt: Hinreihe rechts, Rückreihe links
    const sicht = schieb.clientWidth - 44, ra = a && a.getBoundingClientRect(), l = schieb.getBoundingClientRect().left;
    if (!a) schieb.scrollLeft = 1e4;
    else schieb.scrollLeft += ra.width + 16 <= sicht ? ra.left + ra.width / 2 - l - sicht / 2 : (r.unter || "").startsWith("Rück") ? ra.left - l - 8 : ra.right - l - sicht + 8;
  }
}
function weiter() {
  const t = teilJetzt(), f = stand(t), nadel = nadelJetzt();
  if (nadel && nadel < 4) return aufNadel(nadel + 1);
  if (f >= t.reihen.length) {
    const n = offen();
    if (n) socke().teil = n.id;
    else if (p.socke === 0) p.socke = 1;
    else { location.hash = ""; return; }
    sichern(); return male(true);
  }
  const x = setze(t, f + 1); male();
  if (x.text) melde(x.text, x.rueck);
}
function zurueck() {
  if (nadelJetzt() > 1) return aufNadel(nadelJetzt() - 1);
  let t = teilJetzt();
  if (stand(t) === 0) { t = plan[plan.indexOf(t) - 1]; if (!t) return; if (stand(t) === 0) { socke().teil = t.id; sichern(); return male(true); } }
  const x = setze(t, stand(t) - 1);
  if (nadelJetzt()) { socke().nadel = 4; sichern(); }      // auf dem iPhone zur letzten Nadel der vorigen Runde
  male();
  if (x.text) melde(x.text, x.rueck);
}
function springe(nr) {                    // auf eine Reihe tippen: dort weiterstricken
  const t = teilJetzt();
  if (nr === stand(t) + 1) return;
  const x = setze(t, nr - 1); male();
  const r = t.reihen[nr - 1];
  melde(`Weiter bei ${r.art} ${r.nrAnzeige || nr}. ${x.text}`, x.rueck);
}

// ---------- Fenster ----------
const fenster = $("#fenster");
function oeffne(titel, html, gross) {
  fenster.className = gross ? "gross" : "";
  fenster.innerHTML = `<div class="dk"><h2>${titel}</h2><button class="knopf" id="zu">Schließen</button></div><div class="di">${html}</div>`;
  $("#zu").onclick = () => fenster.close();
  if (!fenster.open) fenster.showModal();
}
fenster.addEventListener("click", e => { if (e.target === fenster) fenster.close(); });
function fensterOriginal() { oeffne("Original-Anleitung", m.original.map((b, i) => `<img src="${b}" alt="Seite ${i + 1} der Anleitung">`).join(""), true); fenster.scrollTop = 0; }
let nimmBilder = null;                    // gesetzt, solange eine Beschreibung bearbeitet wird
document.addEventListener("paste", e => {
  const bilder = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith("image/"));
  if (nimmBilder && bilder.length) { e.preventDefault(); nimmBilder(bilder); }
});
const weg = new Set();                    // gelöschte Bilder, werden erst beim Schließen wirklich entfernt
fenster.addEventListener("close", () => {
  nimmBilder = null;
  const benutzt = new Set(Object.values(daten.beschreibungen || {}).flatMap(b => b.bilder));
  weg.forEach(id => { if (!benutzt.has(id)) BILDER.loesche(id); });
  weg.clear();
});
function fensterBeschreibung(z, bearbeiten = !hatBeschreibung(z)) {
  const setze = neu => { (daten.beschreibungen ||= {})[z] = { ...beschreibung(z), ...neu, geaendert: Date.now() }; sichern(); if (m) male(); };
  const kopf = `<div class="zeichenkopf">${legendenBild(z, 44)}<b>${ERKLAERUNG[z]}</b></div>`;
  nimmBilder = null;
  oeffne("Erklärung", kopf + (bearbeiten
    ? `<label class="stand" for="btext">Deine Beschreibung</label><textarea id="btext" placeholder="So stricke ich diese Masche"></textarea><div class="bilder"></div>
       <label class="knopf bildwahl"><input type="file" accept="image/*" multiple>Bild oder Screenshot hinzufügen</label>
       <p class="hinweis">Einen kopierten Screenshot kannst du auch direkt einfügen, auf dem Mac mit Command + V.</p>
       <p class="geloescht" role="status" hidden><span></span><button class="knopf">Rückgängig</button></p>
       <div class="paar"><button class="weiter" id="bfertig">Fertig</button><button class="knopf warn" id="bweg">Beschreibung löschen</button></div>
       <p class="hinweis">Wird beim Tippen gespeichert und gilt für alle Muster mit diesem Zeichen.</p>`
    : `<p class="btext"></p><div class="bilder"></div><button class="knopf" id="bearb">Bearbeiten</button>`), true);
  const reihe = $("#fenster .bilder");
  const zeigeBilder = async () => {
    const ids = beschreibung(z).bilder, daten2 = await Promise.all(ids.map(id => BILDER.hole(id).catch(() => null)));
    if (!reihe.isConnected || ids !== beschreibung(z).bilder) return;
    reihe.innerHTML = "";
    ids.forEach((id, i) => {
      const f = document.createElement("figure");
      if (daten2[i]) { const b = document.createElement("img"); b.src = daten2[i]; b.alt = `Bild ${i + 1} zu: ${ERKLAERUNG[z]}`; f.append(b); }
      else f.append("Dieses Bild ist auf diesem Gerät nicht vorhanden.");
      if (bearbeiten) { const k = document.createElement("button"); k.className = "knopf warn"; k.textContent = "Bild löschen";
        k.onclick = () => { weg.add(id); mitRueckweg({ bilder: ids.filter(x => x !== id) }, "Bild gelöscht."); }; f.append(k); }
      reihe.append(f);
    });
  };
  if (!bearbeiten) { $("#fenster .btext").textContent = beschreibung(z).text; $("#bearb").onclick = () => fensterBeschreibung(z, true); zeigeBilder(); fenster.scrollTop = 0; return; }
  const feld = $("#btext"), info = $("#fenster .geloescht"), zurueck = info.lastChild;
  const zeige = () => { feld.value = beschreibung(z).text; $("#bweg").disabled = !hatBeschreibung(z); return zeigeBilder(); };
  const sage = (text, rueck) => { info.hidden = false; info.firstChild.textContent = text; zurueck.hidden = !rueck; zurueck.onclick = () => { info.hidden = true; rueck(); }; };
  const mitRueckweg = (neu, text) => { const alt = beschreibung(z); setze(neu); zeige(); sage(text, () => { setze({ text: alt.text, bilder: alt.bilder }); zeige(); }); };
  feld.oninput = () => { info.hidden = true; setze({ text: feld.value }); $("#bweg").disabled = !hatBeschreibung(z); };
  $("#bweg").onclick = () => { beschreibung(z).bilder.forEach(id => weg.add(id)); mitRueckweg({ text: "", bilder: [] }, "Beschreibung gelöscht."); };
  $("#bfertig").onclick = () => hatBeschreibung(z) ? fensterBeschreibung(z, false) : fenster.close();
  nimmBilder = async dateien => {
    info.hidden = true;
    for (const d of dateien) {
      let bild;
      try { bild = await verkleinere(d); } catch (e) { sage("Dieses Bild kann nicht gelesen werden."); continue; }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      try { await BILDER.lege(id, bild); } catch (e) { sage("Das Bild passt nicht mehr in den Speicher."); continue; }
      setze({ bilder: [...beschreibung(z).bilder, id] });
      if (feld.isConnected) await zeige();
    }
  };
  $("#fenster .bildwahl input").onchange = e => { nimmBilder([...e.target.files]); e.target.value = ""; };
  zeige(); fenster.scrollTop = 0;
}
function fensterNotizen() {
  let wahl = teilJetzt().id;
  const orte = [...plan.map(t => [t.id, t.name]), ["allgemein", "Ganzer Strumpf"]];
  oeffne("Notizen", `<div class="orte"></div><label class="stand" for="notiz"></label><textarea id="notiz" placeholder="Zum Beispiel Wolle, Nadelstärke, Länge"></textarea><div class="paar loeschen"><button class="knopf warn" id="notizWeg">Diese Notiz löschen</button><button class="knopf warn" id="alleWeg">Alle Notizen löschen</button></div><p class="geloescht" role="status" hidden><span></span><button class="knopf">Rückgängig</button></p><p class="hinweis">Wird beim Tippen gespeichert. Teile mit Notiz sind mit ${stift} markiert.</p>`);
  const feld = $("#notiz");
  const knoepfe = () => { $(".orte").innerHTML = orte.map(([id, name]) => `<button class="knopf" data-ort="${id}" aria-pressed="${id === wahl}">${name}${hatNotiz(id) ? stift : ""}</button>`).join(""); };
  const zeige = () => { knoepfe(); $("#fenster label").textContent = `Notiz: ${orte.find(o => o[0] === wahl)[1]}`; feld.value = p.notizen[wahl] || ""; loeschbar(); };
  const loeschbar = () => { $("#notizWeg").disabled = !hatNotiz(wahl); $("#alleWeg").disabled = !orte.some(o => hatNotiz(o[0])); };
  const speichere = neu => { p.notizen = neu; p.notizGeaendert = Date.now(); sichern(); male(); zeige(); };
  const loesche = (neu, text) => {
    const alt = p.notizen, info = $("#fenster .geloescht");
    speichere(neu);
    info.hidden = false; info.firstChild.textContent = text;
    info.lastChild.onclick = () => { info.hidden = true; speichere(alt); };
  };
  $("#notizWeg").onclick = () => loesche({ ...p.notizen, [wahl]: "" }, `Notiz „${orte.find(o => o[0] === wahl)[1]}“ gelöscht.`);
  $("#alleWeg").onclick = () => loesche({}, "Alle Notizen gelöscht.");
  $(".orte").onclick = e => { const b = e.target.closest("[data-ort]"); if (b) { wahl = b.dataset.ort; zeige(); feld.focus(); } };
  feld.oninput = () => { $("#fenster .geloescht").hidden = true; const vorher = hatNotiz(wahl); p.notizen[wahl] = feld.value; p.notizGeaendert = Date.now(); sichern(); if (vorher !== hatNotiz(wahl)) { knoepfe(); male(); loeschbar(); } };
  zeige();
}
const anzahlReihen = n => `${n} ${n === 1 ? "Reihe" : "Reihen"}`;
const anzahlSaetze = n => `${n} ${n === 1 ? "Mustersatz" : "Mustersätze"}`;
// Länge eines Teils in Worten, beim Schaft mit ganzen Mustersätzen
function laenge(typ, n) {
  const S = m.strickschrift.runden, saetze = Math.floor(n / S), rest = n % S;
  if (typ !== "schaft" || !saetze) return anzahlReihen(n);
  return `${anzahlSaetze(saetze)}${rest ? ` und ${anzahlReihen(rest)}` : ""} (${anzahlReihen(n)})`;
}
const herkunft = id => id === "bund" && festeReihen(p.optionen.bundmuster) ? esc(BUNDMUSTER[p.optionen.bundmuster].name) : m.eigen[id] ? `Vorgabe für Gr. ${esc(p.groesse)}` : "Anleitung";
// Einstellungen ändern (gelten für beide Socken). Liefert eine Funktion, die alles wieder zurücksetzt.
function stelleEin(neu) {
  const alt = JSON.stringify({ optionen: p.optionen, socken: p.socken }), pr = p;
  p.optionen = { ...p.optionen, ...neu, reihen: { ...p.optionen.reihen, ...neu.reihen } };
  Object.keys(p.optionen.reihen).forEach(k => { if (p.optionen.reihen[k] === undefined) delete p.optionen.reihen[k]; });   // undefined = wieder die Vorgabe
  const wand = m.teile.find(t => t.typ === "fersenwand").id;
  if (neu.reihen && wand in neu.reihen) delete p.optionen.aufnahme;      // neue Fersenwand: Aufnahme neu vorschlagen
  const uebernimm = () => { plan = strickplan(m, p.optionen, p.socke); p.optionenGeaendert = Date.now(); sichern(); male(); };
  plan = strickplan(m, p.optionen, p.socke);
  p.socken.forEach(s => plan.forEach(t => { if (s.fertig[t.id] > t.reihen.length) { s.fertig[t.id] = t.reihen.length; s.geaendert = Date.now(); } }));
  uebernimm();
  return () => { if (p !== pr) return; Object.assign(p, JSON.parse(alt)); uebernimm(); };
}
function bundVorschau(reihen) {
  const b = 14, h = 20;
  return `<svg class="vorschau" width="${12 * b + 1}" height="${3 * h + 1}" aria-hidden="true">${reihen.map((folge, i) => { const y = (2 - i) * h; let x = 12 * b;
    return folge.map(z => { const w = (ZEICHEN[z].breite || 1) * b; x -= w; return `<rect x="${x + .5}" y="${y + .5}" width="${w}" height="${h}" fill="#fff" stroke="#C3CED0"/>${zeichen(z, x, y, w, h)}`; }).join(""); }).join("")}</svg>`;
}
function fensterBund() {
  const bund = plan.find(t => t.typ === "bund"), eigen = m.teile.find(t => t.typ === "bund"), eigene = (eigen.folge || eigen.vorn.slice(0, 12)).join();
  // Steht das Muster der Anleitung schon in der Liste, wird es dort gekennzeichnet
  const ausAnleitung = Object.keys(BUNDMUSTER).find(k => BUNDMUSTER[k].folge?.join() === eigene), jetzt = p.optionen.bundmuster || ausAnleitung || "";
  const folge = f => Array.from({ length: 12 }, (_, i) => f[i % f.length]), gestrickt = Math.max(...p.socken.map(s => s.fertig[bund.id] || 0));
  const liste = [...(ausAnleitung ? [] : [["", { name: eigen.muster || "Wie in der Anleitung", folge: eigene.split(","), info: `Wie in der Anleitung, ${anzahlReihen(eigen.anzahl)}`, passt: !!eigen.passt }]]), ...Object.entries(BUNDMUSTER)];
  oeffne("Bundmuster wählen", `<p class="stand">Gilt für beide Socken.${gestrickt ? ` Im Bund sind schon ${anzahlReihen(gestrickt)} gestrickt. Sie bleiben gezählt.` : ""}</p>${eigen.passt ? `<p class="passt">${eigen.passt}</p>` : ""}
    <div class="bundliste">${liste.map(([k, b]) => `<button data-bund="${k}" aria-pressed="${k === jetzt}">${bundVorschau(b.vorschau || [folge(b.folge), folge(b.folge), folge(b.folge)])}<span><b>${b.name}</b><small>${k === ausAnleitung ? "Wie in der Anleitung" : b.info || "Reihenzahl frei wählbar"}${b.abschnitte ? `, ${anzahlReihen(festeReihen(k))}` : ""}</small>${b.passt ? `<small class="passt">Passt am besten</small>` : ""}</span>${b.abschnitte ? bundText(b) : ""}</button>`).join("")}</div>`, true);
  fenster.scrollTop = 0;
  fenster.querySelectorAll("[data-bund]").forEach(b => b.onclick = () => {
    const k = b.dataset.bund;
    fenster.close();
    if (k === jetzt) return;
    // Zwischen Rippen bleibt die Reihenzahl, bei Mustern aus mehreren Schritten gilt deren eigene
    const neu = { bundmuster: k === ausAnleitung || !k ? undefined : k };
    if (festeReihen(k) || festeReihen(jetzt)) neu.reihen = { [bund.id]: undefined };
    const zurueck = stelleEin(neu);
    male(true); melde(`Bund: ${BUNDMUSTER[k]?.name || eigen.muster || "wie in der Anleitung"}`, zurueck);
  });
}
function fensterReihen(t) {
  const v = grenzen(t, p.optionen), n = t.reihen.length, anleitung = vorgaben(m, p.optionen).reihen[t.id], andere = 1 - p.socke, S = m.strickschrift.runden;
  const schaft = t.typ === "schaft";
  let ganze = schaft, k = ganze ? 1 : 2;               // ganze Mustersätze oder einzelne Reihen
  const andereFertig = (p.socken[andere].fertig[t.id] || 0) >= n;
  oeffne(`${t.name}: Reihen ändern`, `<p class="stand">Jetzt <b>${laenge(t.typ, n)}</b>, davon ${anzahlReihen(stand(t))} gestrickt.<br>${herkunft(t.id)}: ${laenge(t.typ, anleitung)}.</p>
    ${schaft ? `<div class="wahl einheit"><button data-e="1">Ganze Mustersätze</button><button data-e="">Einzelne Reihen</button></div>` : ""}
    <div class="zeile"><div><span id="frage"></span><small id="erklaer"></small></div>
      <div class="stufe"><button class="knopf" id="wen" aria-label="weniger">−</button><input id="wieviel" type="number" inputmode="numeric" min="1" aria-labelledby="frage"><button class="knopf" id="meh" aria-label="mehr">+</button></div></div>
    <div class="paar"><button class="weiter" id="dazu"></button><button class="knopf warn" id="weg"></button></div>
    <p class="hinweis" id="folge"></p>
    <p class="hinweis">Gilt für beide Socken.${andereFertig ? ` ${sockeName(andere)} hat diesen Teil schon mit ${anzahlReihen(n)} fertig.` : ""}${t.typ === "fersenwand" ? " Die Maschenaufnahme und der Spickel werden neu berechnet." : ""}${m.teile.find(x => x.id === t.id).hinweis ? ` ${m.teile.find(x => x.id === t.id).hinweis}` : ""}</p>
    ${n !== anleitung ? `<button class="knopf" id="wieAnleitung">${m.eigen[t.id] ? "Zurück zur Vorgabe" : "Wie in der Anleitung"}</button>` : ""}`);
  const feld = $("#wieviel"), schritt = () => ganze ? 1 : v.schritt, rund = x => Math.max(schritt(), Math.ceil((x || 0) / schritt()) * schritt());
  const zeige = schreibe => {
    if (schreibe) feld.value = k;
    const d = ganze ? k * S : k, wort = ganze ? anzahlSaetze(k) : anzahlReihen(k), verloren = stand(t) - (n - d);
    fenster.querySelectorAll("[data-e]").forEach(b => b.setAttribute("aria-pressed", !!b.dataset.e === ganze));
    $("#frage").textContent = ganze ? "Wie viele Mustersätze?" : "Wie viele Reihen?";
    $("#erklaer").textContent = ganze ? `1 Mustersatz hat ${S} Reihen` : v.schritt === 2 ? "Immer Hin- und Rückreihe zusammen" : schaft ? "Kommen nach dem letzten Mustersatz" : t.typ === "bund" && festeReihen(p.optionen.bundmuster) ? "Kommen glatt rechts nach dem fertigen Rand" : "";
    $("#dazu").textContent = `${wort} hinzufügen`; $("#weg").textContent = `${wort} löschen`;
    $("#dazu").disabled = n + d > HOECHSTENS; $("#weg").disabled = n - d < v.min; $("#wen").disabled = k <= schritt();
    $("#folge").textContent = n - d < v.min ? `Zum Löschen zu viele: ${anzahlReihen(v.min)} ${v.min === 1 ? "muss" : "müssen"} bleiben.` : verloren > 0 ? `Beim Löschen: ${verloren === 1 ? "1 Reihe davon ist" : `${verloren} Reihen davon sind`} schon gestrickt.` : "";
  };
  const auf = neu => { const zurueck = stelleEin({ reihen: { [t.id]: neu } }); fenster.close(); male(true); melde(`${t.name}: jetzt ${laenge(t.typ, neu)}`, zurueck); };
  fenster.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { ganze = !!b.dataset.e; k = 1; zeige(true); });
  $("#wen").onclick = () => { k = rund(k - schritt()); zeige(true); }; $("#meh").onclick = () => { k += schritt(); zeige(true); };
  feld.oninput = () => { k = rund(parseInt(feld.value, 10)); zeige(); }; feld.onchange = () => zeige(true);
  $("#dazu").onclick = () => auf(n + (ganze ? k * S : k)); $("#weg").onclick = () => auf(n - (ganze ? k * S : k));
  if ($("#wieAnleitung")) $("#wieAnleitung").onclick = () => auf(anleitung);
  zeige(true);
}
function fensterAnpassen() {
  const o = einstellungen(m, p.optionen), v = vorgaben(m, p.optionen), nr = sockeName(p.socke);
  const stufe = (k, name, wert, hinweis, min, schritt = 1, anzeige = wert) => `<div class="zeile"><div>${name}<small>${hinweis}</small></div><div class="stufe"><button class="knopf" data-k="${k}" data-n="${wert - schritt}" ${wert - schritt < min ? "disabled" : ""} aria-label="${name} weniger">−</button><output>${anzeige}</output><button class="knopf" data-k="${k}" data-n="${wert + schritt}" ${wert + schritt > HOECHSTENS ? "disabled" : ""} aria-label="${name} mehr">+</button></div></div>`;
  const S = m.strickschrift.runden;
  const schaftStufen = t => { const n = o.reihen[t.id];
    return stufe(t.id, "Mustersätze Schaft", n, `Anleitung: ${Math.floor(v.reihen[t.id] / S)}${v.reihen[t.id] % S ? ` und ${anzahlReihen(v.reihen[t.id] % S)}` : ""}, je ${S} Reihen`, 1, S, Math.floor(n / S)) + stufe(t.id, "Einzelne Reihen Schaft", n, `Nach dem letzten Mustersatz. Schaft gesamt: ${anzahlReihen(n)}`, n - n % S, 1, n % S); };
  const oben = fenster.open ? fenster.scrollTop : 0;
  oeffne("Anpassen", `<p class="stand"><b>${esc(nameVon(p))}, ${m.maschen} Maschen.</b> Gilt für beide Socken. Käppchen, Spickel und Spitze ergeben sich aus den Maschen.${m.teile.some(t => t.typ === "uebergang") ? " Der Übergang ist wie in der Anleitung." : ""}</p>
    ${m.teile.filter(t => VARIABEL[t.typ]).map(t => t.typ === "schaft" ? schaftStufen(t) : stufe(t.id, `Reihen ${t.name}`, o.reihen[t.id], `${herkunft(t.id)}: ${v.reihen[t.id]}`, grenzen(t, p.optionen).min, VARIABEL[t.typ].schritt)).join("")}
    ${stufe("aufnahme", "Maschenaufnahme am Fersenrand", o.aufnahme, `Je Seite. Vorschlag: ${o.aufnahmeVorschlag}`, 10)}
    <div class="zeile"><div>Oberfuß<small>Die Sohle ist immer glatt rechts</small></div><div class="wahl"><button data-o="muster" aria-pressed="${o.oberfuss === "muster"}">Muster</button><button data-o="glatt" aria-pressed="${o.oberfuss === "glatt"}">Glatt rechts</button></div></div>
    <div class="zeile" style="border:0"><div>${nr} neu beginnen<small>Löscht nur den Fortschritt dieser Socke</small></div><button class="knopf warn" id="neu">Neu beginnen</button></div>`);
  fenster.scrollTop = oben;
  const aendere = neu => { stelleEin(neu); fensterAnpassen(); };
  fenster.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { const n = +b.dataset.n; aendere(b.dataset.k === "aufnahme" ? { aufnahme: n } : { reihen: { [b.dataset.k]: n } }); });
  fenster.querySelectorAll("[data-o]").forEach(b => b.onclick = () => aendere({ oberfuss: b.dataset.o }));
  $("#neu").onclick = () => { const i = p.socke, alt = p.socken[i];
    p.socken[i] = { ...neueSocke(m), geaendert: Date.now() }; sichern(); fenster.close(); male(true);
    melde(`${nr} beginnt von vorn`, () => { p.socken[i] = alt; alt.geaendert = Date.now(); sichern(); male(true); }); };
}

// ---------- Seitenwechsel (gestartet wird in austausch.js) ----------
function route() {
  if (fenster.open) fenster.close();
  $("#meldung").className = "";
  const [mid, sid] = decodeURIComponent(location.hash.slice(1)).split("/");
  const muster = MUSTER.find(k => k.id === mid), strumpf = muster && daten.struempfe.find(s => s.id === sid && s.muster === mid);
  if (strumpf) return zeigeStrumpf(muster, strumpf);
  m = null;
  if (muster) { zeigeListe(muster); if (!daten.struempfe.some(s => s.muster === mid)) fensterNeu(muster); } else zeigeUebersicht();
}
addEventListener("hashchange", route);
let gr; addEventListener("resize", () => { clearTimeout(gr); gr = setTimeout(() => m && male(), 120); });
