import { connect } from "./nat.js";
import { qr } from "./qr.js";
import { load, deal, score, MODES, themes, bank } from "./motor.js";

const ABC = "ABCDEFGHJKLMNPRSTUVXYZ", MAXW = 10, MAXP = 16;
const app = document.getElementById("app"), $ = id => document.getElementById(id);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem("fsp." + k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem("fsp." + k) : localStorage.setItem("fsp." + k, JSON.stringify(v)); } catch { /* privat läge */ } };
const uid = () => [...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(36).padStart(2, "0")).join("");
const clean = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const parse = s => { const c = String(s).split("#").pop().replace(/\s/g, "").toUpperCase(); return c.length === 5 && [...c].every(x => ABC.includes(x)) ? c : null; };
const link = c => location.origin + location.pathname + "#" + c;

const me = { id: get("id") ?? uid(), name: get("namn", ""), words: get("ord", []) };
put("id", me.id);
let role = null, net = null, up = false, code = "", H = null, S = null, notice = "", lastState = 0;
let myVote = [], myDone = false, voteRound = 0, passing = null, voter = null, hostCode = /-ledare$/i.test(location.hash) ? parse(location.hash.replace(/-ledare$/i, "")) : null, joinCode = hostCode ? "" : parse(location.hash) ?? "";
const seen = {};

// ---- Byggstenar
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "html") e.innerHTML = v; else e.setAttribute(k, v === true ? "" : v); }
  e.append(...kids.flat(3).filter(x => x != null && x !== false)); return e;
}
const btn = (t, f, c = "btn", p) => el("button", { type: "button", class: c, onclick: f, ...p }, t);
const h2 = t => el("h2", null, t), p = (t, c) => el("p", { class: c }, t);
const SPADE = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#171110" d="M50 2C42 22 6 36 6 62c0 14 10 22 21 22 8 0 14-4 18-9-1 11-5 18-14 23h38c-9-5-13-12-14-23 4 5 10 9 18 9 11 0 21-8 21-22C94 36 58 22 50 2z"/><ellipse cx="37" cy="54" rx="11" ry="13" fill="#fbf3e1"/><ellipse cx="63" cy="54" rx="11" ry="13" fill="#fbf3e1"/><circle cx="42" cy="54" r="5.5" fill="#171110"/><circle cx="68" cy="54" r="5.5" fill="#171110"/></svg>';
const seg = (opts, val, f) => el("div", { class: "seg" }, opts.map(([v, t]) => btn(t, () => f(v), v === val ? "on" : "", { "aria-pressed": String(v === val) })));

// ---- Rita om, men aldrig medan någon skriver eller kikar
let dirty = false, holding = false;
const draft = { extra: "", lista: "" };
const busy = () => holding || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");
function render(force) {
  if (!force && busy()) { dirty = true; return; }
  dirty = false;
  const x = scrollY, m = document.querySelector(".modes")?.scrollLeft;
  const mode = role === "host" ? H.mode : S?.mode, stage = role === "host" ? H.stage : S?.stage;
  document.body.className = stage === "result" ? "ink" : MODES[mode]?.poker ? "felt" : "";
  app.replaceChildren(...[role === "host" ? host() : role === "guest" ? guest() : home()].flat().filter(Boolean));
  if (m != null && document.querySelector(".modes")) document.querySelector(".modes").scrollLeft = m;
  scrollTo(0, x);
}
document.addEventListener("focusout", () => setTimeout(() => dirty && render(), 60));
let lastStage = ""; const top = k => { if (k !== lastStage) { lastStage = k; holding = false; document.activeElement?.blur?.(); scrollTo(0, 0); passing = voter = null; } };

