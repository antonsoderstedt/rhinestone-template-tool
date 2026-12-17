/**
 * Public API for the rhinestone engine.
 *
 * Import from this file — do not import directly from sub-modules.
 *
 * Engine rules:
 * - All coordinates and measurements are in millimeters.
 * - All functions are pure and deterministic.
 * - No DOM, no network, no randomness.
 */

// Types
export type {
  StoneSizeId,
  Unit,
  Point,
  Circle,
  Stone,
  StoneSizeProfile,
  HolePreset,
  MaterialProfile,
  MachineRecommendation,
  RhinestoneTemplate,
  CutShape,
  ExportOptions,
} from './types/index';

// Stone size profiles
export {
  STONE_SIZE_PROFILES,
  getStoneSizeProfile,
  assertStoneSizeProfile,
} from './profiles/stoneSizes';

// Material profiles
export {
  MATERIAL_PROFILES,
  MAGIC_FLOCK_HOLE_PRESETS,
  MAGIC_FLOCK_CRICUT_MAKER_3_RECOMMENDATION,
  MAGIC_FLOCK_CRICUT_MAKER_PROFILE,
  getMaterialProfile,
  getDefaultMaterialProfile,
  getHolePreset,
  getRecommendedHoleDiameter,
  getRecommendedCenterDistance,
} from './profiles/materialProfiles';

// Geometry utilities
export { distanceBetweenPoints } from './geometry/distance';
export { circleCenterDistance, circleDiameter, circleToStoneCircle } from './geometry/circle';
export type { Bounds } from './geometry/bounds';
export { calculateBounds, expandBounds, isCircleInsideBounds } from './geometry/bounds';
export { circlesOverlap, findOverlappingCirclePairs, hasCircleCollisions } from './geometry/collision';
export { roundMm } from './geometry/rounding';

// SVG export
export { createBasicSvgExport, pieceOfStone } from './export/svgExport';
export { createDxfExport, createEpsExport } from './export/vectorExport';
export { createZip, crc32 } from './export/zipStore';
export type { ZipEntry } from './export/zipStore';
export type { VectorExportOptions } from './export/vectorExport';

// Raster artwork / SVG alphabet generation
export type {
  RasterArtworkImageData,
  CreateRasterArtworkTemplateOptions,
  RasterArtworkTemplateResult,
} from './image/rasterArtworkTemplate';
export { createRasterArtworkTemplate } from './image/rasterArtworkTemplate';
export type {
  SvgAlphabetCharacterClass,
  SvgAlphabetCombinedSource,
  SvgAlphabetId,
  SvgAlphabetCategory,
  SvgAlphabetStyle,
  SvgAlphabetDefinition,
} from './svgAlphabet/svgAlphabetRegistry';
export {
  DEFAULT_SVG_ALPHABET_ID,
  SVG_ALPHABET_REGISTRY,
  listSvgAlphabets,
  getSvgAlphabetDefinition,
  isKnownSvgAlphabetId,
} from './svgAlphabet/svgAlphabetRegistry';
export type { SvgAlphabetGlyphLoader } from './svgAlphabet/svgAlphabetTemplate';
export { createSvgAlphabetTemplate } from './svgAlphabet/svgAlphabetTemplate';
export { defaultSvgAlphabetGlyphLoader, clearSvgAlphabetGlyphCacheForTests } from './svgAlphabet/svgAlphabetLoader';
export type { TraceableImageData, ImageTraceOptions, ImageTraceResult } from './imageTrace/imageTrace';
export { traceImageSilhouette } from './imageTrace/imageTrace';

// Calibration
export type { CalibrationSheetOptions } from './calibration/calibrationSheet';
export {
  createCalibrationSheet,
  createDefaultMagicFlockCalibrationSheet,
} from './calibration/calibrationSheet';
export type {
  CalibratedHoleSizeOverride,
  CalibrationOverrideSet,
  CreateCalibrationOverrideSetInput,
} from './calibration/calibrationOverrides';
export {
  createCalibrationOverrideSet,
  getCalibratedHoleDiameter,
  applyCalibrationOverridesToTemplate,
} from './calibration/calibrationOverrides';
export {
  getCalibrationSeries,
  isHolePresetProvisional,
  getMinimumEdgeSpacingMm,
  getMinimumCenterDistance,
} from './profiles/materialProfiles';

