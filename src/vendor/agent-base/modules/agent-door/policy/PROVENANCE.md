# Policy source provenance

The catalogue, validator and evaluator come from the Platform policy-card
checkout at commit `f68b5acd8e00051e1ecdbeb8fbaec71b36b1627b`, in
`src/business/agent-policy/`. Catalogue 1 retains the original eleven classes.
Catalogue 2 adds the six BZ effect classes and retains the existing money class.

The receiver uses explicit `.ts` import extensions and expands the
`DocumentInvalid` constructor parameter property for Node type stripping.
`SHA256SUMS` records the three ported files.
