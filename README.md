# Aquaria

**한국어** · [English](README.en.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

브라우저에서 직접 꾸미고 물속으로 들어가 볼 수 있는 3D 사이버 수족관입니다. 디스커스를 따라 헤엄치거나, 수면을 살짝 건드려 조명이 물결에 비치는 모습을 살펴보세요.

**[수족관 바로 열기][play]** · [오프라인 HTML 다운로드][html] · [릴리스와 ZIP][releases]

![아마존의 아침 수조에서 디스커스와 엔젤피시가 수초와 기포 사이를 헤엄치는 실제 실행 화면](docs/aquaria.jpg)

## 바로 시작하기

1. WebGL 2를 지원하는 브라우저에서 [**수족관 바로 열기**][play]를 누르세요. 설치하거나 파일을 따로 내려받을 필요가 없습니다.
2. 왼쪽 위 수조 이름을 눌러 풍경을 바꾸고 **수중 탐험**을 선택해 보세요.
3. 처음에는 음소거 상태입니다. 오른쪽 위 스피커 또는 **M**을 누르면 물소리와 기포 소리가 들립니다.

**인터넷 없이 보려면** [Aquaria.html][html] 한 파일만 저장한 뒤 더블클릭하세요. 그림, 3D 모형, 글꼴과 소리가 모두 들어 있습니다. 웹과 오프라인 파일은 수조 설정을 따로 저장합니다.

[사용 안내](docs/guide.md) · [어종별 관찰 가이드](docs/swimming.md)

## 수조에서 해 볼 일

- **물고기 따라가기** — 생물을 눌러 **따라가기**를 선택하세요. **산호의 바다**에서 흰동가리와 옐로우 탱이 제자리에서 지느러미를 어떻게 움직이는지 비교할 수 있습니다.
- **수중 탐험** — **V**로 물속에 들어가 에어 스톤 가까이 다가가 보세요. 기포가 나는 위치와 바라보는 방향에 따라 소리가 달라집니다. **설정 → 소리**에서 물소리, 기포 소리, 장비 소리를 따로 조절할 수 있습니다.
- **조명과 물결** — **N**으로 방을 어둡게 하고 **T**로 위에서 수조를 내려다보세요. 수면을 누른 곳에서 파문이 번지고 물이 튀는 소리가 납니다.
- **나만의 수조 만들기** — 기본 수조 6개와 빈 수조 1개 중에서 골라 시작합니다. 물고기·거북·해마·새우 등 생물 29종, 수초와 소품 30종, 여과기와 조명 등 장비 7종을 조합할 수 있습니다. **환경 → 배경과 바닥**에서 내 사진도 넣을 수 있습니다.

## 조작법

| 하고 싶은 일 | 키보드와 마우스 |
| --- | --- |
| 시점 이동과 확대 | 드래그, 마우스 휠 |
| 수중 탐험 시작과 종료 | **V** |
| 물속 이동 | **W A S D** 또는 방향키 · **E** 상승 · **Q** 하강 · **Shift** 가속 |
| 수조 외관과 정면 전환 | **G** |
| 수조 위에서 보기 · 실내 조명 전환 | **T** · **N** |
| 먹이 주기 · 일시정지 | **F** · **P** |
| 소리 켜기와 끄기 | **M** |
| 화면만 보기 | **H** 또는 오른쪽 위 **화면만 보기**. 화면을 누르거나 **Esc**로 메뉴 복귀 |

터치 화면에서는 두 손가락으로 확대하고, 물속에서는 왼쪽 조이스틱과 오른쪽 높이 버튼으로 움직입니다.

수조 구성과 음량은 현재 브라우저에 저장됩니다. 같은 수조를 이어 보려면 같은 브라우저에서 같은 경로의 파일을 여세요. 일부 브라우저는 로컬 파일의 저장을 제한할 수 있습니다. 화면이 느리면 **설정 → 일반 → 화질 → 절전**을 선택하세요.

## 개발

TypeScript, Three.js, WebGL 2, Web Audio API를 사용합니다. 개발과 빌드에는 Node.js와 npm이 필요합니다. Node.js 26.2에서 확인했습니다.

```sh
git clone https://github.com/sorilove/Aquaria.git
cd Aquaria
npm ci
npm run dev
```

터미널에 표시된 주소를 브라우저에서 엽니다.

| 명령 | 동작 |
| --- | --- |
| `npm test` | 생물 움직임, 지느러미 연결, 물살, 장비, 소리, 저장과 복구를 검사합니다. |
| `npm run standalone` | 타입을 검사하고 단일 파일 `output/Aquaria.html`을 만듭니다. |
| `npm run build` | 웹 서버용 `dist/`와 단일 HTML을 함께 만듭니다. |
| `npm run package` | 빌드 후 단일 HTML, 서버용 파일, Mac 실행기와 문서를 `output/Aquaria.zip`으로 묶습니다. Python 3가 필요합니다. |

업데이트할 때는 `npm test`와 `npm run build`를 실행하고, 변경한 소스와 새 `output/Aquaria.html`을 함께 커밋합니다. `node_modules/`, `dist/`, 배포 ZIP과 테스트 영상은 Git에서 제외합니다.

### 웹 배포와 릴리스

`main`에 푸시하면 [GitHub Actions](https://github.com/sorilove/Aquaria/actions/workflows/pages.yml)가 테스트와 빌드를 거쳐 `dist/`를 [GitHub Pages][play]에 배포합니다. 웹 버전은 최신 배포를 사용합니다.

[Releases][releases]에서 버전별로 오프라인 실행 파일 `Aquaria.html`과 서버용 파일, Mac 실행기, 설명서까지 담은 `Aquaria.zip`을 받을 수 있습니다. 새 릴리스를 만들 때는 같은 커밋에서 `npm run package`로 두 파일을 생성해 첨부합니다.

### 코드와 자료

| 위치 | 내용 |
| --- | --- |
| [src/world](src/world) | 수조 구성, 생물 행동, 물살과 수면 계산 |
| [src/scene](src/scene) | 3D 모형, 카메라, 물의 반사와 굴절, 조명 효과 |
| [src/ui](src/ui) | 조작 메뉴, 입력과 위치에 따른 소리 처리 |
| [public](public) | 모형, 표면 이미지, 미리보기, 음원과 출처 |
| [tools](tools) | 테스트, 단일 HTML 생성, 실행기와 ZIP 제작 |

[검사 기록과 재현 방법](docs/checks.md) · [그래픽과 녹음 자료](docs/art.md) · [글꼴과 라이브러리 이용 조건](public/credits/)

## 라이선스

프로젝트 코드는 [MIT 라이선스](LICENSE)를 따릅니다. 함께 사용하는 모형, 이미지, 글꼴, 음원과 라이브러리의 출처와 이용 조건은 위 자료에 정리했습니다.

[play]: https://sorilove.github.io/Aquaria/
[html]: https://github.com/sorilove/Aquaria/releases/latest/download/Aquaria.html
[releases]: https://github.com/sorilove/Aquaria/releases
