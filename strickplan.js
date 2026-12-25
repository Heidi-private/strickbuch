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
  zopf2H: { breite: 2, kurz: "2 M verkreuzen, hinten", text: "1 M auf Hilfsnadel hinter die Arbeit legen, 1 re, dann 1 M der Hilfsnadel re", grund: "#BFE0F6", strich: "#00639E", neigung: 1 },
  zopf2V: { breite: 2, kurz: "2 M verkreuzen, vorne", text: "1 M auf Hilfsnadel vor die Arbeit legen, 1 re, dann 1 M der Hilfsnadel re", grund: "#C9CCFB", strich: "#1A1AC8", neigung: -1 },
  zopf3H: { breite: 3, kurz: "3 M verkreuzen, hinten", text: "1 M auf Hilfsnadel hinter die Arbeit legen, 2 re, dann 1 M der Hilfsnadel re", grund: "#B9F1FA", strich: "#00707F", neigung: 1 },
  zopf3V: { breite: 3, kurz: "3 M verkreuzen, vorne", text: "2 M auf Hilfsnadel vor die Arbeit legen, 1 re, dann 2 M der Hilfsnadel re", grund: "#DCEBFF", strich: "#3A6EA8", neigung: -1 },
  abh:    { kurz: "abh", text: "1 M abheben (abh)" },
  doppel: { kurz: "Doppelmasche", text: "1. M mit Faden als Doppelmasche abheben" },
  ueber:  { kurz: "überziehen", text: "1 M abheben, 1 re, abgehobene M drüberziehen" },
  liZus:  { kurz: "2 li zusammen", text: "2 M links zusammenstricken" },
  reZus:  { kurz: "2 re zusammen", text: "2 M rechts zusammenstricken" },
  um:     { kurz: "Umschlag", text: "1 Umschlag" },
  saum:   { kurz: "mit Anschlag zusammen", text: "1 M mit 1 M der Anschlagkante rechts zusammenstricken" },
  beide:  { kurz: "von beiden Nadeln zusammen", text: "je 1 M von beiden Nadeln rechts zusammenstricken" },
  dreh:   { breite: 6, kurz: "6 M drehen", text: "6 M rechts stricken, dann die linke Nadel einmal rundherum drehen" }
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
const breiteVon = folge => folge.reduce((n, z) => n + (ZEICHEN[z].breite || 1), 0);

// ---------- Muster, die über alle vier Nadeln gezeichnet sind ----------
// vorn = Nadel 1 + 2, hinten = Nadel 3 + 4. Kein Zeichen reicht über eine Nadelgrenze.
function halbieren(folge) {
  const h = breiteVon(folge) / 2, a = [];
  let i = 0, n = 0;
  while (n < h) { n += ZEICHEN[folge[i]].breite || 1; a.push(folge[i++]); }
  if (n !== h) throw new Error("Zeichen über der Nadelgrenze");
  return [a, folge.slice(i)];
}
// seiten: was auf iPad und Mac untereinander steht. nadeln: alle vier, auf dem iPhone einzeln.
function nadelRunde(m, vorn, hinten, socke) {
  return { nadeln: [...halbieren(vorn), ...halbieren(hinten)], zellen: zellenAus([...vorn, ...hinten]), spalten: m.maschen, text: "",
    seiten: [{ name: "Vorderseite", nadeln: [0, 1] }, { name: `Rückseite, ${m.socken[socke].replace(/^./, c => c.toLowerCase())}`, nadeln: [2, 3] }] };
}

