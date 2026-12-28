# Artisan design copyright & anti-copy kit

A free, single-page tool for makers whose designs get copied. Keep a **private, append-only, hash-sealed portfolio** of each design with its date and fingerprinted evidence files. See what your record means for **registering the design** in India (Designs Act 2000, Copyright Act 1957) or the Philippines (IP Code, RA 8293, IPOPHL). Draft a **marketplace takedown notice** or a **cease-and-desist letter** that cites the dated record. Part of **Open MSME**, open-source tools for micro and small businesses in India and the Philippines.

## What it does

- **Portfolio**: record a design (name, the date you say you created it, description, creator, evidence files). For each evidence file only its name, size and SHA-256 fingerprint are kept; the files stay with you. Record events against a design: made public (posted, sold, shown at a fair, shown at a Government-notified exhibition), application filed, registered, renewed.
- **Append-only record**: nothing can be edited or deleted. A correction or withdrawal is a new entry that names the entry it replaces. The original stays in the log, marked as replaced. The current state is worked out by replaying the log.
- **Hash chain**: each entry stores SHA-256(previous fingerprint + its own content under the format tag `admk-entry-v1`). The Record tab re-walks the chain and names the first entry where it breaks. A broken record cannot be added to, cannot produce letters, and a broken file is refused on opening.
- **Seal**: the last fingerprint covers the whole record. The tool prepares a short seal message (it shows no design) for you to send to someone who keeps dated mail, and records that you sent it only when you say so.
- **Check a file**: fingerprint any file and see whether it is one of the recorded evidence files. A miss says "Not in this portfolio", never "no problem".
- **Register**: per design and country, what the recorded events mean for novelty and term. Every line names the rule it comes from, and unverified rules are marked "check current rules". It never says a design is eligible or new.
- **Letters**: a takedown notice to a marketplace or a cease-and-desist letter to the seller. It claims only the rights your record supports and cites the current version of the design entry, its fingerprint, the evidence fingerprints and any seal sent after it. Stamped DRAFT. Copy or print it; nothing is sent.

## Who it's for

Original-design artisans and small craft studios (block printers, weavers, carvers, jewellers, potters) whose patterns, motifs and product designs are copied on marketplaces.

## How it could mislead you, and what it does about each

| Risk | What the tool does | Test |
|---|---|---|
| 1. A "dated proof" that is only the device clock and your own word | Date of creation (your statement) and recording time (device clock, UTC) are separate, labelled fields. Letters say "as stated by me" and "by my device's clock" and never "proves". Only a seal sent after a record was made is cited as covering it; without one the letter output warns. | `risk 1: …` |
| 2. An edited or damaged portfolio that still reads as intact | SHA-256 chain with a version tag; verify names the broken entry; a damaged save is never opened as empty or overwritten; nothing is appended to a broken chain; another tab's write is detected before saving. | `risk 2: …` |
| 3. Showing the design before filing, and the kit implying it is still registrable | Disclosures you recorded are judged against the filing date (or today). India: any disclosure except a notified exhibition is flagged red (s.4), and a notified exhibition gets a six-month window (s.21), and only if the Controller was given notice before the showing (s.21(a)). Philippines: twelve months from your own first disclosure (Sec 25 via Sec 119.1). If nothing is recorded, it warns that the check is only as good as your record. | `risk 3: …` |
| 4. A wrong term, or a lapsed right claimed | Terms are counted from the rules file, conservatively (to the day before the anniversary). A registration past its recorded term is never claimed. India s.15(2) (more than fifty industrial copies) and s.15(1) (no Copyright Act copyright in a registered design) decide whether copyright is claimed. | `risk 4: …` |
| 5. A letter that overclaims or cites the wrong record | "Registered" appears only for a registration in force in the letter's country. A pending application is called pending. A corrected design is cited by its current entry, naming the original. Real links, a sighting date not after today and not before creation, and 1–60 days to comply are required. | `risk 5: …` |
| 6. A lookup miss read as all clear; one design typed two ways | A file check reports a miss loudly and marks superseded matches. Look-alike names (case, spaces and punctuation ignored) and reused evidence files need an explicit confirmation. | `risk 6: …` |

## The rules it implements

Checked 29 December 2026. Every rule, term and citation the page prints is in `assets/rules.js` and nowhere else.

