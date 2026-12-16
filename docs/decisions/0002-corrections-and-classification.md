# Classification and correction semantics

Decision recorded December 13, 2026.

## Classification precedence

The current resolver implements explicit user corrections, confirmed entries, exact app mappings, an event's supplied generic category, and unclassified time in that order. Confirmed entries that override differing observations retain the existing needs-review indicator. Confidence is metadata; a high confidence value never overrides an explicit user decision.

Context-aware suggestions are deferred until their inputs, consent boundaries and user-visible explanation are designed. Generic app categories are accepted through `ActivityEvent.categoryId`, but an automatic app/category catalog is deferred. The app must not infer whether a browser/editor session was work, learning or entertainment from app identity alone. No missing precedence level is silently filled with an AI guess.

## Corrections and split or merge

Raw events are immutable evidence. A relabel is a `classify` correction over a half-open range. It affects attribution for that range and does not move raw event boundaries. A `suppress` correction has a null category and hides primary and secondary attribution for its range; it does not prove a replacement activity.

A split UI action will create two adjacent range corrections with independently chosen categories, committed as a single revision-checked command group. A merge action will require contiguous blocks, explicit selection of a resulting category, and preservation of all provenance. Gaps cannot be bridged and overlapping elapsed time cannot be added. The command layer must support atomic undo of the group. This command-group API and UI are not implemented yet; existing single-correction commands remain unchanged.

The resolver may merge adjacent equivalent blocks after attribution. Persistent visual splits with identical categories require a separate presentation-boundary model before the split UI ships; do not claim current relabel corrections preserve such a marker. Resizing likewise needs explicit range corrections and preview of displaced activity, rather than editing captured evidence in place.

## Confidence and compatibility

Events may include a finite confidence value from zero to one. It describes source/classification certainty, not personal value. New manual logs write one; legacy records without the field retain unknown confidence. Older backups remain readable without fabricating confidence. A supplied confidence value does not turn observed activity into user-confirmed activity.

The new Budget, Review, Report, ShareExport and SourceConnection schemas are domain contracts, not implemented cloud endpoints. Reports conserve elapsed time including an unclassified row. Share exports contain only selected category IDs and formatting options; raw activity, locations, tokens and public URLs are excluded. Weekly budget capacity must additionally be checked against the actual local week at the application layer.
