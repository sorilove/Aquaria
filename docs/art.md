# 수족관 그래픽과 소리 자료

## 수족관 소리

아래 녹음은 Freesound에서 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)으로 공개된 자료입니다. SFX Free 배포본을 편집해 수족관에 넣었습니다. 단일 HTML에도 [녹음별 출처와 가공 내역](../public/credits/sound.txt)을 포함했습니다.

| 수족관에서 들리는 소리 | 녹음자와 원본 | 편집 |
|---|---|---|
| 물 흐름과 장비의 낮은 진동 | [mdsn의 수조와 압축기](https://freesound.org/people/mdsn/sounds/175274/) | 높은 대역과 낮은 대역을 분리해 두 음량을 독립적으로 조절 |
| 여과기에서 떨어지는 물 | [LOVEBURD의 수조](https://freesound.org/people/LOVEBURD/sounds/329622/) | 낮은 진동 제거, 반복 구간 편집 |
| 연속으로 올라오는 기포 | [locontrario23의 어항 기포](https://freesound.org/people/locontrario23/sounds/395914/) | 저음 조정, 좌우 재생 속도와 시작 위치 분리 |
| 물속에서 들리는 울림 | [Xemptful의 수중 환경음](https://freesound.org/people/Xemptful/sounds/406623/) | 낮은 대역 편집, 수심에 따라 크기 변경 |
| 기포가 생기거나 터지는 소리 | [Melthurian의 물방울](https://freesound.org/people/Melthurian/sounds/319384/) | 12개 구간을 분리해 크기와 위치에 맞춰 재생 |
| 물에 닿는 소리 | [swordofkings128의 물 튀기는 소리](https://freesound.org/people/swordofkings128/sounds/398032/) | 잔물결 부분을 짧게 편집 |
| 먹이가 떨어지는 소리 | [vibe_crc의 물에 떨어지는 소리](https://freesound.org/people/vibe_crc/sounds/50623/) | 7개 구간을 골라 작은 먹이가 흩어지는 장면에 맞게 높이와 간격을 조정 |

## 생물과 수초

내장 이미지 생성 도구(image_gen)로 아래 무늬 지도를 만들고 투명도를 보존한 WebP 형식으로 함께 배포한다. 3D 모델과 움직임은 코드에서 생성한다.

### 쿠바펄

[Tropica의 Micranthemum callitrichoides ‘Cuba’](https://tropica.com/products/micranthemum-callitrichoides-cuba-048b) 사진과 설명에서 바닥을 덮는 낮은 줄기, 둥근 잎의 비율과 잎 위의 기포를 관찰했다. 사진은 배포 파일에 포함하지 않았다. [근접 화면](cuba.jpg)은 초록빛 언덕에서 직접 렌더링했다.

한 포기에 줄기 207개를 만들고 줄기마다 마디 5~7개에 잎을 두 장씩 붙였다. 잎의 굽음, 밝기, 잎맥, 서로 가리는 정도를 계산한다. 바닥 높이에 맞춰 마디별로 줄기와 잎을 같이 옮긴다. 잎에 맺힌 기포는 조명과 기포량에 따라 커지며, 일정 크기까지 자라면 수류를 따라 움직이는 기포로 바뀐다. 광합성량과 용존 산소 농도를 측정하는 기능은 없다.

### 기타 생물 일곱 종

기존 그림에서 등딱지와 피부의 색을 읽고, 입체 형태와 작은 무늬, 관절 움직임은 수조 안에서 계산한다. 가까운 개체는 가는 조직까지 그리며 멀어지면 표면의 분할과 작은 돌기 수를 줄인다. 아래 자료는 모양을 관찰하는 데 사용했다. 사진과 도판을 실행 파일에 추가하지 않았다. 수조의 크기와 움직임은 관찰하기 좋게 조정했다.

- [미국 해양대기청의 푸른바다거북](https://www.fisheries.noaa.gov/species/green-turtle)에서 등딱지 형태와 머리의 비늘, 앞지느러미를 살폈다.
- 플로리다 자연사박물관의 [푸른점가오리](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/bluespotted-ribbontail-ray/)에서 눈과 숨구멍의 위치, 꼬리의 줄무늬를, [해마](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/longsnout-seahorse/)에서 긴 주둥이와 고리 모양의 골판을 참고했다.
- [미시간대 동물다양성 자료의 바위게류](https://animaldiversity.org/accounts/Grapsus_grapsus/)와 [프랑스 잠수연맹의 붉은불가사리](https://doris.ffessm.fr/Especes/Echinaster-Echinaster-sepositus-Etoile-de-mer-rouge-260/%28rOffset%29/19)에서 집게와 걷는 다리의 비율, 팔의 돌기와 관족 배열을 살폈다.
- [갈고둥과 식별 자료](https://keys.lucidcentral.org/keys/v3/TFI/start%20key/key/mollusca%20key/Media/HTML/Neritidae.html)와 [연체동물 해설의 Neritidae 항목](https://www.gutenberg.org/files/71693/71693-h/71693-h.htm)에서 껍데기와 덮개 모양, 더듬이와 눈의 위치를 확인했다.
- [몬터레이 베이 수족관의 보름달물해파리](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/moon-jelly)와 [캘리포니아대의 해파리 분류 자료](https://thescyphozoan.ucmerced.edu/Syst/Sem/Aurelia.html)에서 종 모양의 갓과 그 안쪽 관이 갈라지는 모습을 살폈다.

### 체리새우와 크릴새우

생물 목록의 작은 그림에는 기존 `macro.webp`를 사용한다. 수조 속 두 새우의 눈, 등껍질, 여섯 배마디, 다리, 더듬이와 꼬리 부채는 각각 입체로 만든다. 껍질을 따라 움직이는 색소 무늬와 겹눈의 반사광은 실행 중에 계산한다. 아래 자료는 형태와 움직임을 관찰하는 데 사용했으며 외부 사진을 실행 파일에 넣지 않았다.

- [체리새우 접사](https://www.skaii-and-shrimps.fr/les-neocaridina/8131-sakura-lot-de-10.html)에서 눈자루, 등 앞쪽의 톱니, 두 번째 배마디가 앞뒤 마디를 덮는 모양을 살폈다.
- [호주 남극 프로그램의 크릴 사진](https://www.antarctica.gov.au/news/2010/a-focus-on-krill/)에서 반투명한 껍질과 안쪽 색, 먹이를 거르는 가슴다리의 잔털을 살폈다.
- [조지아 공대의 크릴 유영 연구 포스터](https://bpb-us-e1.wpmucdn.com/sites.gatech.edu/dist/e/2583/files/2024/07/krill-swimming-modes-poster.pdf)를 참고해 배다리 다섯 쌍이 뒤에서 앞으로 차례로 움직이도록 했다. 힘을 주어 물을 밀 때는 부채를 벌리고 되돌릴 때는 접는다. 움직임의 크기와 주기는 수조 속 상대 속도에 맞춰 조절했다.

### [discus.webp](../public/tex/discus.webp)

Use case: photorealistic-natural. Asset type: transparent high-resolution texture atlas for UV mapping real-time 3D ornamental fish models. Square composition. Four isolated REAL freshwater aquarium fish arranged in an invisible 2 by 2 regular grid, exactly one full live adult fish per quadrant. Show exquisite National Geographic macro aquatic PHOTOGRAPHS of vibrant live individuals, not illustrations. Genuinely TRANSPARENT empty background. No type or labels, no lines, no props, no reflections or cast shadows or water effects. All four subjects in perfect orthographic lateral profile, noses pointing LEFT, spines straight and horizontal, heads at the same depth as tails, caudal fins fully spread to the right, no foreshortening. Fill each quadrant while leaving clear margins around EVERY fin, no overlap, never crop. Crisp sharp focus, distinct individually textured iridescent scales, wet dark pupils in little real jewel-like eyes, detailed gill plates, subtle nacre sheen, individually resolved translucent thin veined rays of the fins. Bright soft natural even neutral lighting from slightly above.
Top left is a bright vermilion and ivory orange-red pigeon blood DISCUS fish (Symphysodon), nearly circular, exquisite dense intricate maze of vermilion on cream, bright orange face, translucent tail.
Top right is a vivid electric turquoise blue and dark carmine red striped red turquoise DISCUS (Symphysodon), numerous fine meandering turquoise blue lines all over the body, round with red eye.
Bottom left is a gorgeous natural silver striped freshwater ANGELFISH (Pterophyllum scalare), black vertical bars, pointed high dorsal and anal fins and flowing long paired fine pelvic streamers, entire vertical span in frame.
Bottom right is a bright koi orange and white marble freshwater ANGELFISH, brilliant golden orange crown, pearl white flanks mottled with deep charcoal black patches, graceful high sail fins and thin long streamers. Tail and fins are all in frame, fish remain separate. This is an atlas of four different photographed real fish. Transparent negative space.

### [shoal.webp](../public/tex/shoal.webp)

Use case: photorealistic-natural. Asset type: a TRANSPARENT PNG fish skin texture atlas for 3D aquarium models. Tall portrait 2:3 composition. Show FOUR actual living freshwater aquarium fish isolated in four separate horizontal rows one above the other, on a truly transparent empty background, exactly one fish per row with even empty space separating the rows. Absolutely no writing, captions, lines, props, scene, reflections, cast shadows or logos. Each is its own impeccably sharp vibrant high-end natural history macro aquarium PHOTOGRAPH. They are perfect side views in orthographic left profile, all four noses to LEFT tails to RIGHT. Straight spines horizontal, no foreshortening, all fins spread including transparent tail, regular graceful posture. Whole full body with all fins in frame, fill the width while leaving a narrow clear margin all round. Detailed iridescent natural scales, realistic dark little pupils with glints, minute gill plates, very fine radiating ribs in translucent fins. Soft even daylight with natural bright colors.
Row 1 at the top: one cardinal tetra, Paracheirodon axelrodi, a glowing iridescent sky blue electric turquoise horizontal stripe from mouth through eye all the way to tail above a vivid scarlet red lower stripe along entire belly, transparent fins.
Row 2: one bright copper-orange harlequin rasbora Trigonostigma heteromorpha with the species' distinct jet black triangular wedge extending to base of tail and amber fins.
Row 3: one Boeseman's rainbowfish Melanotaenia boesemani with metallic iridescent sapphire blue head and brilliant sunny orange yellow rear half and tail.
Row 4 at the bottom: one pale cream panda cory catfish Corydoras panda with black panda eye band, dark blotch at base of tail, black dorsal fin, visible little downturned mouth and thin barbels. Photographic realism. Four separated side profiles in a single vertical column. Fully transparent negative space.

### [garden.webp](../public/tex/garden.webp)

Use case: photorealistic-natural. Asset type: transparent PNG albedo atlas for UV mapping ornamental aquarium fish 3D models. Four separate real living ornamental goldfish and carp PHOTOGRAPHS. Rectangular landscape 3:2 image with a completely invisible 2x2 grid, each fish isolated alone in its equally-sized quadrant surrounded on all sides by clear margin. All in strict orthographic left profile, swimming horizontally, all noses pointing to the LEFT, all tails RIGHT, spines straight, no foreshortening. Entire body including all unfurled fins in frame. Genuine transparent empty background, no water, no labels, no text, no props, no shadow or glow. Pristine lifelike real-world aquarium macro photography perfectly in focus, stunning individual scales, subtle pearlescent sheen and realistic little eyes, fine veined translucent fins, lit by soft even white daylight.
Top left: metallic fiery orange classic fancy fantail goldfish, Carassius auratus, deep rounded belly, tall dorsal, beautiful long flowing translucent orange fan tail separated into two lobes.
Top right: an exquisite classic white and red cap Oranda goldfish with a bright scarlet raspberry crown confined to the top of the head, pearly white rounded scales and elegant flowing milky fins, tail fully spread.
Bottom left: a real young slender Japanese Kohaku koi (Cyprinus carpio) pure white with three distinct large bright vermilion red islands across top and sides, little mouth barbels, silver white short fins.
Bottom right: a real young slender Japanese Showa koi (Cyprinus carpio), bold tricolor jet black, pearl white, red-orange natural mottled pattern, short fins, with two subtle barbels.
The four different fish must not overlap or touch. True transparent cutouts, no background.

### [reef.webp](../public/tex/reef.webp)

Use case: photorealistic-natural. Asset type: a TRANSPARENT PNG fish skin texture atlas for 3D aquarium models. Square format. Four separate living tropical marine fish in a regular 2 by 2 invisible grid, exactly one full animal in each quadrant with clear margin between fish. Four incredibly realistic, tack-sharp National Geographic macro PHOTOGRAPHS of real fish in perfect orthographic lateral profile. All noses pointing LEFT, all tail fins RIGHT, swimming straight, spines horizontal, no foreshortening at all. Show one side only. Fins fully unfurled. Never crop, include all fins. Each fills its own quadrant with space all around, no overlap. Perfectly TRANSPARENT negative space. No writing, marks, shadows, rocks, water, bubbles, reflections, or props anywhere. Exquisite fine natural scales, realistic small eyes and gill plates, individually resolved delicate fin rays, vivid colors in neutral soft even light. No stylization.
Top left: a real orange ocellaris clownfish Amphiprion ocellaris, three pure white vertical bands edged with black, dark fin edges and translucent rays.
Top right: one spectacular real wild bright lemon yellow tang Zebrasoma flavescens with raised triangular fins, little white spine on caudal peduncle.
Bottom left: one real brilliant cobalt blue regal tang Paracanthurus hepatus with black palette marking, yellow caudal fin, slight natural scale mottling, accurate anatomy.
Bottom right: one beautiful real copperband butterflyfish Chelmon rostratus with narrow pointed snout, orange and white bands and black false eyespot.
Natural fish photography with transparent background, zero borders, no cartoon style.

### [exotic.webp](../public/tex/exotic.webp)

Use case: photorealistic-natural. Asset type: transparent PNG albedo atlas for 3D tropical marine fish models. Exactly FOUR separate living reef fish, regular 2x2 grid. Landscape 3:2 format with one fish in each invisible quadrant. All four separately isolated in transparent negative space with clear margins on all sides of each, no contact. Sharp National Geographic natural history macro PHOTOGRAPHS, lifelike, bright natural iridescent scales and delicate fin rays, tiny realistic eyes, crisp detail. Orthographic lateral side profile only. All mouths point LEFT, tail to the right, spines perfectly straight and horizontal, no foreshortening and never crop. All fins spread. Soft natural uniform studio light. Absolutely no writing, marks, props, cast shadows, scenery, bubbles, or water, completely transparent background.
Top left: one real small coral reef female lyretail anthias Pseudanthias squamipinnis, luminous orange pink iridescent body, lavender stripe under the eye, graceful forked lyre tail.
Top right: one real blue-green chromis Chromis viridis with shimmering pale turquoise green scales, translucent fins, fine blue markings.
Bottom left: one real brilliant royal gramma Gramma loreto with bright purple-violet front half of body and intense yellow rear half and tail, rayed fins, individual luminous scales, bright distinct colors.
Bottom right: one real spectacular emperor angelfish Pomacanthus imperator adult displaying its accurate intricate royal blue and yellow curved horizontal stripes, black band through the eye with fine blue edges, yellow tail.
Real aquarium fish photography with transparent background. No text.

### [turtle.webp](../public/tex/turtle.webp)

Use case: photorealistic-natural. Asset type: texture atlas for UV mapping of a realistic 3D green sea turtle model. A square 2 x 2 grid with no visible lines. Four separate, scientific ultra-high definition macro PHOTOGRAPHS showing views of a healthy young green sea turtle (Chelonia mydas) swimming in a neutral straight posture, layout as follows. Upper left quadrant: perfectly orthographic top-down dorsal view of entire beautiful brown and olive amber sea turtle carapace ONLY, oval shell tightly filling that quadrant, head side oriented up, back end down, lighter fine hexagonal seams between natural mottled patterned scutes. Upper right quadrant: a sharp full side profile, facing LEFT, of just the turtle's handsome head and neck. Cream and dark olive speckled polygonal scales on head with pearlescent borders, realistic little black glinting eye, nostrils and short beak, natural wrinkles at neck. Bottom left: full top view of a single large tapered foreflipper stretched out horizontally left to right like a wing, covered with beautiful olive brown natural mosaic of scales, large end to left, tip to right. Bottom right: complete full body smaller turtle with flippers swimming forward, facing LEFT in slight three quarter side view, a beautiful spot illustration photo for a little icon. All four texture references are neatly separated by transparent gaps, each completely within its own quadrant. Exquisite natural real life details, even diffuse daylight, perfect sharp focus. True empty transparent background. Absolutely no writing, labeling, frame, shadow, no scenery or props.

### [macro.webp](../public/tex/macro.webp)

Use case: photorealistic-natural. Asset type: transparent PNG texture atlas for UV mapping 3D models of aquatic invertebrates. A square sheet composed of four stunning, true-to-life, perfectly focused individual wildlife macro PHOTOGRAPHS with no environment. Transparent negative space. No text, borders, shadows, reflections, no other objects. Each complete animal isolated in its own quadrant of a 2x2 invisible grid with clear empty margins on all sides. All four lighted by soft even light. Photographic details such as minute particles of pigment and the glossy surfaces of live animals.
In top left quadrant, side profile of singlereal Antarctic krill (Euphausia superba) facing left with realistic dark black eyeball and translucent pearly pink-red shell, delicate feathery legs and antennae, tail nearly horizontal.
In top right quadrant, beautiful solid red cherry shrimp Neocaridina davidi in side profile facing left with individual bright red segments and tiny legs and feelers.
In bottom left quadrant, spectacular living bright amber, dark brown and gold banded round freshwater aquarium snail with spiral zebra nerite patterned shell in side profile facing left and antennae raised.
In bottom right quadrant, one exquisite living moon jellyfish Aurelia aurita, pale translucent cool silvery aqua with delicate, subtle blue lavender glowing rim, graceful fine tendrils gently trailing below, four horseshoe markings visible through the rounded, gently domed bell seen from slightly above. Vivid photographic realism. True transparency around all four subjects.

### [marine.webp](../public/tex/marine.webp)

Use case: photorealistic-natural. Asset type: transparent PNG albedo atlas for UV mapping 3D models of marine animals. A square 2 x 2 grid with no visible lines. Exactly FOUR separate flawless, scientific ultra-sharp macro PHOTOGRAPHS, lit by even bright diffused white light. All separate subjects isolated in their own quadrants surrounded by clear margins with no contact. True TRANSPARENT empty background. No text, marks, shadows, water, bubbles, scenery, tools, or props.
TOP LEFT: one spectacular real yellow-orange long-snouted seahorse Hippocampus, upright, strictly in side profile looking to the LEFT, clearly visible tiny black eyes and beautiful warm golden articulated bony ridges and speckled surface, perfect curled tail and small translucent dorsal fin. Show whole animal.
TOP RIGHT: one real blue spotted ribbontail ray (Taeniura lymma) viewed directly from overhead in a perfect orthographic TOP DOWN aerial view of the entire flat oval body with outstretched fins spread completely flat and perfectly symmetrical. Snout pointing straight UP, tail pointing DOWN. Beautiful sand beige skin with many electric blue spots. Its long whip tail can be truncated so the disk fills most of the quadrant.
BOTTOM LEFT: one realistic top view of a red-orange marine crab from directly overhead with detailed natural mottled carapace, all 8 legs and two claws spread, perfect bilateral symmetry, facing UP.
BOTTOM RIGHT: one real red-orange spotted sea star with five spread arms, directly overhead with one arm pointing UP, detailed texture on its back. Empty transparent negative space. Never include writing or frames. True-to-life vivid photographed wildlife colors.

### [leaves.webp](../public/tex/leaves.webp)

Use case: photorealistic-natural. Asset type: transparent PNG albedo texture atlas for realistic 3D models of live aquatic aquarium plants. A square flat lay botanical sheet, no background at all, composed of exactly FOUR separate single freshwater plant LEAVES laid out vertically side by side in ONE row like ||||, evenly spaced across four equal width invisible columns. Each blade is perfectly straight and points directly UP, central midrib vertical, from its very short petiole at the bottom to its tip near the top edge. All four almost as tall as the frame, uncropped, NO overlaps, transparent gap between.
1st on the left: an elongated rich forest green Anubias lanceolata leaf with pronounced real lighter central vein, gently undulating margins and ribbed texture.
2nd: a beautiful vibrant yellow-green lanceolate Amazon sword plant leaf with delicate, paler, curving parallel long veins.
3rd: a brilliant warm ruby red slightly wavy slender Ludwigia leaf, orange scarlet tips, luminous fine veins.
4th on right: a long fern-green Cryptocoryne balansae underwater leaf with fine puckered corrugated texture, wavy margins.
The four living leaves are facing the camera directly, carefully pressed flat, absolutely lifelike macro PHOTOGRAPHS with extremely sharp fine botanical details and irregular natural mottling, healthy translucent foliage, natural sheen, gently lit by uniform diffused daylight. NO droplets, absolutely no text, lines, borders, water, soil, roots, branches, flowers, shadows or special light effects. True TRANSPARENT negative space.

## 지형

바위와 바닥, 유목의 표면은 [Poly Haven](https://polyhaven.com/license)의 CC0 자료를 썼다. 모델은 glTF Transform으로 면 수를 줄이고, 색과 법선 지도를 WebP로 압축했다. 실행 중에는 외부 사이트에 접속하지 않는다.

- lichen · [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02)
- moss · [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01)
- sand · [coast_sand_03](https://polyhaven.com/a/coast_sand_03)
- gravel · [ganges_river_pebbles](https://polyhaven.com/a/ganges_river_pebbles)
- pebbles · [dry_river_pebbles](https://polyhaven.com/a/dry_river_pebbles)
- bark · [bark_brown_01](https://polyhaven.com/a/bark_brown_01)
- lava · [dark_rock_02](https://polyhaven.com/a/dark_rock_02)
- coral · [coral_gravel](https://polyhaven.com/a/coral_gravel)

모래·잔자갈·강돌·산호사의 `_relief.webp`는 위 자료에서 높이, 틈이 어두워지는 정도, 표면 거칠기를 한 장에 담았다. 카메라가 바닥에 가까워지면 빛과 시선이 먼저 닿는 위치를 이 높이로 추정한다. 큰 자갈과 낙엽, 가지, 빈 조개껍데기와 산호 조각은 별도 입체 모형이다.

### 소품과 부착 생물

석재와 금속도 [Poly Haven의 CC0 자료](https://polyhaven.com/license)에서 색과 표면 굴곡을 가져왔다. 실제 조형은 코드로 만들고 재질이 물에 잠긴 높이, 면의 기울기, 모서리와 무늬에 따라 색과 반사광을 바꿨다.

- 석등과 이끼 표면 `tex/lichen_*` · [Mossy Rock](https://polyhaven.com/a/mossy_rock)
- 풍화된 돌 `tex/limestone_*` · [Rock Pitted Mossy](https://polyhaven.com/a/rock_pitted_mossy)
- 닻과 쇠사슬 `tex/oxide_*` · [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02)

## 수중 배경과 수초 잎

강과 산호초의 뒷배경, 길쭉한 수초 잎은 내장 이미지 생성 도구로 제작했다.

### [river.webp](../public/tex/river.webp)

Use case: photorealistic-natural. Asset type: a wide landscape 2.5:1 environmental photography backplate, for the distant background behind a live freshwater aquascape. Full bleed wide panoramic underwater photograph, a hauntingly beautiful crystal clear spring-fed Amazonian flooded forest riverbed. We are submerged looking horizontally into the luminous deep cyan blue turquoise middle distance of a pool. The surface is entirely out of frame above the camera. No animals or fish anywhere at all. Soft pale shafts of sunlight filtering diagonally from near the upper left through blue clear water, fading naturally into beautiful deep dark petrol blue toward the bottom right. Rich dark cool edge shadows, major sense of underwater depth, real subtle scatter and suspended tiny specks of plankton. Dark intricate networks of gnarled submerged tree roots, moss-covered jagged boulders, layered fine green aquatic leaves and aquatic ferns recede into the distant mist along the far left and right edges only; a low shadowed bank of pebbles and mossy aquatic plants along the bottom 15 percent runs from edge to edge. In the far distance a barely visible receding ravine down the middle. Luminous clear negative space dominating center, center top and center sides. Perfect cinematic natural history photography shot on a full frame camera underwater, 35mm lens, real nature with beautiful deep blacks and cyan water gradients, NO illustration, NO rendering. No fish, no animals, no people, no visible water surface, no air, no large bubbles, no foreground objects, no titles, no letters, no logos, no borders.

### [oasis.webp](../public/tex/oasis.webp)

Use case: photorealistic-natural. Asset type: an ultra wide high-end nature photography background for a freshwater planted aquascape, landscape, 2.5:1 panoramic format. Full bleed real underwater photo. We are underwater looking straight horizontally through the deep middle of a beautiful lush natural submerged botanic garden. Abundant and infinitely varied aquatic greenery and fine moss cushions along bottom in shadows, frothy delicate yellow-green tips of plants edged by slanting natural sunlight. In the distance a concealed dark blue forest of long underwater ribbon leaves and dark driftwood roots. Densely planted in layers on left and right edges with one prominent dark intricate craggy dragon stone on the left. CENTER is mostly empty deep teal blue and clear green negative space, soft light in the water. Distinct dark layers of lush plants following bottom contour on the lowest 20 percent all the way across, the central 70 percent of frame should be open tranquil blue green water. Gentle water haze, rays of light from above the frame. Absolute naturalism, breathtaking aquascaping contest photograph with gorgeous deep shadows. Camera underwater level to substrate, straight horizon. An empty habitat. Absolutely NO fish, shrimp or animals. No foreground objects, no surface, no large bubbles, no borders, no text, no illustration, no titles, no props, no visible tank edges.

### [lagoon.webp](../public/tex/lagoon.webp)

Use case: photorealistic-natural. Asset type: an ultra wide 2.5:1 panoramic underwater marine background for a realistic 3D saltwater aquarium. Full-bleed documentary underwater photograph of an empty coral reef canyon, an inviting radiant crystal clear tropical lagoon. View horizontally, straight forward into the open luminous blue middle distance, deep rich royal blues toward the bottom, soft cyan sunlight streaming through the open sea from high above left. The water surface is out of frame. A small part of the reef only at the very bottom and near far right and far left edges, real complex little staghorn and table corals, sea fans, big blue and purple tube sponge colonies and rock ledges receding into the bluish mist of the distant reef, in subtle natural colors through layers of water. Natural blue rays and atmospheric haze. 70% of image beautiful deep clear blue open water, large calm uncluttered negative space in center. Rich dark shadows and great sense of depth. Professional breathtaking underwater nature documentary photography, 35mm lens. No fish or other moving animals anywhere, no diver, no foreground objects, no waterline, no bubbles, no text, no logos. Absolutely photorealistic, not an illustration or CGI.

### [fronds.webp](../public/tex/fronds.webp)

Use case: photorealistic-natural. Asset type: transparent albedo map for modeling individual leaves of tropical aquarium plants. Square composition, four different long thin leaf specimens placed upright and strictly side by side in one single row on a true transparent background. Photographic natural history texture scan, each leaf is a real green underwater plant specimen in sharp macro close-up with a clear outline including tiny veins and fine details. Each individual is tall and fills a different quadrant column top to bottom, including its short stem on bottom. Even diffused daylight. Specimens precisely upright, separate and strictly parallel, evenly spaced, green tips pointing straight up. No root balls, water drops, captions, lettering or labels. In order from left to right: 1 - a slender bright green isolated stem of Christmas moss (Vesicularia montagnei) with very fine little pointed fern-like branchlets, delicate feathery translucent fresh lime tips. 2 - one strikingly detailed slender whorl of live vivid golden green Cabomba with finely divided soft translucent fronds and many needles. 3 - one straight stem of aquatic Rotala rotundifolia with bright pink-red new leaves radiating delicately, copper burgundy at the base. 4 - a single long branching fern leaf of Bolbitis heudelotii (African water fern), deep emerald green lobed semi-translucent pinnae. The green and red specimens do NOT touch, are not cropped, and all gaps are entirely transparent. Extremely crisp photographic acuity, no black outlines, no borders or water, no harsh shadows.

## 스캔한 유목, 돌과 화분

- log · [dead_tree_trunk_02](https://polyhaven.com/a/dead_tree_trunk_02)
- twigs · [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01)
- slab · [rock_09](https://polyhaven.com/a/rock_09)
- pot · [planter_pot_clay](https://polyhaven.com/a/planter_pot_clay)

## 산호 표본

스미스소니언 소장 표본의 공개 3D 자료에서 바닥의 전시대를 제거하고 크기와 색을 바꾸었다. 해면, 부채산호, 테이블산호와 말미잘은 코드로 만들었다.

- [사슴뿔산호 표본](https://mint.gg/free-3d-models/staghorn-coral-specimen) · Acropora secale · CC0
- [뇌산호 표본](https://mint.gg/free-3d-models/brain-coral-specimen) · Favia danai · CC0

## 수조 외관

수조 받침과 벽에는 [Poly Haven의 CC0 자료](https://polyhaven.com/license)를 사용했다. 색상 지도를 WebP로 변환해 담았다.

- walnut · [American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer)
- plaster · [Grey Plaster 02](https://polyhaven.com/a/grey_plaster_02)

## 추가 수중 배경

아래 2장의 배경은 내장 이미지 생성 도구로 제작했다.

### [roots.webp](../public/tex/roots.webp)

Use case: photorealistic-natural. Wide 2.6 to 1 panoramic underwater environmental photography background plate for a real-time nature aquarium. A breathtaking nature documentary full-frame underwater photograph of an Amazonian clearwater igapó forest river during high water. Camera completely submerged looking horizontally across the river into the flooded forest from a low diver's viewpoint. Ultra natural emerald turquoise green-blue water with extraordinary photographic clarity at near distance, fading in cool green blue falloff. Asymmetric. Dark mysterious twisting submerged tree branches and dramatic sinuous roots arch from the upper right down through the center-right, festooned with very fine hanging roots and fluffy delicate aquatic moss. A layered receding forest of slender jagged drowned tree trunks in silhouette in uneven groups extends all the way across the middle distance. Down low over the bottom 30 percent across the ENTIRE frame, irregular banks of luscious green aquatic plants in soft focus, thin grasslike leaves, tangled branches with soft brown biofilm and luminous patches of moss over water-worn stones. Natural negative space at 38 percent from the left with an ethereal pale cyan shaft of sunlight coming down diagonally from above, shimmering with very subtle dust particles. Very distant tree silhouettes disappear into deep blue green water. The midground should look like a complex REAL lush underwater forest, visibly textured but with soft underwater atmospheric depth. Surface almost entirely cropped out, just a few blurry blue glints at very top. Organic shadows, sun-dappled, imperfect. No animals of any kind, no fish, no buildings, no tank equipment, no diver. Not a painting or a fantasy landscape. No text. Photographic, very high detail, color rich, deep natural blacks, no synthetic glow, not overly bright.

### [canyon.webp](../public/tex/canyon.webp)

Use case: photorealistic-natural. Panoramic underwater wildlife photography, full-bleed wide aspect 2.6:1, a photorealistic background plate for a marine aquarium. Realistic underwater nature documentary photograph of the middle distance of a rich biodiverse coral reef in the western Pacific in crystal clear deep azure blue water. Camera is completely underwater looking horizontally into a natural irregular reef canyon through very clear blue water. Tall, shadowed branching coral growths in muted dark purples and indigo on encrusted craggy outcrops laid out asymmetrically across the middle, the highest on the left where the reef reaches 65 percent up the frame; a narrower rocky coral spire just right of center reaches almost halfway up the frame, receding into the bright blue haze. Intricate table corals and thickets of beautiful teal and pink Acropora, tan and violet sponges and delicate gorgonian sea fans grouped in rich intergrown colonies. Overlapping soft layers of big and small blue reef mounds lead down toward an S-shaped turquoise channel in center. An exquisite detailed bed of natural live rock and corals stretches across the entire bottom edge. A luminous electric cerulean blue opening above center-right, broken scattered beams of sunlight, marine snow in currents, luminous sun-dapple over the coral tops, deep contrast, darkest shadows, pale watery blue flecks of reflection barely visible at the very top, no waterline, genuine underwater optics. An inviting sense of cool blue depth and serenity; far reef silhouettes are softly blurred and lose red wavelengths. Absolute photographic realism and biological detail, authentic imperfect nature, no artificial lights or plastic, no fantasy forms. NO fish, no starfish, no turtles, no animals except for corals, NO divers, NO text or symbols. Pure natural underwater landscape.


## 물과 유리의 구현 참고 자료

수면을 직접 눌러 파문을 만드는 상호작용과 빛이 모이는 모습을 [WebGL Water](https://madebyevan.com/webgl-water/)에서 확인했습니다. 파장을 달리한 물결과 미세 기울기, 화면을 이용한 굴절 계산에는 [GPU Gems의 수면 모델](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models)과 [GPU Gems 2의 굴절 표현](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-19-generic-refraction-simulation)을 참고했습니다.

수조의 출수구, 생물, 기포가 만드는 물결과 수심별 집광, 유리면별 카메라 계산은 이 프로젝트에서 구현했습니다. 실행할 때 위 사이트에 연결할 필요가 없습니다.

## 물고기 몸과 수면의 빛

[플리머스 국립해양수족관의 흰동가리 영상](https://commons.wikimedia.org/wiki/File:Amphirion_ocellaris.ogv)에서 가슴지느러미와 꼬리가 움직이는 모습, 방향을 바꾸는 순간과 머무는 자세를 관찰했습니다. 회전할 때 쓰는 지느러미와 물살의 관계는 [Hawkins 외의 나이프피시 회전 연구](https://journals.biologists.com/jeb/article-pdf/225/7/jeb243498/2139353/jeb243498.pdf)를 참고했습니다. 종별 박자와 회전 폭은 관상용 수조에 맞춰 조정한 값입니다.

[물고기 피부의 반사층에 관한 연구](https://pmc.ncbi.nlm.nih.gov/articles/PMC4345507/)를 참고해 몸 색과 각도에 따라 달라지는 반사광을 따로 계산했습니다. 물고기를 따라갈 때 머리 주변의 수조를 여섯 방향에서 그려 눈과 피부에 반영합니다. 이마와 턱, 아가미, 지느러미는 위에 기록한 생물 이미지의 윤곽과 색을 사용합니다.

[McGuire와 Mara의 화면 공간 광선 추적 논문](https://jcgt.org/published/0003/04/04/paper.pdf)을 참고해 반사·굴절된 빛이 물속 물체에 닿는 지점을 화면 깊이에서 찾습니다. 물결 경사와 물고기의 자세는 직전 상태까지 보관해 짧은 노출 시간 동안 변한 빛을 계산합니다. 참고 영상과 논문은 실행 파일에 포함하지 않았습니다.


## 지느러미의 연결과 빛

디스커스 등 20종의 등지느러미와 뒷지느러미가 꼬리를 만나는 경계는 같은 점을 공유합니다. 각 부위의 휘어짐과 빛 투과율을 경계에 걸쳐 서서히 바꿉니다. 겹꼬리는 한 줄기에서 갈라져 양쪽으로 펼쳐지며 화면에서 먼 쪽을 먼저 그립니다.

지느러미의 바깥 선은 내장된 무늬 지도의 투명도에서 찾아 얇은 두께를 줍니다. 가슴지느러미는 몸통 단면 안쪽에 심고, 종류별 색과 지느러미 살의 결을 따로 계산합니다. 엔젤피시의 긴 배지느러미와 잉어류의 수염은 구부러지는 입체 모형입니다. 접사에서는 지느러미를 그리기 전에 몸통과 다른 물고기를 포함한 장면을 한 번 그려, 몸 위에 접혔을 때 비치는 비늘과 바깥으로 펼쳤을 때 멀리 보이는 바닥을 구분합니다.

### 물고기의 방향 전환

방향 전환은 [Howe와 Astley가 분석한 물고기 몸통의 굽힘](https://pubmed.ncbi.nlm.nih.gov/32696582/), [잉어가 몸을 돌리는 과정](https://pubmed.ncbi.nlm.nih.gov/18055627/), [Drucker와 Lauder의 지느러미별 역할 연구](https://cpb-us-e1.wpmucdn.com/sites.harvard.edu/dist/6/58/files/2022/03/DruckerLauder2001b.pdf#page=12)를 참고했다. 가슴지느러미 양쪽을 다르게 펼치고 어깨에서 꼬리까지 휨이 순서대로 전달된다. 꼬리가 제자리로 돌아오는 시간과 반동은 이 수조의 어종과 체형에 맞춰 조정했다.

꼬리 막의 앞뒷면과 가장자리를 닫고 한 단면의 점이 같은 등뼈 위치를 따라 움직이게 했다. 몸통과 가슴지느러미가 겹치는 깊이는 어종별 가슴 폭에 맞췄다. 색, 빛 투과, 그림자와 마우스 선택에 모두 같은 변형을 쓴다.

## 새 원경

내장 이미지 생성 도구(image_gen)로 가로 약 2,076픽셀인 원경 네 장을 생성했다. 수조에 보이는 생물, 유영, 물결, 광량 변화와 전경의 돌, 수초, 유적은 실행 중에 그린다.

### [계류](../public/tex/spring.webp)

Use case: photorealistic-natural. Asset type: very wide panoramic environment map, aspect ratio 2.74:1. Photograph from a professional fixed underwater camera submerged in a crystal clear freshwater spring pool fed by a Japanese mountain stream, pointing horizontally into the distance toward a submerged wooded bank. Verdant, calm and luminous. Capture the exquisite layers of distance of a real, pristine spring creek underwater with rippling light. A quiet sunny emerald-turquoise green opening, lit from above, occupies the middle 50 percent of the frame. Down at the bottom third are distant low hummocks of luxuriant feathery moss and waterweeds growing between dark worn river boulders and a meandering pebbly riverbed in the distance. In the far left and far right margins, a tangle of fine wiry alder roots extends down the banks among the stones, with a few submerged dark fallen branches, leaves of waving ribbon grasses. Natural irregular composition. The water has luminous mint highlights and gets progressively more softly hazy in the distance. Translucent aquatic greens and muted earthy olive-brown stones, dappled natural sunlight, delicate shadows. Deep water above, NO visible surface or sky, no dry land. NO fish or animals, no people, no bubbles, no buildings, no aquarium glass or equipment, no foreground objects. Exceptionally realistic outdoor nature photography, no painting, no rendering, no text, no borders, edge-to-edge extra-wide panorama.

### [해저 유적](../public/tex/sunken.webp)

Use case: photorealistic-natural. Asset type: wide, 2.74:1 panoramic environment texture for the far distance of a submerged ancient ruins aquarium. A single very high resolution, natural documentary wide-angle photograph from a diver's level, camera pointing horizontally in perfectly clear, deep Mediterranean blue seawater, far below the surface. Looking across a quiet underwater archaeological site. In the lower third, on the ocean floor in the DISTANCE are the evocative remains of ancient limestone walls and a few worn, broken, fluted columns disappearing as layers of soft, blue, atmospheric silhouettes into the water. A few crumbled steps fading away to the left, tiny encrusting corals, sea grasses and richly textured marine growth on low rubble at far left and far right. The middle is a deep receding sandy passage into open blue water between the remains, very low contrast. Architectural scale is small in this composition, all ruins quite far away. Water fills most of the frame including the entire top half, dark marine blue at the sides and luminous cyan-blue near upper centre. Gradual falloff of underwater sunlight, extremely soft faint rays from a high angle. High detail with natural imperfections. No visible waterline, no foreground objects or large structures, NO fish or animals, no divers, no bubbles, no text, no frames, no UI, no illustration, no digital art. Keep the image very wide.

### [수몰 신전](../public/tex/temple.webp)

Use case: photorealistic-natural. Asset type: an extra-wide cinematic panoramic photograph for a submarine scenery texture in a 3D aquarium. 2.74:1 horizontal composition. The lost colonnade, a real underwater archaeology dive in deep clear blue seawater. Dramatic, dark, shadowy and extraordinarily atmospheric. View looking down a sunken avenue of tall ancient, eroded, encrusted marble temple columns among jumbled slabs, broken crossbeams, old arches and rocks. The layered, broken colonnades rise from the bottom all the way to the upper 20 percent of the photo, gradually disappearing into luminous deep cyan water. IMPORTANT: put ancient standing pillars with sections of stone lintel above them toward the CENTER third of the image, with a tiny distant stairway at the bottom of the exact center, some collapses and others still standing. Uneven asymmetrical spacing of a real ruined archeological site. The columns have marine growth on them and small patches of seaweed. Muted bluish green underwater shadows with a wash of turquoise natural light towards top centre. Soft hazy depth of water in the distance. Mid-distance and background structures, no close foreground objects. Underwater documentary photography, natural high local detail, crumbling stone, subtle shafts from above. Empty of fish, wildlife, divers and people. No surface or horizon, no bubbles, no fonts or logo, no glass, no tank frame, no illustrations, no neon or cartoon look. Full bleed ultra wide photo.

### [연못](../public/tex/pond.webp)

Use case: photorealistic-natural. Asset type: an extremely wide panoramic photographic texture for the distant scenery of a Japanese woodland koi pond underwater. Wide aspect 2.74:1. Underwater landscape documentary photo, camera fully submerged, looking horizontally across the clear water of a tranquil, lush countryside pond on a warm summer morning. The image shows only underwater scenery in the middle and far distance. On either side there are groups of spindly red-brown lotus and waterlily stems rising up from a bed of smooth dark moss-covered boulders. A submerged curving dark weathered root of an old willow tree with scattered bryophytes leans diagonally into the right margin, and a cluster of fine feathery milfoil in the left. Low central valley between mossy rocks fading off into a pool of clear amber green water, open and calm. Soft glowing golden light filtering down from the upper left through unseen lily pads, dappled and hazy in the olive jade shadows. Delicate tones of moss green and olive gold. Photographic details, realistic contrast, authentic submerged pond, natural depth, no close foreground objects. Water fills the whole view. Entirely underwater, no above-water view, no waterline, NO fish or other animals, no bubbles, buildings, equipment, or people, no text, no frame. Exceptional ultra-wide nature photography.
