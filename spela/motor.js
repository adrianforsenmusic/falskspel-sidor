// Spellogiken, samma regler som i appen.
const lines = async f => (await (await fetch(f)).text()).split("\n").filter(Boolean);
export const bank = { packs: {}, pairs: [], questions: [], missions: [], gang: [], heads: [], tails: [] };
export async function load() {
  const [o, p, q, m, g, x] = await Promise.all(["ord.txt", "par.txt", "fragor.txt", "uppdrag.txt", "ganget.txt", "maskin.txt"].map(lines));
  let k = ""; for (const l of o) { if (l.startsWith("# ")) { bank.packs[k = l.slice(2)] = []; continue; } bank.packs[k].push(l.split("|")); }
  const s = a => a.map(l => l.split("|"));
  bank.pairs = s(p); bank.questions = s(q); bank.missions = s(m); bank.gang = s(g);
  const cut = x.indexOf("# sist"); bank.heads = s(x.slice(1, cut)); bank.tails = s(x.slice(cut + 1));
}
export const PACKS = { jul: "Jul", nu: "Snackisar 2026", svenskt: "Så svenskt", kandis: "Svenska kändisar", varlden: "Världskändisar", karaktarer: "Karaktärer", film: "Film och tv", mat: "Mat och dryck", platser: "Platser", prylar: "Prylar", djur: "Djur och natur", folk: "Yrken och typer", knas: "Helt sjukt", efterfest: "Efterfesten", synder: "Hemliga synder", uppfinning: "Usla uppfinningar", musik: "Musik och fest", sport: "Sport och spel", poker: "Poker och kort", svart: "Riktigt svårt" };
export const MODES = {
  classic: { t: "Klassisk", s: "♠", min: 3, d: "Alla får ordet utom en. Den måste bluffa.", r: ["Alla kikar på sitt kort. En har inget ord.", "Säg ett ord var som visar att du vet, utan att avslöja för mycket. Kör två varv.", "Rösta. Åker falskspelaren fast får den en sista chans att gissa ordet."] },
  chaos: { t: "Kaos", s: "♣", min: 4, d: "Ingen, två eller alla kan vara falska.", r: ["Som Klassisk, men reglerna är hemliga varje runda.", "Det kan finnas ingen, en eller två falskspelare. Eller bara falskspelare.", "Ni kan också rösta på Ingen eller Alla."] },
  double: { t: "Dubbelspel", s: "♥", min: 3, d: "En har ett snarlikt ord och vet inte om det.", r: ["Alla får ett ord. Ett av dem är lite annorlunda.", "Ge ledtrådar i två varv. Det kan vara du som har fel ord.", "Rösta på den som inte passar in."] },
  question: { t: "Fel fråga", s: "♥", min: 3, d: "En svarar på en helt annan fråga.", r: ["Alla läser sin fråga i smyg. En har fått en annan.", "Svara högt, en i taget. Läs aldrig upp frågan.", "Rösta på den med konstigast svar."] },
  pokerWord: { t: "Pokerordet", s: "♣", min: 3, poker: 1, d: "Riktig poker med ett hemligt ord. En ledtråd före varje satsning från floppen.", r: ["Ta fram riktig kortlek och marker. Alla utom en får ett hemligt ord.", "Spela en hand Texas hold'em. På flop, turn och river säger alla som är kvar ett ord var innan ni satsar.", "Den som lägger sig slutar ge ledtrådar men får rösta.", "Åker falskspelaren fast betalar den 5 marker till var och en. Annars får den 5 av var och en."] },
  cartel: { t: "Kartellen", s: "♠", min: 5, poker: 1, d: "Två vid pokerbordet spelar i smyg ihop.", r: ["Två får veta att de är en kartell. En spanare får två namn, varav ett är rätt.", "Lägg lika många marker var i en sidopott och spela vanlig poker i åtta händer.", "Kartellen hjälper varandra utan att synas. Prata och anklaga fritt.", "Rösta på två. Sätter ni dit båda delar de andra på sidopotten, annars tar kartellen den."] },
  missions: { t: "Hemligt uppdrag", s: "♦", min: 4, poker: 1, d: "Alla har ett uppdrag under pokerkvällen. En låtsas.", r: ["Alla får ett hemligt uppdrag. En får ett tomt kort.", "Spela som vanligt och klara uppdraget utan att någon märker det.", "Rösta på den som saknade uppdrag."] }
};
const rnd = n => { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
const any = a => a[rnd(a.length)];
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function fresh(list, key, used) { let f = list.filter(x => !used.includes(key(x))); if (!f.length) { const all = new Set(list.map(key)); for (let i = used.length - 1; i >= 0; i--) if (all.has(used[i])) used.splice(i, 1); f = list; } const x = any(f); used.push(key(x)); return x; }
export function gangWords(name) { const gen = /[sxz]$/i.test(name) ? name : name + "s"; return bank.gang.map(g => [g[0].replace("{ns}", gen).replace("{n}", name), g[1].replace("{ns}", name + "'s").replace("{n}", name)]); }
export const themes = raw => [...new Map(String(raw ?? "").split(/[,;.\n]/).map(t => t.trim().slice(0, 24)).filter(Boolean).map(t => [t.toLowerCase(), t[0].toUpperCase() + t.slice(1)])).values()].slice(0, 72);
/** Ordmaskinen: kebab + programmering. Med ett tema blir varje ord i temat ett förled. */
function machine(o, i) {
  const own = themes(o.theme), front = own.length ? own.map(t => [t, t]) : bank.heads;
  return fresh(front.flatMap(h => bank.tails.map(t => ({ w: i ? h[1] + " " + t[1] : h[0].includes(" ") ? h[0] + "-" + t[0] : h[0] + t[0], c: "Ordmaskinen" }))), x => "maskin:" + x.w.toLowerCase(), o.used);
}
function word(o, i) {
  if (o.words === "maskin") return machine(o, i);
  const pots = o.pot.map(w => ({ w, c: "Er egen pott" }));
  const gang = () => ({ w: any(gangWords(any(o.players).name))[i], c: "Någon här" });
  if (pots.length && (o.words === "pot" || rnd(2))) return fresh(pots, x => "pott:" + x.w.toLowerCase(), o.used);
  if (o.words !== "pot" && rnd(4) === 0) return gang();
  if (o.words !== "pot" && rnd(6) === 0) return machine(o, i);
  const k = any(Object.keys(bank.packs)), x = fresh(bank.packs[k], x => k + ":" + x[0], o.used);
  return { w: x[i], c: PACKS[k] };
}
/** o: { mode, players:[{id,name}], pot:[ord], words:"pot"|"mix", lang:"sv"|"en"|"mix", fakes:1..3, used:[] } */
export function deal(o) {
  const ids = o.players.map(p => p.id), name = id => o.players.find(p => p.id === id).name;
  const i = o.lang === "en" ? 1 : o.lang === "mix" ? rnd(2) : 0, cards = {};
  let fakes = shuffle(ids).slice(0, ["classic", "double", "question"].includes(o.mode) ? Math.min(o.fakes, ids.length >= 9 ? 3 : ids.length >= 6 ? 2 : 1) : 1);
  let answer = "", decoy = "", twist = "normal", levels = {}, missions = {};
  const YOU = "Du är falskspelaren", say = "Säg ett ord som visar att du vet.";
  const start = () => { const f = any(ids); return fakes.includes(f) && fakes.length < ids.length && rnd(3) ? any(ids.filter(x => !fakes.includes(x))) : f; };
  const pair = (list, tag, kick, note) => { const q = fresh(list, x => tag + x[0], o.used), s = rnd(2); answer = q[s * 2 + i]; decoy = q[(1 - s) * 2 + i]; for (const id of ids) cards[id] = { k: kick, h: fakes.includes(id) ? decoy : answer, n: note }; };
  if (o.mode === "double") pair(bank.pairs, "par:", "Ditt ord", "Någon har ett annat ord. Kanske du.");
  else if (o.mode === "question") pair(bank.questions, "fraga:", "Din fråga", "Tänk ut ett svar. Läs inte upp frågan.");
  else if (o.mode === "cartel") {
    const m = shuffle(ids); fakes = [m[0], m[1]]; const clue = shuffle([any(fakes), any(m.slice(3))]).map(name).join(" eller ");
    for (const id of ids) cards[id] = fakes.includes(id) ? { k: "Du är med i kartellen", h: name(fakes[0] === id ? fakes[1] : fakes[0]), n: "Det är din partner. Hjälp varandra utan att synas." }
      : id === m[2] ? { k: "Du är spanaren", h: clue, n: "Exakt en av dem är med i kartellen." } : { k: "Ditt kort", h: "Du är ärlig", n: "Två vid bordet spelar ihop. Hitta dem." };
  } else if (o.mode === "missions") {
    for (const id of ids) { if (fakes.includes(id)) { cards[id] = { k: "Tomt kort", h: YOU, n: "Du har inget uppdrag. Bete dig som om du har ett." }; continue; }
      const m = fresh(bank.missions, x => "uppdrag:" + x[0], o.used); levels[id] = +m[2]; missions[id] = m[i]; cards[id] = { k: "Ditt uppdrag", h: m[i], n: `Klara det utan att någon märker det. Värt ${m[2]} p.` }; }
  } else {
    if (o.mode === "chaos") twist = any(["normal", "normal", "normal", "nobody", "everyone", "decoy", "decoy", ...(ids.length > 4 ? ["pair", "pair", "allies"] : [])]);
    if (twist === "decoy") pair(bank.pairs, "par:", "Ditt ord", say);
    else {
      if (twist === "nobody") fakes = []; if (twist === "everyone") fakes = ids; if (twist === "pair" || twist === "allies") fakes = shuffle(ids).slice(0, 2);
      const w = word(o, i); answer = w.w;
      for (const id of ids) cards[id] = fakes.includes(id) ? { k: "Inget ord", h: YOU, n: twist === "allies" ? "Du är inte ensam. Din kumpan: " + name(fakes.find(x => x !== id)) : "Kategori: " + w.c } : { k: "Ditt ord", h: answer, n: say };
    }
  }
  return { mode: o.mode, cards, fakes, answer, decoy, twist, levels, missions, starter: start(), ids };
}
/** votes: { id: [utpekade] }, där "ingen" och "alla" också går i Kaos. */
export function score(d, votes, guessed, done) {
  const count = {}; for (const id of d.ids) for (const v of votes[id] ?? []) count[v] = (count[v] ?? 0) + 1;
  const all = d.fakes.length === d.ids.length, none = !d.fakes.length, p = {};
  const top = Math.max(0, ...d.ids.filter(x => !d.fakes.includes(x)).map(x => count[x] ?? 0), count.ingen ?? 0, count.alla ?? 0);
  const caught = all || none ? [] : d.fakes.filter(f => (count[f] ?? 0) > top);
  for (const id of d.ids) {
    const v = votes[id] ?? [];
    if (all || none) { p[id] = v.includes(all ? "alla" : "ingen") ? 2 : 0; continue; }
    if (d.fakes.includes(id)) p[id] = caught.includes(id) ? (guessed ? 2 : 0) : 3;
    else p[id] = v.filter(x => d.fakes.includes(x)).length * (d.mode === "cartel" ? 1 : 2);
    if (done?.includes(id)) p[id] += d.levels[id] ?? 0;
  }
  return { points: p, caught, count };
}