function words() {
  const list = el("div", { style: "display:grid;gap:8px" }), n = el("span", { id: "antal" }), inp = el("input", { id: "ord", maxlength: 40, placeholder: "Något bara ni fattar", autocomplete: "off", enterkeyhint: "done", "aria-label": "Nytt ord" });
  const draw = () => { n.textContent = `${me.words.length} av ${MAXW}`; row.hidden = me.words.length >= MAXW; row.style.display = row.hidden ? "none" : ""; list.replaceChildren(...me.words.map(w => el("div", { class: "line" }, el("b", null, w), btn("✕", () => { me.words = me.words.filter(x => x !== w); save(); }, "", { "aria-label": "Ta bort " + w })))); };
  const save = () => { put("ord", me.words); draw(); changed(); };
  const add = () => { const w = clean(inp.value, 40); inp.value = ""; if (w && me.words.length < MAXW && !me.words.some(x => x.toLowerCase() === w.toLowerCase())) { me.words = [...me.words, w]; save(); } };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } }); inp.addEventListener("blur", add);
  const row = el("div", { class: "row" }, inp, btn("+", () => { add(); inp.focus(); }, "plus", { "aria-label": "Lägg till ord", onpointerdown: e => e.preventDefault() }));
  draw();
  return el("div", { class: "sheet" }, el("div", { class: "row" }, el("label", { for: "ord", class: "grow" }, "Dina sjuka ord"), n), p("De hamnar i en hemlig pott. Ingen ser dem i förväg.", "soft"), row, list);
}
function changed() { if (role === "guest") hello(); if (role === "host") { saveHost(); pushAll(); dirty = true; } }

function peek(card, onSeen) {
  const fs = card.h.length > 44 ? "1.7rem" : card.h.length > 22 ? "2.2rem" : "3rem";
  const face = el("div", { class: "face", "aria-hidden": "true" }, p(card.k, "soft"), el("div", { class: "big", style: `--fs:${fs}` }, card.h), p(card.n));
  const box = el("div", { class: "peek", role: "button", tabindex: 0, "aria-label": "Dolt kort. Håll för att kika." }, face, el("div", { class: "back" }, el("div", { html: SPADE })));
  let t; const set = v => { if (v === box.classList.contains("open")) return; box.classList.toggle("open", v); face.setAttribute("aria-hidden", String(!v)); holding = v; clearTimeout(t); if (v) { navigator.vibrate?.(12); t = setTimeout(() => onSeen?.(), 450); } else if (dirty) setTimeout(() => render(), 260); };
  box.addEventListener("pointerdown", e => { e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch { /* syntetisk */ } set(true); });
  for (const e of ["pointerup", "pointercancel", "lostpointercapture"]) box.addEventListener(e, () => set(false));
  box.addEventListener("contextmenu", e => e.preventDefault()); box.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
  box.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(true); } }); box.addEventListener("keyup", () => set(false));
  addEventListener("blur", () => set(false), { once: true });
  return box;
}

// ---- Start
function home() {
  top("home");
  const name = el("input", { id: "namn", maxlength: 16, value: me.name, placeholder: "Ditt namn", autocomplete: "off", autocapitalize: "words", enterkeyhint: "done" });
  const setName = () => { me.name = clean(name.value, 16); put("namn", me.name); go.forEach(b => b.disabled = !me.name || (b.id === "gamed" && !parse(kod.value))); };
  const kod = el("input", { id: "kod", maxlength: 60, value: joinCode, placeholder: "Kod, fem bokstäver", autocomplete: "off", autocapitalize: "characters", "aria-label": "Rummets kod" });
  const go = [btn(joinCode ? "Gå med i " + joinCode : "Gå med", () => { setName(); const c = parse(kod.value); if (me.name && c) join(c); }, "btn red", { id: "gamed" }), btn(hostCode ? "Öppna ditt rum " + hostCode : "Öppna ett nytt rum", () => { setName(); if (me.name) open(); }, "btn", { id: "oppna" })];
  name.addEventListener("input", setName); kod.addEventListener("input", () => { joinCode = parse(kod.value) ?? ""; go[0].textContent = joinCode ? "Gå med i " + joinCode : "Gå med"; setName(); }); setName();
  for (const i of [name, kod]) i.addEventListener("keydown", e => e.key === "Enter" && i.blur());
  return [el("div", { class: "head" }, el("div", { html: SPADE, style: "width:52px" }), el("h1", null, "Pokerfejk")),
    p("Alla får ordet utom en. Den måste bluffa. Var och en spelar på sin egen telefon."), notice && el("div", { class: "note", role: "status" }, notice),
    el("div", { class: "sheet" }, el("label", { for: "namn" }, "Vad heter du?"), name), words(),
    el("div", { class: "sheet" }, el("label", { for: "kod" }, joinCode ? "Du är inbjuden" : "Har du en kod?"), kod, go[0]), !joinCode && go[1], joinCode && btn("Öppna ett eget rum i stället", () => { joinCode = ""; history.replaceState(null, "", location.pathname); render(true); }, "quiet"), p("Namn och ord krypteras i telefonen och skickas via två öppna reläer till de andra i rummet. Vi sparar inget.", "mid soft")];
}

