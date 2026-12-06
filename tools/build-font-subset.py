#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""字体子集维护工具。

用法：
  python tools/build-font-subset.py --check   仅校验现有子集是否覆盖全部用字
  python tools/build-font-subset.py           扫描用字 → 重新生成子集 → 校验

源字体：assets/fonts/ChillJinshuSongRegular.woff（页面不加载，仅用于再生成）
产物：  assets/fonts/ChillJinshuSongRegular.subset.woff2 / .woff
字集：  assets/fonts/subset-chars.txt（便于审查）
"""
import argparse
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets", "fonts", "ChillJinshuSongRegular.woff")
OUT_WOFF2 = os.path.join(ROOT, "assets", "fonts", "ChillJinshuSongRegular.subset.woff2")
OUT_WOFF = os.path.join(ROOT, "assets", "fonts", "ChillJinshuSongRegular.subset.woff")
CHAR_FILE = os.path.join(ROOT, "assets", "fonts", "subset-chars.txt")
SKIP_DIRS = {".git", "node_modules", "tools"}
TEXT_EXT = (".html", ".css", ".js", ".json")


def collect_chars():
    chars = set(chr(i) for i in range(32, 127))
    for root, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            if name.startswith(".") or name.startswith("._"):
                continue
            if name.endswith(TEXT_EXT):
                try:
                    chars.update(io.open(os.path.join(root, name), "r", encoding="utf-8").read())
                except Exception:
                    pass
    return chars


def cmap_of(path):
    return set(TTFont(path).getBestCmap().keys())


def report(chars, src_cmap, sub_cmap):
    miss_src = sorted(c for c in chars if ord(c) not in src_cmap)
    miss_sub = sorted(c for c in chars if ord(c) not in sub_cmap)
    fatal = [c for c in miss_sub if ord(c) in src_cmap]
    print("用字总数: %d" % len(chars))
    print("源字体缺失(回退系统字体): %d %s" % (len(miss_src), ascii("".join(miss_src[:30]))))
    print("子集缺失: %d %s" % (len(miss_sub), ascii("".join(miss_sub[:30]))))
    if fatal:
        print("失败: 源字体包含但子集缺失: %s" % ascii("".join(fatal)))
        return False
    if miss_sub:
        print("警告: 源字体本身不含上述字符，这些字会回退到系统字体。")
    print("校验通过: 子集覆盖所有源字体可用的用字。")
    return True


def check():
    if not os.path.exists(SRC):
        print("找不到源字体: %s" % SRC)
        return False
    if not os.path.exists(OUT_WOFF2):
        print("找不到子集: %s" % OUT_WOFF2)
        return False
    return report(collect_chars(), cmap_of(SRC), cmap_of(OUT_WOFF2))


def build():
    chars = collect_chars()
    io.open(CHAR_FILE, "w", encoding="utf-8").write("".join(sorted(chars)))
    for out, flavor in ((OUT_WOFF2, "woff2"), (OUT_WOFF, "woff")):
        args = [SRC, "--text-file=" + CHAR_FILE, "--output-file=" + out,
                "--layout-features=*", "--no-hinting", "--desubroutinize", "--flavor=" + flavor]
        subset.main(args)
    print("已生成子集。")
    return check()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    ok = check() if args.check else build()
    sys.exit(0 if ok else 1)