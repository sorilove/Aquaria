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

# Keep the release guides in sync with the repository, with a local first step.
guides = {
    'README.md': ('개발', '압축을 푼 뒤 [Aquaria.html](Aquaria.html)을 더블클릭하세요. WebGL 2를 지원하는 브라우저에서 인터넷과 Node.js 없이 실행할 수 있습니다.'),
    'README.en.md': ('Development', 'Unzip the folder and open [Aquaria.html](Aquaria.html) in a browser with WebGL 2. You can run it offline without Node.js.'),
    'README.ja.md': ('開発', '解凍後、[Aquaria.html](Aquaria.html) を WebGL 2 対応のブラウザーで開きます。インターネット接続や Node.js は不要です。'),
    'README.zh-CN.md': ('开发', '解压后，在支持 WebGL 2 的浏览器中打开 [Aquaria.html](Aquaria.html)。无需联网或安装 Node.js。'),
}


def offline_guide(name, development, first_step):
    text = (root / name).read_text(encoding='utf-8')
    guide, developer = text.split('\n## ' + development + '\n', 1)
    # Omit the download links and the instructions for a source checkout.
    paragraphs = []
    for paragraph in guide.strip().split('\n\n'):
        if paragraph.startswith('1. '):
            paragraph = '1. ' + first_step + '\n' + paragraph.split('\n', 1)[1]
        if '[html]' not in paragraph:
            paragraphs.append(paragraph)
    references = developer.split('\n[play]:', 1)[0].strip().split('\n\n')
    credits = next(i for i, part in enumerate(references) if '](docs/checks.md)' in part)
    paragraphs.extend(references[credits:])
    return '\n\n'.join(paragraphs).replace('(public/credits/)', '(dist/credits/)') + '\n'


try:
    with ZipFile(pending, 'w', ZIP_DEFLATED) as package:
        package.write(out / 'Aquaria.html', 'Aquaria/Aquaria.html')
        package.write(root / 'LICENSE', 'Aquaria/LICENSE')
        package.write(root / 'docs/aquaria.jpg', 'Aquaria/docs/aquaria.jpg')
        package.write(root / 'docs/cuba.jpg', 'Aquaria/docs/cuba.jpg')
        package.write(root / launcher, 'Aquaria/' + launcher)
        package.write(root / 'tools/open.mjs', 'Aquaria/tools/open.mjs')
        for f in sorted((root / 'dist').rglob('*')):
            if f.is_file() and not f.name.startswith('.'):
                package.write(f, 'Aquaria/' + unicodedata.normalize('NFC', f.relative_to(root).as_posix()))
        for f in sorted((root / 'docs').glob('*.md')):
            body = f.read_text(encoding='utf-8').replace('../public/', '../dist/')
            package.writestr('Aquaria/docs/' + f.name, body)
        for name, (heading, first_step) in guides.items():
            package.writestr('Aquaria/' + name, offline_guide(name, heading, first_step))
    with ZipFile(pending) as package:
        assert package.testzip() is None
        assert package.read('Aquaria/Aquaria.html') == (out / 'Aquaria.html').read_bytes()
        assert package.getinfo('Aquaria/' + launcher).external_attr >> 16 & 0o111
    pending.replace(archive)
finally:
    pending.unlink(missing_ok=True)

print('output/Aquaria.zip  %.1f MB' % (archive.stat().st_size / 1e6))