// Template creation
export type { CreateRhinestoneTemplateInput } from './template/createTemplate';
export { createRhinestoneTemplate } from './template/createTemplate';
export type { CreateStoneGridTemplateOptions } from './template/gridTemplate';
export { createStoneGridTemplate } from './template/gridTemplate';

// Template validation
export type {
  TemplateValidationSeverity,
  TemplateValidationIssue,
  TemplateValidationResult,
  TemplateValidationOptions,
} from './validation/templateValidation';
export { validateRhinestoneTemplate } from './validation/templateValidation';

// Text — dot matrix (Text v1 + Layout v2)
export type { DotMatrixGlyph } from './text/dotMatrixFont';
export {
  DOT_MATRIX_5X7_FONT,
  SUPPORTED_DOT_MATRIX_CHARACTERS,
  getDotMatrixGlyph,
} from './text/dotMatrixFont';
export type { CreateDotMatrixTextTemplateOptions } from './text/textTemplate';
export { createDotMatrixTextTemplate } from './text/textTemplate';
export type { TextLayoutBounds, TextAlign } from './text/textLayout';
export {
  GLYPH_COLUMNS,
  GLYPH_ROWS,
  calculateDotMatrixTextLayoutBounds,
  alignDotMatrixLine,
  computeTextScaleFactors,
  scaleDotMatrixTextPoints,
} from './text/textLayout';

// Path / polyline (SVG/logo foundation v1)
export type { PolylinePoint, Polyline } from './path/polyline';
export {
  getPolylineLength,
  samplePolylineBySpacing,
  normalizePolylineInput,
} from './path/polyline';
export type { CreatePolylineRhinestoneTemplateOptions } from './path/pathTemplate';
export { createPolylineRhinestoneTemplate } from './path/pathTemplate';
export type { PolylineCleanupOptions } from './path/polylineCleanup';
export {
  cleanupPolyline,
  cleanupPolylines,
  removeDuplicatePolylinePoints,
  removeShortPolylineSegments,
  simplifyPolyline,
  removeTinyPolylines,
} from './path/polylineCleanup';

// SVG upload (v2 — curves + transforms, no raw SVG rendering)
export type { ParsedSvgElement, SvgSafetyResult } from './svg/svgParser';
export {
  parseSvgAttributes,
  validateSafeSvgInput,
  extractSvgElements,
} from './svg/svgParser';
export type { SvgToPolylineOptions } from './svg/svgToPolyline';
export { svgStringToPolylines } from './svg/svgToPolyline';
export type { SvgViewBox, SvgRootAttributes } from './svg/svgUnits';
export { parseSvgViewBox, getSvgRootAttributes } from './svg/svgUnits';
export { suggestSvgUploadMode } from './svg/svgParser';

// Physical size controls
export type { PolylineBounds, ScalePolylinesToFitOptions } from './sizing/scalePolylines';
export {
  calculatePolylineBounds,
  scalePolylinesToWidth,
  scalePolylinesToHeight,
  scalePolylinesToFit,
} from './sizing/scalePolylines';
export type { TemplatePhysicalSize } from './sizing/templateSizing';
export {
  getTemplateStoneBounds,
  getTemplatePhysicalSize,
  estimateTemplatePhysicalSizeFromStones,
} from './sizing/templateSizing';

// Mat fit (Cricut mats) and fit-to-mat scaling
export type { MatFit, MatFitStatus, MatId, MatArea, FitToMatResult } from './sizing/matFit';
export {
  CRICUT_MAT_12X12_USABLE_MM,
  CRICUT_MAT_12X24_USABLE_MM,
  HIGH_STONE_COUNT_THRESHOLD,
  MAT_AREAS,
  MAT_LABELS,
  getMatFit,
  getFitToMatScale,
} from './sizing/matFit';

