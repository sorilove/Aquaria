export const WATER = 10,
  EDGE = 13.7,
  BACK = -6.4,
  FRONT = 5.8
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a: number, b: number, x: number) => a + (b - a) * x
export function rng(seed: number) {
  let s = seed | 0
  return (min = 0, max = 1) => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return mix(min, max, ((t ^ (t >>> 14)) >>> 0) / 4294967296)
  }
}
export type Rand = ReturnType<typeof rng>
export type Behavior =
  'glide' | 'school' | 'bottom' | 'turtle' | 'ray' | 'jelly' | 'horse' | 'krill' | 'crawler'
export type Rect = [number, number, number, number]
function species(
  name: string,
  english: string,
  page: string,
  crop: Rect,
  length: number,
  speed: number,
  mode: Behavior,
  note: string,
) {
  return { name, english, page, crop, length, speed, mode, note }
}

export const kinds = {
  red: species(
    '피죤 블러드 디스커스',
    'Pigeon Blood Discus',
    'discus',
    [21, 6, 600, 544],
    2.12,
    0.68,
    'glide',
    '주홍빛 미로 무늬와 둥근 몸통을 따라 잔잔하게 움직이는 지느러미를 살펴보세요.',
  ),
  blue: species(
    '터콰이즈 디스커스',
    'Turquoise Discus',
    'discus',
    [641, 6, 604, 544],
    2.06,
    0.64,
    'glide',
    '몸을 돌릴 때마다 청록빛의 가느다란 줄무늬가 빛을 받아 반짝여요.',
  ),
  angel: species(
    '실버 엔젤피시',
    'Silver Angelfish',
    'discus',
    [10, 545, 600, 699],
    1.72,
    0.6,
    'glide',
    '긴 실처럼 늘어진 배지느러미와 검은 세로줄이 특징이에요.',
  ),
  koiAngel: species(
    '코이 엔젤피시',
    'Koi Angelfish',
    'discus',
    [626, 542, 613, 701],
    1.59,
    0.57,
    'glide',
    '주황색 머리와 검은 얼룩이 비단잉어를 닮았어요.',
  ),
  tetra: species(
    '카디널 테트라',
    'Cardinal Tetra',
    'shoal',
    [22, 6, 966, 365],
    0.66,
    1.08,
    'school',
    '푸른 줄과 붉은 줄이 나란히 달려요. 여러 마리가 함께 방향을 바꾸는 모습을 감상해 보세요.',
  ),
  rasbora: species(
    '할리퀸 라스보라',
    'Harlequin Rasbora',
    'shoal',
    [22, 359, 978, 383],
    0.71,
    0.91,
    'school',
    '구릿빛 몸의 뒤쪽에 쐐기 모양의 검은 무늬가 있어요.',
  ),
  rainbow: species(
    '보세마니 레인보우',
    'Boesemani Rainbowfish',
    'shoal',
    [22, 744, 985, 361],
    1.33,
    0.96,
    'school',
    '푸른빛에서 노란빛으로 바뀌는 몸 색과 큼직한 비늘이 매력이에요.',
  ),
  cory: species(
    '판다 코리도라스',
    'Panda Corydoras',
    'shoal',
    [20, 1105, 977, 423],
    0.76,
    0.48,
    'bottom',
    '판다처럼 눈가가 검어요. 모래 위를 수염으로 더듬으며 먹이를 찾아다녀요.',
  ),
  gold: species(
    '유금',
    'Fantail Goldfish',
    'garden',
    [35, 3, 727, 514],
    2.12,
    0.72,
    'glide',
    '둥근 금빛 몸과 부채처럼 펼쳐지는 꼬리를 천천히 움직여요.',
  ),
  cap: species(
    '단정 금붕어',
    'Redcap Oranda',
    'garden',
    [797, 4, 710, 534],
    2.0,
    0.65,
    'glide',
    '하얀 몸에 빨간 모자를 쓴 듯한 머리 장식이 돋보여요.',
  ),
  kohaku: species(
    '홍백 비단잉어',
    'Kohaku Koi',
    'garden',
    [13, 614, 735, 312],
    2.67,
    0.98,
    'glide',
    '흰 바탕에 선명한 붉은 무늬와 입가의 작은 수염이 있어요.',
  ),
  showa: species(
    '쇼와 비단잉어',
    'Showa Koi',
    'garden',
    [770, 621, 751, 314],
    2.54,
    0.98,
    'glide',
    '검정과 빨강, 흰색이 어우러진 무늬를 위에서 감상해 보세요.',
  ),
  clown: species(
    '흰동가리',
    'Ocellaris Clownfish',
    'reef',
    [10, 141, 631, 375],
    1.21,
    0.72,
    'glide',
    '주황색 몸에 흰 띠 세 줄이 뚜렷해요. 가슴지느러미로 물을 젓는 모습도 살펴보세요.',
  ),
  yellow: species(
    '옐로우 탱',
    'Yellow Tang',
    'reef',
    [641, 66, 604, 498],
    1.82,
    0.85,
    'glide',
    '샛노란 몸과 뾰족한 입, 꼬리 앞쪽의 작은 흰 가시가 특징이에요.',
  ),
  regal: species(
    '블루 탱',
    'Regal Blue Tang',
    'reef',
    [8, 744, 630, 393],
    1.99,
    0.94,
    'glide',
    '파란 몸의 검은 무늬가 팔레트를 닮았어요. 노란 꼬리가 방향을 틀 때 눈에 띄어요.',
  ),
  copper: species(
    '구리줄나비고기',
    'Copperband Butterflyfish',
    'reef',
    [646, 666, 603, 531],
    1.79,
    0.62,
    'glide',
    '길고 가느다란 주둥이와 등지느러미 끝의 눈 같은 검은 점을 찾아보세요.',
  ),
  anthias: species(
    '라이어테일 안티아스',
    'Lyretail Anthias',
    'exotic',
    [21, 85, 745, 365],
    0.89,
    1.02,
    'school',
    '분홍빛이 도는 주황색 몸에 끝이 뾰족하게 갈라진 꼬리가 있어요.',
  ),
  chromis: species(
    '청록색 자리돔',
    'Blue-green Chromis',
    'exotic',
    [776, 60, 735, 400],
    0.78,
    1.13,
    'school',
    '연한 청록색 비늘을 반짝이며 무리 지어 움직여요.',
  ),
  gramma: species(
    '로열 그라마',
    'Royal Gramma',
    'exotic',
    [12, 579, 747, 383],
    0.94,
    0.7,
    'glide',
    '선명한 보라색과 노란색이 몸의 앞뒤에서 대비를 이뤄요.',
  ),
  emperor: species(
    '황제 엔젤피시',
    'Emperor Angelfish',
    'exotic',
    [779, 525, 746, 462],
    2.14,
    0.77,
    'glide',
    '짙은 파란색과 노란색이 번갈아 나타나는 촘촘한 줄무늬가 특징이에요.',
  ),
  turtle: species(
    '푸른바다거북',
    'Green Sea Turtle',
    'turtle',
    [632, 816, 622, 362],
    2.83,
    0.78,
    'turtle',
    '앞지느러미가 물을 힘껏 밀고 다시 펼쳐지는 모습을 보세요. 방향을 틀 때는 뒷지느러미도 기울여요.',
  ),
  seahorse: species(
    '황금 해마',
    'Golden Seahorse',
    'marine',
    [99, 7, 368, 609],
    1.19,
    0.21,
    'horse',
    '두 눈이 서로 다른 곳을 바라봐요. 작은 등지느러미가 빠르게 떨리는 동안 꼬리는 천천히 말려요.',
  ),
  ray: species(
    '푸른점가오리',
    'Bluespotted Ribbontail Ray',
    'marine',
    [633, 0, 602, 630],
    2.05,
    0.71,
    'ray',
    '눈 뒤에서 여닫히는 숨구멍을 찾아보세요. 아래에서 보면 배에 아가미 틈이 다섯 쌍 있어요.',
  ),
  crab: species(
    '붉은 바위게',
    'Red Rock Crab',
    'marine',
    [2, 660, 630, 549],
    1.02,
    0.24,
    'crawler',
    '여덟 다리로 옆걸음질해요. 걸음을 멈춰도 눈자루와 집게, 입가의 작은 턱은 계속 움직여요.',
  ),
  star: species(
    '붉은불가사리',
    'Red Sea Star',
    'marine',
    [655, 632, 586, 578],
    0.96,
    0.023,
    'crawler',
    '다섯 팔이 모래의 굴곡을 따라 휘어요. 바닥 가까이에서 팔 아래로 줄지어 움직이는 작은 발을 찾아보세요.',
  ),
  krill: species(
    '크릴새우',
    'Krill',
    'macro',
    [4, 113, 614, 332],
    0.47,
    0.51,
    'krill',
    '반투명한 몸 아래 다섯 쌍의 배다리를 보세요. 뒤에서 앞으로 차례로 물을 저어요.',
  ),
  shrimp: species(
    '체리새우',
    'Red Cherry Shrimp',
    'macro',
    [637, 109, 609, 350],
    0.56,
    0.19,
    'crawler',
    '걸음을 멈춰도 작은 집게로 바닥을 훑어 먹이를 입으로 옮겨요. 긴 더듬이는 물살을 따라 휘어요.',
  ),
  snail: species(
    '얼룩말고둥',
    'Zebra Nerite Snail',
    'macro',
    [14, 707, 608, 376],
    0.51,
    0.045,
    'crawler',
    '나선형 껍데기 아래로 발이 물결치듯 움직여요. 긴 더듬이 밑동에는 작은 눈이 있어요.',
  ),
  jelly: species(
    '보름달물해파리',
    'Moon Jellyfish',
    'macro',
    [651, 612, 602, 642],
    1.96,
    0.27,
    'jelly',
    '투명한 갓 속 네 개의 말발굽 모양과 가장자리까지 가지를 치며 뻗은 가느다란 관을 찾아보세요.',
  ),
}
export type Kind = keyof typeof kinds
export const speciesList = Object.keys(kinds) as Kind[]
export const isFresh = (k: Kind) =>
  ['discus', 'shoal', 'garden'].includes(kinds[k].page) || k === 'snail' || k === 'shrimp'
