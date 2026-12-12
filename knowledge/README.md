# Repair guide library

The assistant searches these guides (`lib/assistant/knowledge.js`) and cites them as `guide:<id>#<section>`, for example `guide:exhaust-smoke#white-smoke`.

## Format

```
---
id: exhaust-smoke                      the citation id (keep it stable)
title: Exhaust smoke (white, black, blue)
systems: engine, fuel, emissions       helps search
vehicles: diesel commercial vehicles   who it is for
status: draft — needs mechanic review  change to "reviewed by <name>, <date>" after review
---
## Section heading                     each "## " section is one search result and one citation
text…
```

Keep sections short (under ~250 words), practical, and in the order a good mechanic would work: safety, symptoms, causes from most to least likely, checks cheapest and quickest first, fixes. Do not put prices here: prices come from the rules and the price list.

## Review

Every guide starts as **draft — needs mechanic review**. A senior mechanic reads it, fixes anything wrong for Indian vehicles and conditions, and changes `status:` to `reviewed by <name>, <date>`. The assistant shows the status next to each citation.