// ---------- Bundmuster ----------
// folge = Rippen, die sich in jeder Runde wiederholen. abschnitte = Muster aus mehreren Schritten.
// beginn und worte = Wortlaut der eigenen Anleitung, wird neben dem Raster gezeigt.
const glatt = (n, zuerst) => Array.from({ length: n }, (_, i) => ({ zeichen: viele("re", 12), text: `${i === 0 && zuerst ? zuerst + " " : ""}Alle Maschen rechts.` }));
const abwechselnd = (x, y) => Array.from({ length: 12 }, (_, i) => i % 2 ? y : x);
const BUNDMUSTER = {
  rippe11v: { name: "1 re verschränkt, 1 li", folge: ["reV", "li"] },
  rippe11:  { name: "1 re, 1 li", folge: ["re", "li"] },
  rippe22:  { name: "2 re, 2 li", folge: ["re", "re", "li", "li"] },
  rippe31:  { name: "3 re, 1 li", folge: ["re", "re", "re", "li"] },
  maeuse: { name: "Mäusezähnchen", info: "Gezackte Kante, wird nach innen umgeklappt", vorschau: [viele("re", 12), abwechselnd("reZus", "um"), viele("re", 12)],
    beginn: M => `${M} Maschen`,
    abschnitte: M => [
      { name: "Innenseite", worte: ["8 Reihen glatt re"], seite: 0, reihen: glatt(8, `${M} M anschlagen.`) },
      { name: "Lochrunde", worte: ["2 re zus stricken, 1 Umschlag, … wiederholen bis Rundenende"], seite: 0, reihen: [{ zeichen: abwechselnd("reZus", "um"), text: `${M / 2} ×: 2 re zusammenstricken, 1 Umschlag` }] },
      { name: "Außenseite", worte: ["nächste Reihe alle M re str", "dann 8 Reihen glatt re"], seite: 0, reihen: [{ zeichen: viele("re", 12), text: "Alle Maschen rechts, auch die Umschläge." }, ...glatt(8)] },
      { name: "Umklappen", worte: ["dann Rand nach innen umklappen und re zus str"], seite: 0, reihen: [{ zeichen: viele("saum", 12), text: `Rand nach innen umklappen. ${M} ×: 1 M mit 1 M der Anschlagkante rechts zusammenstricken` }] }
    ] },
  rollrand: { name: "Rollrand", info: "Drei Ränder, ineinandergelegt und zusammengestrickt", vorschau: [viele("re", 12), viele("beide", 12), viele("re", 12)],
    beginn: M => `${M} Maschen`,
    abschnitte: M => [
      { name: "Rollrand 1", worte: ["Rollrand 1: 24 Reihen glatt re"], reihen: glatt(24, `${M} M anschlagen.`) },
      { name: "Rollrand 2", worte: ["Rollrand 2: 20 Reihen glatt re"], reihen: glatt(20, `${M} M neu anschlagen.`) },
      { name: "Rollrand 3", worte: ["Rollrand 3: 18 Reihen glatt re"], reihen: glatt(18, `${M} M neu anschlagen.`) },
      { name: "Zusammenstricken", worte: ["zuerst Rollrand 1 und 2 ineinander legen und zusammen stricken", "dann Rollrand 3 darüber legen und wieder zusammenstricken"], reihen: [
        { zeichen: viele("beide", 12), text: `Rollrand 1 und 2 ineinanderlegen. ${M} ×: je 1 M von beiden Nadeln rechts zusammenstricken` },
        { zeichen: viele("beide", 12), text: `Rollrand 3 darüberlegen. ${M} ×: je 1 M von beiden Nadeln rechts zusammenstricken` }] }
    ] },
  schwupdiloop: { name: "Schwupdiloop", info: "Gedrehter Rand, beginnt in Reihen auf einer Nadel", vorschau: [viele("re", 12), ["dreh", "dreh"], viele("li", 12)],
    beginn: M => `${M} Maschen, alles auf einer Nadel lassen`,
    abschnitte: M => [
      { name: "Kraus rechts", worte: ["8 Reihen kraus re"], seite: 0, reihen: Array.from({ length: 8 }, (_, i) => ({ art: "Reihe", zeichen: viele("re", 12), text: i ? "Alle Maschen rechts, wenden." : `${M} M anschlagen und alle auf einer Nadel lassen. Alle Maschen rechts, wenden.` })) },
      { name: "Drehen", worte: ["dann immer 6 M re str, li Nadel einmal rundrum drehen, dann wieder 6 M str usw. bis zum Ende der Reihe", "Rückreihe linke Maschen str"], seite: 0, reihen: [
        { art: "Reihe", zeichen: ["dreh", "dreh"], text: `${Math.floor(M / 6)} ×: 6 re, linke Nadel einmal rundherum drehen${M % 6 ? `. Am Ende noch ${M % 6} re` : ""}, wenden.` },
        { art: "Reihe", zeichen: viele("li", 12), text: "Rückreihe: alle Maschen links." }] }
    ] }
};
const festeReihen = id => { const b = BUNDMUSTER[id]; return b && b.abschnitte ? b.abschnitte(64).reduce((n, a) => n + a.reihen.length, 0) : 0; };

