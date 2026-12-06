#!/usr/bin/env python3
# 霓虹虫潮 构建脚本：内联全部源码为单文件 HTML，并打包 TapTap 上传包
import os, re, zipfile, shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'neon-swarm')
OUT_HTML = os.path.join(ROOT, '霓虹虫潮.html')
OUT_ZIP = os.path.join(ROOT, '霓虹虫潮-taptap.zip')

html = open(os.path.join(SRC, 'index.html'), encoding='utf-8').read()

def inline(m):
    path = os.path.join(SRC, m.group(1))
    code = open(path, encoding='utf-8').read()
    return '<script>\n/* ==== %s ==== */\n%s\n</script>' % (m.group(1), code)

built, n = re.subn(r'<script src="([^"]+)"></script>', inline, html)
print('inlined scripts:', n)
assert '<script src=' not in built
open(OUT_HTML, 'w', encoding='utf-8').write(built)
print('single file: %.1f KB' % (os.path.getsize(OUT_HTML) / 1024))

# 打包：根目录 neon-swarm/（不含 assets）
if os.path.exists(OUT_ZIP):
    os.remove(OUT_ZIP)
with zipfile.ZipFile(OUT_ZIP, 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(SRC, 'index.html'), 'neon-swarm/index.html')
    for f in sorted(os.listdir(os.path.join(SRC, 'src'))):
        if f.endswith('.js'):
            z.write(os.path.join(SRC, 'src', f), 'neon-swarm/src/' + f)
print('zip: %.1f KB' % (os.path.getsize(OUT_ZIP) / 1024))
