"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const K = require("../assets/kit.js");

// Fixed clocks at 06:00 UTC, so the local date is the same day in India and the Philippines.
const at = (d) => new Date(d + "T06:00:00Z");
const ev = (name, text) => ({ name, size: Buffer.byteLength(text), sha256: K.sha256Text(text) });
function add(entries, draft, day, confirmed) {
  const r = K.append(entries, draft, at(day), confirmed);
  assert.equal(r.ok, true, JSON.stringify(r.errors || r.confirm));
  return r.entries;
}
const design = (title, createdOn, evidence) => ({ kind: "design", payload: { title, createdOn, description: "", evidence: evidence || [] } });
const mile = (design, type, date, extra) => ({ kind: "milestone", payload: Object.assign({ design, type, date }, extra || {}) });
function base() { // design #1 created 1 Feb 2026, recorded 10 Mar 2026 with one photo
  return add([], design("Peacock border, block print", "2026-02-01", [ev("peacock.jpg", "photo-bytes-1")]), "2026-03-10");
}
const letterIn = (over) => Object.assign({ market: "IN", type: "takedown", design: 1, makerName: "Test Maker", makerContact: "maker@example.test",
  platform: "Example Marketplace", listings: "https://shop.example.test/item/123", seenOn: "2026-06-01", fifty: "no" }, over || {});

