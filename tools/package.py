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
        # The archive opens its own copy, even without a network connection.
        readme = (root / 'README.md').read_text(encoding='utf-8')
        intro = """# Aquaria

압축을 푼 뒤 [Aquaria.html](Aquaria.html)을 더블클릭하세요. WebGL 2를 지원하는 브라우저에서 인터넷과 Node.js 없이 실행할 수 있습니다.

오른쪽 위 스피커 또는 **M**을 누르면 소리가 켜집니다. 왼쪽 위 수조 이름을 누르면 다른 수조로 이동합니다.

![아마존의 아침 실행 화면](docs/aquaria.jpg)

[사용 안내](docs/guide.md) · [어종별 관찰 가이드](docs/swimming.md)

"""
        intro += readme[readme.index('## 수조에서 해 볼 일'):readme.index('## 개발')]
        intro += '[자료 출처](docs/art.md) · [검사 기록](docs/checks.md) · [이용 조건](dist/credits/) · [라이선스](LICENSE)\n'
        package.writestr('Aquaria/README.md', intro)
    with ZipFile(pending) as package:
        assert package.testzip() is None
        assert package.read('Aquaria/Aquaria.html') == (out / 'Aquaria.html').read_bytes()
        assert package.getinfo('Aquaria/' + launcher).external_attr >> 16 & 0o111
    pending.replace(archive)
finally:
    pending.unlink(missing_ok=True)

print('output/Aquaria.zip  %.1f MB' % (archive.stat().st_size / 1e6))
