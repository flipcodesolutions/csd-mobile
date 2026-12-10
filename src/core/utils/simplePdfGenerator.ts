/**
 * Pure-JS A4 PDF 1.4 vector + text builder.
 * Supports filled/stroked boxes, tables, dashed seals, and left/right-aligned text
 * so generated Deal Vouchers and Payment Receipts match the web print layout.
 */

import {
  DA_LOGO_HEIGHT,
  DA_LOGO_JPEG_HEX,
  DA_LOGO_WIDTH,
} from './daLogoHex';

export interface PdfDrawContext {
  addLogo: (x: number, yTop: number, width: number, height: number) => void;
  addRect: (
    x: number,
    yTop: number,
    w: number,
    h: number,
    opts?: { fillRgb?: [number, number, number]; strokeRgb?: [number, number, number]; lineWidth?: number; dashed?: boolean },
  ) => void;
  addLine: (
    x1: number,
    y1Top: number,
    x2: number,
    y2Top: number,
    opts?: { strokeRgb?: [number, number, number]; lineWidth?: number },
  ) => void;
  addText: (
    text: string,
    x: number,
    yTop: number,
    opts?: { size?: number; bold?: boolean; rgb?: [number, number, number]; align?: 'left' | 'right' | 'center'; maxWidthChars?: number },
  ) => void;
}

const escapePdfText = (str: string): string => {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, (ch) => (ch === '₹' ? 'Rs.' : ' '))
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
};

export function createA4PdfDocument(
  renderFn: (ctx: PdfDrawContext, helpers: { pageWidth: number; pageHeight: number }) => void,
): string {
  const pageWidth = 595; // A4 width in pt
  const pageHeight = 842; // A4 height in pt
  const ops: string[] = [];

  // Convert top-down Y (0 = top of page) to PDF bottom-up Y
  const toPdfY = (yTop: number) => pageHeight - yTop;

  const ctx: PdfDrawContext = {
    addLogo: (x, yTop, width, height) => {
      const yBottom = toPdfY(yTop + height);
      ops.push('q');
      ops.push(
        `${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${yBottom.toFixed(2)} cm`,
      );
      ops.push('/Im1 Do');
      ops.push('Q');
    },
    addRect: (x, yTop, w, h, opts = {}) => {
      const yBottom = toPdfY(yTop + h);
      const { fillRgb, strokeRgb, lineWidth = 0.75, dashed = false } = opts;
      ops.push('q');
      ops.push(`${lineWidth} w`);
      if (dashed) ops.push('[3 2] 0 d');
      if (fillRgb) ops.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg`);
      if (strokeRgb) ops.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG`);
      ops.push(`${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
      if (fillRgb && strokeRgb) ops.push('B');
      else if (fillRgb) ops.push('f');
      else ops.push('S');
      ops.push('Q');
    },
    addLine: (x1, y1Top, x2, y2Top, opts = {}) => {
      const { strokeRgb = [0.82, 0.85, 0.89], lineWidth = 0.75 } = opts;
      ops.push('q');
      ops.push(`${lineWidth} w`);
      ops.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG`);
      ops.push(`${x1.toFixed(2)} ${toPdfY(y1Top).toFixed(2)} m ${x2.toFixed(2)} ${toPdfY(y2Top).toFixed(2)} l S`);
      ops.push('Q');
    },
    addText: (text, x, yTop, opts = {}) => {
      const {
        size = 9.5,
        bold = false,
        rgb = [0.06, 0.09, 0.16],
        align = 'left',
        maxWidthChars,
      } = opts;
      let clean = String(text || '');
      if (maxWidthChars && clean.length > maxWidthChars) {
        clean = clean.slice(0, Math.max(1, maxWidthChars - 3)) + '...';
      }
      const escaped = escapePdfText(clean);
      const approxCharWidth = size * 0.52;
      const textWidth = clean.replace(/₹/g, 'Rs.').length * approxCharWidth;

      let drawX = x;
      if (align === 'right') drawX = x - textWidth;
      else if (align === 'center') drawX = x - textWidth / 2;

      const font = bold ? '/F2' : '/F1';
      ops.push('q');
      ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg`);
      ops.push(`BT ${font} ${size} Tf ${drawX.toFixed(2)} ${toPdfY(yTop).toFixed(2)} Td (${escaped}) Tj ET`);
      ops.push('Q');
    },
  };

  renderFn(ctx, { pageWidth, pageHeight });

  const streamBody = ops.join('\n') + '\n';
  const imgStream = `${DA_LOGO_JPEG_HEX}>`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 7 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    `6 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`,
    `7 0 obj\n<< /Type /XObject /Subtype /Image /Width ${DA_LOGO_WIDTH} /Height ${DA_LOGO_HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${imgStream.length} >>\nstream\n${imgStream}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return pdf;
}
