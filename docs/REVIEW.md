# Review (strict judge pass)

Scores before fixes (1-10): Practical application 8 · Analytical insight 8 · Data presentation 7.

Three biggest weaknesses and what I changed:
1. **Results stayed on screen.** A physio needs to hand numbers to a medical team. Added "Download results (CSV)"
   and a print layout on the readiness check.
2. **Jargon for non-technical readers.** "Peak m/min in the hardest window" isn't obvious. Added a "How to read this"
   explainer next to every result, plain-language status chips ("Worst case reached", "Typical, not worst case",
   "Below typical") with the percentage of worst case written out, and a headline sentence naming the biggest gap.
3. **Example and position mismatch, and minutes mix-up.** The default example compared a midfielder against full-back
   norms, and the index mixed tracked and played minutes. Fixed both; the pipeline now stores both kinds of minutes
   and every label says which.

Also: readable chart end labels, mobile navigation, method-page wording on uncertain causes.

Verification: `npm run build` passes; 23 Vitest tests pass (including TypeScript vs Python peak agreement); no keys
or secrets in the repo; references opened (Delaney 2018 record, Taberner 2019 on PMC, SkillCorner repo and licence).
All numbers in the writeup were checked against `data/norms.json` and `data/validation.json`.
