/* Artisan Design Copyright & Anti-Copy Kit: pure logic. No DOM, no network.
 * The portfolio is an append-only log. Each entry hashes (previous hash + its own canonical content) with SHA-256,
 * under the format tag FORMAT, so any later edit to a stored entry breaks the chain at that entry.
 * Current state is DERIVED by replaying the log; nothing is ever edited or deleted. A correction or withdrawal is a
 * new entry that names (supersedes) the entry it replaces.
 * The letter and seal LAYOUTS are built here and nowhere else (buildLetter / buildSeal). They are this tool's own wording.
 * Loaded by the page as window.Kit and by node tests via require(). */
(function (root) {
  "use strict";
  var isNode = typeof module === "object" && module.exports;
  var RULES = isNode ? require("./rules.js") : root.KitRules;
  var SHA = isNode ? require("./sha256.js") : root.Sha256;

  var FORMAT = "admk-entry-v1";
  var ZERO = "0000000000000000000000000000000000000000000000000000000000000000";
  var KINDS = ["design", "milestone", "seal", "void"];
  var MILESTONES = ["public", "filed", "registered", "renewed"];
  var HOW = { online: "posted online (social media, marketplace, website)", sold: "sold or offered for sale",
    "exhibition-notified": "shown at an exhibition notified by the Government of India",
    exhibition: "shown at a fair, exhibition or shop that is not a notified exhibition", other: "shown to the public another way" };
  var OFFICES = ["IN", "PH"];
  var HEX64 = /^[0-9a-f]{64}$/;

  /* ---------- dates: ISO YYYY-MM-DD, calendar arithmetic in UTC ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function todayIso(now) { var d = now || new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function isIsoDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function parts(s) { return s.split("-").map(Number); }
  function iso(d) { return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function daysInMonth(y, m0) { return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate(); }
  // Same day N months later; a day that month does not have becomes its last day (31 Aug + 6 months = 28/29 Feb).
  function addMonths(s, n) {
    var p = parts(s), t = p[1] - 1 + n, y = p[0] + Math.floor(t / 12), m0 = ((t % 12) + 12) % 12;
    return iso(new Date(Date.UTC(y, m0, Math.min(p[2], daysInMonth(y, m0)))));
  }
  function addYears(s, n) { return addMonths(s, 12 * n); }
  function addDays(s, n) { var p = parts(s); return iso(new Date(Date.UTC(p[0], p[1] - 1, p[2] + n))); }
  // "Within N months of D" counted conservatively: the last safe day is the day before the same date N months on.
  function lastDayWithin(s, months) { return addDays(addMonths(s, months), -1); }
  function fmtDate(s) {
    if (!isIsoDate(s)) return String(s || "");
    var M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], p = parts(s);
    return p[2] + " " + M[p[1] - 1] + " " + p[0];
  }
  function fmtStamp(t) { // recordedAt is an ISO instant from the device clock; shown in UTC so it reads the same everywhere
    var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}):\d{2}(\.\d+)?Z$/.exec(String(t || ""));
    return m ? fmtDate(m[1]) + ", " + m[2] + " UTC" : String(t || "");
  }

  /* ---------- canonical form and hashing ---------- */
  function canon(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    return "{" + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ":" + canon(v[k]); }).join(",") + "}";
  }
  function content(e) {
    if (e.v !== FORMAT) throw new Error("unknown entry format " + JSON.stringify(e.v));
    return FORMAT + "\n" + canon({ seq: e.seq, recordedAt: e.recordedAt, kind: e.kind, supersedes: e.supersedes, payload: e.payload });
  }
  function hashOf(prev, e) { return SHA.sha256Text(prev + "\n" + content(e)); }

  /* ---------- shape of a saved portfolio: anything else is refused, never half-used ---------- */
  function isObj(o) { return o !== null && typeof o === "object" && !Array.isArray(o); }
  function stateProblem(s) {
    if (!isObj(s)) return "the file is not a saved portfolio";
    if (s.v !== 1) return "unknown save version " + JSON.stringify(s.v);
    if (!Array.isArray(s.entries)) return "no list of entries";
    for (var i = 0; i < s.entries.length; i++) {
      var e = s.entries[i], at = "entry " + (i + 1) + ": ";
      if (!isObj(e)) return at + "not an entry";
      if (typeof e.v !== "string") return at + "no format tag";
      if (e.seq !== i + 1) return at + "numbered " + JSON.stringify(e.seq) + ", expected " + (i + 1);
      if (typeof e.recordedAt !== "string" || isNaN(Date.parse(e.recordedAt))) return at + "no readable recording time";
      if (KINDS.indexOf(e.kind) < 0) return at + "unknown kind " + JSON.stringify(e.kind);
      if (!isObj(e.payload)) return at + "no content";
      if (!(e.supersedes === null || (Number.isInteger(e.supersedes) && e.supersedes >= 1 && e.supersedes < e.seq))) return at + "names an impossible earlier entry";
      if (!HEX64.test(String(e.prev)) || !HEX64.test(String(e.hash))) return at + "no readable hash";
    }
    return null;
  }

  /* ---------- verify: re-walk the chain and name the first entry where it breaks ---------- */
  function verify(entries) {
    var prev = ZERO, warnings = [], cur = {};
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], n = i + 1, h;
      var broke = function (why) { return { ok: false, count: entries.length, brokenAt: n, why: "Entry #" + n + ": " + why, warnings: warnings }; };
      if (e.seq !== n) return broke("numbered " + e.seq + " where " + n + " was expected (an entry was removed or reordered)");
      if (e.prev !== prev) return broke("does not follow the entry before it (an entry before it was removed, added or changed)");
      try { h = hashOf(prev, e); } catch (x) { return broke(x.message); }
      if (h !== e.hash) return broke("its content does not match its fingerprint: it was changed after it was recorded");
      if (e.supersedes !== null) {
        if (!cur.hasOwnProperty(e.supersedes)) return broke("replaces entry #" + e.supersedes + ", which was already replaced or withdrawn");
        delete cur[e.supersedes];
      }
      if (e.kind !== "void") cur[n] = true;
      if (i > 0 && Date.parse(e.recordedAt) < Date.parse(entries[i - 1].recordedAt)) {
        warnings.push("Entry #" + n + " was recorded at an earlier clock time than entry #" + i + ". The device clock was changed between them; recording times in this portfolio are only as good as that clock.");
      }
      prev = e.hash;
    }
    return { ok: true, count: entries.length, head: entries.length ? entries[entries.length - 1].hash : null, warnings: warnings };
  }

  /* ---------- replay: current state derived from the log ---------- */
  function view(entries) {
    var rootOf = {}, current = {}, history = {}, order = [];
    entries.forEach(function (e) {
      var r = e.supersedes === null ? e.seq : rootOf[e.supersedes];
      if (r === undefined) return; // impossible in a verified chain
      rootOf[e.seq] = r; current[r] = e;
      (history[r] = history[r] || []).push(e.seq);
      if (e.supersedes === null) order.push(r);
    });
    var designs = [], seals = [], byRoot = {};
    order.forEach(function (r) {
      var e = current[r], first = entries[r - 1];
      if (first.kind === "design") {
        var d = { root: r, entry: e, voided: e.kind === "void", history: history[r], milestones: [] };
        designs.push(d); byRoot[r] = d;
      }
    });
    order.forEach(function (r) {
      var e = current[r], first = entries[r - 1];
      if (first.kind === "milestone" && e.kind !== "void") { var d = byRoot[e.payload.design]; if (d) d.milestones.push({ root: r, entry: e, history: history[r] }); }
      if (first.kind === "seal" && e.kind !== "void") seals.push({ root: r, entry: e });
    });
    designs.forEach(function (d) { d.milestones.sort(function (a, b) { return a.entry.payload.date < b.entry.payload.date ? -1 : a.entry.payload.date > b.entry.payload.date ? 1 : a.root - b.root; }); });
    return { designs: designs, byRoot: byRoot, seals: seals, rootOf: rootOf, current: current, history: history };
  }
  function isCurrent(entries, seq) { var V = view(entries), r = V.rootOf[seq]; return r !== undefined && V.current[r].seq === seq && V.current[r].kind !== "void"; }

  /* ---------- one thing typed two ways ---------- */
  function norm(s) { return String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); }
  function lookAlikes(V, title, exceptRoot) {
    var n = norm(title);
    if (!n) return [];
    return V.designs.filter(function (d) { return !d.voided && d.root !== exceptRoot && norm(d.entry.payload.title) === n; });
  }
  // Where a file's fingerprint appears. A miss is reported as a miss, never as "no problem".
  function findFile(entries, sha) {
    var V = view(entries), hits = [];
    entries.forEach(function (e) {
      if (e.kind !== "design") return;
      (e.payload.evidence || []).forEach(function (f) {
        if (f.sha256 === sha) {
          var r = V.rootOf[e.seq], d = V.byRoot[r];
          hits.push({ seq: e.seq, root: r, name: f.name, title: e.payload.title, current: !!d && !d.voided && d.entry.seq === e.seq, voided: !!d && d.voided });
        }
      });
    });
    return hits;
  }

  /* ---------- checks on a new entry; "today" is taken at the moment of entry ---------- */
  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function validate(entries, draft, now) {
    var errors = [], confirm = [], today = todayIso(now), V = view(entries), p = draft.payload || {};
    var chain = verify(entries);
    if (!chain.ok) return { errors: ["The portfolio does not verify (" + chain.why + "). Nothing can be added to a broken record. Open your last good saved copy."], confirm: [] };
    if (KINDS.indexOf(draft.kind) < 0) return { errors: ["Unknown kind of entry."], confirm: [] };
    var sup = draft.supersedes === undefined ? null : draft.supersedes, target = null;
    if (sup !== null) {
      if (!Number.isInteger(sup) || sup < 1 || sup > entries.length) errors.push("The entry to replace does not exist.");
      else if (!isCurrent(entries, sup)) errors.push("Entry #" + sup + " was already replaced or withdrawn. Correct its latest version instead.");
      else {
        target = entries[sup - 1];
        if (draft.kind !== "void" && target.kind !== draft.kind) errors.push("A correction must be the same kind of entry as the one it replaces.");
      }
    } else if (draft.kind === "void") errors.push("Say which entry is withdrawn.");
    var dateOk = function (d, label, req) {
      if (!d) { if (req) errors.push(label + " is required."); return false; }
      if (!isIsoDate(d)) { errors.push(label + " " + JSON.stringify(d) + " is not a real date (YYYY-MM-DD)."); return false; }
      if (d > today) { errors.push(label + " " + fmtDate(d) + " is after today (" + fmtDate(today) + ")."); return false; }
      return true;
    };
    if (draft.kind === "design") {
      var title = str(p.title);
      if (!title) errors.push("Give the design a name.");
      else if (title.length > 120) errors.push("Keep the name under 120 characters.");
      if (str(p.description).length > 2000) errors.push("Keep the description under 2,000 characters.");
      var created = dateOk(p.createdOn, "Date of creation", true);
      if (created && p.createdOn < "1900-01-01") errors.push("Date of creation looks wrong.");
      if (!Array.isArray(p.evidence)) errors.push("Evidence list missing.");
      else p.evidence.forEach(function (f) {
        if (!isObj(f) || !HEX64.test(String(f.sha256)) || !str(f.name) || !Number.isInteger(f.size) || f.size < 0) errors.push("An evidence file was not fingerprinted properly; attach it again.");
      });
      var exceptRoot = target ? V.rootOf[target.seq] : null;
      // a corrected creation date must not leave earlier events behind it, or a letter would contradict itself
      if (target && created && V.byRoot[exceptRoot]) V.byRoot[exceptRoot].milestones.forEach(function (m) {
        if (m.entry.payload.date < p.createdOn) errors.push("Entry #" + m.entry.seq + " (" + m.entry.payload.type + " on " + fmtDate(m.entry.payload.date) + ") is before the corrected date of creation. Correct or withdraw that event first.");
      });
      lookAlikes(V, title, exceptRoot).forEach(function (d) {
        confirm.push("“" + title + "” looks the same as design #" + d.root + " “" + d.entry.payload.title + "” (case, spaces and punctuation ignored). Is this a different design?");
      });
      (Array.isArray(p.evidence) ? p.evidence : []).forEach(function (f) {
        findFile(entries, f.sha256).filter(function (x) { return x.current && x.root !== exceptRoot; }).forEach(function (x) {
          confirm.push("The file " + f.name + " is already evidence for design #" + x.root + " “" + x.title + "”. The same file for two designs weakens both records.");
        });
      });
    }
    if (draft.kind === "milestone") {
      var d = V.byRoot[p.design];
      if (!d || d.voided) errors.push("Pick a design from your portfolio.");
      if (MILESTONES.indexOf(p.type) < 0) errors.push("Pick what happened.");
      if (dateOk(p.date, "The date", true) && d && p.date < d.entry.payload.createdOn) errors.push("The date " + fmtDate(p.date) + " is before the design's date of creation (" + fmtDate(d.entry.payload.createdOn) + ").");
      if (p.type === "public" && !HOW.hasOwnProperty(p.how)) errors.push("Say how the design was made public.");
      if (p.type !== "public" && p.type && OFFICES.indexOf(p.office) < 0) errors.push("Pick the country of the office.");
      if ((p.type === "registered" || p.type === "filed") && !str(p.number)) errors.push(p.type === "filed" ? "Give the application number." : "Give the registration number.");
      if (p.type === "renewed" && d && OFFICES.indexOf(p.office) >= 0 && !regOf(d, p.office)) errors.push("Record the registration before a renewal.");
    }
    if (draft.kind === "seal") {
      var hs = p.headSeq, he = Number.isInteger(hs) && hs >= 1 && hs <= entries.length ? entries[hs - 1] : null;
      if (!he || he.hash !== p.headHash) errors.push("That seal does not match this portfolio. Prepare it again.");
      if (!str(p.sentTo)) errors.push("Say who or where the seal was sent to.");
      if (dateOk(p.sentOn, "The date it was sent", true) && he && p.sentOn < todayIso(new Date(he.recordedAt))) errors.push("The seal cannot have been sent before entry #" + hs + " was recorded.");
    }
    if (draft.kind === "void" && !str(p.reason)) errors.push("Say why it is withdrawn.");
    return { errors: errors, confirm: confirm };
  }

  // Append one entry. Returns { ok, entries (a new array), entry } or { ok:false, errors, confirm }.
  function append(entries, draft, now, confirmed) {
    now = now || new Date();
    var chk = validate(entries, draft, now);
    if (chk.errors.length || (chk.confirm.length && !confirmed)) return { ok: false, errors: chk.errors, confirm: chk.confirm };
    var prev = entries.length ? entries[entries.length - 1].hash : ZERO;
    var e = { v: FORMAT, seq: entries.length + 1, recordedAt: now.toISOString(), kind: draft.kind,
      supersedes: draft.supersedes === undefined ? null : draft.supersedes, payload: clean(draft.payload || {}), prev: prev };
    e.hash = hashOf(prev, e);
    return { ok: true, entries: entries.concat([e]), entry: e };
  }
  function clean(p) { // trim text; drop empty optional strings so a blank field is not recorded as content
    var o = {};
    Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (typeof v === "string") { v = v.trim(); if (v === "") return; }
      if (v !== undefined) o[k] = v;
    });
    return o;
  }

  /* ---------- registration guidance per design ---------- */
  function ms(d, type, office) { return d.milestones.filter(function (m) { return m.entry.payload.type === type && (!office || m.entry.payload.office === office); }).map(function (m) { return m.entry; }); }
  function regOf(d, office) { var r = ms(d, "registered", office); return r.length ? r[0] : null; }

  // Term of a recorded registration. Dates are the last day, counted conservatively; the register is the authority.
  function term(d, office, onDate) {
    var reg = regOf(d, office);
    if (!reg) return null;
    var T = RULES[office].designTerm;
    // Both count from the application: India registers as of the application date (s.5(6)), the Philippines counts from filing (Sec 118.1).
    var start = reg.payload.date, f = ms(d, "filed", office);
    if (f.length && f[0].payload.date < start) start = f[0].payload.date;
    var renewals = Math.min(ms(d, "renewed", office).length, T.renewals);
    var firstEnd = addDays(addYears(start, T.firstYears), -1);
    var currentEnd = addDays(addYears(start, T.firstYears + renewals * T.extraYears), -1);
    var maxEnd = addDays(addYears(start, T.firstYears + T.renewals * T.extraYears), -1);
    return { reg: reg, start: start, startIsFiling: f.length > 0, renewals: renewals, firstEnd: firstEnd, currentEnd: currentEnd, maxEnd: maxEnd,
      inForce: onDate <= currentEnd, canRenew: renewals < T.renewals, rule: T };
  }

  // What the record says about registering this design in one country. Never a bare yes: each line carries its rule.
  function assess(d, office, today) {
    var R = RULES[office], out = { office: office, lines: [], deadline: null };
    var add = function (level, text, rule) { out.lines.push({ level: level, text: text, rule: rule }); };
    var t = term(d, office, today);
    if (t) {
      add(t.inForce ? "good" : "bad", "Recorded as registered with " + R.office + ", no. " + t.reg.payload.number + ", term counted from " +
        (t.startIsFiling ? "the filing date " + fmtDate(t.start) : fmtDate(t.start) + ", the registration date you gave (no filing entry is recorded; the term runs from the application date, so record the filing if it was earlier)") + ". " +
        (t.inForce ? "In force to about " + fmtDate(t.currentEnd) + " by this record" + (t.canRenew ? "; renew before then. The longest possible term ends about " + fmtDate(t.maxEnd) + "." : "; that is the last possible term.")
          : "By this record the term ended about " + fmtDate(t.currentEnd) + (t.canRenew ? ". If you renewed it, record the renewal." : " and cannot be renewed again.")) + " Check the exact dates on the register.", R.designTerm);
      return out;
    }
    var filed = ms(d, "filed", office), ref = filed.length ? filed[0].payload.date : today;
    if (filed.length) add("info", "Application recorded as filed with " + R.office + " on " + fmtDate(ref) + ", no. " + filed[0].payload.number + ". Disclosures before that date are checked below.", R.novelty);
    var disc = ms(d, "public").filter(function (e) { return e.payload.date <= ref; });
    if (!disc.length) {
      add(filed.length ? "info" : "warn", "No public showing, post or sale before " + (filed.length ? "filing" : "today") + " is recorded for this design. That is only as good as your record: any earlier post, sale, catalogue or show counts against novelty, even your own. " +
        (filed.length ? "" : "File before you post, show or sell it, and keep this portfolio private until you have filed."), R.novelty);
      return out;
    }
    var first = disc[0].payload.date, firstHow = HOW[disc[0].payload.how];
    if (office === "IN") {
      var other = disc.filter(function (e) { return e.payload.how !== "exhibition-notified"; });
      if (other.length) {
        add("bad", "Recorded as " + HOW[other[0].payload.how] + " on " + fmtDate(other[0].payload.date) + ", before " + (filed.length ? "filing" : "today") + ". A design disclosed to the public before filing may not be registrable. Ask a design agent or lawyer before paying fees. Copyright in the artwork may still apply (see s.15(2) on the Letters tab).", R.novelty);
        return out;
      }
      out.deadline = lastDayWithin(first, R.exhibition.months);
      if (ref <= out.deadline) add("warn", "First shown at a notified exhibition on " + fmtDate(first) + ". " + (filed.length ? "Filed within" : "File by " + fmtDate(out.deadline) + " to stay within") + " the six-month window. This holds only if that exhibition really was notified by the Central Government and you gave the Controller notice in the prescribed form before showing it there (s.21(a)); without that notice the showing counts against novelty.", R.exhibition);
      else add("bad", "First shown at a notified exhibition on " + fmtDate(first) + ". The six-month window ended about " + fmtDate(out.deadline) + (filed.length ? ", before the filing date" : "") + ". Registration may now be refused for lack of novelty.", R.exhibition);
      return out;
    }
    out.deadline = lastDayWithin(first, R.grace.months);
    if (ref <= out.deadline) add("warn", "First made public (" + firstHow + ") on " + fmtDate(first) + ". " + (filed.length ? "Filed within" : "File by " + fmtDate(out.deadline) + " to stay within") + " the twelve-month window, which covers disclosure by you, the creator. Check this rule with IPOPHL before relying on it.", R.grace);
    else add("bad", "First made public (" + firstHow + ") on " + fmtDate(first) + ". The twelve-month window ended about " + fmtDate(out.deadline) + (filed.length ? ", before the filing date" : "") + ". Registration may be refused for lack of novelty.", R.grace);
    return out;
  }

  /* ---------- the seal: a fingerprint of the whole record to send to someone else ---------- */
  function buildSeal(entries) {
    if (!entries.length) return null;
    var e = entries[entries.length - 1];
    return { headSeq: e.seq, headHash: e.hash, subject: "Design portfolio seal: entries 1 to " + e.seq,
      text: ["Design portfolio seal (" + FORMAT + ")", "Entries: 1 to " + e.seq, "Entry #" + e.seq + " recorded: " + fmtStamp(e.recordedAt) + " (device clock)",
        "SHA-256 of entry #" + e.seq + ", which covers every entry before it:", e.hash, "",
        "This message shows no design. Keep it: it lets a reader check later that the portfolio up to entry #" + e.seq + " has not been changed since the day this message was received."].join("\n") };
  }

  /* ---------- letters: marketplace takedown notice and cease-and-desist letter (this tool's own wording) ---------- */
  var FIFTY = ["no", "yes", "unsure"];
  function buildLetter(entries, input, now) {
    var errors = [], warnings = [], today = todayIso(now), x = input || {}, chain = verify(entries);
    if (!chain.ok) return { ok: false, errors: ["The portfolio does not verify (" + chain.why + "). A letter cannot cite a broken record."], warnings: [] };
    var V = view(entries), d = V.byRoot[x.design], office = x.market;
    if (OFFICES.indexOf(office) < 0) errors.push("Pick the country whose law the letter relies on.");
    if (["takedown", "cnd"].indexOf(x.type) < 0) errors.push("Pick the kind of letter.");
    if (!d) errors.push("Pick a design from your portfolio.");
    else if (d.voided) errors.push("Design #" + d.root + " was withdrawn from the portfolio; it cannot be cited.");
    if (!str(x.makerName)) errors.push("Give your name.");
    if (!str(x.makerContact)) errors.push("Give an email or phone the recipient can reply to.");
    var urls = str(x.listings).split(/\s*\n\s*/).filter(Boolean);
    if (!urls.length) errors.push("Give at least one link to the copied listing.");
    urls.forEach(function (u) { if (!/^https?:\/\/\S+\.\S+$/.test(u)) errors.push("“" + u + "” is not a full web link (it should start with https://)."); });
    if (x.type === "takedown" && !str(x.platform)) errors.push("Name the marketplace.");
    if (x.type === "cnd" && !str(x.infringer)) errors.push("Name the seller or business the letter is addressed to.");
    var days = String(x.days == null ? "" : x.days).trim();
    if (x.type === "cnd" && !(/^\d+$/.test(days) && +days >= 1 && +days <= 60)) errors.push("Give the number of days to comply, 1 to 60.");
    if (!x.seenOn) errors.push("Give the date you saw the copy.");
    else if (!isIsoDate(x.seenOn)) errors.push("The date you saw the copy is not a real date.");
    else if (x.seenOn > today) errors.push("The date you saw the copy is after today.");
    if (errors.length) return { ok: false, errors: errors, warnings: warnings };

    var e = d.entry, p = e.payload, R = RULES[office], t = term(d, office, today), rights = [], basis = [];
    if (x.seenOn < p.createdOn) return { ok: false, errors: ["You saw the copy on " + fmtDate(x.seenOn) + ", before the date of creation you recorded (" + fmtDate(p.createdOn) + "). A letter built on that would undo itself: check both dates."], warnings: [] };
    if (t && t.inForce) {
      rights.push(office === "IN"
        ? "The design is registered under the Designs Act, 2000, registration no. " + t.reg.payload.number + ", registered as of " + fmtDate(t.start) + ". Applying it, or a fraudulent or obvious imitation of it, to articles for sale without my consent is piracy of a registered design under s.22 of that Act."
        : "The design is registered as an industrial design with the Intellectual Property Office of the Philippines, registration no. " + t.reg.payload.number + (t.startIsFiling ? ", filed on " : ", registered on ") + fmtDate(t.start) + ", under the Intellectual Property Code (Republic Act No. 8293).");
      basis.push(office === "IN" ? R.piracy : R.designTerm);
      if (!t.startIsFiling) warnings.push("No filing date is recorded for this registration, so its term is counted from the registration date you gave (" + fmtDate(t.start) + "). The term runs from the application date and may already have ended: record the filing on the Portfolio tab before you send this.");
    } else if (t) warnings.push("The registration recorded for this design is past its term by this record (about " + fmtDate(t.currentEnd) + "), so the letter does not claim it. If you renewed it, record the renewal on the Portfolio tab.");
    var registered = !!(t && t.inForce);
    if (office === "IN" && t) {
      warnings.push("Copyright is NOT claimed: this design is recorded as registered in India, and under Copyright Act s.15(1) copyright does not subsist in a registered design.");
      basis.push(R.fifteenOne);
    } else if (office === "IN") {
      if (FIFTY.indexOf(x.fifty) < 0) return { ok: false, errors: ["Answer the question about more than fifty copies made by an industrial process: it decides whether copyright can be claimed (Copyright Act s.15(2))."], warnings: warnings };
      if (x.fifty === "yes") {
        warnings.push("Copyright is NOT claimed: you said more than fifty articles with this design were made by an industrial process, and the design is not registered. Under Copyright Act s.15(2) copyright in such a design ceases.");
      } else {
        rights.push("I am the author and owner of the copyright in the original artistic work embodied in this design, under the Copyright Act, 1957. Reproducing it, or selling copies of it, without my licence infringes that copyright.");
        basis.push(R.copyright);
        if (x.fifty === "unsure") warnings.push("You are not sure whether more than fifty copies were made by an industrial process. If they were, copyright in an unregistered design may have ceased (s.15(2)). Ask a lawyer before sending.");
      }
    } else {
      rights.push("I am the author and owner of the copyright in the original artistic work embodied in this design. Under Sec 172.2 of the Intellectual Property Code (Republic Act No. 8293) it is protected by the sole fact of its creation, and Sec 177 gives me the exclusive right to authorise or prevent its reproduction.");
      basis.push(R.copyright);
    }
    if (!rights.length) return { ok: false, errors: ["By this record there is no right left to claim for this design in " + R.name + ". Do not send a letter claiming one; take advice."], warnings: warnings };
    var filed = ms(d, "filed", office);
    if (!registered && filed.length) rights.push("An application to register the design was filed on " + fmtDate(filed[0].payload.date) + " (application no. " + filed[0].payload.number + ") and is pending. The design is not yet registered.");
    if (!registered) warnings.push("No registration in force is recorded for " + R.name + ", so the letter claims copyright only and never says “registered design”.");

    // The dated record cited. Only seals sent AFTER this version was recorded cover it.
    var rec = ["Design: “" + p.title + "” (portfolio design #" + d.root + ", entry #" + e.seq + ")",
      "Date of creation, as stated by me: " + fmtDate(p.createdOn),
      "Recorded in my portfolio: " + fmtStamp(e.recordedAt) + ", by my device's clock",
      "Fingerprint of that entry (SHA-256): " + e.hash];
    if (e.seq !== d.root) rec.push("This entry corrects the design's first record, entry #" + d.root + ", recorded " + fmtStamp(entries[d.root - 1].recordedAt) + ".");
    (p.evidence || []).forEach(function (f) { rec.push("Evidence file " + f.name + ", SHA-256 " + f.sha256); });
    if (!(p.evidence || []).length) warnings.push("This design has no evidence files fingerprinted. The record is then only your own statement.");
    var seals = V.seals.filter(function (s) { return s.entry.payload.headSeq >= e.seq; });
    seals.forEach(function (s) { rec.push("A fingerprint of my portfolio up to entry #" + s.entry.payload.headSeq + ", which includes this record, was sent to " + s.entry.payload.sentTo + " on " + fmtDate(s.entry.payload.sentOn) + "."); });
    if (!seals.length) warnings.push("No seal sent after this record was made is recorded. Without one, the recording time is only your device's clock. Send a seal (Record tab) and keep the message you receive.");
    var pub = ms(d, "public").filter(function (m) { return m.payload.date <= x.seenOn; });
    if (pub.length) rec.push("I first made the design public on " + fmtDate(pub[0].payload.date) + " (" + HOW[pub[0].payload.how] + ").");

    var L = [], to = x.type === "takedown" ? str(x.platform) : str(x.infringer);
    var subject = x.type === "takedown" ? "Notice of infringement and request to remove listings copying my design “" + p.title + "”"
      : "Cease and desist: unauthorised copying of my design “" + p.title + "”";
    L.push(fmtDate(today), "");
    L.push("To: " + (x.type === "takedown" ? to + ", intellectual property / infringement complaints" : to));
    L.push("From: " + str(x.makerName) + (str(x.makerBusiness) ? ", " + str(x.makerBusiness) : ""));
    if (str(x.makerAddress)) L.push(str(x.makerAddress));
    L.push("Contact: " + str(x.makerContact), "");
    L.push("Subject: " + subject, "");
    L.push(x.type === "takedown" ? "I am the creator and owner of the design described below. The listings below, which I saw on " + fmtDate(x.seenOn) + ", offer products that copy it without my permission."
      : "I am the creator and owner of the design described below. On " + fmtDate(x.seenOn) + " I found that you are offering products that copy it, without my permission, at the listings below.", "");
    L.push("My rights", ""); rights.forEach(function (r) { L.push("- " + r); }); L.push("");
    L.push("My dated record of the design", ""); rec.forEach(function (r) { L.push("- " + r); }); L.push("");
    L.push("Each fingerprint above is a SHA-256 hash. I can provide the original files and my portfolio file, and anyone can recompute the fingerprints to confirm they have not changed.", "");
    L.push(x.type === "takedown" ? "Listings complained of" : "The copies", ""); urls.forEach(function (u) { L.push("- " + u); }); L.push("");
    if (x.type === "takedown") {
      L.push("I ask you to remove or disable access to these listings and to tell me what action you have taken. I believe in good faith that this use is not authorised by me, my agent or the law, and the information in this notice is accurate to the best of my knowledge.");
    } else {
      L.push("I ask you, within " + (+days) + " days of the date of this letter, to:", "- stop making, offering and selling products that copy this design;",
        "- remove the listings above and any others using it;", "- confirm to me in writing that you have done so.", "",
        "If you do not, I reserve the right to take further action available to me under the law of " + R.name + ", without further notice. This letter is sent without prejudice to my rights.");
    }
    L.push("", "Yours faithfully,", "", str(x.makerName));
    return { ok: true, errors: [], warnings: warnings, subject: subject, lines: L, text: L.join("\n"), basis: basis };
  }

  /* ---------- opening another file against the one in this browser ---------- */
  function compareChains(cur, next) {
    var n = Math.min(cur.length, next.length);
    for (var i = 0; i < n; i++) if (cur[i].hash !== next[i].hash) return { relation: "different", at: i + 1 };
    if (cur.length === next.length) return { relation: "same" };
    return { relation: next.length > cur.length ? "extends" : "older", extra: Math.abs(next.length - cur.length) };
  }

  var api = { FORMAT: FORMAT, ZERO: ZERO, HOW: HOW, MILESTONES: MILESTONES, OFFICES: OFFICES, RULES: RULES,
    todayIso: todayIso, isIsoDate: isIsoDate, addMonths: addMonths, addYears: addYears, addDays: addDays, lastDayWithin: lastDayWithin,
    fmtDate: fmtDate, fmtStamp: fmtStamp, canon: canon, hashOf: hashOf, stateProblem: stateProblem, verify: verify, view: view,
    norm: norm, lookAlikes: lookAlikes, findFile: findFile, validate: validate, append: append, term: term, assess: assess,
    buildSeal: buildSeal, buildLetter: buildLetter, compareChains: compareChains, sha256: SHA.sha256, sha256Text: SHA.sha256Text };
  if (isNode) module.exports = api; else root.Kit = api;
})(this);
