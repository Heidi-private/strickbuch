// Strickplan: macht aus einer Anleitung die Liste aller Runden und Reihen.
// Jede Runde: { nr, art, zellen, spalten, text, unter, abnahme }
// Zelle: { a, b, z, aus } = Spalte von a bis b (von rechts gezählt), Zeichen z, aus = wird nicht gestrickt
const ZEICHEN = {
  re:     { kurz: "re", text: "rechte Masche (re)" },
  li:     { kurz: "li", text: "linke Masche (li)" },
  reV:    { kurz: "re verschränkt", text: "1 M rechts verschränkt" },
  abhU:   { kurz: "M mit U abheben", text: "1 M mit 1 Umschlag (U) links abheben" },
  zusU:   { kurz: "M mit U re zusammen", text: "M mit dem Umschlag rechts zusammenstricken" },
  zopf6L: { breite: 6, kurz: "6 M verzopfen", text: "6 M verzopfen: 3 M auf Hilfsnadel vor die Arbeit legen, 3 re, dann die 3 M der Hilfsnadel re" },
  abh:    { kurz: "abh", text: "1 M abheben (abh)" },
  doppel: { kurz: "Doppelmasche", text: "1. M mit Faden als Doppelmasche abheben" },
  ueber:  { kurz: "überziehen", text: "1 M abheben, 1 re, abgehobene M drüberziehen" },
  liZus:  { kurz: "2 li zusammen", text: "2 M links zusammenstricken" }
};

function zellenAus(folge) {
  let s = 1;
  return folge.map(z => { const n = ZEICHEN[z].breite || 1; const c = { a: s, b: s + n - 1, z }; s += n; return c; });
}
function textAus(folge) {
  const t = [];
  for (let i = 0; i < folge.length;) {
    let n = 1;
    while (folge[i + n] === folge[i]) n++;
    t.push(ZEICHEN[folge[i]].breite ? `<b class="zopf">${ZEICHEN[folge[i]].kurz}</b>` : `${n} ${ZEICHEN[folge[i]].kurz}`);
    i += n;
  }
  return t.join(", ");
}
function musterRunde(schrift, r) {
  if (schrift.notiert[r]) return schrift.notiert[r];
  const ersetze = (schrift.gerade && schrift.gerade.ersetze) || {};
  return schrift.notiert[r - 1].flatMap(z => ersetze[z] || [z]);
}
const viele = (z, n) => Array(n).fill(z);

