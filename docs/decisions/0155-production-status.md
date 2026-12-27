# 0155 · Share production status across studios

## Decision

Use three explicit outcomes for material workflows. A blocking issue identifies missing or invalid geometry. A trial warns of an outstanding production step. Ready to export indicates the current digital checks pass. Only a physical test can verify the real combination of machine, stock and garment.

Each studio evaluates its own geometry. HTV checks visible cut contours and material settings. Papercraft checks the selected outputs against actual sheet boundaries. The garment planner reports its measured plan. Combined export requires current sources and separate valid sheets for each material. The Rhinestone editor retains its own detailed calibration, hole and readback checks.

A shared component exposes a labelled status and explanation in React studios. The global navigation requests the current status and scopes it to the route. Derive export gating and the visible message from the same preflight in the relevant studio. Avoid persistent cross-project approval flags.

## Verification

Use the HTV and Papercraft output tests and the browser tests for file export, invalid geometry, calibration, changing projects, press order and oversized sheets. Read back vector dimensions from the actual downloads. Check that a trial kit is labelled and a blocked layout cannot produce a cut package.