// ---- Nätet
async function online(box) {
  net?.end(); net = null; up = false; const c = code;
  const n = await connect(c, box, m => net === n && (role === "host" ? fromGuest(m) : fromHost(m)), v => { if (net !== n) return; up = v; if (v) role === "host" ? pushAll() : hello(); render(); });
  if (code !== c || !role) { n.end(); return; } net = n;
}
let wake; const awake = async () => { try { if (role && document.visibilityState === "visible") wake = await navigator.wakeLock?.request("screen"); } catch { /* stöds inte */ } };
document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") return; net?.wake(); awake(); if (role === "guest") hello(); if (role === "host") pushAll(); });
document.addEventListener("click", () => wake && !wake.released || awake());
setInterval(() => { if (role === "guest") hello(); if (role === "host" && H.stage === "lobby") render(); }, 6000);

// ---- Gästen
function join(c) { code = c; role = "guest"; S = null; notice = ""; myVote = []; myDone = false; voteRound = 0; put("rum", { role, code }); history.replaceState(null, "", "#" + c); online("d/" + me.id); render(true); }
function hello() { net?.send("u", { k: "hi", id: me.id, name: me.name, words: me.words, vote: voteRound ? { r: voteRound, v: myVote, d: myDone } : null }); if (role === "guest" && S && Date.now() - lastState > 20000) render(); }
function fromHost(m) {
  if (m.k === "bort") { stop(m.full ? "Rummet är fullt." : "Ledaren stängde rummet eller tog bort dig."); return; }
  if (m.k !== "st" || (S && m.v < S.v)) return;
  const late = Date.now() - lastState > 20000, same = S && JSON.stringify({ ...S, n: 0, v: 0 }) === JSON.stringify({ ...m, n: 0, v: 0 });
  if (S?.stage !== m.stage && m.stage === "card") navigator.vibrate?.([40, 60, 40]);
  if (m.round !== voteRound && m.stage !== "lobby") { voteRound = m.round; myVote = []; myDone = false; }
  const moved = !S || S.stage !== m.stage || S.round !== m.round;
  lastState = Date.now(); S = m; if (!same || late) render(moved && !holding);
}
function stop(msg = "") { if (role === "guest") net?.send("u", { k: "hejda", id: me.id }); const n = net; net = null; setTimeout(() => n?.end(), 600); role = null; S = H = null; code = ""; notice = msg; joinCode = ""; put("rum", null); put("vard", null); history.replaceState(null, "", location.pathname); render(true); }
const leaveBtn = () => btn("✕", () => { if (confirm(role === "host" ? "Stänga rummet för alla?" : "Lämna rummet?")) { if (role === "host") H.players.forEach(x => !x.local && net?.send("d/" + x.id, { k: "bort" })); stop(); } }, "x", { "aria-label": role === "host" ? "Stäng rummet" : "Lämna rummet" });
const bar = t => el("div", { class: "bar" }, leaveBtn(), el("span", null, t), el("i", { style: "width:44px" }));
const how = mode => el("div", { class: "sheet" }, h2(MODES[mode].t), el("ol", null, MODES[mode].r.map(x => el("li", null, x))));

