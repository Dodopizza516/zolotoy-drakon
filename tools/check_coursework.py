# -*- coding: utf-8 -*-
"""Проверяет собранный курсовой проект: целостность docx, порядок элементов
WordprocessingML, наличие рисунков и соответствие связей с медиафайлами."""
import glob
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
DRAW = "{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}"

ORDER = {
    "pPr": ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl",
            "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens",
            "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE",
            "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind",
            "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection",
            "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr",
            "sectPr", "pPrChange"],
    "rPr": ["rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike",
            "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid",
            "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz", "szCs",
            "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign", "rtl", "cs",
            "em", "lang", "eastAsianLayout", "specVanish", "oMath"],
    "tblPr": ["tblStyle", "tblpPr", "tblOverlap", "bidiVisual", "tblStyleRowBandSize",
              "tblStyleColBandSize", "tblW", "jc", "tblCellSpacing", "tblInd", "tblBorders",
              "shd", "tblLayout", "tblCellMar", "tblLook", "tblCaption", "tblDescription"],
    "sectPr": ["headerReference", "footerReference", "footnotePr", "endnotePr", "type",
               "pgSz", "pgMar", "paperSrc", "pgBorders", "lnNumType", "pgNumType", "cols",
               "formProt", "vAlign", "noEndnote", "titlePg", "textDirection", "bidi",
               "rtlGutter", "docGrid", "printerSettings", "sectPrChange"],
}


def local(tag):
    return tag.split("}")[-1]


def check_order(root, errors):
    for parent_name, order in ORDER.items():
        for parent in root.iter(W + parent_name):
            indexes = []
            for child in parent:
                name = local(child.tag)
                if name in order:
                    indexes.append(order.index(name))
                else:
                    errors.append("неизвестный элемент <%s> в <%s>" % (name, parent_name))
            if indexes != sorted(indexes):
                errors.append("порядок в <%s>: %s" % (parent_name, [local(c.tag) for c in parent]))


def main():
    path = glob.glob("docs/*Курсовой*.docx")[0]
    zf = zipfile.ZipFile(path)
    if zf.testzip() is not None:
        print("FAIL: повреждён архив")
        return 1

    document = ET.fromstring(zf.read("word/document.xml"))
    rels = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
    errors = []
    check_order(document, errors)

    body = document.find(W + "body")
    if body is None or local(body[-1].tag) != "sectPr":
        errors.append("sectPr отсутствует или стоит не последним")

    drawings = list(document.iter(DRAW + "inline"))
    blips = [el.get(R + "embed") for el in document.iter(
        "{http://schemas.openxmlformats.org/drawingml/2006/main}blip")]
    rel_map = {el.get("Id"): el.get("Target") for el in rels.iter(REL + "Relationship")}

    if len(drawings) != 8:
        errors.append("ожидалось 8 рисунков, найдено %d" % len(drawings))
    for rel_id in blips:
        target = rel_map.get(rel_id)
        if not target:
            errors.append("нет связи для рисунка %s" % rel_id)
        elif "word/" + target not in zf.namelist():
            errors.append("нет файла %s" % target)

    texts = "".join(node.text or "" for node in document.iter(W + "t"))
    for required in ["Тарасов Д. А.", "2026", "СОДЕРЖАНИЕ", "ЗАКЛЮЧЕНИЕ",
                     "СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ", "Рисунок 1", "Рисунок 8",
                     "Золотой дракон"]:
        if required not in texts:
            errors.append("нет текста: %s" % required)
    if "2025" in texts:
        errors.append("найден 2025 год")

    if "1. ГОСТ Р 7.0.100-2018" not in texts or "20. web.dev" not in texts:
        errors.append("список источников неполный")

    print("Абзацев: %d, таблиц: %d, рисунков: %d, символов: %d"
          % (len(list(document.iter(W + "p"))), len(list(document.iter(W + "tbl"))),
             len(drawings), len(texts)))
    print("Файлов в архиве: %d, размер: %d КБ" % (len(zf.namelist()), os.path.getsize(path) // 1024))
    if errors:
        print("FAIL:")
        for error in errors:
            print(" -", error)
        return 1
    print("OK: структура курсового проекта корректна")
    return 0


if __name__ == "__main__":
    sys.exit(main())