| Rule | What the tool does | Source |
|---|---|---|
| Designs Act, 2000 s.11(1), s.11(2), s.5(6) | India design term: 10 years from the date of registration, which is the application date, plus one 5-year extension (15 in all). | [IP India: Designs Act 2000](https://ipindia.gov.in/the-designs-act-2000); `law_check` (DPIIT, 22 Dec 2026) |
| Designs Act, 2000 s.4 | A design disclosed to the public before filing may not be registrable. Flagged red. | [IP India](https://ipindia.gov.in/the-designs-act-2000) |
| Designs Act, 2000 s.21 | Six-month window, only for a Government-notified exhibition, and only if the Controller was given notice in the prescribed form before the showing (s.21(a)). A general 12-month grace period is only proposed. | [IP India](https://ipindia.gov.in/the-designs-act-2000); [DPIIT concept note, Jan 2026](https://www.dpiit.gov.in/static/uploads/2026/01/791a71ebde47d93b67560f7394be2fec.pdf) |
| Designs Act, 2000 s.22 | Cited in a letter for a registered design in force: piracy of a registered design. | [IP India](https://ipindia.gov.in/the-designs-act-2000) |
| Designs Act, 2000 Form 1 | Named as the application form; fees not printed. | [IP India Form 1](https://ipindia.gov.in/frontend/pdf/design/Form_1.pdf) |
| Copyright Act, 1957 s.15(1) and s.15(2) | No copyright claim for a design registered in India; none for an unregistered design after more than fifty industrial copies; a warning if you are not sure. | [s.15 bare act (advocatekhoj)](https://www.advocatekhoj.com/library/bareacts/copyright/15.php). That page still shows the older "Designs Act, 1911" reference. |
| Copyright Act, 1957: copyright without registration | Copyright in an original artistic work is claimed without registration. **Check current rules**: section numbers for registration and infringement were not checked, so none are printed. | [copyright.gov.in](https://copyright.gov.in/) |
| IP Code (RA 8293) Sec 118.1, 118.2 | Philippine industrial design: 5 years from the filing date, renewable twice by 5 years (15 in all). | [IPOPHL industrial design FAQ](https://www.ipophil.gov.ph/help-and-support/industrial-design/); [RA 8293 (lawphil)](https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html) |
| IP Code Sec 113.1 | Only new or original designs are protected. | [RA 8293 (lawphil)](https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html) |
| IP Code Sec 25.1 applied by Sec 119.1 | Twelve-month window for disclosure by the creator before filing. **Check current rules**: read in the Code as first enacted; later amendments and IPOPHL's design examination rules were not checked. | [RA 8293 (lawphil)](https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html) |
| IP Code Sec 172.2, 177, 191, 216.1 | Copyright from creation; exclusive right to authorise or prevent reproduction; optional registration and deposit; liability for infringement. | [RA 8293 (lawphil)](https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html) |

**The letters are this tool's own wording.** They are not a form prescribed by any law or marketplace. Their layout is defined in one place, `buildLetter` in `assets/kit.js`. Marketplaces usually take complaints through their own IP form: paste the text there. Have a lawyer read a cease-and-desist letter before you send it.

Dates: windows and terms are counted to the day before the anniversary. A day the target month does not have becomes its last day (31 August + 6 months = 28 or 29 February). Confirm exact dates on the register.

## Install and run

A static page: no build, no dependencies, no network calls.

```sh
python3 -m http.server 8137      # then open http://localhost:8137/
node --test                      # core logic tests (Node 20+)
```

## Your data

Everything stays in this browser on this device (localStorage). The portfolio is under one key; your name, business, address and contact for letters are under a second. Anyone who can use this browser profile can read both. It does not sync to other devices. Clearing the browser's site data deletes it, so download the portfolio file after each new entry. The file is named `design-portfolio-<date>.json`, with no names in it. It holds your design names, descriptions and fingerprints, so keep it private until you have filed.

## Scope and accuracy: what it does not do

- It does not prove when you created a design. The chain shows only that entries were not changed after a fingerprint was shared. The dates are your statement and your device's clock. A seal kept by someone else is what ties the record to a date, and this tool cannot check that a seal was really sent.
- It does not store your files, so it cannot tell whether a file was lost. Keep the originals.
- It does not register designs, file anything, check whether a design is new against anything outside your record, or give legal advice. It does not judge whether a copy is close enough to infringe.
- It covers only design registration and copyright in India and the Philippines: no trademarks, GI tags (see the Open MSME GI tag navigator), patents or other countries.
- It does not send letters or track replies, and it does not know any marketplace's complaint form.
- Same-browser only: two tabs of one browser are kept consistent; separate devices are not.
