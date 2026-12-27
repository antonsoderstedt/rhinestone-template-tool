# 0151 · Recover Papercraft edits and validate the physical layout

## Decision

Use one local draft per saved model. Remember the last active model with a small pointer and continue reading the earlier single-draft format. Initial rendering, reloading and view changes leave draft storage untouched. A working copy identifies its saved revision. When that revision still matches, restore the draft and offer the saved version. When the revision has advanced, open the saved document and offer the draft as a separate copy.

Before editing or explicitly saving a vault version that differs from the working copy on disk, keep the unopened model as an independent local draft. Check the disk revision again after copying. If the copy fails, preserve the old entry and keep the new edit in this tab with a warning. Reuse an identical parked copy during a retry.

Each unsaved model has its own local key and draftId in the editor address. The Drafts dialog reads the available keys on demand, including both older storage locations. A saved document uses designId instead. Saving retires only the corresponding unchanged local copy after a successful write. New imports get fresh IDs and reopening a draft retains its original ID.

Changing models, loading a recipe, opening a shared link or importing JSON, OBJ, STL or GLB goes through one confirmation when changes are pending. A tab holding a stale draft keeps a temporary recovery copy for that tab and warns the user. Explicit saves compare both the original revision and snapshot and save a conflict under a new ID. Where supported, Web Locks serialize this read and write across Papercraft tabs in the same browser.

Use the same geometry check for desktop, mobile, the settings panel and all three file builders. Validate page margins around parts including tabs, manual position conflicts, the calibration square and the final cut, fold and number strokes. A blocked layout remains editable and can still be saved as a project. Fitting tries whole millimetres by recomputing the pattern and packing, since tab widths stay fixed. The fit control offers a verified size. A different unfolding of a complex model could permit another size. Choosing A3 recomputes the layout too.

## Verification

Run the Papercraft Vitest suite and language checks. In two isolated Chrome tabs reopen a 60 mm saved cube with unsaved 240 mm edits, cancel each type of import, compare the complete stored draft, verify the six disabled production actions on A4, switch to A3 and save competing edits. Physical scoring and cutting remain separate checks.
