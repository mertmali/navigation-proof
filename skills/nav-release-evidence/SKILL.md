---
name: nav-release-evidence
description: Use pinned rule retrieval and a separate deterministic PDF audit together without claiming that the knowledge receipt proves the document correct.
---
# NAV-RELEASE: evidence is not a verdict
Make a release decision from the observed document and explicit expected destinations. HOLD if any expected tab is missing, ambiguous, unverified or goes to a wrong target. Mark READY FOR MANUAL REVIEW only when every declared check matches; this is not a warranty, completeness claim, or substitute for testing the target PDF viewer. Record the synthetic test input digest and rule identifiers with the report. A pinned Knolo receipt verifies that a particular rule was retrieved and the query replayed, not that the reader or audit program applied it correctly. Verify the rule pin separately, run the deterministic checks, compare with an independent expected fixture, and retain known-failure cases. Do not share production PDF contents or private queries as a public demo.
