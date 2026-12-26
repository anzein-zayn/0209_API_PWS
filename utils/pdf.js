// Generator PDF teks minimal (pengganti pdf_sederhana() PHP, tanpa library).
// Mendukung banyak halaman, 40 baris per halaman.

function cleanLine(s) {
  return String(s ?? "")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .slice(0, 110);
}

function pageStream(lines, isFirst, title) {
  const out = [];
  let y = 780;
  if (isFirst) {
    out.push(`BT /F1 14 Tf 50 ${y} Td 18 TL`);
    out.push(`(${cleanLine(title)}) Tj`);
    y -= 36;
  }
  out.push(`BT /F1 11 Tf 50 ${y} Td 16 TL`);
  for (const line of lines) out.push(`(${cleanLine(line)}) Tj T*`);
  out.push("ET");
  return out.join("\n");
}

function generatePdf(title, lines) {
  const perPage = 40;
  const pages = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (pages.length === 0) pages.push([]);

  // Objek: 1 catalog, 2 pages, lalu per halaman: page + content, terakhir font.
  const objects = [];
  const pageObjNums = pages.map((_, i) => 3 + i * 2);
  const fontObjNum = 3 + pages.length * 2;

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageObjNums.join(" ")}] /Count ${pages.length} >>`;
  pages.forEach((pageLines, i) => {
    const pageNum = pageObjNums[i];
    const contentNum = pageNum + 1;
    objects[pageNum] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
      `/Contents ${contentNum} 0 R /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> >>`;
    const stream = pageStream(pageLines, i === 0, title);
    objects[contentNum] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`;
  });
  objects[fontObjNum] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let n = 1; n <= fontObjNum; n++) {
    offsets[n] = Buffer.byteLength(pdf, "latin1");
    pdf += `${n} 0 obj\n${objects[n]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${fontObjNum + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= fontObjNum; n++) {
    pdf += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${fontObjNum + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

module.exports = { generatePdf };