export function atlasSize(page: string) {
  return page === 'shoal' ? [1024, 1536] : ['garden', 'exotic'].includes(page) ? [1536, 1024] : [1254, 1254]
}

export const decor = {
  vallis: '나사말',
  sword: '아마존 소드',
  nana: '아누비아스',
  redStem: '루드위지아',
  fern: '미크로소리움',
  carpet: '헤어그라스',
  pearl: '펄그라스',
  cuba: '쿠바펄',
  willow: '붕어마름',
  lotus: '수련',
  moss: '자바모스',
  antler: '사슴뿔산호',
  plate: '테이블산호',
  fan: '부채산호',
  anemone: '말미잘',
  sponge: '관해면',
  brain: '뇌산호',
  stone: '이끼 바위',
  peak: '청룡석',
  cliff: '용암석',
  wood: '가지 유목',
  pile: '자갈 무더기',
  pot: '토기 항아리',
  toro: '석등',
  gate: '붉은 문',
  bridge: '돌다리',
  arch: '유적 아치',
  column: '고대 기둥',
  anchor: '닻',
  chest: '보물 상자',
  shell: '진주조개',
}
export const devices = {
  filter: '내부 여과기',
  pump: '수류 펌프',
  air: '에어 스톤',
  spray: '출수 파이프',
  bio: '스펀지 여과기',
  lamp: '수중 조명',
  heater: '히터',
}
export type Device = keyof typeof devices
export const props = { ...decor, ...devices }
export type Prop = keyof typeof props
export const propList = Object.keys(props) as Prop[]
// Boundaries follow the catalog's named sections, independent of list sizes.
export const decorSections = (['vallis', 'antler', 'stone', 'pot', 'filter'] as const).map((p) =>
  propList.indexOf(p),
)
const plants = new Set<string>(propList.slice(0, decorSections[1]))
export const isPlant = (id: string) => plants.has(id)
export const isDevice = (id: Prop): id is Device => id in devices
export const isWall = (id: Prop) => ['filter', 'pump', 'spray', 'heater'].includes(id)
export const stones = ['sand', 'gravel', 'pebbles', 'coral'] as const
export type Floor = (typeof stones)[number]
export const tanks = {
  forest: { name: '아마존의 아침', en: 'Amazon', type: '담수' },
  reef: { name: '산호의 바다', en: 'Coral Reef', type: '해수' },
  zen: { name: '비단잉어 정원', en: 'Koi Garden', type: '담수' },
  ruin: { name: '가라앉은 유적', en: 'Sunken Ruins', type: '해수' },
  moon: { name: '달빛 해파리', en: 'Moonlight', type: '해수' },
  meadow: { name: '초록빛 언덕', en: 'Highlands', type: '담수' },
  studio: { name: '나만의 수조', en: 'Studio', type: '자유' },
}
export type Tank = keyof typeof tanks
export const tankList = Object.keys(tanks) as Tank[]
export const palettes = ['lagoon', 'jade', 'ocean', 'indigo', 'amber'] as const
export const landscapes = [
  'roots',
  'canyon',
  'oasis',
  'river',
  'lagoon',
  'spring',
  'sunken',
  'temple',
  'pond',
] as const
export const backgrounds = [...landscapes, 'gradient', 'black', 'photo'] as const
export type Background = (typeof backgrounds)[number]
export type Palette = (typeof palettes)[number]
export const lightModes = ['sun', 'warm', 'moon', 'aqua'] as const
export type Lighting = (typeof lightModes)[number]
export interface Item {
  uid: number
  id: Prop
  x: number
  z: number
  y: number
  scale: number
  angle: number
  enabled: boolean
  power: number
}
export interface Settings {
  lights: boolean
  darkRoom: boolean
  brightness: number
  lighting: Lighting
  angle: number
  shafts: number
  caustics: number
  palette: Palette
  background: Background
  haze: number
  current: number
  bubbles: number
  waves: number
  dust: number
  floor: Floor
  pebbles: number
  litter: number
  growth: number
  speed: number
  blur: number
}
export interface Setup {
  settings: Settings
  counts: Partial<Record<Kind, number>>
  sizes: Partial<Record<Kind, number>>
  items: Item[]
}
export const maxAnimals = 150,
  maxItems = 240
