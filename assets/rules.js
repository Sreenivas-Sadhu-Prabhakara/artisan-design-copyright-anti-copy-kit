/* Every rule, term, window and citation this tool prints or computes with lives in this one file.
 * "verified" means the wording below was read in the source on the date given; false means the page marks it "check current rules".
 * The terms and windows here are counted by kit.js; change them here and nowhere else. */
(function (root) {
  "use strict";
  var RULES = {
    checked: "2026-12-29",
    IN: {
      name: "India",
      office: "the Controller of Designs (Indian Patent Office)",
      designTerm: { firstYears: 10, extraYears: 5, renewals: 1, from: "application date",
        cite: "Designs Act, 2000 s.11(1): copyright in a registered design runs ten years from the date of registration; s.11(2): one extension of five years on application and fee. s.5(6): a design is registered as of the date of the application. Fifteen years in all.",
        url: "https://ipindia.gov.in/the-designs-act-2000", verified: true },
      novelty: { cite: "Designs Act, 2000 s.4: a design that is not new or original, or that has been disclosed to the public anywhere before the filing date, cannot be registered.",
        url: "https://ipindia.gov.in/the-designs-act-2000", verified: true },
      exhibition: { months: 6,
        cite: "Designs Act, 2000 s.21: showing a design at an exhibition the Central Government has notified does not stop registration only if both (a) the exhibitor gave the Controller notice in the prescribed form before showing it, and (b) the application is made within six months of first showing it. There is no general grace period: a post, sale or an ordinary fair is not covered. A general 12-month grace period is only proposed (DPIIT concept note, January 2026).",
        url: "https://ipindia.gov.in/the-designs-act-2000", verified: true },
      proposal: { cite: "DPIIT concept note on the Designs Act (January 2026): proposals only; no Bill or change in force was found on 22 December 2026.",
        url: "https://www.dpiit.gov.in/static/uploads/2026/01/791a71ebde47d93b67560f7394be2fec.pdf", verified: true },
      fifteenOne: { cite: "Copyright Act, 1957 s.15(1): copyright under that Act does not subsist in a design registered under the Designs Act. A registered design is protected by the registration alone, and only for its term.",
        url: "https://www.advocatekhoj.com/library/bareacts/copyright/15.php", verified: true },
      fifty: { cite: "Copyright Act, 1957 s.15(2): copyright in a design that could be registered under the Designs Act but was not ceases once an article carrying it has been reproduced more than fifty times by an industrial process, by the owner or with the owner's licence. Courts have differed on what an industrial process is, so handmade work is a question for your lawyer.",
        url: "https://www.advocatekhoj.com/library/bareacts/copyright/15.php", verified: true },
      copyright: { cite: "Copyright Act, 1957: copyright in an original artistic work (a drawing, painting, motif) exists without registration. Registration with the Copyright Office is optional and is useful evidence. Section numbers for registration and infringement were not checked for this tool.",
        url: "https://copyright.gov.in/", verified: false },
      designForm: { cite: "Designs Act, 2000, Form 1: application for registration of a design, filed with the Indian Patent Office (online at ipindia.gov.in). Check the current fee schedule there.",
        url: "https://ipindia.gov.in/frontend/pdf/design/Form_1.pdf", verified: true },
      piracy: { cite: "Designs Act, 2000 s.22: piracy of a registered design.", url: "https://ipindia.gov.in/the-designs-act-2000", verified: true }
    },
    PH: {
      name: "Philippines",
      office: "the Intellectual Property Office of the Philippines (IPOPHL)",
      designTerm: { firstYears: 5, extraYears: 5, renewals: 2, from: "filing date",
        cite: "IP Code (RA 8293) Sec 118.1: an industrial design registration lasts five years from the filing date; Sec 118.2: renewable for not more than two further five-year periods. Fifteen years in all.",
        url: "https://www.ipophil.gov.ph/help-and-support/industrial-design/", verified: true },
      novelty: { cite: "IP Code (RA 8293) Sec 113.1: only industrial designs that are new or original are protected.",
        url: "https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html", verified: true },
      grace: { months: 12,
        cite: "IP Code (RA 8293) Sec 25.1, applied to industrial designs by Sec 119.1: disclosure by the creator in the twelve months before the filing date does not count against novelty. Read from the Code as first enacted; later amendments and IPOPHL's design examination rules were not checked.",
        url: "https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html", verified: false },
      copyright: { cite: "IP Code (RA 8293) Sec 172.2: works are protected by the sole fact of their creation. Sec 177: the owner's exclusive right to carry out, authorise or prevent reproduction and the other acts listed. Sec 191: registration and deposit (optional; check IPOPHL's current procedure).",
        url: "https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html", verified: true },
      remedies: { cite: "IP Code (RA 8293) Sec 216.1: any person infringing a right protected under the Code is liable.",
        url: "https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html", verified: true },
      designForm: { cite: "File an industrial design application with IPOPHL (online filing at ipophil.gov.ph). Check the current form and fees there.",
        url: "https://www.ipophil.gov.ph/help-and-support/industrial-design/", verified: false }
    }
  };
  if (typeof module === "object" && module.exports) module.exports = RULES; else root.KitRules = RULES;
})(this);