const BAU = {
  bund(t, m, o, vorher, socke) {
    const b = BUNDMUSTER[o.bundmuster], n = o.reihen[t.id];
    if (!b && t.vorn) return Array.from({ length: n }, () => nadelRunde(m, t.vorn, t.rueck, socke));
    if (!b || b.folge) {                    // Rippen: jede Runde gleich, Anzahl frei
      const folge = b ? b.folge : t.folge, bild = Array.from({ length: 16 }, (_, i) => folge[i % folge.length]);
      return Array.from({ length: n }, () => ({ zellen: zellenAus(bild), spalten: 16, text: `${m.maschen / folge.length} ×: ${textAus(folge)}` }));
    }
    // Muster aus mehreren Abschnitten. Zusätzliche Runden kommen glatt rechts ans Ende.
    const reihen = b.abschnitte(m.maschen).flatMap((a, seite) => a.reihen.map((r, i) => ({ art: "Runde", spalten: r.zeichen.reduce((s, z) => s + (ZEICHEN[z].breite || 1), 0),
      zellen: zellenAus(r.zeichen), text: r.text, ...(r.art && { art: r.art }), abschnitt: a.name, seite: a.seite ?? seite, ...(a.seite === undefined && { nrAnzeige: i + 1, vonAnzeige: a.reihen.length }), unter: a.name })));
    const fest = reihen.length, letzteSeite = reihen[fest - 1].seite + 1;
    for (let i = fest; i < n; i++) reihen.push({ art: "Runde", spalten: 12, zellen: zellenAus(viele("re", 12)), text: "Alle Maschen rechts.", abschnitt: "Zusätzlich", unter: "zusätzlich, glatt rechts",
      seite: letzteSeite + Math.floor((i - fest) / 16) });
    return reihen;
  },
  uebergang(t, m, o, vorher, socke) {
    return Object.keys(t.vorn).map(r => nadelRunde(m, t.vorn[r], t.rueck[socke][r], socke));
  },
  schaft(t, m, o, vorher, socke) {
    const s = m.strickschrift, n = o.reihen[t.id], saetze = Math.floor(n / s.runden), rest = n % s.runden;
    return Array.from({ length: n }, (_, i) => {
      const r = i % s.runden + 1, satz = Math.floor(i / s.runden) + 1, f = s.vorn ? null : musterRunde(s, r);
      return { ...(f ? { zellen: zellenAus(f), spalten: s.breite, text: `${m.maschen / s.breite} ×: ${textAus(f)}` } : nadelRunde(m, s.vorn[r], s.rueck[socke][r], socke)), nrAnzeige: r,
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
      : { zellen: zellenAus(hin), spalten: t.maschen, unter: "Hinreihe", text: `${i === 0 && t.vorher ? `<b class="abn">${t.vorher}</b> ` : ""}${t.rand} Randmaschen re, ${innen / 2} × (1 re, 1 abh), ${t.rand} Randmaschen re` });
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
    const versatz = m.oberfussAb ? m.oberfussAb - 1 : vorher.schaft ? vorher.schaft.reihen.length : 0;   // oberfussAb: nach der Ferse neu beginnen
    let M = vorher.kaeppchen.reihen.ende + 2 * o.aufnahme + m.maschen / 2;
    const start = M, reihen = [];
    for (let r = 1; M > m.maschen; r++) {
      const abnahme = r >= t.abRunde && (r - t.abRunde) % t.jede === 0;
      if (abnahme) M -= 2;
      const x = oberfuss(m, o, versatz + r, M);
      const vorn = r === 1 ? `Je Seite ${o.aufnahme} M aus dem Fersenrand aufnehmen (${start} M). ` : abnahme ? `<b class="abn">Je Seite 1 M abnehmen.</b> ` : "";
      reihen.push({ ...x, abnahme, vorspann: vorn, text: vorn + x.text, unter: `${x.unter}danach ${M} M` });
    }
    return reihen;
  },
  fuss(t, m, o, vorher) {
    const start = (m.oberfussAb ? m.oberfussAb - 1 : 0) + (m.oberfussAb ? ["spickel"] : ["schaft", "spickel"]).reduce((n, id) => n + (vorher[id] ? vorher[id].reihen.length : 0), 0);
    return Array.from({ length: o.reihen[t.id] }, (_, i) => {
      const x = oberfuss(m, o, start + i + 1, m.maschen);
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
function oberfuss(m, o, n, M) {
  const s = m.strickschrift;
  if (s.vorn) {
    const je = m.maschen / 4, sohle = viele("re", (M - 2 * je) / 2);
    if (o.oberfuss === "glatt") return { zellen: zellenAus(viele("re", je)), spalten: je, text: "Alle Maschen rechts.", unter: "" };
    const r = (n - 1) % s.runden + 1;
    return { nadeln: [...halbieren(s.vorn[r]), sohle, sohle], sohle: true, seiten: [{ name: "Oberfuß", nadeln: [0, 1] }], zellen: zellenAus(s.vorn[r]), spalten: 2 * je, text: "Sohle (Nadel 3 und 4) rechts.", unter: `Musterrunde ${r}, ` };
  }
  const mal = m.maschen / 2 / s.breite;
  if (o.oberfuss === "glatt") return { zellen: zellenAus(viele("re", s.breite)), spalten: s.breite, text: "Alle Maschen rechts.", unter: "" };
  const r = (n - 1) % s.runden + 1, f = musterRunde(s, r);
  return { zellen: zellenAus(f), spalten: s.breite, text: `Oberfuß (Nadel 2 und 3) ${mal} ×: ${textAus(f)}. Sohle rechts.`, unter: `Musterrunde ${r}, ` };
}

const SEITE_NADELN = { bund: 8, uebergang: 11, schaft: 12 };                  // Reihen je Bild, wenn zwei Raster untereinander stehen
const SEITE = { fersenwand: 10, spickel: 17, kaeppchen: 14, spitze: 99 };   // Reihen je Bild, sonst 16

// Teile mit einstellbarer Reihenzahl. Die Fersenwand hat immer Hin- und Rückreihe, deshalb in Zweierschritten.
const VARIABEL = { bund: { min: 1, schritt: 1 }, schaft: { min: 1, schritt: 1 }, fersenwand: { min: 16, schritt: 2 }, fuss: { min: 1, schritt: 1 } };
const HOECHSTENS = 300;
// Grenzen eines Teils. Ein Bundmuster aus mehreren Schritten kann nicht kürzer werden als seine Anleitung.
const grenzen = (t, optionen = {}) => { const v = VARIABEL[t.typ], fest = t.typ === "bund" ? festeReihen(optionen.bundmuster) : 0; return v && fest ? { ...v, min: fest } : v; };

// ---------- Größen ----------
const zahlAus = groesse => { const z = String(groesse).match(/\d+/g); return z ? +z[z.length - 1] : NaN; };   // "42/43" zählt als 43
const maschenGrenzen = m => { if (m.strickschrift.vorn) { const g = Object.keys(m.strickschrift.groessen).map(Number); return { min: g[0], max: g[g.length - 1], schritt: g[1] - g[0] }; } const a = m.strickschrift.auffuellen, je = m.maschen / m.strickschrift.breite; return { min: a.min * je, max: a.max * je, schritt: je }; };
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
  if (m.strickschrift.vorn) return nadelMusterFuer(m, strumpf);
  const M = strumpf.maschen, s = m.strickschrift, breite = M / (m.maschen / s.breite), mehr = breite - s.breite, notiert = {}, eigen = {};
  for (const r in s.notiert) notiert[r] = anBreite(s.notiert[r], mehr, s.auffuellen);
  const teile = teileFuer(m, strumpf, eigen);
  return { ...m, maschen: M, strickschrift: { ...s, breite, notiert }, teile, eigen };
}
function teileFuer(m, strumpf, eigen) {
  const M = strumpf.maschen, teile = m.teile.map(t => {
    const neu = { ...t };
    if (t.typ === "fersenwand" || t.typ === "kaeppchen") neu.maschen = M / 2;
    const n = strumpf.start && strumpf.start[t.typ];
    if (n && n !== t.anzahl) { neu.anzahl = n; eigen[t.id] = true; }
    return neu;
  });
  const wand = teile.find(t => t.typ === "fersenwand"), spickel = teile.find(t => t.typ === "spickel");
  if (eigen[wand.id]) spickel.aufnahme = wand.anzahl / 2;
  return teile;
}
// Gezeichnet ist die größte Größe. Für kleinere fallen am Rand von Nadel 1/2 und 3/4 gleich viele Maschen weg.
function nadelMusterFuer(m, strumpf) {
  const s = m.strickschrift, voll = Math.max(...Object.keys(s.groessen)), weg = (voll - strumpf.maschen) / 4, eigen = {};
  const kurz = f => f.slice(weg, f.length - weg), alle = r => Object.fromEntries(Object.entries(r).map(([k, f]) => [k, kurz(f)]));
  const teile = teileFuer(m, strumpf, eigen).map(t => t.typ === "bund" ? { ...t, vorn: kurz(t.vorn), rueck: kurz(t.rueck) } : t.typ === "uebergang" ? { ...t, vorn: alle(t.vorn), rueck: t.rueck.map(alle) } : t);
  return { ...m, maschen: strumpf.maschen, strickschrift: { ...s, vorn: alle(s.vorn), rueck: s.rueck.map(alle) }, teile, eigen };
}

function vorgaben(m, optionen = {}) {
  const reihen = {};
  m.teile.forEach(t => { if (VARIABEL[t.typ]) reihen[t.id] = t.typ === "schaft" ? t.anzahl || t.saetze * m.strickschrift.runden : t.typ === "bund" && festeReihen(optionen.bundmuster) || t.anzahl; });
  return { reihen, oberfuss: m.oberfuss };
}
// Vorgaben der Anleitung mit den eigenen Änderungen zusammenführen
function einstellungen(m, optionen = {}) {
  const v = vorgaben(m, optionen), reihen = { ...v.reihen, ...optionen.reihen };
  const wand = m.teile.find(t => t.typ === "fersenwand"), spickel = m.teile.find(t => t.typ === "spickel");
  // Maschenaufnahme am Fersenrand: wie in der Anleitung, bei geänderter Fersenwand die Hälfte der Reihen
  const vorschlag = reihen[wand.id] === v.reihen[wand.id] ? spickel.aufnahme : reihen[wand.id] / 2;
  return { bundmuster: optionen.bundmuster, oberfuss: optionen.oberfuss || v.oberfuss, reihen, aufnahmeVorschlag: vorschlag, aufnahme: optionen.aufnahme || vorschlag };
}
function strickplan(m, optionen, socke = 0) {
  const o = einstellungen(m, optionen), nachId = {};
  const plan = m.teile.map(t => {
    const reihen = BAU[t.typ](t, m, o, nachId, socke), nadeln = reihen.length > 0 && reihen[0].nadeln;
    const inReihen = t.typ === "fersenwand" || t.typ === "kaeppchen";
    const jeSeite = nadeln && SEITE_NADELN[t.typ] || (t.typ === "schaft" ? m.strickschrift.runden : SEITE[t.typ] || 16);
    const zuKurz = (nadeln || t.typ !== "schaft") && reihen.length % jeSeite < 4 ? reihen.length % jeSeite : 0;   // Reststück nicht auf eine eigene Seite
    let seite = 0;
    reihen.forEach((r, i) => {
      if (i && (i % jeSeite === 0 && i !== reihen.length - zuKurz || (reihen.schnitt || []).includes(i + 1))) seite++;
      Object.assign(r, { nr: i + 1, seite: r.seite ?? seite, art: r.art || (inReihen ? "Reihe" : "Runde") });
    });
    return (nachId[t.id] = { id: t.id, typ: t.typ, name: t.name, art: inReihen || reihen.some(r => r.art === "Reihe") ? "Reihe" : "Runde", reihen });
  });
  plan.socke = socke;
  return plan;
}
if (typeof module !== "undefined") module.exports = { BUNDMUSTER, festeReihen, groessenVorschlag, fuerStrumpf, maschenGrenzen, strickplan, vorgaben, einstellungen, ZEICHEN };