const BAU = {
  bund(t, m, o) {
    const folge = Array.from({ length: 16 }, (_, i) => t.folge[i % t.folge.length]);
    return Array.from({ length: o.reihen[t.id] }, () => ({
      zellen: zellenAus(folge), spalten: 16, text: `${m.maschen / t.folge.length} ×: ${textAus(t.folge)}` }));
  },
  schaft(t, m, o) {
    const s = m.strickschrift, n = o.reihen[t.id], saetze = Math.floor(n / s.runden), rest = n % s.runden;
    return Array.from({ length: n }, (_, i) => {
      const r = i % s.runden + 1, satz = Math.floor(i / s.runden) + 1, f = musterRunde(s, r);
      return { zellen: zellenAus(f), spalten: s.breite, text: `${m.maschen / s.breite} ×: ${textAus(f)}`, nrAnzeige: r,
        ...(satz <= saetze ? { vonAnzeige: s.runden, unter: `Mustersatz ${satz} von ${saetze}` }
          : { vonAnzeige: rest, unter: saetze ? `zusätzlich nach ${saetze} ${saetze === 1 ? "Mustersatz" : "Mustersätzen"}` : "" }) };
    });
  },
  fersenwand(t, m, o) {
    const innen = t.maschen - 2 * t.rand, rand = viele("re", t.rand);
    const hin = [...rand, ...Array.from({ length: innen }, (_, i) => i % 2 ? "abh" : "re"), ...rand];
    const rueck = [...rand, ...viele("li", innen), ...rand];
    return Array.from({ length: o.reihen[t.id] }, (_, i) => i % 2
      ? { zellen: zellenAus(rueck), spalten: t.maschen, unter: "Rückreihe", text: `${t.rand} Randmaschen re, ${innen} li, ${t.rand} Randmaschen re` }
      : { zellen: zellenAus(hin), spalten: t.maschen, unter: "Hinreihe", text: `${t.rand} Randmaschen re, ${innen / 2} × (1 re, 1 abh), ${t.rand} Randmaschen re` });
  },
  // Das Käppchen wird Masche für Masche durchgerechnet, bis links und rechts keine Maschen mehr übrig sind.
  kaeppchen(t) {
    const N = t.maschen, reihen = [];
    let nadel = Array.from({ length: N }, (_, i) => ({ a: i + 1, b: i + 1 }));
    let von = 0, bis = 0;               // gestrickter Mittelteil (Index in nadel)
    const fertig = (hin, z, text) => {
      reihen.push({ spalten: N, zellen: z, text, unter: `${hin ? "Hinreihe" : "Rückreihe"}, danach ${nadel.length} M` });
    };
    const zus = i => { const [x, y] = nadel.splice(i, 2); nadel.splice(i, 0, { a: x.a, b: y.b }); };
    const zeichne = (ab, zeichen) => nadel.map((s, i) => {
      const z = zeichen[i - ab];
      return i < ab || z === undefined ? { ...s, aus: true } : { ...s, z };
    });
    // 1. Hinreihe
    const h = N / 2;
    zus(h + 1);
    fertig(true, zeichne(0, [...viele("re", h + 1), "ueber", "re"]), `${h} M re, 1 re, 1 abh, 1 re, abgehobene M drüberziehen, 1 re, wenden`);
    bis = h + 2;
    // 1. Rückreihe
    zus(bis - 5);
    von = bis - 6; bis = bis - 1;
    fertig(false, zeichne(von, ["li", "liZus", "li", "li", "li", "doppel"]), "1. M mit Faden als Doppelmasche abheben, 3 li, 2 li zusammen, 1 li, wenden");
    // Bleibt am Ende auf jeder Seite nur 1 Masche übrig, entfällt in den letzten beiden Reihen die Masche nach dem Zusammenstricken.
    for (let hin = true; hin ? bis < nadel.length - 1 : von > 0; hin = !hin) {
      const mitte = bis - von - 1;      // Maschen zwischen den beiden Doppelmaschen
      if (hin) {
        const letzte = nadel.length - 1 - bis === 1;
        zus(bis);
        const w = Array.from({ length: mitte }, (_, i) => i % 2 ? "abh" : "re");
        if (!letzte) bis += 1;
        fertig(true, zeichne(von, ["doppel", ...w, "ueber", ...(letzte ? [] : ["re"])]), `1. M mit Umschlag abheben, ${mitte} M im Wechsel 1 re, 1 abh, Doppelmasche abheben, 1 re, drüberziehen, ${letzte ? "" : "1 re, "}wenden`);
      } else {
        const letzte = von === 1;
        zus(von - 1);
        von -= letzte ? 1 : 2; bis -= 1;
        fertig(false, zeichne(von, [...(letzte ? [] : ["li"]), "liZus", ...viele("li", mitte), "doppel"]), `1. M mit Faden als Doppelmasche abheben, ${mitte} li, Doppelmasche und nächste M li zusammen, ${letzte ? "" : "1 li, "}wenden`);
      }
    }
    reihen.ende = nadel.length;
    return reihen;
  },
  // Das Muster auf dem Oberfuß läuft dort weiter, wo der Schaft aufgehört hat.
  spickel(t, m, o, vorher) {
    const versatz = vorher.schaft ? vorher.schaft.reihen.length : 0;
    let M = vorher.kaeppchen.reihen.ende + 2 * o.aufnahme + m.maschen / 2;
    const start = M, reihen = [];
    for (let r = 1; M > m.maschen; r++) {
      const abnahme = r >= t.abRunde && (r - t.abRunde) % t.jede === 0;
      if (abnahme) M -= 2;
      const x = oberfuss(m, o, versatz + r);
      const vorn = r === 1 ? `Je Seite ${o.aufnahme} M aus dem Fersenrand aufnehmen (${start} M). ` : abnahme ? `<b class="abn">Je Seite 1 M abnehmen.</b> ` : "";
      reihen.push({ ...x, abnahme, text: vorn + x.text, unter: `${x.unter}danach ${M} M` });
    }
    return reihen;
  },
  fuss(t, m, o, vorher) {
    const start = ["schaft", "spickel"].reduce((n, id) => n + (vorher[id] ? vorher[id].reihen.length : 0), 0);
    return Array.from({ length: o.reihen[t.id] }, (_, i) => {
      const x = oberfuss(m, o, start + i + 1);
      return { ...x, unter: `${x.unter}${m.maschen} M` };
    });
  },
  spitze(t, m) {
    const reihen = [];
    let M = m.maschen;
    const runde = abnahme => {
      if (abnahme) M -= 4;
      reihen.push({ spalten: m.maschen / 4, zellen: zellenAus(viele("re", M / 4)), abnahme, unter: `danach ${M} M, ${M / 4} pro Nadel`,
        text: abnahme ? `<b class="abn">Auf jeder Nadel 1 M abnehmen</b>, sonst rechts` : "Alle Maschen rechts, ohne Abnahme." });
    };
    t.zwischenrunden.forEach(n => { runde(true); for (let i = 0; i < n; i++) runde(false); });
    const erster = reihen.length + 1;
    while (M > t.bis) runde(true);
    reihen[reihen.length - 1].text += `. Zum Schluss die letzten ${t.bis} M zu 1 M zusammenstricken.`;
    reihen.schnitt = [erster];          // zweite Seite: Abnahme in jeder Runde
    return reihen;
  }
};
function oberfuss(m, o, n) {
  const s = m.strickschrift, mal = m.maschen / 2 / s.breite;
  if (o.oberfuss === "glatt") return { zellen: zellenAus(viele("re", s.breite)), spalten: s.breite, text: "Alle Maschen rechts.", unter: "" };
  const r = (n - 1) % s.runden + 1, f = musterRunde(s, r);
  return { zellen: zellenAus(f), spalten: s.breite, text: `Oberfuß (Nadel 2 und 3) ${mal} ×: ${textAus(f)}. Sohle rechts.`, unter: `Musterrunde ${r}, ` };
}

