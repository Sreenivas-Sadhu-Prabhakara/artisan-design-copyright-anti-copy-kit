/* Artisan design anti-copy kit: page wiring. The chain, the checks, the terms and every letter layout are in kit.js;
 * this file reads inputs, fingerprints files, saves to localStorage and draws. Every append is saved before memory changes. */
(function () {
  "use strict";
  var K = window.Kit, RULES = window.KitRules;
  var KEY = "omsme-artisan-design-copyright-anti-copy-kit-v1", PKEY = "omsme-artisan-design-copyright-anti-copy-kit-profile-v1";
  var MAX_FILE = 200 * 1024 * 1024; // shortcut: whole file read into memory to hash, so very large videos are refused; stream it if makers need them
  var $ = function (id) { return document.getElementById(id); };

  var entries = [], lastRaw = null, broken = null, market = "IN";
  var edit = { design: null, milestone: null }, evidence = [], confirmKey = "", sealForRecord = null;

  /* ---------- tiny DOM helpers (textContent only: nothing typed is ever parsed as HTML) ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function fill(el, kids) { el.textContent = ""; (kids || []).forEach(function (k) { if (k) el.appendChild(k); }); }
  function errList(el, list) { fill(el, list.length ? [h("ul", {}, list.map(function (t) { return h("li", { text: t }); }))] : []); }
  function short(hash) { return hash.slice(0, 12) + "…" + hash.slice(-6); }
  function size(n) { return n < 1024 ? n + " bytes" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB"; }
  function today() { return K.todayIso(new Date()); }
  function setMax() { ["d-created", "m-date", "s-on", "l-seen"].forEach(function (id) { $(id).max = today(); }); }
  function link(rule, label) { return h("a", { href: rule.url, rel: "noopener", text: label || "source" }); }

  /* ---------- storage: an unreadable save is never overwritten; another tab's change is never overwritten ---------- */
  function load() {
    var raw;
    try { raw = localStorage.getItem(KEY); } catch (e) { return; }
    lastRaw = raw; broken = null; entries = [];
    if (raw === null) return;
    try {
      if (!raw.trim()) throw new Error("empty");
      var s = JSON.parse(raw), why = K.stateProblem(s);
      if (why) throw new Error(why);
      entries = s.entries;
    } catch (e) { broken = raw; }
  }
  function store(list) {
    var json = JSON.stringify({ v: 1, entries: list });
    try { localStorage.setItem(KEY, json); } catch (e) { return "Could not save in this browser (" + e.name + "). Nothing was recorded. Download the portfolio file and free some space."; }
    lastRaw = json; entries = list; $("save-error").hidden = true;
    return null;
  }
  // Append one entry: re-read storage first, so two open tabs cannot both write entry #n.
  function commit(draft, confirmed) {
    if (broken !== null) return { ok: false, errors: ["The saved portfolio could not be read. Deal with the red notice at the top first."], confirm: [] };
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* storage blocked: store() reports it */ }
    if (raw !== lastRaw) { load(); renderAll(); return { ok: false, errors: ["The portfolio was changed in another tab or window. This page has reloaded it; check, then try again."], confirm: [] }; }
    var r = K.append(entries, draft, new Date(), confirmed);
    if (!r.ok) return r;
    var err = store(r.entries);
    if (err) return { ok: false, errors: [err], confirm: [] };
    return r;
  }
  function saved(r, where) {
    where.textContent = "Recorded as entry #" + r.entry.seq + ". Download the portfolio file (Record tab) to keep a copy outside this browser.";
    where.className = "status good";
  }

  /* ---------- summaries ---------- */
  function summary(e) {
    var p = e.payload, V = K.view(entries);
    if (e.kind === "design") return "Design “" + p.title + "”, created " + K.fmtDate(p.createdOn) + " (stated), " + (p.evidence || []).length + " evidence file(s)";
    if (e.kind === "milestone") {
      var d = V.byRoot[p.design], t = d ? "“" + d.entry.payload.title + "”" : "design #" + p.design;
      var what = { public: "made public: " + (K.HOW[p.how] || p.how), filed: "application filed (" + p.office + ") no. " + p.number, registered: "registered (" + p.office + ") no. " + p.number, renewed: "registration renewed (" + p.office + ")" }[p.type];
      return t + ": " + what + " on " + K.fmtDate(p.date) + (p.where ? " · " + p.where : "");
    }
    if (e.kind === "seal") return "Seal of entries 1 to " + p.headSeq + " sent to " + p.sentTo + " on " + K.fmtDate(p.sentOn);
    return "Withdraws entry #" + e.supersedes + ": " + p.reason;
  }

  /* ---------- portfolio: design form ---------- */
  function resetDesignForm() {
    edit.design = null; evidence = []; confirmKey = "";
    ["d-title", "d-created", "d-desc", "d-creator"].forEach(function (id) { $(id).value = ""; });
    $("d-form-title").textContent = "Record a design"; $("d-correcting").hidden = true; $("d-cancel").hidden = true;
    $("d-save").textContent = "Add to the record"; fill($("d-errors"), []); $("d-confirm").hidden = true; drawEvidence();
  }
  function drawEvidence() {
    fill($("d-evlist"), evidence.map(function (f, i) {
      return h("li", {}, [f.name + " · " + size(f.size) + " · ", h("span", { class: "hash", text: short(f.sha256) }), " ",
        h("button", { class: "btn ghost small", type: "button", text: "Remove", "aria-label": "Remove " + f.name, onclick: function () { evidence.splice(i, 1); confirmKey = ""; $("d-confirm").hidden = true; drawEvidence(); } })]);
    }));
  }
  function hashFile(f, done) {
    if (f.size > MAX_FILE) { done(new Error(f.name + " is larger than 200 MB; fingerprint a smaller copy or a photo of it.")); return; }
    var rd = new FileReader();
    rd.onload = function () { done(null, { name: f.name, size: f.size, sha256: K.sha256(new Uint8Array(rd.result)) }); };
    rd.onerror = function () { done(new Error("Could not read " + f.name + ".")); };
    rd.readAsArrayBuffer(f);
  }
  $("d-files").addEventListener("change", function (e) {
    var files = Array.prototype.slice.call(e.target.files), errs = [];
    e.target.value = "";
    $("p-status").textContent = files.length ? "Fingerprinting " + files.length + " file(s)…" : "";
    $("p-status").className = "status";
    var next = function () {
      if (!files.length) { errList($("d-errors"), errs); $("p-status").textContent = ""; drawEvidence(); return; }
      hashFile(files.shift(), function (err, f) {
        if (err) errs.push(err.message);
        else if (evidence.some(function (x) { return x.sha256 === f.sha256; })) errs.push(f.name + " is the same file as one already added.");
        else evidence.push(f);
        next();
      });
    };
    confirmKey = ""; $("d-confirm").hidden = true; next();
  });
  ["d-title", "d-created"].forEach(function (id) { $(id).addEventListener("input", function () { confirmKey = ""; $("d-confirm").hidden = true; }); });
  $("d-save").addEventListener("click", function () {
    setMax();
    var draft = { kind: "design", supersedes: edit.design, payload: { title: $("d-title").value, createdOn: $("d-created").value, description: $("d-desc").value, creator: $("d-creator").value, evidence: evidence.slice() } };
    var box = $("d-confirm"), tick = box.querySelector("input");
    var r = commit(draft, !box.hidden && tick && tick.checked && confirmKey !== "");
    if (r.ok) { resetDesignForm(); renderAll(); saved(r, $("p-status")); return; }
    errList($("d-errors"), r.errors);
    if (!r.errors.length && r.confirm.length) {
      var key = r.confirm.join("|");
      if (key !== confirmKey || box.hidden) {
        confirmKey = key;
        fill(box, [h("strong", { text: "Check before recording" }), h("ul", {}, r.confirm.map(function (t) { return h("li", { text: t }); })),
          h("label", {}, [h("input", { type: "checkbox", id: "d-confirm-tick" }), "Yes, this is right: record it anyway"])]);
        box.hidden = false;
      }
    } else { box.hidden = true; confirmKey = ""; }
  });
  $("d-cancel").addEventListener("click", function () { resetDesignForm(); });
  function startCorrectDesign(d) {
    var p = d.entry.payload;
    resetDesignForm();
    edit.design = d.entry.seq;
    $("d-title").value = p.title || ""; $("d-created").value = p.createdOn || ""; $("d-desc").value = p.description || ""; $("d-creator").value = p.creator || "";
    evidence = (p.evidence || []).slice(); drawEvidence();
    $("d-form-title").textContent = "Correct design #" + d.root;
    $("d-correcting").textContent = "This adds a new entry that replaces entry #" + d.entry.seq + ". The original stays in the record, marked as replaced.";
    $("d-correcting").hidden = false; $("d-cancel").hidden = false; $("d-save").textContent = "Record the correction";
    $("d-title").focus();
  }

  /* ---------- portfolio: milestone form ---------- */
  function msFields() {
    var t = $("m-type").value, o = $("m-office").value;
    $("m-office-f").hidden = !t || t === "public";
    $("m-how-f").hidden = t !== "public";
    $("m-number-f").hidden = t !== "filed" && t !== "registered";
    $("m-number-lbl").textContent = t === "filed" ? "Application number" : "Registration number";
    $("m-date-lbl").textContent = { public: "Date first made public", filed: "Filing date", registered: "Date of registration", renewed: "Date renewed" }[t] || "Date";
    $("m-hint").textContent = t === "registered" && o === "IN" ? "In India a design is registered as of its application date (Designs Act s.5(6)); use the date on your certificate, and record the application as filed too: the term counts from the filing date."
      : t === "registered" && o === "PH" ? "In the Philippines the term counts from the filing date (IP Code Sec 118.1). Record the application as filed too."
      : t === "public" ? "Record every time the design was shown: a post, a sale, a stall, a catalogue. This is what the Register tab judges novelty by." : "";
  }
  ["m-type", "m-office"].forEach(function (id) { $(id).addEventListener("change", msFields); });
  function resetMilestoneForm() {
    edit.milestone = null;
    ["m-type", "m-date", "m-office", "m-how", "m-number", "m-where"].forEach(function (id) { $(id).value = ""; });
    $("m-design").disabled = false;
    $("m-form-title").textContent = "Record what happened to a design"; $("m-correcting").hidden = true; $("m-cancel").hidden = true;
    $("m-save").textContent = "Add to the record"; fill($("m-errors"), []); msFields();
  }
  $("m-save").addEventListener("click", function () {
    setMax();
    var t = $("m-type").value, p = { design: +$("m-design").value || 0, type: t, date: $("m-date").value, where: $("m-where").value };
    if (t === "public") p.how = $("m-how").value; else if (t) p.office = $("m-office").value;
    if (t === "filed" || t === "registered") p.number = $("m-number").value;
    var r = commit({ kind: "milestone", supersedes: edit.milestone, payload: p });
    if (r.ok) { resetMilestoneForm(); renderAll(); saved(r, $("p-status")); return; }
    errList($("m-errors"), r.errors);
  });
  $("m-cancel").addEventListener("click", resetMilestoneForm);
  function startMilestone(d, m) {
    resetMilestoneForm();
    $("m-design").value = String(d.root);
    if (m) {
      var p = m.entry.payload;
      edit.milestone = m.entry.seq;
      $("m-type").value = p.type; $("m-date").value = p.date; $("m-office").value = p.office || ""; $("m-how").value = p.how || ""; $("m-number").value = p.number || ""; $("m-where").value = p.where || "";
      $("m-design").disabled = true;
      $("m-form-title").textContent = "Correct an event of design #" + d.root;
      $("m-correcting").textContent = "This adds a new entry that replaces entry #" + m.entry.seq + ". The original stays in the record.";
      $("m-correcting").hidden = false; $("m-cancel").hidden = false; $("m-save").textContent = "Record the correction";
    }
    msFields(); $("m-type").focus();
  }
  function withdraw(seq, what) {
    var reason = window.prompt("Withdraw " + what + "? It stays in the log, marked as withdrawn. Say why:");
    if (reason === null) return;
    var r = commit({ kind: "void", supersedes: seq, payload: { reason: reason } });
    if (r.ok) { renderAll(); saved(r, $("p-status")); } else { $("p-status").textContent = r.errors.join(" "); $("p-status").className = "status errors"; }
  }

  /* ---------- portfolio: list ---------- */
  function renderPortfolio(V) {
    var opts = [h("option", { value: "", text: "Choose…" })].concat(V.designs.filter(function (d) { return !d.voided; }).map(function (d) { return h("option", { value: String(d.root), text: "#" + d.root + " " + d.entry.payload.title }); }));
    var keep = $("m-design").value; fill($("m-design"), opts); $("m-design").value = keep;
    if ($("m-design").value !== keep) $("m-design").value = "";
    if (!$("m-how").options.length || $("m-how").options.length === 1) {
      fill($("m-how"), [h("option", { value: "", text: "Choose…" })].concat(Object.keys(K.HOW).map(function (k) { return h("option", { value: k, text: K.HOW[k] }); })));
    }
    if (!V.designs.length) { fill($("d-list"), [h("li", { class: "empty", text: "No designs recorded yet. Record your first one with the form." })]); return; }
    var chainOk = K.verify(entries).ok;
    fill($("d-list"), V.designs.slice().reverse().map(function (d) {
      var e = d.entry, first = entries[d.root - 1];
      if (d.voided) return h("li", { class: "withdrawn" }, [h("h3", { text: "#" + d.root + " " + first.payload.title }), h("span", { class: "badge", text: "withdrawn" }),
        h("p", { class: "meta", text: "Withdrawn in entry #" + e.seq + " (" + K.fmtStamp(e.recordedAt) + "): " + e.payload.reason })]);
      var p = e.payload;
      return h("li", {}, [
        h("h3", { text: "#" + d.root + " " + p.title }),
        h("p", { class: "meta", text: "Created " + K.fmtDate(p.createdOn) + " (your statement) · recorded " + K.fmtStamp(e.recordedAt) + " (device clock) · entry #" + e.seq }),
        d.history.length > 1 ? h("p", { class: "corrnote", text: "Corrected: entries " + d.history.join(", ") + ". Letters cite entry #" + e.seq + "." }) : null,
        p.description ? h("p", { class: "meta", text: p.description }) : null,
        p.creator ? h("p", { class: "meta", text: "Created by " + p.creator }) : null,
        h("ul", { class: "ev" }, (p.evidence || []).length ? p.evidence.map(function (f) { return h("li", {}, [f.name + " · " + size(f.size) + " · ", h("span", { class: "hash", text: short(f.sha256) })]); })
          : [h("li", { text: "No evidence files: the record is only your statement." })]),
        d.milestones.length ? h("ul", { class: "ev" }, d.milestones.map(function (m) {
          return h("li", {}, [summary(m.entry).replace(/^“[^”]*”: /, ""), " ",
            chainOk ? h("button", { class: "btn ghost small", type: "button", text: "Correct", onclick: function () { startMilestone(d, m); } }) : null, " ",
            chainOk ? h("button", { class: "btn ghost small danger", type: "button", text: "Withdraw", onclick: function () { withdraw(m.entry.seq, "this event"); } }) : null]);
        })) : null,
        chainOk ? h("div", { class: "btnrow tight" }, [
          h("button", { class: "btn ghost small", type: "button", text: "Record an event", onclick: function () { startMilestone(d, null); } }),
          h("button", { class: "btn ghost small", type: "button", text: "Correct", onclick: function () { startCorrectDesign(d); } }),
          h("button", { class: "btn ghost small", type: "button", text: "Print record", onclick: function () { printRecord(d); } }),
          h("button", { class: "btn ghost small danger", type: "button", text: "Withdraw", onclick: function () { withdraw(e.seq, "design #" + d.root); } })]) : null
      ]);
    }));
  }
  function printRecord(d) {
    var e = d.entry, p = e.payload, V = K.view(entries), v = K.verify(entries);
    var seals = V.seals.filter(function (s) { return s.entry.payload.headSeq >= e.seq; });
    fill($("record-doc"), [
      h("div", { class: "dhead" }, [h("h2", { text: "Design record: " + p.title })]),
      h("p", { class: "layout", text: "Printed " + K.fmtDate(today()) + " from a private design portfolio kept with the Open MSME design anti-copy kit. The record shows whether entries were changed after a fingerprint was shared; it does not prove the date of creation." }),
      h("dl", { class: "meta" }, [
        ["Portfolio design", "#" + d.root + ", entry #" + e.seq + (d.history.length > 1 ? " (corrects entries " + d.history.slice(0, -1).join(", ") + ")" : "")],
        ["Date of creation (maker's statement)", K.fmtDate(p.createdOn)], ["Recorded (device clock)", K.fmtStamp(e.recordedAt)],
        ["Created by", p.creator || "not given"], ["Portfolio check today", v.ok ? "intact, " + v.count + " entries" : "BROKEN: " + v.why]
      ].map(function (kv) { return h("div", {}, [h("dt", { text: kv[0] }), h("dd", { text: kv[1] })]); })),
      p.description ? h("p", { text: p.description }) : null,
      h("h3", { class: "cap", text: "Fingerprint of this entry (SHA-256)" }), h("p", { class: "hash", text: e.hash }),
      h("h3", { class: "cap", text: "Evidence files" }),
      h("ul", { class: "dnotes" }, (p.evidence || []).length ? p.evidence.map(function (f) { return h("li", {}, [f.name + " (" + size(f.size) + "): ", h("span", { class: "hash", text: f.sha256 })]); }) : [h("li", { text: "none recorded" })]),
      h("h3", { class: "cap", text: "Events" }),
      h("ul", { class: "dnotes" }, d.milestones.length ? d.milestones.map(function (m) { return h("li", { text: summary(m.entry).replace(/^“[^”]*”: /, "") + " (entry #" + m.entry.seq + ")" }); }) : [h("li", { text: "none recorded" })]),
      h("h3", { class: "cap", text: "Seals covering this entry" }),
      h("ul", { class: "dnotes" }, seals.length ? seals.map(function (s) { return h("li", { text: summary(s.entry) }); }) : [h("li", { text: "none recorded: the recording time is only the device clock" })])
    ]);
    doPrint("record", $("record-doc"));
  }
  function doPrint(kind, doc) {
    var was = doc.hidden; doc.hidden = false; document.body.setAttribute("data-print", kind);
    var done = function () { document.body.removeAttribute("data-print"); if (kind === "record") doc.hidden = was; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(done, 1000);
  }

  /* ---------- record & seal ---------- */
  function renderRecord(V, v) {
    $("r-state").textContent = !entries.length ? "Nothing recorded yet." : v.ok ? "Intact: all " + v.count + " entries match their fingerprints." : "BROKEN at entry #" + v.brokenAt;
    $("r-state").className = "chainstate " + (!entries.length ? "" : v.ok ? "good" : "bad");
    $("r-detail").textContent = !entries.length ? "" : v.ok ? "Last fingerprint: " + v.head + ". This shows the record has not changed since that fingerprint was taken, not when anything was created."
      : v.why + ". Nothing can be added and no letter can be drafted. Open your last good portfolio file.";
    fill($("r-warnings"), v.warnings.map(function (w) { return h("li", { text: w }); }));
    var s = v.ok ? K.buildSeal(entries) : null;
    $("s-text").textContent = s ? s.text : (entries.length ? "No seal: the record is broken." : "Record a design first.");
    $("s-mail").href = s ? "mailto:?subject=" + encodeURIComponent(s.subject) + "&body=" + encodeURIComponent(s.text) : "mailto:";
    if (sealForRecord && (!s || !entries[sealForRecord.headSeq - 1] || entries[sealForRecord.headSeq - 1].hash !== sealForRecord.headHash)) sealForRecord = null;
    $("s-save").textContent = "I sent the seal of entries 1 to " + ((sealForRecord || s || { headSeq: 0 }).headSeq) + ": record it";
    $("s-save").disabled = !s;
    fill($("s-list"), V.seals.map(function (x) { return h("li", { text: summary(x.entry) + " (entry #" + x.entry.seq + ")" }); }));
    var tb = $("log").querySelector("tbody");
    fill(tb, entries.length ? entries.map(function (e) {
      var cur = V.current[V.rootOf[e.seq]] === e;
      return h("tr", {}, [h("td", { "data-label": "#", text: String(e.seq) }), h("td", { "data-label": "Recorded", text: K.fmtStamp(e.recordedAt) }),
        h("td", { "data-label": "Entry", text: summary(e) + (cur || e.kind === "void" ? "" : " (replaced later)") }),
        h("td", { "data-label": "Replaces", text: e.supersedes ? "#" + e.supersedes : "" }), h("td", { "data-label": "Fingerprint", class: "hashcell", text: short(e.hash) })]);
    }) : [h("tr", {}, [h("td", { colspan: "5", class: "empty", text: "No entries yet." })])]);
  }
  function grabSeal() { var s = K.verify(entries).ok ? K.buildSeal(entries) : null; if (s) { sealForRecord = s; renderAll(); } return s; }
  $("s-copy").addEventListener("click", function () {
    var s = grabSeal(); if (!s) return;
    var ok = function () { $("s-status").textContent = "Copied. Paste it into a message to someone who keeps dated mail. Nothing has been sent."; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s.text).then(ok, function () { $("s-status").textContent = "Could not copy here; select the seal text and copy it."; });
    else $("s-status").textContent = "Select the seal text and copy it.";
  });
  $("s-mail").addEventListener("click", function () { if (grabSeal()) $("s-status").textContent = "Your email app opens with the seal. Nothing is sent until you send it there."; });
  $("s-save").addEventListener("click", function () {
    setMax();
    var s = sealForRecord || K.buildSeal(entries);
    if (!s) return;
    var r = commit({ kind: "seal", payload: { headSeq: s.headSeq, headHash: s.headHash, sentTo: $("s-to").value, sentOn: $("s-on").value } });
    if (r.ok) { sealForRecord = null; $("s-to").value = ""; $("s-on").value = ""; fill($("s-errors"), []); renderAll(); saved(r, $("s-status")); }
    else errList($("s-errors"), r.errors);
  });
  $("c-file").addEventListener("change", function (e) {
    var f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    $("c-result").textContent = "Fingerprinting " + f.name + "…";
    hashFile(f, function (err, x) {
      if (err) { fill($("c-result"), [h("p", { class: "verdict bad", text: err.message })]); return; }
      var hits = K.findFile(entries, x.sha256);
      if (!hits.length) {
        fill($("c-result"), [h("div", { class: "verdict bad" }, [h("strong", { text: "Not in this portfolio. " }),
          f.name + " matches no evidence file recorded here. If it is meant to be a copy of one, it is not the same file: even re-saving or resizing a photo changes its fingerprint. ",
          h("span", { class: "hash", text: x.sha256 })])]);
        return;
      }
      fill($("c-result"), hits.map(function (m) {
        return h("p", { class: "verdict " + (m.current ? "good" : "warn"),
          text: "Same file as “" + m.name + "”, evidence for design #" + m.root + " “" + m.title + "” in entry #" + m.seq + (m.current ? "." : m.voided ? " (that design was withdrawn)." : " (that entry was replaced by a correction).") });
      }));
    });
  });

  /* ---------- data file ---------- */
  function download(text, name) {
    var url = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = h("a", { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  $("f-save").addEventListener("click", function () {
    var name = "design-portfolio-" + today() + ".json";
    download(JSON.stringify({ v: 1, entries: entries }, null, 1), name);
    $("f-status").textContent = "Saved " + entries.length + " entries as " + name + " in your downloads.";
  });
  $("f-open").addEventListener("change", function (e) {
    var f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    var rd = new FileReader(), st = $("f-status");
    rd.onload = function () {
      var next, why, v;
      try { if (!String(rd.result).trim()) throw new Error("the file is empty"); next = JSON.parse(rd.result); why = K.stateProblem(next); if (why) throw new Error(why); }
      catch (x) { st.textContent = "Not opened: " + f.name + " is not a readable portfolio file (" + x.message + "). Nothing was changed."; return; }
      v = K.verify(next.entries);
      if (!v.ok) { st.textContent = "Not opened: " + f.name + " does not verify. " + v.why + ". Nothing was changed."; return; }
      if (!next.entries.length) { st.textContent = "Not opened: " + f.name + " has no entries. Nothing was changed."; return; }
      var c = K.compareChains(entries, next.entries), q;
      if (!entries.length) q = "Open " + f.name + " (" + next.entries.length + " entries)?";
      else if (c.relation === "same") { st.textContent = f.name + " is the same as the portfolio in this browser. Nothing was changed."; return; }
      else if (c.relation === "extends") q = f.name + " is this portfolio with " + c.extra + " more entries. Open it?";
      else if (c.relation === "older") q = f.name + " is an OLDER copy of this portfolio: the " + c.extra + " newest entries here would be lost. Replace anyway? Download the current one first if unsure.";
      else q = f.name + " is a DIFFERENT portfolio (it differs from entry #" + c.at + "). Everything in this browser would be replaced. Download the current one first. Replace?";
      if (!window.confirm(q)) return;
      var err = store(next.entries);
      if (err) { st.textContent = err; return; }
      broken = null; resetDesignForm(); resetMilestoneForm(); renderAll();
      st.textContent = "Opened " + f.name + ": " + next.entries.length + " entries, chain intact.";
    };
    rd.onerror = function () { st.textContent = "Could not read that file. Nothing was changed."; };
    rd.readAsText(f);
  });
  $("f-clear").addEventListener("click", function () {
    if (!window.confirm("Delete the whole portfolio from this browser? Download the portfolio file first: this cannot be undone.")) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ }
    lastRaw = null; entries = []; resetDesignForm(); resetMilestoneForm(); renderAll();
    $("f-status").textContent = "Deleted from this browser.";
  });
  $("broken-dl").addEventListener("click", function () { download(broken, "design-portfolio-unreadable.json"); });
  $("broken-clear").addEventListener("click", function () {
    if (!window.confirm("Discard the unreadable portfolio? Download it first if you may need it.")) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ }
    broken = null; lastRaw = null; entries = []; renderAll();
  });

  /* ---------- register ---------- */
  function ruleLine(rule) {
    return h("span", { class: "rule" }, [rule.cite + " ", link(rule), rule.verified ? null : h("span", { class: "badge warn", text: "check current rules" })]);
  }
  function renderRegister(V) {
    document.querySelectorAll("[data-market]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-market") === market ? "true" : "false"); });
    var live = V.designs.filter(function (d) { return !d.voided; });
    fill($("g-designs"), live.length ? live.map(function (d) {
      var a = K.assess(d, market, today());
      return h("div", {}, [h("h3", { class: "cap", text: "#" + d.root + " " + d.entry.payload.title })].concat(a.lines.map(function (l) {
        return h("div", { class: "verdict " + l.level }, [l.text, ruleLine(l.rule)]);
      })));
    }) : [h("p", { class: "empty", text: "Record a design on the Portfolio tab first." })]);
    var R = RULES[market];
    var steps = market === "IN" ? [
      ["Keep it private until you file.", R.novelty], ["Only exception: a Government-notified exhibition, if you gave the Controller notice before showing it there; then file within six months.", R.exhibition],
      ["File Form 1 with the Patent Office (Designs), online, with drawings or photos of the article from each side.", R.designForm],
      ["Protection: ten years from the application date, extendable once by five years.", R.designTerm],
      ["Copyright in the artwork needs no registration, but it ends for an unregistered registrable design after fifty industrial copies, and does not subsist once the design is registered.", R.fifty],
      ["Registering copyright with the Copyright Office is optional and useful as evidence.", R.copyright]
    ] : [
      ["The design must be new or original.", R.novelty], ["Your own disclosure in the twelve months before filing does not count against novelty.", R.grace],
      ["File an industrial design application with IPOPHL.", R.designForm], ["Protection: five years from filing, renewable twice by five years.", R.designTerm],
      ["Copyright in the artwork exists from creation; registration and deposit are optional.", R.copyright]
    ];
    fill($("g-steps"), [h("ol", { class: "steps" }, steps.map(function (s) { return h("li", {}, [h("strong", { text: s[0] }), ruleLine(s[1])]); })),
      h("p", { class: "fine", text: "Fees, forms and online filing steps change: check them on the office's site before you file. A design agent or lawyer can tell you whether your design is registrable." })]);
    var rows = [];
    ["IN", "PH"].forEach(function (o) {
      Object.keys(RULES[o]).forEach(function (k) {
        var r = RULES[o][k]; if (!r || !r.cite) return;
        rows.push(h("tr", {}, [h("td", { "data-label": "Rule", text: r.cite }), h("td", { "data-label": "Status", text: r.verified ? "read in source " + K.fmtDate(RULES.checked) : "check current rules" }),
          h("td", { "data-label": "Source" }, [link(r, new URL(r.url).hostname)])]));
      });
    });
    fill($("g-rules").querySelector("tbody"), rows);
  }
  document.querySelectorAll("[data-market]").forEach(function (b) { b.addEventListener("click", function () { market = b.getAttribute("data-market"); renderAll(); }); });

  /* ---------- letters ---------- */
  var profile = {};
  try { profile = JSON.parse(localStorage.getItem(PKEY) || "{}") || {}; } catch (e) { profile = {}; }
  document.querySelectorAll("[data-profile]").forEach(function (el) {
    el.value = typeof profile[el.getAttribute("data-profile")] === "string" ? profile[el.getAttribute("data-profile")] : "";
    el.addEventListener("input", function () { profile[el.getAttribute("data-profile")] = el.value; try { localStorage.setItem(PKEY, JSON.stringify(profile)); } catch (x) { /* not kept: typed again next time */ } });
  });
  function renderLetters(V) {
    var keep = $("l-design").value;
    fill($("l-design"), [h("option", { value: "", text: "Choose…" })].concat(V.designs.filter(function (d) { return !d.voided; }).map(function (d) { return h("option", { value: String(d.root), text: "#" + d.root + " " + d.entry.payload.title }); })));
    $("l-design").value = keep; if ($("l-design").value !== keep) $("l-design").value = "";
    var type = $("l-type").value;
    $("l-platform-f").hidden = type !== "takedown"; $("l-infringer-f").hidden = type !== "cnd"; $("l-days-f").hidden = type !== "cnd";
    $("l-fifty-f").hidden = $("l-market").value !== "IN";
    var input = { market: $("l-market").value, type: type, design: +$("l-design").value || 0, makerName: $("l-name").value, makerBusiness: $("l-business").value,
      makerAddress: $("l-address").value, makerContact: $("l-contact").value, platform: $("l-platform").value, infringer: $("l-infringer").value,
      listings: $("l-listings").value, seenOn: $("l-seen").value, days: $("l-days").value, fifty: $("l-fifty").value };
    var L = K.buildLetter(entries, input, new Date());
    fill($("l-errors"), L.errors.length ? [h("p", { text: "Still needed before a draft can be made:" }), h("ul", {}, L.errors.map(function (t) { return h("li", { text: t }); }))] : []);
    fill($("l-warnings"), L.warnings.map(function (w) { return h("p", { class: "verdict warn", text: w }); }));
    $("letter-doc").hidden = !L.ok; $("l-actions").hidden = !L.ok;
    $("l-text").textContent = L.ok ? L.text : "";
    fill($("l-basis"), L.ok ? [h("p", { text: "Rules this draft relies on:" }), h("ul", {}, L.basis.map(function (b) { return h("li", {}, [b.cite + " ", link(b), b.verified ? null : h("span", { class: "badge warn", text: "check current rules" })]); }))] : []);
    return L;
  }
  ["l-type", "l-market", "l-design", "l-fifty"].forEach(function (id) { $(id).addEventListener("change", function () { $("l-status").textContent = ""; renderAll(); }); });
  ["l-name", "l-business", "l-address", "l-contact", "l-platform", "l-infringer", "l-listings", "l-seen", "l-days"].forEach(function (id) { $(id).addEventListener("input", function () { $("l-status").textContent = ""; renderLetters(K.view(entries)); }); });
  $("l-copy").addEventListener("click", function () {
    var L = renderLetters(K.view(entries)); if (!L.ok) return;
    var ok = function () { $("l-status").textContent = "Copied. Nothing has been sent: check it, then paste it into the marketplace's form or your email."; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(L.text).then(ok, function () { $("l-status").textContent = "Could not copy here; select the letter text and copy it."; });
    else $("l-status").textContent = "Select the letter text and copy it.";
  });
  $("l-print").addEventListener("click", function () { if (renderLetters(K.view(entries)).ok) doPrint("letter", $("letter-doc")); });

  /* ---------- everything ---------- */
  function renderAll() {
    setMax();
    var V = K.view(entries), v = K.verify(entries);
    $("broken").hidden = broken === null;
    $("chain-banner").hidden = v.ok;
    $("chain-banner").textContent = v.ok ? "" : "The portfolio in this browser does not verify. " + v.why + ". It cannot be added to and no letter can be drafted from it. Open your last good portfolio file on the Record tab.";
    renderPortfolio(V); renderRecord(V, v); renderRegister(V); renderLetters(V);
  }
  document.querySelectorAll("[data-tab]").forEach(function (b) {
    b.addEventListener("click", function () {
      var tab = b.getAttribute("data-tab");
      document.querySelectorAll("[data-tab]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      document.querySelectorAll(".panel").forEach(function (p) { p.hidden = p.id !== "panel-" + tab; });
      renderAll();
    });
  });
  window.addEventListener("storage", function (e) { if (e.key === KEY) { load(); renderAll(); $("p-status").textContent = "The portfolio was changed in another tab; this page has reloaded it."; } });

  load(); resetDesignForm(); resetMilestoneForm(); renderAll();
})();
