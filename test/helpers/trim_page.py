"""Keeps only the given parts of a saved web page, for small test fixtures.

    python3 test/helpers/trim_page.py SAVED.html OUT.html "CSS selector" ["CSS selector" ...]

Scripts, styles, images, iframes, ads and comments are dropped.
"""
import sys
from bs4 import BeautifulSoup, Comment

src, out, *selectors = sys.argv[1:]
soup = BeautifulSoup(open(src, encoding='utf-8').read(), 'lxml')
title = soup.title.get_text() if soup.title else 'fixture'
parts = []
for sel in selectors:
    for node in soup.select(sel):
        for bad in node.find_all(['script', 'style', 'img', 'iframe', 'picture', 'svg']):
            bad.decompose()
        for bad in node.select('.wfb-ad, [id^="wac_"]'):
            bad.decompose()
        for c in node.find_all(string=lambda s: isinstance(s, Comment)):
            c.extract()
        parts.append(str(node))
html = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + title +
        '</title></head><body><main>\n' + '\n'.join(parts) + '\n</main></body></html>')
open(out, 'w', encoding='utf-8').write(html)
print(f'{out}: {len(parts)} part(s), {len(html):,} bytes')
