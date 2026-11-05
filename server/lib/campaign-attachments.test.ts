import { parseOfficeDocument } from "@agent-native/core/ingestion";
import { zipSync, strToU8 } from "fflate";
import sharp from "sharp";
import { describe, it, expect } from "vitest";

import { inspectCampaignFile } from "./campaign-attachments.js";

const file = (filename: string, data: Buffer) => ({
  filename,
  data,
  size: data.length,
});
describe("Campaign file intake", () => {
  it("accepts a real screenshot and refuses a disguised image", async () => {
    const png = await sharp({
      create: { width: 60, height: 40, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    expect((await inspectCampaignFile(file("post.png", png))).mimeType).toBe(
      "image/png",
    );
    await expect(inspectCampaignFile(file("post.jpg", png))).rejects.toThrow(
      /image/,
    );
    await expect(
      inspectCampaignFile(file("fake.png", Buffer.from("not an image"))),
    ).rejects.toThrow(/image/);
  });
  it("rejects unsupported, empty, oversized, binary text and disguised PDF files", async () => {
    for (const candidate of [
      file("code.html", Buffer.from("html")),
      file("brief.txt", Buffer.alloc(0)),
      file("large.txt", Buffer.alloc(8 * 1024 * 1024 + 1)),
      file("binary.txt", Buffer.from([0, 2, 0])),
      file("fake.pdf", Buffer.from("not PDF")),
    ])
      await expect(inspectCampaignFile(candidate)).rejects.toThrow();
  });
  it("extracts Word requirements through the shared document parser", async () => {
    const data = Buffer.from(
      zipSync({
        "[Content_Types].xml": strToU8(
          '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        ),
        "_rels/.rels": strToU8(
          '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        ),
        "word/document.xml": strToU8(
          '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Use #TeamCoffee and tag @example. Deadline unknown.</w:t></w:r></w:p></w:body></w:document>',
        ),
      }),
    );
    const info = await inspectCampaignFile(file("rules.docx", data));
    const parsed = await parseOfficeDocument({
      data,
      fileName: info.filename,
      mimeType: info.mimeType,
    });
    expect(parsed.text).toContain("#TeamCoffee and tag @example");
  });
  it("rejects Word archives that would expand past the document budget", async () => {
    const data = Buffer.from(
      zipSync({ "word/document.xml": new Uint8Array(25 * 1024 * 1024) }),
    );
    await expect(inspectCampaignFile(file("bomb.docx", data))).rejects.toThrow(
      /too complex/,
    );
  });
  it("extracts selectable requirements from a PDF", async () => {
    const stream =
      "BT /F1 16 Tf 30 150 Td (Include #TeamCoffee in your post.) Tj ET";
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((object, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 6\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, "0")} 00000 n `)
      .join(
        "\n",
      )}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const data = Buffer.from(pdf);
    await inspectCampaignFile(file("rules.pdf", data));
    const parsed = await parseOfficeDocument({
      data,
      fileName: "rules.pdf",
      mimeType: "application/pdf",
    });
    expect(parsed.text).toContain("#TeamCoffee");
  }, 30000);
});
