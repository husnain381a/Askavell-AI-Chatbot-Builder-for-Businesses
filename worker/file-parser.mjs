import { parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";
import { parse } from "csv-parse/sync";
import { getDocumentProxy, extractText } from "unpdf";
import mammoth from "mammoth";
import yauzl from "yauzl";

const pdfAssets = import.meta.resolve("pdfjs-dist/package.json");
const pdfResource = (path) => fileURLToPath(new URL(path, pdfAssets)).replaceAll("\\", "/");

const fail = (code) => {
  throw new Error(code);
};
const clean = (text) =>
  text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
const bodyOf = (value, info = {}) => ({ body: clean(value), ...info });

async function checkDocx(buffer) {
  if (!buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])))
    fail("invalid_file");
  await new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      { lazyEntries: true, validateEntrySizes: true },
      (error, archive) => {
        if (error || !archive) {
          reject(new Error("invalid_file"));
          return;
        }
        let total = 0;
        let actual = 0;
        let doc = false;
        let manifest = false;
        const names = new Set();
        archive.on("error", () => reject(new Error("invalid_file")));
        archive.on("entry", (entry) => {
          total += entry.uncompressedSize;
          if (
            names.has(entry.fileName) ||
            names.size >= 800 ||
            entry.generalPurposeBitFlag & 1 ||
            entry.uncompressedSize > 12_000_000 ||
            total > 32_000_000
          ) {
            archive.close();
            reject(
              new Error(total > 32_000_000 ? "size_limit" : "invalid_file"),
            );
            return;
          }
          names.add(entry.fileName);
          doc ||= entry.fileName === "word/document.xml";
          manifest ||= entry.fileName === "[Content_Types].xml";
          archive.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) {
              archive.close();
              reject(new Error("invalid_file"));
              return;
            }
            stream.on("data", (chunk) => {
              actual += chunk.length;
              if (actual > 32_000_000) {
                stream.destroy();
                archive.close();
                reject(new Error("size_limit"));
              }
            });
            stream.on("error", () => {
              archive.close();
              reject(new Error("invalid_file"));
            });
            stream.on("end", () => archive.readEntry());
          });
        });
        archive.on("end", () =>
          doc && manifest ? resolve() : reject(new Error("invalid_file")),
        );
        archive.readEntry();
      },
    );
  });
}
function parseHtml(html, ignoreChrome) {
  const $ = load(html);
  const title = clean($("title").first().text());
  const canonical = ignoreChrome ? $("link[rel=canonical]").first().attr("href") : undefined;
  if (ignoreChrome) {
    $(
      "script,style,template,noscript,iframe,svg,canvas,form,nav,footer,aside,[hidden],[aria-hidden=true]",
    ).remove();
    if (!$("main,article,[role=main]").length) $("header").remove();
  }
  const root = $("main,[role=main]").first().length
    ? $("main,[role=main]").first()
    : $("body");
  let heading = "";
  const sections = [];
  root
    .find("h1,h2,h3,h4,h5,h6,p,pre,li,tr,blockquote,div")
    .each((_index, node) => {
      const tag = node.tagName;
      if (/^h[1-6]$/.test(tag)) {
        heading = clean($(node).text()).slice(0, 250);
        if (heading) sections.push(bodyOf(heading, { heading }));
      } else if (
        !$(node).find("h1,h2,h3,h4,h5,h6,p,pre,li,tr,blockquote,div").length
      ) {
        const value =
          tag === "tr"
            ? $(node)
                .children("th,td")
                .map((_i, cell) => $(cell).text())
                .get()
                .join(" | ")
            : $(node).text();
        if (value.trim()) sections.push(bodyOf(value, { heading }));
      }
    });
  if (!sections.length && root.text().trim())
    sections.push(bodyOf(root.text()));
  return { sections, title, canonical, pages: 1 };
}
async function extract(kind, input) {
  if (kind === "html") return parseHtml(input, true);
  const buffer = Buffer.from(input);
  if (!buffer.length || buffer.length > 12 * 1024 * 1024) fail("size_limit");
  if (kind === "pdf") {
    if (!buffer.subarray(0, 8).toString().startsWith("%PDF-"))
      fail("invalid_file");
    try {
      const doc = await getDocumentProxy(new Uint8Array(buffer), {
        isEvalSupported: false,
        enableXfa: false,
        useSystemFonts: false,
        standardFontDataUrl: pdfResource("./standard_fonts/"),
        cMapUrl: pdfResource("./cmaps/"),
        verbosity: 0,
      });
      try {
        if (doc.numPages > 200) fail("page_limit");
        const result = await extractText(doc, { mergePages: false });
        const sections = result.text
          .map((page, index) => bodyOf(page, { page: index + 1 }))
          .filter((section) => section.body);
        if (!sections.length) fail("ocr_required");
        let title = "";
        try {
          title = (await doc.getMetadata()).info?.Title ?? "";
        } catch {}
        return { sections, title, pages: doc.numPages };
      } finally {
        await doc.loadingTask.destroy();
      }
    } catch (error) {
      if (
        error?.name === "PasswordException" ||
        /password/i.test(error?.message ?? "")
      )
        fail("encrypted_pdf");
      if (["page_limit", "ocr_required"].includes(error?.message)) throw error;
      fail("invalid_file");
    }
  }
  if (kind === "docx") {
    await checkDocx(buffer);
    const { value } = await mammoth.convertToHtml(
      { buffer },
      {
        externalFileAccess: false,
        convertImage: mammoth.images.imgElement(() => ({ src: "" })),
      },
    );
    return parseHtml(value, false);
  }
  let unicode;
  try {
    unicode = clean(new TextDecoder("utf-8", { fatal: true }).decode(buffer));
  } catch {
    fail("invalid_file");
  }
  if (
    /[\u0001-\u0008\u000B\u000C\u000E-\u001F]/.test(unicode) ||
    buffer.includes(0)
  )
    fail("invalid_file");
  if (!unicode) fail("empty_content");
  if (kind === "csv") {
    const [headers, ...rows] = parse(unicode, {
      bom: true,
      skip_empty_lines: true,
      max_record_size: 20_000,
      to: 3001,
    });
    if (!rows.length || !headers?.length || headers.length > 100)
      fail("empty_content");
    if (rows.length > 2999) fail("page_limit");
    return {
      sections: rows.map((row, index) =>
        bodyOf(
          row
            .map((value, column) => headers[column] + ": " + value)
            .join(" | "),
          { heading: "CSV row " + (index + 2) },
        ),
      ),
      pages: 1,
    };
  }
  if (kind === "md") {
    let heading = "";
    const sections = unicode.split(/\n{2,}|\n(?=#{1,6}\s)/).map((value) => {
      const match = /^#{1,6}\s+([^\n]+)/.exec(value);
      if (match) heading = match[1].trim().slice(0, 250);
      return bodyOf(value, heading ? { heading } : {});
    });
    return { sections, pages: 1 };
  }
  return {
    sections: unicode.split(/\n{2,}/).map((value) => bodyOf(value)),
    pages: 1,
  };
}

if (parentPort) {
  extract(workerData.kind, workerData.input).then(
    (result) => parentPort.postMessage({ result }),
    (error) => parentPort.postMessage({ error: error?.message }),
  );
}