const SEITE = { fersenwand: 10, spickel: 17, kaeppchen: 14, spitze: 99 };   // Reihen je Bild, sonst 16

// Teile mit einstellbarer Reihenzahl. Die Fersenwand hat immer Hin- und Rückreihe, deshalb in Zweierschritten.
const VARIABEL = { bund: { min: 1, schritt: 1 }, schaft: { min: 1, schritt: 1 }, fersenwand: { min: 16, schritt: 2 }, fuss: { min: 1, schritt: 1 } };
const HOECHSTENS = 300;

// ---------- Größen ----------
const zahlAus = groesse => { const z = String(groesse).match(/\d+/g); return z ? +z[z.length - 1] : NaN; };   // "42/43" zählt als 43
const maschenGrenzen = m => { const a = m.strickschrift.auffuellen, je = m.maschen / m.strickschrift.breite; return { min: a.min * je, max: a.max * je, schritt: je }; };
// Vorschlag für Maschen und Reihen. "sicher" = steht so in den eigenen Anleitungen
function groessenVorschlag(m, groesse, tabelle) {
  const g = zahlAus(groesse), v = vorgaben(m).reihen, basis = zahlAus(m.groesse), T = tabelle.tabelle;
  if (g === basis) return { maschen: m.maschen, fuss: v.fuss, fersenwand: v.fersenwand, art: "anleitung" };
  const treffer = T.find(x => g >= x.von && g <= x.bis), x = treffer || (g < T[0].von ? T[0] : T[T.length - 1]), gr = maschenGrenzen(m);
  return { maschen: Math.min(gr.max, Math.max(gr.min, x.maschen)), fersenwand: x.fersenwand,
    fuss: Math.max(10, v.fuss + tabelle.fussrundenJeGroesse * (g - basis)), art: treffer ? "erfahrung" : "unbekannt", quelle: x.quelle };
}
// Mustersatz breiter oder schmaler machen
function anBreite(folge, mehr, a) {
  if (mehr < 0) return folge.slice(0, mehr);
  const paare = viele(a.z, Math.floor(mehr / 2)), neu = [];
  let masche = 0;
  folge.forEach(z => { neu.push(z); masche += ZEICHEN[z].breite || 1; if (a.neben.includes(masche)) neu.push(...paare); });
  return [...neu, ...viele(a.z, mehr % 2)];
}
// Anleitung auf die Maschenzahl und die Vorgaben eines Strumpfs umrechnen
function fuerStrumpf(m, strumpf) {
  const M = strumpf.maschen, s = m.strickschrift, breite = M / (m.maschen / s.breite), mehr = breite - s.breite, notiert = {}, eigen = {};
  for (const r in s.notiert) notiert[r] = anBreite(s.notiert[r], mehr, s.auffuellen);
  const teile = m.teile.map(t => {
    const neu = { ...t };
    if (t.typ === "fersenwand" || t.typ === "kaeppchen") neu.maschen = M / 2;
    const n = strumpf.start && strumpf.start[t.typ];
    if (n && n !== t.anzahl) { neu.anzahl = n; eigen[t.id] = true; }
    return neu;
  });
  const wand = teile.find(t => t.typ === "fersenwand"), spickel = teile.find(t => t.typ === "spickel");
  if (eigen[wand.id]) spickel.aufnahme = wand.anzahl / 2;
  return { ...m, maschen: M, strickschrift: { ...s, breite, notiert }, teile, eigen };
}

