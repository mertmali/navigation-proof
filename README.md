# Navigation Proof
**Navigation Proof Lab · Knolo Open-Source Challenge #294 · Lane 3**
 
A working PDF hyperlink is not necessarily the right hyperlink. A document publisher inserts a page, re-exports the PDF, and accidentally leaves a repeated navigation tab pointing at the old page number. A conventional existence check sees a valid destination; a release check needs the approved target.
 
This standalone example retrieves three original rules from a pinned, local Knolo Knowledge Image, produces and independently checks three redacted receipts, and runs an offline deterministic annotation audit against three *fictional* PDFs. It is a standalone original challenge demonstration, separate from existing projects. No private documents, accounts, credentials or copyrighted media are included.

## See the results
Run the **interactive browser lab** (instructions below). It verifies all three shipped receipts inside the browser with the official Knolo verifier; reads the exact verified rule chunks; audits actual local PDF annotations; shows source, observed and intended pages side by side; and allows a byte-tampering and stale-contract experiment. Uploading a PDF or contract into the lab selects it locally, not onto a server. An audit record can be downloaded. The separate Python/MCP replay provides a second independent checker. Open the fictional PDFs in `fixtures/` if desired; the code never follows links.
 
| Fixture | Declared tabs | Issues | Decision |
|---|---:|---:|---|
| Original, four pages | 9 | 0 | Ready for manual review |
| Corrected revision, five pages | 12 | 0 | Ready for manual review |
| Broken revision, five pages | 12 | 4 | Hold |

The broken fixture includes a valid but incorrect internal jump, a missing annotation, two overlapping links, and an external URI in place of an approved internal destination. A mutated contract demonstrates that a valid rule receipt does not prove a consumer's mapping or implementation is correct.
 
## Reproduce locally (no paid services)
Prerequisites: Python 3.10+ and Node.js 20+. Install the **public, pinned dependencies** into an isolated environment if they are not already installed.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
npm ci --ignore-scripts --no-audit --no-fund
python -m unittest -v
npm run test:lab
python replay.py --out fresh-evidence
npm run build:lab
npm run lab
# Open the localhost URL printed by the server.
```

The Python fixture generator is optional: `python make_fixtures.py` regenerates the invented PDFs and explicit revision contracts. The shipped PDF bytes are the ones audited in `evidence/`.

The replay script uses a new temporary home, mounts a copy of the shipped image with the policy, launches the real stdio MCP server, queries and reads all three rule chunks, exports redacted bundles, verifies and cites each, rejects a byte-modified image, and checks all three PDF fixtures. It does not publish to any registry or connect to a model.

To replay the shipped receipt independently:
```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/target.receipt.json --pack proof/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/target.receipt.json --pack proof/skills.v5
```
Repeat for `ambiguity` and `release`. Actual recorded outputs are included in `evidence/`.

## Pin and provenance
- SHA-256: `29e809d1e59bade59a3b41861869fc1c87d25940b31b87091e372e526351c766`
- stateRoot: `sha256-361243aea29ba65fa3b48d6cf45d9053cbe09c557590cb25583608c7f844a74c`
- Runtime: @knolo/cli 6.2.13, @knolo/box 0.1.4, @knolo/mcp 0.2.6, @knolo/core 6.2.7.
- Original rule sources: `skills/`. Policy and pinned output: `proof/`. The dependency lockfile records the upstream public packages. No dependencies are redistributed in this repository.
- Verified on Linux with Node 24 and Python 3.12. 17 automated tests passed (9 Python and 8 JavaScript); the independent PDF parsers agree on all fixture results; all three real MCP query bundles verified and produced citations; a one-byte tampered image failed verification. A Chromium browser smoke test verified authentic rule text, release decisions, tampering/restoration, local PDF and JSON import, and download.

The receipt proves pinned retrieval integrity and authorization, not the truth of PDF content or the correctness of an applied policy. The explicit current PDF mapping and the measured links must be checked separately. Geometry is deliberately constrained to unrotated US Letter pages; named destinations and unsupported actions are classified as unverified. It is not a general-purpose PDF checker, visual accessibility audit, or legal certification.

**AI disclosure:** OpenAI AI assistance authored, tested and assembled this original submission on behalf of the human entrant, @mertmali. The entrant has authorized the release under Apache-2.0.

License: Apache-2.0. See LICENSE and THIRD_PARTY_NOTICES.md.
