import { svgStringToPolylines } from '../svg/svgToPolyline';
import { findUnsafeSvgContent } from '../svg/svgImport';

export type AssetUploadValidationCode =
  | 'ok'
  | 'file_too_large'
  | 'not_a_valid_svg'
  | 'no_supported_shapes'
  | 'unsafe_content';

export interface AssetUploadValidationInput {
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
  svgText?: string | null;
  maxSizeBytes?: number;
}

export interface AssetUploadValidationResult {
  valid: boolean;
  code: AssetUploadValidationCode;
  message: string;
}

const UNSAFE_LABELS: Array<[RegExp, string]> = [
  [/<script>/, 'a script'],
  [/<foreignObject>/, 'embedded web content'],
  [/embedded image/, 'an embedded picture'],
  [/entity/, 'entity declarations'],
  [/event handlers/, 'event handlers'],
  [/javascript:/, 'a javascript: link'],
  [/data: URLs/, 'embedded data'],
  [/@import/, 'an @import'],
  [/link to something outside|reference to something outside/, 'a link to something outside the file'],
];

/** The reasons a file is refused, in plain words, and what to do about it. */
export function describeUnsafeSvg(issues: readonly string[]): string {
  let labels = [...new Set(issues.map((issue) => UNSAFE_LABELS.find(([re]) => re.test(issue))?.[1] ?? issue))];
  // an embedded picture is also data and a link: say it once
  if (labels.includes('an embedded picture')) labels = labels.filter((label) => label !== 'embedded data' && label !== 'a link to something outside the file');
  const advice = labels.includes('an embedded picture') || labels.includes('embedded data')
    ? 'Remove the embedded picture (or export the artwork as vector shapes only) and try again.'
    : 'Export the file again as a plain SVG that only has shapes.';
  return `This file cannot be used: it contains ${labels.join(', ')}, which is not allowed for safety. ${advice}`;
}

export const DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES = 5 * 1024 * 1024;

function isSvgAsset(input: AssetUploadValidationInput): boolean {
  const lowerName = input.fileName.toLowerCase();
  return input.mimeType === 'image/svg+xml'
    || lowerName.endsWith('.svg')
    || typeof input.svgText === 'string';
}

export function validateAssetUpload(input: AssetUploadValidationInput): AssetUploadValidationResult {
  const maxSizeBytes = input.maxSizeBytes ?? DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES;
  if (input.sizeBytes > maxSizeBytes) {
    const maxSizeMb = Number((maxSizeBytes / (1024 * 1024)).toFixed(1));
    return {
      valid: false,
      code: 'file_too_large',
      message: `File exceeds the ${maxSizeMb} MB upload size limit.`,
    };
  }

  if (!isSvgAsset(input)) {
    return { valid: true, code: 'ok', message: 'Asset is valid.' };
  }

  const svgText = typeof input.svgText === 'string' ? input.svgText : '';
  if (svgText.trim().length === 0) {
    return {
      valid: false,
      code: 'not_a_valid_svg',
      message: 'Not a valid SVG.',
    };
  }
  if (!/<svg\b/i.test(svgText)) {
    return {
      valid: false,
      code: 'not_a_valid_svg',
      message: 'Not a valid SVG.',
    };
  }

  const unsafe = findUnsafeSvgContent(svgText);
  if (unsafe.length > 0) return { valid: false, code: 'unsafe_content', message: describeUnsafeSvg(unsafe) };

  try {
    const polylines = svgStringToPolylines(svgText);
    if (polylines.length === 0) {
      return {
        valid: false,
        code: 'no_supported_shapes',
        message: 'SVG contains no supported shapes.',
      };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.toLowerCase().includes('no supported svg shapes')) {
      // the reason the importer gives (for example text that has not been converted to outlines) is kept
      const reason = message.replace(/^no supported svg shapes found\.?\s*/i, '').trim();
      return {
        valid: false,
        code: 'no_supported_shapes',
        message: reason ? `SVG contains no supported shapes. ${reason}` : 'SVG contains no supported shapes.',
      };
    }

    return {
      valid: false,
      code: 'not_a_valid_svg',
      message: 'Not a valid SVG.',
    };
  }

  return { valid: true, code: 'ok', message: 'Asset is valid.' };
}
