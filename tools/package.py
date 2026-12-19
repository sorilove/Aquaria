"""Optional ZIP for the portable HTML and the existing loopback launcher."""
from pathlib import Path
import os
import unicodedata
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
out = root / 'output'
archive = out / 'Aquaria.zip'
pending = out / f'.Aquaria-{os.getpid()}.zip'
launcher = '수족관 열기.command'

try:
    with ZipFile(pending, 'w', ZIP_DEFLATED) as package:
        package.write(out / 'Aquaria.html', 'Aquaria/Aquaria.html')
        package.write(root / 'LICENSE', 'Aquaria/LICENSE')
        package.write(root / 'docs/aquaria.jpg', 'Aquaria/docs/aquaria.jpg')
        package.write(root / launcher, 'Aquaria/' + launcher)
        package.write(root / 'tools/open.mjs', 'Aquaria/tools/open.mjs')
        for f in sorted((root / 'dist').rglob('*')):
            if f.is_file() and not f.name.startswith('.'):
                package.write(f, 'Aquaria/' + unicodedata.normalize('NFC', f.relative_to(root).as_posix()))
        for f in sorted((root / 'docs').glob('*.md')):
            body = f.read_text(encoding='utf-8').replace('../public/', '../dist/')
            package.writestr('Aquaria/docs/' + f.name, body)
        intro = (root / 'README.md').read_text(encoding='utf-8').split('## 개발')[0]
        intro = intro.replace('Aquaria.html 내려받기', 'Aquaria.html 열기')
        intro = intro.replace('output/Aquaria.html', 'Aquaria.html')
        intro += '[자료 출처](docs/art.md) · [검사 기록](docs/checks.md) · [이용 조건](dist/credits/) · [라이선스](LICENSE)\n\n'
        intro += '[html]: Aquaria.html\n'
        package.writestr('Aquaria/README.md', intro)
    with ZipFile(pending) as package:
        assert package.testzip() is None
        assert package.read('Aquaria/Aquaria.html') == (out / 'Aquaria.html').read_bytes()
        assert package.getinfo('Aquaria/' + launcher).external_attr >> 16 & 0o111
    pending.replace(archive)
finally:
    pending.unlink(missing_ok=True)

print('output/Aquaria.zip  %.1f MB' % (archive.stat().st_size / 1e6))