function guest() {
  if (!S) { top("sok"); return [bar("Rum " + code), el("div", { class: "grow" }), el("h1", { class: "mid" }, "Letar efter rummet"), p(up ? "Ledaren ska ha rummet öppet på sin telefon." : "Kopplar upp...", "mid"), el("div", { class: "grow" }), words()]; }
  top(S.stage + S.round); const out = [bar(S.stage === "lobby" ? "Rum " + code : `Rum ${code}, runda ${S.round}`)];
  if (Date.now() - lastState > 20000) out.push(el("div", { class: "note", role: "status" }, "Tappade ledaren. Försöker igen."));
  if (S.stage === "lobby") return [...out, p("Du är med", "mid"), el("div", { class: "big", id: "jag" }, S.you), p(`${S.names.length} spelare, ${S.pot} hemliga ord i potten`, "mid"), p(S.names.map(x => x[1]).join(", "), "mid soft"), words(), p("Ledaren delar ut när alla är klara.", "mid soft")];
  if (S.stage === "result") return [...out, ...result(S.res, S.names)];
  if (!S.card) return [...out, el("div", { class: "grow" }), p("En runda pågår. Du är med från nästa.", "mid"), el("div", { class: "grow" })];
  if (S.stage === "vote") return [...out, ...ballot(S.mode, S.names, me.id, myVote, v => { myVote = v; hello(); render(true); }, S.crew, myDone, d => { myDone = d; hello(); render(true); }), p("Du kan ändra dig tills ledaren avslöjar.", "mid soft")];
  return [...out, el("div", { class: "big", id: "jag" }, S.you), peek(S.card), p("Håll fingret på kortet och kika", "mid"), p(S.starter + " börjar", "mid"), how(S.mode)];
}

function ballot(mode, names, self, mine, set, canDone, done, setDone) {
  const max = mode === "cartel" ? 2 : 1, pick = id => { const v = mine.includes(id) ? mine.filter(x => x !== id) : [...mine, id].slice(-max); set(["ingen", "alla"].includes(id) ? [id].filter(x => v.includes(x)) : v.filter(x => x !== "ingen" && x !== "alla")); };
  const b = (id, t) => btn(t, () => pick(id), "pick" + (mine.includes(id) ? " on" : ""), { "aria-pressed": String(mine.includes(id)) });
  return [el("h1", { class: "mid" }, mode === "cartel" ? "Vilka två spelar ihop?" : "Vem ljuger?"), el("div", { class: "picks" }, names.filter(x => x[0] !== self).map(x => b(x[0], x[1])), mode === "chaos" && [b("ingen", "Ingen"), b("alla", "Alla")]),
    mode === "missions" && canDone && el("div", { class: "sheet" }, el("div", { class: "lab" }, "Klarade du ditt uppdrag?"), seg([[true, "Ja"], [false, "Nej"]], done, setDone))];
}
function result(r, names) {
  const n = id => names.find(x => x[0] === id)?.[1] ?? "?", all = r.fakes.length === names.length;
  const head = !r.fakes.length ? "Ingen ljög" : r.fakes.length > 1 && all ? "Alla ljög" : r.fakes.map(n).join(" & ");
  return [p(r.mode === "cartel" ? "Kartellen var" : all || !r.fakes.length ? "Facit" : "Det var", "mid"), el("div", { class: "big", id: "facit" }, head),
    r.fakes.length > 0 && !all && p(r.caught.length === r.fakes.length ? "Avslöjad!" : r.caught.length ? "Bara " + r.caught.map(n).join(" & ") + " åkte fast." : "Kom undan!", "mid"),
    r.answer && el("div", { class: "sheet mid" }, p(r.mode === "question" ? "Rätt fråga" : "Ordet", "soft"), h2(r.answer), r.decoy && p((r.mode === "question" ? "Fel fråga: " : "Det falska ordet: ") + r.decoy)),
    r.missions && el("div", { class: "sheet" }, h2("Uppdragen"), Object.entries(r.missions).map(([id, t]) => p(`${n(id)}: ${t}${r.done.includes(id) ? " (klarat)" : ""}`))),
    r.mode === "pokerWord" && p(!r.caught.length ? `${n(r.fakes[0])} får 5 marker av var och en.` : r.guessed ? "Rätt gissat ord: ingen betalar." : `${n(r.fakes[0])} betalar 5 marker till var och en.`, "mid"),
    el("div", { class: "scores", style: "display:grid;gap:8px" }, [...names].sort((a, b) => b[2] - a[2]).map(x => el("div", { class: "line" }, el("b", null, x[1]), r.points[x[0]] ? "+" + r.points[x[0]] : "", el("strong", null, x[2] + " p")))), role === "guest" && p("Ledaren startar nästa runda.", "mid soft")];
}