/* ---------- SHA-256 itself ---------- */
test("sha256 matches node's crypto on known vectors and block boundaries", () => {
  assert.equal(K.sha256Text(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(K.sha256Text("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  for (const n of [55, 56, 63, 64, 65, 119, 120, 1000, 1 << 20]) {
    const b = crypto.randomBytes(n);
    assert.equal(K.sha256(new Uint8Array(b)), crypto.createHash("sha256").update(b).digest("hex"), "length " + n);
  }
  assert.equal(K.sha256Text("मोर ‑ ₹"), crypto.createHash("sha256").update("मोर ‑ ₹", "utf8").digest("hex"));
});

/* ---------- 1. a "dated proof" that is only the device clock and the maker's word ---------- */
test("risk 1: creation date (maker's statement) and recording time (device clock) are separate fields", () => {
  const e = base()[0];
  assert.equal(e.payload.createdOn, "2026-02-01");
  assert.equal(e.recordedAt, "2026-03-10T06:00:00.000Z");
  const L = K.buildLetter(base(), letterIn(), at("2026-06-02"));
  assert.equal(L.ok, true, JSON.stringify(L.errors));
  assert.match(L.text, /Date of creation, as stated by me: 1 February 2026/);
  assert.match(L.text, /Recorded in my portfolio: 10 March 2026, 06:00 UTC, by my device's clock/);
  assert.doesNotMatch(L.text, /\bprove|tamper|certif|guarantee/i);
  // with no seal sent, the letter output warns that the time is only the device clock
  assert.ok(L.warnings.some((w) => /only your device's clock/.test(w)));
});

test("risk 1: a creation date after today is refused, and today is taken at the moment of entry", () => {
  let r = K.append([], design("Ikat lotus", "2026-03-11"), at("2026-03-10"));
  assert.equal(r.ok, false); assert.match(r.errors.join(), /after today/);
  r = K.append([], design("Ikat lotus", "2026-03-11"), at("2026-03-11"));
  assert.equal(r.ok, true);
  assert.equal(K.append([], design("X", "2026-02-30"), at("2026-03-10")).ok, false); // not a real date
});

test("risk 1: only a seal sent after a record was made is cited as covering it", () => {
  let E = base(); // #1
  let s = K.buildSeal(E);
  E = add(E, { kind: "seal", payload: { headSeq: s.headSeq, headHash: s.headHash, sentTo: "my own email", sentOn: "2026-03-10" } }, "2026-03-10"); // #2
  // the design is corrected afterwards: the seal covers entry 1, not the correction (#3)
  E = add(E, Object.assign(design("Peacock border, block print", "2026-02-01", [ev("peacock.jpg", "photo-bytes-1")]), { supersedes: 1 }), "2026-03-12");
  E[2].payload.description; // (correction carries same evidence)
  let L = K.buildLetter(E, letterIn(), at("2026-06-02"));
  assert.equal(L.ok, true);
  assert.doesNotMatch(L.text, /was sent to my own email/);
  assert.ok(L.warnings.some((w) => /No seal sent after this record/.test(w)));
  s = K.buildSeal(E);
  E = add(E, { kind: "seal", payload: { headSeq: s.headSeq, headHash: s.headHash, sentTo: "my lawyer", sentOn: "2026-03-13" } }, "2026-03-13");
  L = K.buildLetter(E, letterIn(), at("2026-06-02"));
  assert.match(L.text, /portfolio up to entry #3, which includes this record, was sent to my lawyer on 13 March 2026/);
  assert.match(s.text, /shows no design/); assert.doesNotMatch(s.text, /Peacock/);
});

test("risk 1: a seal that does not match the chain, or sent before its last entry existed, is refused", () => {
  const E = base(), s = K.buildSeal(E);
  let r = K.append(E, { kind: "seal", payload: { headSeq: 1, headHash: "a".repeat(64), sentTo: "me", sentOn: "2026-03-10" } }, at("2026-03-10"));
  assert.equal(r.ok, false); assert.match(r.errors.join(), /does not match/);
  r = K.append(E, { kind: "seal", payload: { headSeq: s.headSeq, headHash: s.headHash, sentTo: "me", sentOn: "2026-03-09" } }, at("2026-03-10"));
  assert.equal(r.ok, false); assert.match(r.errors.join(), /before entry #1 was recorded/);
});

/* ---------- 2. an edited or damaged portfolio that still reads as intact ---------- */
test("risk 2: changing one character of a saved entry breaks the chain at that entry", () => {
  let E = base();
  E = add(E, design("Kalamkari tree", "2026-03-01"), "2026-03-11");
  E = add(E, mile(1, "public", "2026-03-15", { how: "online", where: "Instagram" }), "2026-03-16");
  assert.equal(K.verify(E).ok, true);
  const saved = JSON.stringify({ v: 1, entries: E });
  const tampered = JSON.parse(saved.replace("2026-03-01", "2025-03-01")); // back-date design #2
  const v = K.verify(tampered.entries);
  assert.equal(v.ok, false); assert.equal(v.brokenAt, 2); assert.match(v.why, /changed after it was recorded/);
  // re-hashing the edited entry does not help: the next entry no longer follows it
  tampered.entries[1].hash = K.hashOf(tampered.entries[1].prev, tampered.entries[1]);
  const v2 = K.verify(tampered.entries);
  assert.equal(v2.ok, false); assert.equal(v2.brokenAt, 3); assert.match(v2.why, /does not follow/);
});

test("risk 2: a removed entry and an unknown format tag are named", () => {
  let E = base(); E = add(E, design("Kalamkari tree", "2026-03-01"), "2026-03-11"); E = add(E, design("Third", "2026-03-01"), "2026-03-11");
  const cut = [E[0], E[2]];
  assert.equal(K.verify(cut).brokenAt, 2);
  const odd = JSON.parse(JSON.stringify(E)); odd[0].v = "admk-entry-v9";
  assert.match(K.verify(odd).why, /unknown entry format/);
  assert.equal(E[0].v, K.FORMAT); assert.equal(K.FORMAT, "admk-entry-v1");
});

test("risk 2: a damaged save is refused, not opened as empty, and nothing is added to a broken chain", () => {
  assert.match(K.stateProblem(null), /not a saved portfolio/);
  assert.match(K.stateProblem({ v: 1 }), /no list/);
  assert.match(K.stateProblem({ v: 1, entries: [{ v: K.FORMAT, seq: 2 }] }), /numbered 2/);
  const E = base();
  assert.equal(K.stateProblem({ v: 1, entries: E }), null);
  const bad = JSON.parse(JSON.stringify(E)); bad[0].payload.title = "Changed";
  const r = K.append(bad, design("New", "2026-03-01"), at("2026-03-11"));
  assert.equal(r.ok, false); assert.match(r.errors[0], /does not verify/);
  assert.equal(K.buildLetter(bad, letterIn(), at("2026-06-02")).ok, false);
});

test("risk 2: opening another file says whether it extends, is older than, or differs from this one", () => {
  const A = base(), B = add(A, design("Kalamkari tree", "2026-03-01"), "2026-03-11");
  assert.deepEqual(K.compareChains(A, B), { relation: "extends", extra: 1 });
  assert.deepEqual(K.compareChains(B, A), { relation: "older", extra: 1 });
  assert.deepEqual(K.compareChains(B, B), { relation: "same" });
  const C = add([], design("Other", "2026-01-01"), "2026-03-10");
  assert.equal(K.compareChains(A, C).relation, "different");
});

test("risk 2: a clock set backwards between entries is reported", () => {
  let E = base(); E = add(E, design("Kalamkari tree", "2026-03-01"), "2026-03-09");
  const v = K.verify(E);
  assert.equal(v.ok, true); assert.match(v.warnings.join(), /device clock was changed/);
});

/* ---------- corrections and replay order (append-only, derived state) ---------- */
test("corrections are new entries; the original stays; a replaced entry cannot be corrected again", () => {
  let E = base();
  E = add(E, Object.assign(design("Peacock border (blue)", "2026-02-01"), { supersedes: 1 }), "2026-03-12");
  const V = K.view(E);
  assert.equal(V.designs.length, 1); assert.equal(V.designs[0].entry.payload.title, "Peacock border (blue)");
  assert.deepEqual(V.designs[0].history, [1, 2]); assert.equal(E[0].payload.title, "Peacock border, block print");
  const r = K.append(E, Object.assign(design("Again", "2026-02-01"), { supersedes: 1 }), at("2026-03-12"));
  assert.equal(r.ok, false); assert.match(r.errors.join(), /already replaced/);
  E = add(E, { kind: "void", supersedes: 2, payload: { reason: "entered twice" } }, "2026-03-13");
  assert.equal(K.view(E).designs[0].voided, true);
  assert.equal(K.verify(E).ok, true);
});

test("replay order: a milestone corrected late gives the same verdict as one recorded right the first time", () => {
  let late = base();
  late = add(late, mile(1, "public", "2026-03-20", { how: "online" }), "2026-03-21"); // wrong date typed
  late = add(late, design("Kalamkari tree", "2026-03-01"), "2026-04-01");
  late = add(late, Object.assign(mile(1, "public", "2026-03-05", { how: "online" }), { supersedes: 2 }), "2026-05-01");
  let right = base();
  right = add(right, mile(1, "public", "2026-03-05", { how: "online" }), "2026-03-21");
  right = add(right, design("Kalamkari tree", "2026-03-01"), "2026-04-01");
  for (const office of ["IN", "PH"]) {
    const a = K.assess(K.view(late).byRoot[1], office, "2026-06-01"), b = K.assess(K.view(right).byRoot[1], office, "2026-06-01");
    assert.deepEqual(a, b, office);
  }
  assert.equal(K.assess(K.view(late).byRoot[1], "PH", "2026-06-01").deadline, "2027-03-04");
  // a milestone attached before a design correction still belongs to the corrected design
  let E = base(); E = add(E, mile(1, "public", "2026-03-15", { how: "sold" }), "2026-03-16");
  E = add(E, Object.assign(design("Peacock border v2", "2026-02-01"), { supersedes: 1 }), "2026-03-17");
  assert.equal(K.view(E).byRoot[1].milestones.length, 1);
});

/* ---------- 3. registrability: never "eligible", never "new" from silence ---------- */
test("risk 3: no recorded disclosure is a warning to file first, never a clean bill", () => {
  const d = K.view(base()).byRoot[1];
  for (const o of ["IN", "PH"]) {
    const a = K.assess(d, o, "2026-06-01");
    assert.equal(a.lines[0].level, "warn");
    assert.match(a.lines[0].text, /only as good as your record/);
    assert.match(a.lines[0].text, /File before you post, show or sell/);
    assert.ok(a.lines.every((l) => l.rule && l.rule.cite && l.rule.url));
    assert.doesNotMatch(JSON.stringify(a), /eligible|novel\b|you can register/i);
  }
});

test("risk 3: India: a post before filing is flagged; a notified exhibition has a six-month window only", () => {
  let E = add(base(), mile(1, "public", "2026-03-15", { how: "online" }), "2026-03-16");
  let a = K.assess(K.view(E).byRoot[1], "IN", "2026-04-01");
  assert.equal(a.lines[0].level, "bad"); assert.match(a.lines[0].text, /may not be registrable/);
  E = add(base(), mile(1, "public", "2026-02-28", { how: "exhibition-notified" }), "2026-03-16");
  a = K.assess(K.view(E).byRoot[1], "IN", "2026-04-01");
  assert.equal(a.deadline, "2026-08-27"); assert.equal(a.lines[0].level, "warn"); assert.match(a.lines[0].text, /File by 27 August 2026/);
  a = K.assess(K.view(E).byRoot[1], "IN", "2026-08-28");
  assert.equal(a.lines[0].level, "bad");
  // an ordinary fair is not the notified-exhibition exception
  E = add(base(), mile(1, "public", "2026-02-28", { how: "exhibition" }), "2026-03-16");
  assert.equal(K.assess(K.view(E).byRoot[1], "IN", "2026-04-01").lines[0].level, "bad");
  // filed within the window: disclosures are judged against the filing date, not today
  E = add(base(), mile(1, "public", "2026-02-28", { how: "exhibition-notified" }), "2026-03-16");
  E = add(E, mile(1, "filed", "2026-08-20", { office: "IN", number: "123456-001" }), "2026-08-21");
  a = K.assess(K.view(E).byRoot[1], "IN", "2026-12-01");
  assert.ok(a.lines.some((l) => l.level === "warn" && /Filed within/.test(l.text)));
});

test("risk 3: Philippines: twelve months from the creator's first disclosure, marked as a rule to check", () => {
  const E = add(base(), mile(1, "public", "2026-03-15", { how: "sold" }), "2026-03-16");
  let a = K.assess(K.view(E).byRoot[1], "PH", "2026-04-01");
  assert.equal(a.deadline, "2027-03-14"); assert.equal(a.lines[0].level, "warn"); assert.equal(a.lines[0].rule.verified, false);
  a = K.assess(K.view(E).byRoot[1], "PH", "2027-03-15");
  assert.equal(a.lines[0].level, "bad");
});

test("windows count to the day before, and a missing day of the month becomes its last day", () => {
  assert.equal(K.lastDayWithin("2026-03-15", 12), "2027-03-14");
  assert.equal(K.addMonths("2026-08-31", 6), "2027-02-28");
  assert.equal(K.addMonths("2027-08-31", 6), "2028-02-29");
  assert.equal(K.addYears("2024-02-29", 1), "2025-02-28");
  assert.equal(K.addDays("2026-03-01", -1), "2026-02-28");
});

/* ---------- 4. wrong term, or a lapsed right claimed ---------- */
test("risk 4: India design term is 10 years plus one 5-year extension, 15 in all, from the application date", () => {
  let E = add([], design("Bidri vine", "2019-12-01"), "2020-01-05");
  E = add(E, mile(1, "registered", "2020-02-29", { office: "IN", number: "300001-001" }), "2021-01-01");
  let t = K.term(K.view(E).byRoot[1], "IN", "2026-06-01");
  assert.equal(t.firstEnd, "2030-02-27"); assert.equal(t.maxEnd, "2035-02-27"); assert.equal(t.inForce, true); assert.equal(t.canRenew, true);
  assert.equal(K.term(K.view(E).byRoot[1], "IN", "2030-02-28").inForce, false);
  E = add(E, mile(1, "renewed", "2029-12-01", { office: "IN" }), "2029-12-02");
  t = K.term(K.view(E).byRoot[1], "IN", "2030-03-01");
  assert.equal(t.currentEnd, "2035-02-27"); assert.equal(t.inForce, true); assert.equal(t.canRenew, false);
});

test("risk 4: Philippines design term is 5 years from filing, renewable twice, 15 in all; extra renewals add nothing", () => {
  let E = add([], design("Inabel weave", "2015-01-01"), "2015-01-10");
  E = add(E, mile(1, "filed", "2015-02-01", { office: "PH", number: "3-2015-000111" }), "2015-02-02");
  E = add(E, mile(1, "registered", "2015-09-01", { office: "PH", number: "3-2015-000111" }), "2015-09-02");
  for (const d of ["2019-12-01", "2024-12-01", "2025-01-01"]) E = add(E, mile(1, "renewed", d, { office: "PH" }), "2025-01-02");
  const t = K.term(K.view(E).byRoot[1], "PH", "2026-06-01");
  assert.equal(t.start, "2015-02-01"); assert.equal(t.firstEnd, "2020-01-31"); assert.equal(t.renewals, 2);
  assert.equal(t.currentEnd, "2030-01-31"); assert.equal(t.maxEnd, "2030-01-31");
});

test("risk 4: a letter never claims a registration past its term", () => {
  let E = add([], design("Bidri vine", "2010-01-01"), "2010-01-05");
  E = add(E, mile(1, "registered", "2010-02-01", { office: "IN", number: "200001" }), "2010-03-01");
  // India: the registration has lapsed and s.15(1) means no Copyright Act copyright either, so there is nothing to claim
  let L = K.buildLetter(E, letterIn({ seenOn: "2026-06-01" }), at("2026-06-02"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /no right left to claim/);
  assert.ok(L.warnings.some((w) => /past its term/.test(w))); assert.ok(L.warnings.some((w) => /s\.15\(1\)/.test(w)));
  // Philippines: a lapsed registration is not claimed; copyright by creation still is
  let P = add([], design("Inabel weave", "2005-01-01"), "2005-01-05");
  P = add(P, mile(1, "registered", "2005-02-01", { office: "PH", number: "3-2005-1" }), "2005-03-01");
  L = K.buildLetter(P, letterIn({ market: "PH", seenOn: "2026-06-01" }), at("2026-06-02"));
  assert.equal(L.ok, true); assert.doesNotMatch(L.text, /registered|registration/i); assert.match(L.text, /Sec 172\.2/);
});

test("risk 4: India s.15(1): a registered design is claimed as registered only, never also as Copyright Act copyright", () => {
  const E = add(base(), mile(1, "registered", "2026-03-01", { office: "IN", number: "411111-001" }), "2026-05-01");
  const L = K.buildLetter(E, letterIn({ fifty: "" }), at("2026-06-02")); // the fifty-copies question does not apply
  assert.equal(L.ok, true); assert.match(L.text, /registration no\. 411111-001/); assert.doesNotMatch(L.text, /Copyright Act/);
  assert.ok(L.basis.some((b) => /s\.15\(1\)/.test(b.cite)));
});

test("risk 4: India s.15(2): over fifty industrial copies of an unregistered design, copyright is not claimed", () => {
  let L = K.buildLetter(base(), letterIn({ fifty: "" }), at("2026-06-02"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /fifty copies/);
  L = K.buildLetter(base(), letterIn({ fifty: "yes" }), at("2026-06-02"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /no right left to claim/);
  L = K.buildLetter(base(), letterIn({ fifty: "unsure" }), at("2026-06-02"));
  assert.equal(L.ok, true); assert.ok(L.warnings.some((w) => /may have ceased/.test(w)));
  // a registered design in force does not depend on the answer
  const E = add(base(), mile(1, "registered", "2026-03-01", { office: "IN", number: "411111-001" }), "2026-05-01");
  L = K.buildLetter(E, letterIn({ fifty: "yes" }), at("2026-06-02"));
  assert.equal(L.ok, true); assert.match(L.text, /registration no\. 411111-001/); assert.match(L.text, /s\.22/);
  // a filed-only design in India still needs the answer
  const F = add(base(), mile(1, "filed", "2026-03-01", { office: "IN", number: "411111-001" }), "2026-05-01");
  assert.equal(K.buildLetter(F, letterIn({ fifty: "" }), at("2026-06-02")).ok, false);
});

/* ---------- 5. a letter that overclaims or cites the wrong record ---------- */
test("risk 5: an unregistered design is never called registered; a pending application is called pending", () => {
  const E = add(base(), mile(1, "filed", "2026-04-01", { office: "IN", number: "412345-001" }), "2026-04-02");
  const L = K.buildLetter(E, letterIn(), at("2026-06-02"));
  assert.equal(L.ok, true);
  assert.doesNotMatch(L.text, /is registered|registered design|registration no/i);
  assert.match(L.text, /application no\. 412345-001\) and is pending\. The design is not yet registered/);
  assert.match(L.text, /Copyright Act, 1957/);
  // registered in India is not registered in the Philippines
  const R = add(base(), mile(1, "registered", "2026-03-01", { office: "IN", number: "411111-001" }), "2026-05-01");
  const P = K.buildLetter(R, letterIn({ market: "PH" }), at("2026-06-02"));
  assert.doesNotMatch(P.text, /411111|registered as an industrial design/); assert.match(P.text, /Sec 172\.2/);
});

test("risk 5: a corrected design is cited by its current entry, naming the original", () => {
  let E = base();
  E = add(E, Object.assign(design("Peacock border (indigo)", "2026-01-20", [ev("peacock.jpg", "photo-bytes-1")]), { supersedes: 1 }), "2026-03-12");
  const L = K.buildLetter(E, letterIn(), at("2026-06-02"));
  assert.match(L.text, /entry #2\)/); assert.match(L.text, /corrects the design's first record, entry #1/);
  assert.match(L.text, new RegExp(E[1].hash)); assert.match(L.text, /1 Jan|20 January 2026/);
  assert.doesNotMatch(L.text, /block print/);
});

test("risk 5: a letter needs real links and dates, and a copy seen before creation is refused", () => {
  let L = K.buildLetter(base(), letterIn({ listings: "shop.example.test/item" }), at("2026-06-02"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /not a full web link/);
  L = K.buildLetter(base(), letterIn({ seenOn: "2026-01-01" }), at("2026-06-02"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /before the date of creation/);
  L = K.buildLetter(base(), letterIn({ seenOn: "2026-06-03" }), at("2026-06-02"));
  assert.equal(L.ok, false);
  L = K.buildLetter(base(), letterIn({ type: "cnd", infringer: "Copy Co", days: "0" }), at("2026-06-02"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /1 to 60/);
  L = K.buildLetter(base(), letterIn({ type: "cnd", infringer: "Copy Co", days: "14" }), at("2026-06-02"));
  assert.equal(L.ok, true); assert.match(L.text, /within 14 days/); assert.match(L.text, /^2 June 2026/);
  const withdrawn = add(base(), { kind: "void", supersedes: 1, payload: { reason: "not mine" } }, "2026-03-11");
  assert.match(K.buildLetter(withdrawn, letterIn(), at("2026-06-02")).errors.join(), /withdrawn/);
});

/* ---------- 6. a lookup miss read as all clear; one design typed two ways ---------- */
test("risk 6: a file not in the portfolio is a miss; a superseded record is marked as such", () => {
  let E = base();
  assert.deepEqual(K.findFile(E, K.sha256Text("other")), []);
  const hit = K.findFile(E, K.sha256Text("photo-bytes-1"));
  assert.equal(hit.length, 1); assert.equal(hit[0].current, true);
  E = add(E, Object.assign(design("Peacock border v2", "2026-02-01", [ev("peacock.jpg", "photo-bytes-1")]), { supersedes: 1 }), "2026-03-12");
  const hits = K.findFile(E, K.sha256Text("photo-bytes-1"));
  assert.deepEqual(hits.map((h) => [h.seq, h.current]), [[1, false], [2, true]]);
});

test("risk 6: look-alike names and reused evidence need a confirmation before they are recorded", () => {
  const E = base();
  let r = K.append(E, design("PEACOCK-border block   print!", "2026-02-02"), at("2026-03-11"));
  assert.equal(r.ok, false); assert.equal(r.errors.length, 0); assert.match(r.confirm[0], /looks the same as design #1/);
  assert.equal(K.append(E, design("PEACOCK-border block   print!", "2026-02-02"), at("2026-03-11"), true).ok, true);
  r = K.append(E, design("Lotus", "2026-02-02", [ev("copy.jpg", "photo-bytes-1")]), at("2026-03-11"));
  assert.equal(r.ok, false); assert.match(r.confirm.join(), /already evidence for design #1/);
  // correcting design #1 with its own file is not a clash with itself
  assert.equal(K.append(E, Object.assign(design("Peacock border, block print", "2026-02-01", [ev("peacock.jpg", "photo-bytes-1")]), { supersedes: 1 }), at("2026-03-11")).ok, true);
  assert.equal(K.norm("Ré-Ikat  1"), K.norm("ré ikat1"));
});

test("milestone checks: dates after creation, numbers given, renewal after registration", () => {
  const E = base();
  const bad = (draft, re) => { const r = K.append(E, draft, at("2026-06-01")); assert.equal(r.ok, false); assert.match(r.errors.join(), re); };
  bad(mile(1, "public", "2026-01-01", { how: "online" }), /before the design's date of creation/);
  bad(mile(1, "public", "2026-03-01", { how: "telepathy" }), /how the design was made public/);
  bad(mile(1, "filed", "2026-03-01", { office: "IN" }), /application number/);
  bad(mile(1, "registered", "2026-03-01", { office: "XX", number: "1" }), /country of the office/);
  bad(mile(1, "renewed", "2026-03-01", { office: "IN" }), /registration before a renewal/);
  bad(mile(9, "public", "2026-03-01", { how: "online" }), /Pick a design/);
});

/* ---------- the made-up worked example on the How it works tab, figure by figure ---------- */
test("worked example on the How it works tab matches the engine", () => {
  let E = add([], design("Peacock border", "2026-02-01", [ev("a.jpg", "a"), ev("b.jpg", "b")]), "2026-03-10");
  const s = K.buildSeal(E);
  E = add(E, { kind: "seal", payload: { headSeq: s.headSeq, headHash: s.headHash, sentTo: "my own email", sentOn: "2026-03-10" } }, "2026-03-10");
  E = add(E, mile(1, "public", "2026-03-15", { how: "online" }), "2026-03-15");
  const d = K.view(E).byRoot[1];
  assert.equal(K.assess(d, "IN", "2026-03-20").lines[0].level, "bad");
  assert.equal(K.assess(d, "PH", "2026-03-20").deadline, "2027-03-14");
  const L = K.buildLetter(E, letterIn({ seenOn: "2026-06-01" }), at("2026-06-01"));
  assert.equal(L.ok, true);
  assert.match(L.text, /sent to my own email on 10 March 2026/);
  assert.doesNotMatch(L.text, /registered design/i);
  const R = add(E, mile(1, "registered", "2026-03-01", { office: "IN", number: "1" }), "2026-03-20");
  assert.equal(K.term(K.view(R).byRoot[1], "IN", "2026-03-20").firstEnd, "2036-02-29");
});

/* ---------- review of 29 December 2026 ---------- */
test("review: India term counts from a recorded filing date, not a later registration date (s.5(6), s.11(1))", () => {
  let E = add([], design("Peacock border", "2016-04-01"), "2016-05-01");
  E = add(E, mile(1, "filed", "2016-06-01", { office: "IN", number: "283001" }), "2016-06-01");
  E = add(E, mile(1, "registered", "2017-03-01", { office: "IN", number: "283001" }), "2017-03-01"); // the day the certificate came
  const t = K.term(K.view(E).byRoot[1], "IN", "2026-12-29");
  assert.equal(t.start, "2016-06-01"); assert.equal(t.currentEnd, "2026-05-31"); assert.equal(t.inForce, false);
  // lapsed in India, and s.15(1) leaves no Copyright Act claim: no letter
  const L = K.buildLetter(E, letterIn({ seenOn: "2026-12-20" }), at("2026-12-29"));
  assert.equal(L.ok, false); assert.match(L.errors.join(), /no right left to claim/);
});

test("review: a Philippine registration with no filing entry is never cited as 'filed on' its registration date", () => {
  let E = add([], design("Inabel weave", "2021-08-01"), "2021-09-01");
  E = add(E, mile(1, "registered", "2022-03-01", { office: "PH", number: "3-2021-000001" }), "2022-03-02");
  let L = K.buildLetter(E, letterIn({ market: "PH", seenOn: "2026-12-20" }), at("2026-12-29"));
  assert.equal(L.ok, true); assert.doesNotMatch(L.text, /filed on 1 March 2022/); assert.match(L.text, /registered on 1 March 2022/);
  assert.ok(L.warnings.some((w) => /No filing date is recorded/.test(w)));
  E = add(E, mile(1, "filed", "2021-10-01", { office: "PH", number: "3-2021-000001" }), "2022-03-03");
  L = K.buildLetter(E, letterIn({ market: "PH", seenOn: "2026-12-20" }), at("2026-12-29"));
  assert.doesNotMatch(L.text, /registration no\./); // 5 years from 1 Oct 2021 ended 30 Sep 2026: not claimed
});

test("review: the s.21 window is never shown without its prior-notice condition", () => {
  const E = add(base(), mile(1, "public", "2026-02-28", { how: "exhibition-notified" }), "2026-03-16");
  const a = K.assess(K.view(E).byRoot[1], "IN", "2026-04-01");
  assert.equal(a.lines[0].level, "warn"); assert.match(a.lines[0].text, /notice in the prescribed form before showing it/);
  assert.match(K.RULES.IN.exhibition.cite, /notice in the prescribed form/);
  assert.doesNotMatch(K.RULES.IN.office, /Copyright Office/); // a design is not filed with the Copyright Office
});

test("review: correcting a creation date to after a recorded event is refused, so a letter cannot contradict itself", () => {
  let E = add([], design("Bidri box", "2026-01-10"), "2026-01-12");
  E = add(E, mile(1, "public", "2026-02-01", { how: "online" }), "2026-02-01");
  const r = K.append(E, { kind: "design", supersedes: 1, payload: { title: "Bidri box", createdOn: "2026-03-01", evidence: [] } }, at("2026-04-01"), true);
  assert.equal(r.ok, false); assert.match(r.errors.join(), /Entry #2 \(public on 1 February 2026\) is before the corrected date of creation/);
  // a correction that keeps the events after creation still goes through
  add(E, { kind: "design", supersedes: 1, payload: { title: "Bidri box", createdOn: "2026-01-05", evidence: [] } }, "2026-04-01");
});

test("review: hidden letter buttons stay hidden (style.css .btnrow display:flex would override the hidden attribute)", () => {
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/tool.css"), "utf8");
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});