export const countAll = (s: Setup) => Object.values(s.counts).reduce((a, b) => a + b, 0)

// X runs along the front pane, +Y is up, +Z faces the viewer.
export function bankHeight(tank: Tank) {
  return tank === 'meadow' ? 1.32 : tank === 'forest' ? 0.68 : tank === 'studio' ? 0 : 0.28
}
// Low, discontinuous ridges laid down by the current. Share the same
// elevation with the skirts, plants, bottom dwellers and drifting food.
export function bedRipples(x: number, z: number) {
  const bed = 0.48 + 0.31 * Math.sin(1.17 * x - 0.89 * z) + 0.21 * Math.cos(1.83 * z + 0.41 * x)
  const phase =
    7.58 * z + 1.31 * x + 1.17 * Math.sin(1.84 * x + 0.87 * z) + 0.66 * Math.sin(3.1 * z - 0.47 * x)
  const crest = Math.cos(phase)
  return bed * (0.042 * crest + 0.018 * crest * crest + 0.019 * Math.sin(3.7 * x - 3.24 * z))
}
export function floorY(x: number, z: number, tank: Tank) {
  const m = bankHeight(tank)
  const banks = Math.exp(-((Math.abs(x + Math.sin(z * 0.6)) - 6.6) ** 2 / 12 + (z + 2.6) ** 2 / 11))
  return (
    0.05 +
    0.04 * Math.sin(1.4 * x + 0.4 * Math.sin(z)) * Math.cos(z * 1.6) +
    0.023 * Math.cos(x * 3.4 + z * 0.7) +
    0.33 * clamp((-z + 2) / 7) +
    m * banks +
    0.05 * Math.cos(x * 0.6 - z * 0.7) +
    bedRipples(x, z)
  )
}