// ---- Ledaren
function open(old) {
  role = "host"; notice = "";
  H = old ?? { code: hostCode ?? [...crypto.getRandomValues(new Uint8Array(5))].map(b => ABC[b % ABC.length]).join(""), mode: "classic", lang: "sv", words: "pot", theme: "", fakes: 1, players: [{ id: me.id, name: me.name, score: 0, local: true }], pots: {}, extra: [], round: 0, stage: "lobby", deal: null, votes: {}, done: [], guessed: false, used: [], out: [], v: Date.now() };
  code = H.code; put("rum", { role, code }); history.replaceState(null, "", location.pathname); saveHost(); online("u"); render(true);
}
const saveHost = () => put("vard", H);
const pot = () => { const s = new Set(); return [...me.words, ...H.players.flatMap(x => H.pots[x.id] ?? []), ...H.extra].filter(w => !s.has(w.toLowerCase()) && s.add(w.toLowerCase())); };
const unique = (name, id) => { let u = name, n = 2; while (H.players.some(x => x.id !== id && x.name.toLowerCase() === u.toLowerCase())) u = `${name} ${n++}`; return u; };
const res = () => { const d = H.deal, r = score(d, H.votes, H.guessed, H.done); return { ...r, mode: d.mode, fakes: d.fakes, answer: d.answer, decoy: d.decoy, missions: d.mode === "missions" ? d.missions : null, done: H.done, guessed: H.guessed }; };
const names = () => { const r = H.stage === "result" ? res().points : {}; return H.players.map(x => [x.id, x.name, x.score + (r[x.id] ?? 0)]); };
function view(x) {
  const d = H.deal, playing = H.stage !== "lobby", list = names();
  return { k: "st", v: H.v, you: x.name, names: playing ? list.filter(n => d.ids.includes(n[0])) : list, pot: pot().length, mode: playing ? d.mode : H.mode, round: H.round, stage: H.stage, card: playing ? d.cards[x.id] ?? null : null, crew: playing && !!d.levels[x.id], starter: playing ? H.players.find(n => n.id === d.starter)?.name ?? "Någon" : "", res: H.stage === "result" ? res() : null };
}
const push = x => { if (!x.local) net?.send("d/" + x.id, view(x)); };
function pushAll() { H.players.forEach(push); }
function step(f) { f(); H.v++; saveHost(); pushAll(); render(true); }

