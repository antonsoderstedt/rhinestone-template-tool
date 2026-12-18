# ADR 0104 – Use Auto O for new Artwork

Accepted for the editor. Physical calibration remains separate.

## Decision

The owner requested the strongest evaluated placement as the working default. Use balanced Auto O with SS6 and SS10 available. O can keep N's drawing or choose a validated row plan. On the same 60 inputs O averaged 78.46% shape agreement and 88.01% even steps. N averaged 78.27% and 87.95%. These are small improvements in digital measures. They do not establish a human preference or guarantee a good cut.

New Artwork sources, including images, gallery picks and SVGs, select Auto at the point where import settings are normalized. The existing editor provides preview, editing, project storage and normal SVG export. The comparison window is a separate working copy of the source and starts with the selected style and available sizes. Local overrides, including recolouring, image preprocessing and manual edits, belong to their respective editor.

The worker and its local fallback call the same planner as the comparison window. The selected drawing passes checks for hole size, spacing and unchanged positions. Hide previous geometry while waiting. A failed placement reports an error. Users can widen the design or choose Classic. Classic retains the earlier setup recommendation, single size, density and fill controls. Existing text, grid, stencil and pre-placed template workflows continue to use their own generators.

## Compatibility and rollback

Store the optional placement and pair in version 1 generator state and saved artwork part settings. Interpret absent placement on restored work as Classic. Saved manual edits remain editable. Auto comparison projects retain their separate version 2 format. The build flag NEXT_PUBLIC_RHINESTONE_AUTO=off restores Classic for new imports and hides the comparison entry. A saved Auto recipe still loads using its selected placement.

Physical cuts and blind visual review remain open. Existing export gates, calibration labels and material profiles apply. Keep private libraries on the access-protected deployment only.
