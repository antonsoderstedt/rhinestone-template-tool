# 0156 · Compare image conversions before adding stones

## Decision

Use the same cropped original, physical dimensions, gap and stone size for the contour and filled silhouette. The comparison buttons render actual placement plans and show their stone counts. Selecting a proposal updates the preview and resets any approval to exceed the stone limit. The chosen treatment, source image and dimensions follow the existing project format.

An estimate of narrow strokes uses twice the foreground area divided by its perimeter. Compare that width in millimetres with the stone pitch. A line art request and the stone budget also inform the recommendation. This estimate only affects the hint. A manual selection remains in force and changing width requires a separate action.

Verify the preview against current settings on insertion. Reject invalid or conflicting holes and require approval for an overrun. Flag a layout larger than one sheet in either dimension so the user can check the split in Production.

## Verification

Exercise the image and import suites, including the approval reset and reopening a fitted image. In Chrome compare a local rectangular fixture at 75 × 25 mm with SS6, switch methods, increase the width by 25 percent and fit to 100 stones. Count the exported SVG circles and compare them with the selected preview. Check both 390 px and 1430 px viewports.