function fromGuest(m) {
  if (typeof m.id !== "string" || m.id === me.id) return;
  let x = H.players.find(q => q.id === m.id);
  if (m.k === "hejda") { if (x && !x.local) { if (H.stage === "lobby") H.players = H.players.filter(q => q !== x); else x.local = true; delete seen[m.id]; H.v++; saveHost(); pushAll(); render(); } return; }
  if (m.k !== "hi") return;
  if (H.out.includes(m.id)) { net.send("d/" + m.id, { k: "bort" }); return; }
  const name = clean(m.name, 16) || "Spelare", list = (Array.isArray(m.words) ? m.words : []).map(w => clean(w, 40)).filter(Boolean).slice(0, MAXW);
  const before = JSON.stringify([H.players, H.pots, H.votes, H.done]), wasOn = Date.now() - (seen[m.id] ?? 0) < 20000; seen[m.id] = Date.now();
  if (!x) {
    x = H.players.find(q => q.local && q.id !== me.id && q.name.toLowerCase() === name.toLowerCase() && H.stage === "lobby");
    if (x) { x.id = m.id; x.local = false; }
    else { if (H.players.length >= MAXP) { net.send("d/" + m.id, { k: "bort", full: true }); return; } H.players.push(x = { id: m.id, name: unique(name, m.id), score: 0, local: false }); }
  } else { x.local = false; if (H.stage === "lobby" && clean(x.name.replace(/ \d+$/, ""), 16) !== name && x.name !== name) x.name = unique(name, m.id); }
  H.pots[m.id] = list;
  if (H.stage === "vote" && m.vote?.r === H.round && H.deal.ids.includes(m.id)) {
    H.votes[m.id] = (Array.isArray(m.vote.v) ? m.vote.v : []).filter(v => v !== m.id && (H.deal.ids.includes(v) || (H.deal.mode === "chaos" && ["ingen", "alla"].includes(v)))).slice(0, H.deal.mode === "cartel" ? 2 : 1);
    H.done = H.done.filter(i => i !== m.id); if (m.vote.d && H.deal.levels[m.id]) H.done.push(m.id);
  }
  if (JSON.stringify([H.players, H.pots, H.votes, H.done]) !== before) { H.v++; saveHost(); pushAll(); render(); } else { push(x); if (!wasOn) render(); }
}
function start() {
  if (H.players.length < MODES[H.mode].min) return;
  step(() => {
    // Den som tappats får sitt kort på ledarens telefon. fromGuest ändrar tillbaka när telefonen svarar.
    H.players.forEach(x => { if (!x.local && Date.now() - (seen[x.id] ?? 0) > 20000) x.local = true; });
    if (H.stage === "result") { const r = res().points; H.players.forEach(x => x.score += r[x.id] ?? 0); }
    H.deal = deal({ mode: H.mode, players: H.players, pot: pot(), words: H.words, theme: H.theme, lang: H.lang, fakes: H.fakes, used: H.used });
    H.round++; H.stage = "card"; H.votes = {}; H.done = []; H.guessed = false; passing = voter = null;
  });
}
const locals = () => H.players.filter(x => x.local && (H.stage === "lobby" || H.deal.ids.includes(x.id)));