// Stone usage / cost estimate
export { DEFAULT_CUT_TIME_SETTINGS, describeCutTime, estimateCutTime, sweepLengthMm } from './estimate/cutTime';
export type { CutTimeEstimate, CutTimeSettings, CutTimeStone } from './estimate/cutTime';
export { createJobQuote, DEFAULT_JOB_QUOTE_SETTINGS } from './estimate/jobQuote';
export type { JobQuote, JobQuoteSettings } from './estimate/jobQuote';
export { createOrderList, orderListText } from './estimate/orderList';
export type { OrderStone, OrderListOptions, OrderLine, OrderList } from './estimate/orderList';
export type { StoneUsageInput, StoneUsageOptions, StoneUsageLine, StoneUsageEstimate } from './estimate/stoneEstimate';
export {
  STONES_PER_GROSS,
  DEFAULT_WASTE_PERCENT,
  MAX_WASTE_PERCENT,
  estimateStoneUsage,
} from './estimate/stoneEstimate';

// Splitting a design across several cutting mats
export type { SplitMat, SplitOptions, DesignPart, SplitPlan } from './split/splitForMat';
export { planSplitForMat, buildPartTemplate } from './split/splitForMat';

// Artwork quality measurement
export type { QualityStone, ArtworkQualityOptions, ArtworkQuality } from './quality/artworkQuality';
export { measureArtworkQuality, measureMaskQuality, rasterizeSilhouette } from './quality/artworkQuality';
export type { MaskQualityInput } from './quality/artworkQuality';

// SVG artwork import and the row-based artwork layout
export type { ImportedShape, SvgImportResult, SvgImportOptions } from './svg/svgImport';
export { importSvgArtwork, findUnsafeSvgContent } from './svg/svgImport';
export type { ArtworkLook, CreateArtworkTemplateOptions, ArtworkTemplateResult } from './artwork/artworkTemplate';
export { createArtworkTemplate } from './artwork/artworkTemplate';
export type { InteriorPattern } from './artwork/interiorPattern';
export { INTERIOR_PATTERNS } from './artwork/interiorPattern';
export type { ArtworkLayer, ArtworkLayers, BuildLayersOptions, PlacedShape } from './artwork/layers';
export { buildArtworkLayers } from './artwork/layers';
export type { RasterImage, RasterLayersOptions } from './artwork/rasterLayers';
export { buildRasterLayers } from './artwork/rasterLayers';
export type { FeasibilityReport, FeasibilityVerdict, StoneSizeFeasibility, FeasibilityOptions } from './artwork/feasibility';
export { analyseFeasibility } from './artwork/feasibility';
export { chooseArtworkSize, STONE_SIZES_SMALL_TO_LARGE } from './artwork/autoSize';
export type { AutoSize, AutoSizeOptions } from './artwork/autoSize';
export { recommendSetup, defaultEdgeStoneSize } from './artwork/recommend';
export type { ArtworkSetup } from './artwork/recommend';

// Spacing / density controls
export type { DensityPreset, GetDensitySpacingOptions, DensitySpacingResult } from './spacing/density';
export { getDensitySpacing, getDensityPresetOptions, minimumCentreDistance, clampCustomSpacing } from './spacing/density';
export type { ResolveStoneSpacingOptions, ResolveStoneSpacingStrategy } from './spacing/resolveStoneSpacing';
export { resolveStoneSpacing } from './spacing/resolveStoneSpacing';
export type { AutoFixSpacingOptions, AutoFixSpacingResult } from './spacing/autoFix';
export { autoFixSpacing } from './spacing/autoFix';
export type { ThinStonesOptions, ThinStonesResult, EnlargeToCuttableResult } from './spacing/thinStones';
export { thinStonesToSpacing, hasOverlappingStones, enlargeToCuttableSpacing } from './spacing/thinStones';

// Export readiness / Cricut QA
export type {
  ExportReadinessSeverity,
  ExportReadinessIssue,
  ExportReadinessSummary,
  ExportReadinessResult,
  ExportReadinessOptions,
} from './exportQa/exportReadiness';
export { checkExportReadiness, TEXT_LABELS_NOT_CRICUT_SAFE_MESSAGE } from './exportQa/exportReadiness';

// Cricut Test Pack
export type { CricutTestPackOptions, CricutTestPackItem, CricutTestPack } from './testPack/cricutTestPack';
export { createCricutTestPack } from './testPack/cricutTestPack';