function vorgaben(m) {
  const reihen = {};
  m.teile.forEach(t => { if (VARIABEL[t.typ]) reihen[t.id] = t.typ === "schaft" ? t.saetze * m.strickschrift.runden : t.anzahl; });
  return { reihen, oberfuss: m.oberfuss };
}
// Vorgaben der Anleitung mit den eigenen Änderungen zusammenführen
function einstellungen(m, optionen = {}) {
  const v = vorgaben(m), reihen = { ...v.reihen, ...optionen.reihen };
  const wand = m.teile.find(t => t.typ === "fersenwand"), spickel = m.teile.find(t => t.typ === "spickel");
  // Maschenaufnahme am Fersenrand: wie in der Anleitung, bei geänderter Fersenwand die Hälfte der Reihen
  const vorschlag = reihen[wand.id] === v.reihen[wand.id] ? spickel.aufnahme : reihen[wand.id] / 2;
  return { oberfuss: optionen.oberfuss || v.oberfuss, reihen, aufnahmeVorschlag: vorschlag, aufnahme: optionen.aufnahme || vorschlag };
}
function strickplan(m, optionen) {
  const o = einstellungen(m, optionen), nachId = {};
  return m.teile.map(t => {
    const reihen = BAU[t.typ](t, m, o, nachId);
    const inReihen = t.typ === "fersenwand" || t.typ === "kaeppchen";
    const jeSeite = t.typ === "schaft" ? m.strickschrift.runden : SEITE[t.typ] || 16;
    const zuKurz = t.typ !== "schaft" && reihen.length % jeSeite < 4 ? reihen.length % jeSeite : 0;   // Reststück nicht auf eine eigene Seite
    let seite = 0;
    reihen.forEach((r, i) => {
      if (i && (i % jeSeite === 0 && i !== reihen.length - zuKurz || (reihen.schnitt || []).includes(i + 1))) seite++;
      Object.assign(r, { nr: i + 1, seite, art: inReihen ? "Reihe" : "Runde" });
    });
    return (nachId[t.id] = { id: t.id, typ: t.typ, name: t.name, art: inReihen ? "Reihe" : "Runde", reihen });
  });
}
if (typeof module !== "undefined") module.exports = { groessenVorschlag, fuerStrumpf, maschenGrenzen, strickplan, vorgaben, einstellungen, ZEICHEN };
