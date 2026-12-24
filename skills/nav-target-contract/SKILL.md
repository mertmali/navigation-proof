---
name: nav-target-contract
description: Determine whether an internal PDF navigation tab matches a publisher's intended physical destination after a page insertion.
---
# NAV-TARGET: explicit target contract
A resolved internal link can still be wrong. Start with a current publisher-approved page map, defined independently of the link annotations. Use one-based physical page numbers, not printed labels, page names, or the previous revision's index. Resolve each internal destination to a physical page number in the current PDF. For an expected tab on a declared source page, classify a single resolved destination as MATCH only when it equals the approved target; classify a different in-range destination as WRONG_TARGET. A page inserted before the destination shifts physical numbering. Never infer intent from a link being present or from a prior revision. If the current mapping is unavailable, stop and request it instead of marking the artifact safe.