// Font Outline Text (Font Outline Foundation v1)
// Real TTF/OTF parsing is deferred — uses built-in vector-outline glyphs only.
export type { VectorGlyph, VectorFont } from './textOutline/vectorFont';
export {
  BUILT_IN_VECTOR_FONT,
  SUPPORTED_VECTOR_FONT_CHARACTERS,
  getVectorGlyph,
} from './textOutline/vectorFont';
export type { OutlineFontCategory, OutlineFontDefinition, OutlineFontId } from './textOutline/fontRegistry';
export {
  OUTLINE_FONT_REGISTRY,
  DEFAULT_OUTLINE_FONT_ID,
  LEGACY_OUTLINE_FONT_ID,
  listOutlineFonts,
  getOutlineFontDefinition,
  getPreferredTextCoverageMode,
  getSupportedTextCoverageModes,
  isKnownOutlineFontId,
  isAvailableOutlineFontId,
  getOutlineFontFaceCss,
} from './textOutline/fontRegistry';
export type { LoadOutlineFontOptions } from './textOutline/fontLoader';
export { loadOutlineFont, findUnsupportedCharacters, clearOutlineFontCacheForTests, listCachedFontIds } from './textOutline/fontLoader';
export type { FontInspection, FontIssue, FontIssueCode } from './textOutline/fontInspection';
export { inspectFontBytes, repairFontBytes } from './textOutline/fontInspection';
export type { OutlineTextAlign, OutlineTextStyle, CreateOutlineTextTemplateOptions } from './textOutline/outlineTextTemplate';
export { createOutlineTextTemplate, createOutlineTextTemplateAsync, createOutlineTextOutlinesAsync } from './textOutline/outlineTextTemplate';
export type { OpenTypeTextLayoutOptions } from './textOutline/openTypeGeometry';
export { layoutTextToOpenTypePolylines } from './textOutline/openTypeGeometry';

// Generator capability foundation
export type {
  DesignSource,
  CoverageMode,
  PlacementPattern,
  StyleTreatment,
  GeneratorCapabilityProfile,
} from './generator/capabilities';
export {
  IMPLEMENTED_GENERATOR_CAPABILITIES,
  getGeneratorCapabilityProfile,
  listImplementedCoverageModes,
  listImplementedFillPatterns,
} from './generator/capabilities';

// Template library foundation
export type {
  TemplateLibraryCategory,
  TemplateSnapshot,
  TemplateLibraryEntry,
  TemplateLibraryRecord,
} from './templateLibrary/model';
export { deepCloneProjectSnapshot, createTemplateLibraryEntry } from './templateLibrary/model';
export type { TemplateLibraryRepository } from './templateLibrary/repository';
export { LocalStorageTemplateLibraryRepository, InMemoryTemplateLibraryRepository } from './templateLibrary/repository';

// Fill Mode v1 — outline, fill, outline-fill
export type { FillPattern, PolygonFillOptions, PolygonBounds } from './fill/polygonFill';
export {
  pointInPolygon,
  calculatePolygonBounds,
  generateFillPointsForClosedPolyline,
  generateFillPointsForClosedPolylines,
} from './fill/polygonFill';
export type {
  TemplateFillMode,
  TemplateCoverageMode,
  ContourCoverageSettings,
  CreatePolylineFilledRhinestoneTemplateOptions,
} from './fill/fillTemplate';
export { createPolylineFilledRhinestoneTemplate } from './fill/fillTemplate';
export type { FillPlacementPattern, RadialPlacementSettings } from './fill/placementPatterns';
export { generatePlacedFillStones } from './fill/placementPatterns';
export type { ContourDirection, ContourCoverageOptions } from './fill/contourPlacement';
export { createContourRhinestoneTemplate } from './fill/contourPlacement';

// Asset library upload validation
export type {
  AssetUploadValidationCode,
  AssetUploadValidationInput,
  AssetUploadValidationResult,
} from './assetLibrary/assetUploadValidation';
export {
  DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES,
  validateAssetUpload,
} from './assetLibrary/assetUploadValidation';

