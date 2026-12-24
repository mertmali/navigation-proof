---
name: nav-ambiguity-gate
description: Classify missing, overlapping, external and unresolved annotation links for a PDF navigation release audit.
---
# NAV-AMBIG: ambiguity gate
A tab is a publisher-declared region on a source page. Examine all link annotations intersecting that region using the same coordinate system; do not activate any link. No matching annotation is MISSING. More than one significant overlap is AMBIGUOUS even if candidates target the same page (a viewer may choose a different hotspot). Exactly one annotation that does not resolve to an internal physical page is UNVERIFIED; external URIs, unsupported actions and corrupt destinations remain unverified. Only a single matching internal link can reach the target comparison. In this example significant overlap is intersection-over-union at least 0.6. A separate visual check is still necessary when shapes, rotations or layout differ.