function host() {
  top(H.stage + H.round); const d = H.deal, on = x => x.local || Date.now() - (seen[x.id] ?? 0) < 20000;
  const out = [bar(H.stage === "lobby" ? "Du är ledare" : `Rum ${code}, runda ${H.round}`), !up && el("div", { class: "note", role: "status" }, "Kopplar upp rummet...")];
  if (H.stage === "lobby") {
    const m = MODES[H.mode], ok = H.players.length >= m.min, extra = el("input", { id: "extra", maxlength: 16, placeholder: "Någon utan telefon", autocomplete: "off", "aria-label": "Namn på någon utan telefon" });
    const add = () => { const n = clean(extra.value, 16); extra.value = draft.extra = ""; if (n && H.players.length < MAXP) step(() => H.players.push({ id: uid(), name: unique(n), score: 0, local: true })); };
    extra.value = draft.extra; extra.addEventListener("input", () => { draft.extra = extra.value; });
    extra.addEventListener("keydown", e => e.key === "Enter" && add());
    const theme = el("textarea", { id: "tema", rows: 2, maxlength: 600, placeholder: "bryggeri, Mallorca, fotboll", autocomplete: "off" }); theme.value = H.theme ?? "";
    theme.addEventListener("input", () => { H.theme = theme.value; saveHost(); }); theme.addEventListener("blur", () => setTimeout(() => render(), 80));
    const paste = el("textarea", { id: "lista", rows: 3, placeholder: "Klistra in upp till 5 000 ord, ett per rad", "aria-label": "Fler ord till potten" });
    paste.value = draft.lista; paste.addEventListener("input", () => { draft.lista = paste.value; });
    return [...out, el("div", { class: "sheet" }, el("div", { class: "qr", html: qr(link(code)), role: "img", "aria-label": "QR-kod till rummet" }), el("div", { class: "code", id: "rumskod" }, code), p("Skanna med kameran så är ni med.", "mid"), btn("Skicka länken", async () => { try { if (navigator.share) await navigator.share({ title: "Pokerfejk", text: "Gå med i rummet och skriv dina tio sjukaste ord", url: link(code) }); else { await navigator.clipboard.writeText(link(code)); alert("Länken är kopierad."); } } catch { /* avbröt */ } }, "btn red")),
      el("div", { class: "sheet" }, el("div", { class: "lab", id: "irummet" }, `${H.players.length} i rummet, ${pot().length} hemliga ord i potten`), H.players.map(x => el("div", { class: "line" }, el("i", { class: "dot" + (on(x) ? " on" : "") }), el("b", null, x.name), x.id === me.id ? me.words.length + " ord" : x.local ? "utan telefon" : on(x) ? (H.pots[x.id]?.length ?? 0) + " ord" : "borta", x.id !== me.id && btn("✕", () => step(() => { H.players = H.players.filter(q => q !== x); if (!x.local) { H.out.push(x.id); net?.send("d/" + x.id, { k: "bort" }); } }), "", { "aria-label": "Ta bort " + x.name }))), el("div", { class: "row" }, extra, btn("+", add, "plus", { "aria-label": "Lägg till någon utan telefon", onpointerdown: e => e.preventDefault() }))),
      words(), el("div", { class: "modes" }, Object.entries(MODES).map(([k, x]) => btn([el("span", { class: "suit" + ("♥♦".includes(x.s) ? " redsuit" : "") }, x.s), h2(x.t), el("span", null, x.d), el("span", { class: "soft" }, (x.poker ? "Fysisk poker, från " : "Från ") + x.min + " spelare")], () => step(() => H.mode = k), "mode" + (k === H.mode ? " on" : ""), { "aria-pressed": String(k === H.mode) }))),
      btn(ok ? "Dela ut" : `Behöver ${m.min} spelare`, start, "btn", { id: "dela", disabled: !ok }),
      el("div", { class: "sheet" }, el("div", { class: "lab" }, "Orden kommer från"), seg([["pot", "Potten"], ["mix", "Allt"], ["maskin", "Ordmaskin"]], H.words, v => step(() => H.words = v)), p(H.words === "pot" ? "Bara era egna ord. Är potten tom används spelets 1 500 ord." : H.words === "mix" ? "Potten, 1 500 färdiga ord och Ordmaskinen huller om buller." : `Kokar ihop ord som kebabprogrammering. ${((themes(H.theme).length || bank.heads.length) * bank.tails.length).toLocaleString("sv")} ord just nu.`, "soft"), H.words !== "pot" && [el("label", { for: "tema" }, "Vad ska orden handla om?"), theme, p("Skriv teman med komma emellan. Tomt ger spelets egna.", "soft")], el("div", { class: "lab" }, "Språk på appens ord"), seg([["sv", "Svenska"], ["en", "Engelska"], ["mix", "Blandat"]], H.lang, v => step(() => H.lang = v)), H.players.length > 5 && ["classic", "double", "question"].includes(H.mode) && [el("div", { class: "lab" }, "Falskspelare"), seg((H.players.length > 8 ? [1, 2, 3] : [1, 2]).map(n => [n, String(n)]), Math.min(H.fakes, H.players.length > 8 ? 3 : 2), v => step(() => H.fakes = v))], paste, btn("Lägg i potten", () => step(() => { H.extra = [...new Set([...H.extra, ...paste.value.split("\n").map(w => clean(w.replace(/^[•*-]\s*/, ""), 40)).filter(Boolean)])].slice(0, 5000); paste.value = draft.lista = ""; }), "quiet")), how(H.mode)];
  }
  if (H.stage === "result") {
    const guessable = d.fakes.length && d.fakes.length < d.ids.length && res().caught.length && d.answer && ["classic", "pokerWord", "chaos"].includes(d.mode) && d.twist !== "decoy";
    return [...out, ...result(res(), names().filter(n => d.ids.includes(n[0]))), guessable && el("div", { class: "sheet" }, el("div", { class: "lab" }, "Gissade falskspelaren rätt ord?"), seg([[true, "Ja"], [false, "Nej"]], H.guessed, v => step(() => H.guessed = v))), btn("Ny runda", start, "btn red", { id: "nyrunda", disabled: H.players.length < MODES[H.mode].min }), btn("Byt spelläge", () => step(() => { const r = res().points; H.players.forEach(x => x.score += r[x.id] ?? 0); H.stage = "lobby"; H.deal = null; }), "btn", { id: "bytlage" })];
  }
  const ls = locals(), abort = btn("Avbryt rundan", () => confirm("Avbryta rundan?") && step(() => { H.stage = "lobby"; H.deal = null; }), "quiet");
  if (H.stage === "vote") {
    const n = names().filter(x => d.ids.includes(x[0])), cnt = d.ids.filter(i => H.votes[i]?.length).length; voter ??= ls[0]?.id;
    const v = H.players.find(x => x.id === voter && ls.includes(x));
    return [...out, ls.length > 1 && el("div", { class: "sheet" }, el("div", { class: "lab" }, "Vem röstar på den här telefonen?"), el("div", { class: "seg", style: "flex-wrap:wrap" }, ls.map(x => btn(x.name + (H.votes[x.id]?.length ? " ✓" : ""), () => { voter = x.id; render(true); }, x.id === voter ? "on" : "")))),
      ...(v ? ballot(d.mode, n, v.id, H.votes[v.id] ?? [], q => step(() => H.votes[v.id] = q), !!d.levels[v.id], H.done.includes(v.id), q => step(() => { H.done = H.done.filter(i => i !== v.id); if (q) H.done.push(v.id); })) : []), p(`${cnt} av ${d.ids.length} har röstat`, "mid"), btn("Avslöja", () => step(() => H.stage = "result"), "btn red", { id: "avsloja" }), btn("Tillbaka", () => step(() => H.stage = "card"), "quiet")];
  }
  passing ??= ls.length ? 0 : -1; const x = ls[passing], next = ls[passing + 1], starter = H.players.find(n => n.id === d.starter)?.name ?? "Någon";
  if (x) {
    const go = btn(next ? `Gömt, till ${next.name}` : "Alla här har sett", () => { passing = next ? passing + 1 : -1; render(true); }, "btn", { id: "vidare", disabled: true });
    return [...out, p(ls.length > 1 ? "Ge telefonen till" : "Ditt kort", "mid"), el("div", { class: "big", id: "jag" }, x.name), peek(d.cards[x.id], () => go.disabled = false), p("Håll fingret på kortet och kika", "mid"), go];
  }
  return [...out, el("div", { class: "grow" }), p("Först ut", "mid"), el("div", { class: "big" }, starter), how(d.mode), btn("Dags att rösta", () => step(() => H.stage = "vote"), "btn", { id: "rosta" }), btn("Kika på kortet igen", () => { passing = 0; render(true); }, "quiet"), abort];
}

// ---- Igång
try {
  await load();
  const old = get("rum"), v = get("vard");
  if (old?.role === "host" && v && !(joinCode && joinCode !== v.code) && !(hostCode && hostCode !== v.code)) open(v);
  else if (old?.role === "guest" && me.name && !hostCode && (!joinCode || joinCode === old.code)) join(old.code);
  else render(true);
} catch { app.replaceChildren(p("Spelet kunde inte laddas. Kolla nätet och ladda om sidan.")); }
addEventListener("hashchange", () => { const c = parse(location.hash); if (c && c !== code) { if (role) stop(); joinCode = c; render(true); } });