// Manual Stone Editor
export type {
  TemplateEditOperationType,
  TemplateEditOperation,
  TemplateEditHistory,
  TemplateEditorOptions,
  CreateStoneAtPointOptions,
} from './editor/templateEditor';
export {
  createEditHistory,
  commitEditedTemplate,
  undoEdit,
  redoEdit,
  findStoneById,
  generateManualStoneId,
  addStoneToTemplate,
  removeStoneFromTemplate,
  applyTemplateEditOperation,
  createStoneAtPoint,
} from './editor/templateEditor';

// Project save / load (schema v1)
export type {
  GeneratorId,
  PolylineDemoShape,
  OutlineTextProjectState,
  DotMatrixTextProjectState,
  ManualGridProjectState,
  PolylineLogoProjectState,
  SvgUploadProjectState,
  SavedStone,
  EditableTemplateState,
  ManualEditorProjectState,
  RhinestoneFontProjectState,
  TemplateImportProjectState,
  GeneratorProjectState,
  RhinestoneProjectFile,
  SavedPart,
} from './project/projectFormat';
export {
  parseRhinestoneProject,
  serializeRhinestoneProject,
} from './project/projectFormat';

// Rhinestone Font System
export type { RhinestoneFontId, RhinestoneFontCategory, RhinestoneFontDefinition } from './rhinestoneFont/rhinestoneFontRegistry';
export {
  TRW_CLEAN_STONE_FONT_ID,
  DEFAULT_RHINESTONE_FONT_ID,
  RHINESTONE_FONT_REGISTRY,
  getRhinestoneFontDefinition,
  getPreferredRhinestoneFontStoneSize,
  isKnownRhinestoneFontId,
  listRhinestoneFonts,
  getSupportedRhinestoneFontStoneSizes,
} from './rhinestoneFont/rhinestoneFontRegistry';
export type { LoadedRhinestoneFont } from './rhinestoneFont/rhinestoneFontLoader';
export {
  loadRhinestoneFont,
  clearRhinestoneFontCacheForTests,
  listCachedRhinestoneFontIds,
} from './rhinestoneFont/rhinestoneFontLoader';
export type {
  GlyphStone,
  ExtractedGlyphStones,
  RhinestoneFontTextLayout,
  RhinestoneFontTextOptions,
} from './rhinestoneFont/glyphExtraction';
export {
  TRW_STONE_SIZE_CALIBRATION,
  extractStonesFromGlyph,
  layoutRhinestoneFontText,
  measureNativeStoneDiameterFontUnits,
} from './rhinestoneFont/glyphExtraction';
export type {
  CreateRhinestoneFontTemplateOptions,
  RhinestoneFontTemplateResult,
} from './rhinestoneFont/rhinestoneFontTemplate';
export { createRhinestoneFontTemplate } from './rhinestoneFont/rhinestoneFontTemplate';

// Template Import
export type { ImportedStone, TemplateImportResult, TemplateImportOptions } from './templateImport/templateImport';
export { estimateStoneSizeId, importRhinestoneTemplate } from './templateImport/templateImport';
export type { CreateImportedTemplateOptions, ImportedTemplateResult } from './templateImport/importedTemplate';
export { createImportedTemplate } from './templateImport/importedTemplate';

export type { LetterStencilSource, StencilLayoutMode, CreateLetterStencilOptions, LetterStencilCardMetadata, LetterStencilResult } from './letterStencil/letterStencilTemplate';
export { createLetterStencilTemplate } from './letterStencil/letterStencilTemplate';

export { createAllOverTemplate, ALL_OVER_PATTERNS, ALL_OVER_MAX_STONES } from './allOver/allOverTemplate';
export { FIT_TOLERANCE_MM, SEAMLESS_PATTERNS, isSeamlessPattern, seamlessTile } from './allOver/seamless';
export type { SeamlessPattern, SeamlessTile } from './allOver/seamless';
export { MOTIFS, MOTIF_IDS, motifStones } from './allOver/motifs';
export type { MotifId, MotifLayout, MotifFill } from './allOver/motifs';
export { resolveAllOverSpacing, applyAccents } from './allOver/allOverTemplate';
export { PATTERN_PRESETS, PATTERN_CATEGORIES, PATTERN_DENSITIES, PATTERN_DENSITY_FACTORS, PATTERN_SHEETS, accentSizeFor, resolvePatternPreset } from './allOver/patternLibrary';
export { ZODIAC_SIGN_IDS, addZodiacSymbolAbove, zodiacSignOfText } from './allOver/zodiacSign';
export { PATTERN_PACK_SIZES, buildPatternPack } from './allOver/patternPack';
export type { PatternPackEntry, PatternPackRequest } from './allOver/patternPack';
export type { PatternPreset, PatternCategory, PatternDensity, ResolvedPatternPreset } from './allOver/patternLibrary';
export type { AllOverPattern, AllOverStyle, AllOverFadeFrom, CreateAllOverTemplateOptions } from './allOver/allOverTemplate';

