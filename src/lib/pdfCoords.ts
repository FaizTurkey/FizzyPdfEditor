import type { FontFamily, TextItemInfo } from '@/types';

function detectFontFamily(
  fontName?: string,
  styleFontFamily?: string
): FontFamily {
  const combined = `${fontName || ''} ${styleFontFamily || ''}`.toLowerCase();
  if (combined.includes('mono') || combined.includes('courier')) {
    return 'Courier';
  }
  if (
    combined.includes('sans-serif') ||
    combined.includes('helvetica') ||
    combined.includes('arial')
  ) {
    return 'Helvetica';
  }
  if (
    combined.includes('serif') ||
    combined.includes('times') ||
    combined.includes('roman') ||
    combined.includes('georgia') ||
    combined.includes('garamond')
  ) {
    return 'Times Roman';
  }
  return 'Helvetica';
}

// pdfjs viewport uses a transform; we use Util.transform to get the final matrix
// then derive position. Returns info in unscaled PDF coordinate space.

export function extractTextItems(
  textContent: {
    items: Array<Record<string, unknown>>;
    styles?: Record<string, { fontFamily?: string }>;
  },
  commonObjs?: { has: (name: string) => boolean; get: (name: string) => unknown }
): TextItemInfo[] {
  const items: TextItemInfo[] = [];
  const styles = textContent.styles ?? {};

  for (const raw of textContent.items) {
    const str = raw.str as string | undefined;
    if (str === undefined || str === null) continue;
    if (typeof str !== 'string' || str.trim().length === 0) continue;

    const transform = raw.transform as number[] | undefined;
    if (!transform || transform.length < 6) continue;

    const width = raw.width as number | undefined;
    const height = raw.height as number | undefined;
    const fontHeight = transform[3]; // d component ~ font size scale

    // fontSize = absolute value of d (vertical scale)
    const fontSize = Math.abs(fontHeight);

    // const fontName = raw.fontName as string | undefined;
    // let realFontName = fontName || '';

    // if (fontName && commonObjs?.has?.(fontName)) {
    //   try {
    //     const fontObj = commonObjs.get(fontName) as { name?: string } | undefined;
    //     if (fontObj?.name) {
    //       realFontName = `${realFontName} ${fontObj.name}`;
    //     }
    //   } catch {
    //     // ignore if font object isn't resolved yet
    //   }
    // }
    // // const fontName = raw.fontName as string | undefined;
    // const styleFontFamily = fontName ? styles[fontName]?.fontFamily : undefined;
    // const fontFamily = detectFontFamily(fontName, styleFontFamily);
    // const bold = /bold|black|heavy|demi|semibold|\bbd\b/i.test(fontName || '');
    const fontName = raw.fontName as string | undefined;
    let realFontName = fontName || '';
    let objBold = false;

    if (fontName && commonObjs?.has?.(fontName)) {
      try {
        const fontObj = commonObjs.get(fontName) as
          | { name?: string; bold?: boolean; black?: boolean }
          | undefined;
        if (fontObj?.name) {
          realFontName = `${realFontName} ${fontObj.name}`;
        }
        if (fontObj?.bold || fontObj?.black) {
          objBold = true;
        }
      } catch {
        // ignore if font object isn't resolved yet
      }
    }

    const styleFontFamily = fontName ? styles[fontName]?.fontFamily : undefined;
    const fontFamily = detectFontFamily(realFontName, styleFontFamily);
    const isLikelyBold =
      objBold ||
      /bold|black|heavy|demi|semibold|[-,_]bd\b|\bbd\b/i.test(realFontName) ||
      (str.trim().length > 1 &&
        str.trim() === str.trim().toUpperCase() &&
        /[A-Z]/.test(str) &&
        fontSize >= 10);

    items.push({
      str,
      transform: transform.slice(0, 6),
      width: typeof width === 'number' ? width : 0,
      height: typeof height === 'number' ? Math.abs(height) : fontSize,
      fontSize,
      fontFamily,
      bold:isLikelyBold,
    });
  }
  return items;
}

// Get baseline (x,y) and box for a text item in unscaled PDF space.
// pdfjs transform = [a, b, c, d, e, f] where (e,f) is the text origin (baseline-left).
export function getPdfCoords(item: TextItemInfo): { x: number; y: number } {
  return { x: item.transform[4], y: item.transform[5] };
}

// Convert PDF coords (unscaled, y from bottom) to CSS pixels at given scale,
// given the page height (in unscaled PDF points).
export function pdfToCssX(xPdf: number, scale: number): number {
  return xPdf * scale;
}

export function pdfToCssYTop(yPdfBaseline: number, height: number, pageHeight: number, scale: number): number {
  // baseline y (bottom) -> top in CSS (y from top)
  const yTopPdf = pageHeight - yPdfBaseline; // top of text box in pdf-space (y from bottom)
  // The text box ascends above baseline; we treat height as fontSize. Use baseline as bottom.
  // For overlay, place box so its bottom ~ baseline. top = (pageHeight - baseline) * scale - height*scale
  return (pageHeight - yPdfBaseline) * scale - height * scale;
}

// Convert a hex color #rrggbb to RGB 0..1
export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  return { r, g, b };
}
