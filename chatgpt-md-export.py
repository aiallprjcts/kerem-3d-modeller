#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ChatGPT sohbet dokumunu (.md) HTML, DOCX ve PDF'e cevirir.

Kullanim:
    python chatgpt-md-export.py "Mehmet-Ali-Bulut-Perspektifi-sohbet.md"

Cikti: ayni klasorde <ad>.html, <ad>.docx, <ad>.pdf

PDF, Chrome/Edge headless --print-to-pdf ile uretilir (Word / LibreOffice gerekmez).
DOCX: govde Times New Roman 12 punto, kod bloklari Consolas 8.5 punto.
"""
from __future__ import annotations

import html as html_mod
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import markdown
from docx import Document
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor
from htmldocx import HtmlToDocx

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

CODE_SENTINEL = "\u27e6CODE\u27e7"  # DOCX'te kod paragraflarini isaretler

# Markdown uretiminde beklenen etiketler; bunlarin disindaki ham HTML kacirilir.
ALLOWED_TAGS = {
    "p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote",
    "pre", "code", "table", "thead", "tbody", "tfoot", "tr", "th", "td",
    "strong", "em", "b", "i", "u", "br", "hr", "a", "del", "ins", "sup", "sub",
    "dl", "dt", "dd", "abbr", "figure", "figcaption", "q", "cite", "s",
}

TAG_RE = re.compile(r"<(/?)([A-Za-z][A-Za-z0-9]*)((?:[^<>\"']|\"[^\"]*\"|'[^']*')*?)(/?)>")


def sanitize_tags(body: str) -> str:
    """Sohbet metninden gelen ham HTML'i etkisizlestirir.

    Aksi hâlde ornegin kapanmamis bir <textarea> devamindaki tum dokumu yutar;
    <div>/<script> gibi etiketler de basimi bozar.
    """

    def repl(match: re.Match) -> str:
        if match.group(2).lower() in ALLOWED_TAGS:
            return match.group(0)
        return html_mod.escape(match.group(0))

    return TAG_RE.sub(repl, body)


CSS = """
@page { size: A4; margin: 20mm 18mm 18mm 18mm; }
body { font-family: "Times New Roman", "Times", serif; font-size: 12pt;
       line-height: 1.45; color: #111; }
h1 { font-size: 20pt; margin: 0 0 10px 0; border-bottom: 2px solid #444; padding-bottom: 6px; }
h2 { font-size: 15pt; margin: 22px 0 8px 0; border-bottom: 1px solid #bbb; padding-bottom: 3px;
     page-break-after: avoid; }
h3 { font-size: 13pt; margin: 16px 0 6px 0; page-break-after: avoid; }
h4, h5, h6 { font-size: 12pt; margin: 12px 0 4px 0; page-break-after: avoid; }
p { margin: 6px 0; }
blockquote { margin: 0 0 14px 0; padding: 8px 12px; background: #f4f4f4;
             border-left: 4px solid #999; font-size: 11pt; }
blockquote p { margin: 3px 0; }
pre { background: #f6f8fa; border: 1px solid #ddd; padding: 8px; margin: 8px 0;
      font-family: Consolas, "Courier New", monospace; font-size: 8.5pt; line-height: 1.3;
      white-space: pre-wrap; word-wrap: break-word; page-break-inside: avoid; }
code { font-family: Consolas, "Courier New", monospace; font-size: 9pt;
       background: #f0f0f0; padding: 0 2px; }
pre code { background: none; padding: 0; font-size: 8.5pt; }
table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 10.5pt; }
th, td { border: 1px solid #999; padding: 4px 6px; vertical-align: top; }
th { background: #eeeeee; }
ul, ol { margin: 6px 0; padding-left: 22px; }
li { margin: 2px 0; }
hr { border: 0; border-top: 1px solid #bbbbbb; margin: 18px 0; }
a { color: #0b5cad; text-decoration: none; }
"""


def read_markdown(md_path: Path) -> str:
    return md_path.read_text(encoding="utf-8")


def markdown_to_body(md_text: str) -> str:
    return markdown.Markdown(extensions=["extra", "sane_lists"]).convert(md_text)


def wrap_html(body: str, title: str) -> str:
    return (
        "<!DOCTYPE html>\n"
        '<html lang="tr">\n<head>\n<meta charset="utf-8">\n'
        f"<title>{html_mod.escape(title)}</title>\n"
        f"<style>{CSS}</style>\n</head>\n<body>\n{body}\n</body>\n</html>\n"
    )


# --------------------------------------------------------------------- DOCX
def pre_blocks_to_paragraphs(body: str) -> str:
    """htmldocx <pre> bloklarini duzgun aktarmadigi icin satir sonlarini <br> yapar."""

    def repl(match: re.Match) -> str:
        raw = match.group(1)
        if raw.startswith("<code"):
            raw = raw[raw.find(">") + 1:]
        code = html_mod.unescape(raw.rstrip("</code>"))
        escaped = html_mod.escape(code).replace("\r\n", "\n").replace("\n", "<br>")
        return f"<p>{CODE_SENTINEL}{escaped}</p>"

    return re.sub(r"<pre><code[^>]*>(.*?)</code></pre>", repl, body, flags=re.S)


def build_docx(body: str, out_path: Path, title: str) -> None:
    doc = Document()

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), "Times New Roman")
    normal.paragraph_format.space_after = Pt(4)

    for name, size in (("Heading 1", 18), ("Heading 2", 14), ("Heading 3", 12.5),
                       ("Heading 4", 12), ("Heading 5", 12), ("Heading 6", 12)):
        try:
            st = doc.styles[name]
        except KeyError:
            continue
        st.font.name = "Times New Roman"
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = RGBColor(0x11, 0x11, 0x11)

    HtmlToDocx().add_html_to_document(pre_blocks_to_paragraphs(body), doc)

    for para in doc.paragraphs:
        if CODE_SENTINEL not in para.text:
            continue
        for run in para.runs:
            run.text = run.text.replace(CODE_SENTINEL, "")
            run.font.name = "Consolas"
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor(0x22, 0x22, 0x22)
            run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
        para.paragraph_format.space_before = Pt(0)
        para.paragraph_format.space_after = Pt(6)
        para.paragraph_format.left_indent = Pt(12)

    doc.save(str(out_path))


# ---------------------------------------------------------------------- PDF
def find_browser() -> str:
    for candidate in CHROME_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    raise SystemExit("HATA: Chrome veya Edge bulunamadi.")


def build_pdf(html_path: Path, pdf_path: Path) -> None:
    exe = find_browser()
    with tempfile.TemporaryDirectory() as tmp:
        cmd = [
            exe,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            f"--user-data-dir={tmp}",
            "--no-pdf-header-footer",
            "--print-to-pdf-no-header",
            "--virtual-time-budget=30000",
            f"--print-to-pdf={pdf_path}",
            html_path.as_uri(),
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=600,
                                encoding="utf-8", errors="replace")
    if not pdf_path.exists() or pdf_path.stat().st_size == 0:
        raise SystemExit("HATA: PDF uretilemedi.\n" + (result.stderr or "")[-1200:])


def stamp_page_numbers(pdf_path: Path) -> int:
    """PDF sayfalarina alt-orta hizada 'n / toplam' numarasi basar."""
    import io

    from pypdf import PdfReader, PdfWriter
    from reportlab.pdfgen import canvas

    reader = PdfReader(str(pdf_path))
    total = len(reader.pages)

    writer = PdfWriter(clone_from=str(pdf_path))
    for number, page in enumerate(writer.pages, start=1):
        width = float(page.mediabox.width)
        height = float(page.mediabox.height)
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=(width, height))
        c.setFont("Helvetica", 9)
        c.setFillGray(0.35)
        c.drawCentredString(width / 2.0, 26, f"{number} / {total}")
        c.save()
        buf.seek(0)
        page.merge_page(PdfReader(buf).pages[0])
        page.compress_content_streams()  # merge sonrasi acilan akisi yeniden sikistir

    tmp_path = pdf_path.with_name(pdf_path.stem + ".tmp.pdf")
    try:
        writer.compress_identical_objects(remove_identicals=True, remove_orphans=True)
    except Exception:
        pass
    with open(tmp_path, "wb") as handle:
        writer.write(handle)
    tmp_path.replace(pdf_path)
    return total


# --------------------------------------------------------------------- MAIN
def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        raise SystemExit(1)

    md_path = Path(sys.argv[1]).expanduser().resolve()
    if not md_path.exists():
        raise SystemExit(f"HATA: dosya bulunamadi -> {md_path}")

    body = sanitize_tags(markdown_to_body(read_markdown(md_path)))
    title = md_path.stem

    html_path = md_path.with_suffix(".html")
    html_path.write_text(wrap_html(body, title), encoding="utf-8")
    print(f"  HTML  -> {html_path.name}  ({html_path.stat().st_size / 1024:,.0f} KB)")

    docx_path = md_path.with_suffix(".docx")
    build_docx(body, docx_path, title)
    print(f"  DOCX  -> {docx_path.name}  ({docx_path.stat().st_size / 1024:,.0f} KB)")

    pdf_path = md_path.with_suffix(".pdf")
    build_pdf(html_path, pdf_path)
    pages = stamp_page_numbers(pdf_path)
    print(f"  PDF   -> {pdf_path.name}  ({pdf_path.stat().st_size / 1024:,.0f} KB, {pages} sayfa)")


if __name__ == "__main__":
    main()