export { withBasePath } from './deploy/basePath';
export { setFontCatalog, getFontCatalogRevision, subscribeFontCatalog, resolveFontAlias, isLegacyLibraryCopy, type FontCatalogFont } from './textOutline/fontRegistry';
export { compactFromStones, compactStoneCount, compactToSvg, compactToDots, type CompactDesign, type CompactDots } from './templateImport/compactDesign';

// Garment zones (ADR 0072)
export { arcBand, distanceToPolygonEdge, polygonArea, polygonBounds } from './garment/polygon';
export type { CornerBounds } from './garment/polygon';
export { GARMENTS, GARMENT_SIZES, getGarment, getZoneShape, mirrorShape, shapeWithOwnMeasures } from './garment/garments';
export type { AvoidArea, GarmentDefinition, GarmentId, GarmentSize, GarmentZone, ZoneShape } from './garment/garments';
export { fillZone } from './garment/fillZone';
export { AREA_SHAPES, AREA_SHAPE_IDS, areaZoneShape } from './garment/areaShapes';
export type { AreaShape } from './garment/areaShapes';
export type { FadeFrom, FillZoneOptions, ZoneFill } from './garment/fillZone';

// Repeatable sheets (ADR 0072)
export { createRepeatableSheet, checkSheetSeam, seamAcrossJoin, repeatSheet, READY_SHEETS, SHEET_PATTERNS, DEFAULT_SHEET_MM, MAX_SHEET_MM } from './sheet/repeatableSheet';
export type { CreateSheetOptions, RepeatableSheet, SheetPattern, SeamCheck, JoinSide, RepeatedSheets, ReadySheet } from './sheet/repeatableSheet';

// Sheets laid out on a garment zone, counts (ADR 0072, step 3)
export { layoutSheetsOnZone, findFewestPresses, turnSheet, checkTurnedSeam, tileSheetPoints, countGarment, countSizeRun, packsFor, ZONE_PIECES, STONES_PER_PACK, DEFAULT_SPARE_SHARE } from './garment/sheetLayout';
export type { FewestPresses, TurnedSeamCheck, SheetLayout, SheetLayoutOptions, SheetPress, ZoneCount, GarmentCount, SizeRunCount } from './garment/sheetLayout';

// Cutting file and mirror image of a sheet (ADR 0072, step 4)
export { createSheetCuttingTemplate, createSheetCuttingSvg, sheetFileName, mirrorSheet, mirrorLayout } from './sheet/sheetCuttingFile';
export type { SheetCuttingFileOptions } from './sheet/sheetCuttingFile';

// Mirror / rotate a selection of stones
export { mirrorSelection, rotateSelection } from './editor/selectionTransform';
export type { TransformableStone, SelectionTransformResult, SelectionTransformOptions, MirrorAxis } from './editor/selectionTransform';

// Even out the spacing of a selection
export { evenOutSelection } from './editor/evenOutSelection';
export type { EvenOutStone, EvenOutOptions, EvenOutResult } from './editor/evenOutSelection';

// True-size PDF
export { createTrueSizePdf, readSvgCircles, colourLegendOf, PDF_CHECK_SQUARE_MM } from './export/pdfExport';

// Fill the gaps inside a selection
export { fillGapsInSelection } from './editor/fillGaps';
export type { GapStone, FillGapsOptions, FillGapsResult } from './editor/fillGaps';
export { snapSelectionToRows } from './editor/snapToRows';
export type { SnapRowStone, SnapToRowsOptions, SnapToRowsResult } from './editor/snapToRows';
