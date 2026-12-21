import { Color, Float32BufferAttribute } from 'three'
import { atlasSize, clamp, kinds, mix } from '../world/catalog.ts'
import { profiles } from '../world/gaits.ts'
import type { Kind } from '../world/catalog.ts'
import { edgeOfFan, edgeOfFin, type FinMask } from './finEdge.ts'
import { section, Surface, tau } from './geometry.ts'
import type { V3, Four } from './geometry.ts'

// Fin insertion along the midline followed by seven equally spaced
// offsets in atlas pixels from the snout to that insertion. These were
// sampled on each species' opaque contour before the first fin ray.
type Outline = [number, number, number, number, number, number, number, number]
export const flankGrid = { count: 21, lead: 3, stride: 0.016 } as const
interface Plan {
  crown: Outline
  chin: Outline
  spine: Four[]
  eye: V3
  fin: Four
}

// Sections and fin attachments in atlas pixels. The fourth coordinate is
// the lateral radius; no camera-facing planes are used for the fish bodies.
export const plans: Partial<Record<Kind, Plan>> = {
  red: {
    crown: [0.194, 3, 4, 9, 11, 14, 15, 16],
    chin: [0.178, 3, 4, 1, -3, 4, 7, 10],
    spine: [
      [25, 322, 333, 3],
      [48, 273, 350, 26],
      [85, 205, 392, 43],
      [140, 148, 429, 54],
      [240, 95, 473, 58],
      [317, 85, 470, 52],
      [400, 145, 412, 35],
      [461, 234, 337, 20],
      [487, 249, 326, 12],
    ],
    eye: [102, 283, 21],
    fin: [179, 347, 266, 292],
  },
  blue: {
    crown: [0.178, -3, -3, 7, 12, 15, 17, 19],
    chin: [0.179, 5, 8, 9, 16, 15, 18, 22],
    spine: [
      [647, 327, 341, 3],
      [673, 254, 359, 26],
      [711, 196, 400, 41],
      [771, 142, 433, 54],
      [849, 103, 470, 56],
      [936, 92, 466, 51],
      [1016, 154, 415, 36],
      [1077, 235, 340, 18],
      [1112, 254, 325, 11],
    ],
    eye: [716, 294, 21],
    fin: [788, 365, 872, 321],
  },
  angel: {
    crown: [0.432, 7, 9, 9, 9, 10, 11, 10],
    // The paired filaments insert into the belly well before the first
    // anal ray. Follow the flesh between them instead of retracing them
    // as part of a thin midline sheet.
    chin: [0.444, 5, 6, 9, 11, 8, 5, 9],
    spine: [
      [18, 806, 818, 2],
      [52, 788, 853, 17],
      [90, 756, 905, 30],
      [148, 719, 951, 41],
      [206, 695, 965, 44],
      [273, 707, 951, 38],
      [337, 752, 896, 24],
      [374, 798, 873, 13],
      [416, 796, 882, 9],
    ],
    eye: [87, 811, 21],
    fin: [155, 865, 225, 826],
  },
  koiAngel: {
    crown: [0.431, 5, -2, 2, 3, 5, 4, 3],
    chin: [0.424, 5, 1, 11, 12, 10, 8, 15],
    spine: [
      [636, 801, 813, 2],
      [663, 784, 845, 19],
      [708, 743, 907, 32],
      [759, 707, 948, 42],
      [836, 682, 962, 45],
      [909, 702, 944, 36],
      [972, 765, 893, 22],
      [1016, 801, 879, 12],
      [1049, 803, 886, 9],
    ],
    eye: [710, 808, 21],
    fin: [784, 862, 859, 823],
  },
  tetra: {
    crown: [0.509, 8, 6, 6, 6, 4, 3, 2],
    chin: [0.427, 4, 6, 7, 12, 10, 5, 1],
    spine: [
      [31, 217, 230, 2],
      [61, 185, 251, 37],
      [115, 160, 274, 61],
      [206, 131, 289, 71],
      [323, 110, 310, 65],
      [447, 104, 298, 54],
      [598, 132, 257, 40],
      [726, 151, 225, 27],
      [799, 158, 224, 19],
    ],
    eye: [104, 211, 34],
    fin: [211, 265, 328, 285],
  },
  rasbora: {
    crown: [0.448, 3, 0, 1, 5, 6, 5, 5],
    chin: [0.445, 8, 2, -4, -4, 1, 8, 15],
    spine: [
      [32, 553, 568, 3],
      [82, 513, 600, 45],
      [156, 481, 641, 69],
      [266, 451, 670, 78],
      [366, 438, 658, 69],
      [500, 469, 626, 53],
      [615, 495, 596, 34],
      [735, 511, 585, 23],
      [772, 510, 594, 17],
    ],
    eye: [113, 555, 34],
    fin: [220, 619, 330, 643],
  },
  rainbow: {
    crown: [0.432, 10, 0, -2, -2, 0, 3, 4],
    chin: [0.331, 2, 3, 6, 10, 10, 9, 7],
    spine: [
      [32, 933, 946, 2],
      [86, 889, 976, 46],
      [155, 846, 1003, 67],
      [264, 799, 1044, 89],
      [418, 781, 1056, 98],
      [567, 794, 1020, 79],
      [720, 849, 969, 43],
      [801, 879, 955, 31],
      [839, 873, 961, 18],
    ],
    eye: [113, 920, 32],
    fin: [239, 933, 362, 887],
  },
  cory: {
    crown: [0.446, 25, 12, 16, 17, 17, 14, 14],
    chin: [0.393, 5, -4, 1, 6, 8, 9, 11],
    spine: [
      [68, 1394, 1405, 4],
      [117, 1323, 1426, 44],
      [206, 1271, 1443, 89],
      [313, 1235, 1451, 103],
      [393, 1218, 1440, 91],
      [525, 1244, 1437, 70],
      [666, 1293, 1414, 44],
      [756, 1311, 1408, 28],
    ],
    eye: [188, 1334, 31],
    fin: [279, 1430, 458, 1402],
  },
  gold: {
    crown: [0.438, 13, 1, 2, 2, 4, 5, 5],
    chin: [0.359, 8, 5, 5, 5, 5, 7, 9],
    spine: [
      [42, 295, 308, 4],
      [77, 253, 340, 47],
      [129, 222, 369, 78],
      [198, 178, 397, 102],
      [274, 153, 410, 110],
      [343, 169, 389, 88],
      [398, 196, 327, 55],
      [437, 214, 276, 26],
      [453, 218, 270, 12],
    ],
    eye: [101, 292, 21],
    fin: [182, 359, 283, 398],
  },
  cap: {
    crown: [0.425, 15, 17, 15, 10, 11, 14, 4],
    chin: [0.279, -8, -8, -6, -5, -5, -6, -4],
    spine: [
      [802, 297, 312, 3],
      [820, 220, 333, 46],
      [864, 177, 359, 86],
      [912, 157, 385, 104],
      [991, 168, 407, 114],
      [1072, 146, 399, 108],
      [1134, 169, 361, 76],
      [1170, 187, 289, 42],
      [1201, 205, 261, 19],
    ],
    eye: [869, 281, 22],
    fin: [950, 354, 1036, 407],
  },
  kohaku: {
    crown: [0.441, 15, 17, 18, 17, 13, 10, 7],
    chin: [0.279, 8, 3, 5, 6, 6, 6, 7],
    spine: [
      [19, 793, 807, 4],
      [54, 768, 825, 32],
      [128, 729, 842, 62],
      [231, 694, 856, 76],
      [331, 688, 856, 79],
      [445, 712, 843, 58],
      [532, 742, 818, 35],
      [595, 741, 822, 22],
    ],
    eye: [87, 790, 15],
    fin: [183, 834, 255, 890],
  },
  showa: {
    crown: [0.425, 14, 14, 11, 12, 11, 10, 8],
    chin: [0.231, 6, 1, 3, 6, 8, 10, 10],
    spine: [
      [777, 795, 808, 4],
      [806, 775, 830, 41],
      [896, 723, 846, 68],
      [1006, 696, 858, 79],
      [1111, 697, 859, 74],
      [1204, 718, 844, 63],
      [1295, 745, 821, 34],
      [1349, 742, 823, 21],
    ],
    eye: [844, 791, 15],
    fin: [933, 841, 998, 892],
  },
  clown: {
    crown: [0.338, 2, 5, 6, 6, 8, 8, 8],
    chin: [0.322, -4, 2, 8, 10, 8, 7, 7],
    spine: [
      [18, 325, 344, 4],
      [35, 292, 371, 31],
      [95, 250, 395, 62],
      [163, 220, 423, 77],
      [249, 198, 428, 83],
      [321, 207, 424, 65],
      [386, 237, 403, 49],
      [443, 280, 374, 32],
      [483, 285, 382, 19],
    ],
    eye: [82, 296, 19],
    fin: [189, 359, 299, 350],
  },
  yellow: {
    crown: [0.217, 8, 12, 11, 2, 9, 6, 6],
    chin: [0.232, 7, 5, 1, 1, 4, 8, 11],
    spine: [
      [646, 385, 397, 3],
      [690, 354, 404, 16],
      [725, 272, 406, 35],
      [793, 218, 439, 49],
      [891, 199, 467, 61],
      [987, 212, 446, 47],
      [1057, 256, 382, 33],
      [1097, 288, 364, 19],
      [1124, 303, 361, 11],
    ],
    eye: [750, 292, 19],
    fin: [802, 370, 855, 419],
  },
  regal: {
    crown: [0.229, 16, 21, 24, 22, 19, 17, 17],
    chin: [0.3, 6, 10, 10, 8, 8, 9, 10],
    spine: [
      [13, 973, 986, 3],
      [52, 911, 1011, 32],
      [115, 842, 1053, 53],
      [193, 811, 1074, 69],
      [303, 810, 1067, 63],
      [398, 840, 1031, 43],
      [484, 886, 974, 28],
      [522, 894, 966, 16],
    ],
    eye: [97, 903, 20],
    fin: [181, 977, 235, 880],
  },
  copper: {
    crown: [0.156, 2, 3, 4, 4, 5, 6, 8],
    chin: [0.279, 3, 3, 4, 2, -2, 2, 5],
    spine: [
      [655, 967, 981, 2],
      [717, 957, 984, 14],
      [752, 938, 1005, 24],
      [805, 840, 1028, 40],
      [882, 764, 1049, 53],
      [978, 743, 1041, 50],
      [1050, 787, 1014, 36],
      [1101, 866, 977, 21],
      [1127, 903, 954, 10],
    ],
    eye: [781, 932, 17],
    fin: [855, 964, 929, 920],
  },
  anthias: {
    crown: [0.23, 6, 5, 6, 8, 9, 9, 9],
    chin: [0.26, 14, 15, 16, 16, 14, 13, 11],
    spine: [
      [27, 251, 266, 3],
      [68, 218, 295, 37],
      [158, 171, 336, 68],
      [258, 147, 347, 69],
      [361, 166, 339, 60],
      [461, 201, 309, 38],
      [520, 227, 299, 23],
      [553, 223, 305, 19],
    ],
    eye: [85, 252, 24],
    fin: [191, 287, 308, 272],
  },
  chromis: {
    crown: [0.28, 14, 12, 12, 12, 12, 9, 9],
    chin: [0.271, 16, 19, 22, 21, 19, 16, 14],
    spine: [
      [785, 256, 270, 3],
      [842, 202, 307, 49],
      [932, 151, 349, 69],
      [1045, 132, 357, 81],
      [1156, 153, 346, 68],
      [1254, 210, 308, 43],
      [1315, 227, 298, 22],
      [1344, 218, 307, 13],
    ],
    eye: [853, 247, 27],
    fin: [966, 284, 1067, 216],
  },
  gramma: {
    crown: [0.287, 14, 14, 12, 13, 13, 13, 12],
    chin: [0.263, 9, 10, 10, 9, 9, 9, 9],
    spine: [
      [22, 756, 767, 2],
      [62, 717, 795, 37],
      [148, 673, 825, 62],
      [253, 649, 840, 76],
      [365, 666, 838, 60],
      [466, 701, 818, 43],
      [549, 725, 810, 25],
      [596, 725, 816, 17],
    ],
    eye: [86, 741, 26],
    fin: [211, 779, 300, 747],
  },
  emperor: {
    crown: [0.376, 5, 15, 25, 32, 27, 21, 17],
    chin: [0.235, 7, 11, 9, 15, 18, 19, 20],
    spine: [
      [788, 776, 791, 3],
      [823, 743, 822, 28],
      [880, 689, 860, 60],
      [998, 596, 912, 84],
      [1124, 565, 923, 92],
      [1243, 593, 896, 65],
      [1336, 683, 821, 41],
      [1378, 719, 795, 22],
      [1403, 719, 792, 16],
    ],
    eye: [879, 727, 22],
    fin: [971, 804, 1070, 726],
  },
}

// Body-space and atlas landmarks along the two pelvic filaments.
// Each sample gives height, centre, lateral half-width and half-depth.
const filaments: Partial<Record<Kind, [Four[], Four[]]>> = {
  angel: [
    [
      [932, 133, 5, 2.1],
      [952, 129, 7.1, 2.4],
      [990, 124, 10.1, 2.2],
      [1014, 125, 10, 2.1],
      [1054, 125.5, 5.7, 1.67],
      [1094, 135, 4.1, 1.49],
      [1134, 152, 3.1, 1.29],
      [1174, 177, 2.48, 1.11],
      [1206, 206, 1.46, 0.83],
      [1225, 231, 0.45, 0.4],
    ],
    [
      [935, 137, 5.1, 2.1],
      [952, 138, 8, 2.28],
      [990, 150, 14.5, 2.35],
      [1014, 154, 14, 2.08],
      [1054, 167.5, 8.3, 1.72],
      [1094, 184, 5, 1.44],
      [1134, 209, 4.2, 1.35],
      [1174, 243, 2.4, 1.07],
      [1206, 278.5, 1.96, 0.88],
      [1231, 315, 0.43, 0.4],
    ],
  ],
  koiAngel: [
    [
      [928, 744, 6.1, 2.2],
      [950, 739, 8.9, 2.52],
      [990, 732.5, 13.3, 2.44],
      [1014, 727.5, 12.3, 2.14],
      [1054, 727, 7.2, 1.78],
      [1094, 731.5, 4.1, 1.6],
      [1134, 744.5, 3.3, 1.4],
      [1174, 763, 2.37, 1.16],
      [1206, 784.5, 1.71, 0.94],
      [1228, 807, 0.43, 0.4],
    ],
    [
      [932, 750, 5.1, 2.1],
      [953, 757, 10.8, 2.25],
      [990, 764, 14.7, 2.23],
      [1014, 768, 13.5, 2.17],
      [1054, 780.5, 9.23, 1.82],
      [1094, 792.5, 5.56, 1.61],
      [1134, 813.5, 3.7, 1.4],
      [1174, 845.5, 2.68, 1.14],
      [1206, 878.5, 1.92, 0.85],
      [1228, 909, 0.43, 0.4],
    ],
  ],
}

function contour(row: Outline, u: number) {
  const start = row[0]
  if (u >= start) {
    const tail = clamp((u - start) / 0.093)
    return row[7] * (1 - tail * tail * (3 - 2 * tail))
  }
  const f = clamp(u / start) * 7,
    i = Math.floor(f),
    t = f - i
  const a = i > 1 ? row[i - 1] : 0,
    b = i > 0 ? row[i] : 0
  const c = row[i + 1],
    d = row[Math.min(7, i + 2)]
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

export function fishGeometry(k: Kind, mask?: FinMask) {
  const plan = plans[k]!
  const { spine, eye, fin } = plan
  const {
    crop: [left, top, width, height],
    page,
  } = kinds[k]
  const [w, h] = atlasSize(page)
  const start = spine[0][0],
    peduncle = spine.at(-1)![0],
    end = left + width
  const cy = (spine[0][1] + spine.at(-1)![1] + spine.at(-1)![2] + spine[0][2]) * 0.25
  // Up to the fin roots, the complete outline belongs to the rounded
  // head. Use the same section for the eye socket, gill and shoulder.
  function profile(x: number): V3 {
    const u = clamp((x - start) / (peduncle - start))
    const [a, b, d] = section(spine, x)
    return [a - contour(plan.crown, u), b + contour(plan.chin, u), d]
  }
  const body = new Surface()
  const frames: number[] = []
  const ribbon = k === 'angel' || k === 'koiAngel'
  const twin = k === 'gold' || k === 'cap'
  const carp = k === 'kohaku' || k === 'showa'
  const small = kinds[k].length < 1.1
  function emit(
    x: number,
    y: number,
    z: number,
    side = 0,
    flutter = 0,
    thin = 0,
    u = x,
    v = y,
    tint?: Color,
    frame: Four = [0, 0, 0, 0],
  ) {
    frames.push(...frame)
    body.vertex((x - left) / width - 0.5, (cy - y) / width, z / width, u / w, 1 - v / h, tint, [
      (x - start) / (peduncle - start),
      side,
      flutter,
      thin,
    ])
  }
  const n = small ? 34 : 64,
    ribs = small ? 24 : 44
  const bridge = profile(start + 0.039 * width)[2]
  body.grid(ribs, n, (s, u) => {
    // Extra, closely spaced stations form a rounded bridge above the
    // mouth. Both flanks end at exactly the same centreline.
    const t = u === 1 ? 1 : u * (1 - 0.86 * Math.exp(-21 * u))
    const x = mix(start, peduncle, t)
    const [a, b, d] = profile(x)
    const y = mix(a, b, 0.5 - 0.499 * Math.cos(s * tau))
    const arc = Math.cos(s * tau)
    // Leave enough volume at the cheek for the eye socket. The belly is
    // fuller than the dorsal ridge and the tail forms a short closing cuff.
    const cheek = Math.exp(-((((x - eye[0]) / width) * 8.2) ** 2))
    const flank = 1 + 0.12 * Math.sin(Math.PI * t) ** 2 + 0.069 * cheek - 0.079 * arc * (1 - cheek)
    const reach = clamp((x - start) / (0.039 * width))
    const radius = mix(bridge * Math.sqrt(reach), d, reach * reach * (3 - 2 * reach))
    const z = t === 1 ? 0 : radius * Math.sin(s * tau) * flank * (1 - clamp((t - 0.957) / 0.043) ** 1.76)
    const inset = clamp((1 - t) * 19)
    emit(x, y, z, 0, 0, 0, x, mix(a + inset, b - inset, (y - a) / (b - a)), undefined, [
      arc,
      Math.sin(s * tau),
      (b - a) / width,
      d / width,
    ])
  })
  // A fleshy ring in front of a recessed oral disc. The aperture uses
  // flex.z as a signed distance from the jaw hinge. Rows share the pulse
  // with the animated gill cover instead of scaling the whole head.
  const nose = (spine[0][1] + spine[0][2]) / 2
  const reach =
    width *
    (k === 'copper' || k === 'yellow'
      ? 0.0094
      : k === 'gold' || k === 'cap'
        ? 0.024
        : k === 'clown'
          ? 0.027
          : 0.019)
  const arch = reach * 0.338
  const startFold = -0.43 * Math.PI * 1.19
  const gape = Math.min(1, reach / (width * 0.018))
  const [na, nb] = profile(start + reach)
  const rimColor = new Color(1.13, 0.93, 0.81)
  body.grid(22, 10, (u, t) => {
    const a = tau * u
    const dz = Math.cos(a),
      dy = Math.sin(a)
    const fold = (t - 0.43) * Math.PI * 1.19
    const seat = t ** 4
    const x =
      start + reach * (0.09 + 0.66 * dz * dz - 0.39 * Math.cos(fold) + 0.49 * t * t) + width * 0.013 * seat
    const yy = dy * (arch + reach * 0.23 * Math.sin(fold)) + 0.09 * reach * dz * dz
    // The wet lip turns back inside the snout. Narrow beaks cannot
    // support an open cylinder as wide as their lip at its furthest end.
    const z = reach * dz * (0.91 + 0.12 * Math.sin(fold)) * (1 - 0.73 * seat)
    const pigment = rimColor.clone().multiplyScalar(0.56 + 0.37 * Math.sin(Math.PI * t))
    emit(
      x,
      nose + yy * (1 - 0.49 * seat),
      z,
      0,
      // Let the rounded front travel with the opening. Damping the fold
      // too early pinches both corners into thin points at full gape.
      dy * (1 - seat) * gape,
      -3,
      start + reach * 0.99,
      mix(na, nb, 0.5 + dy * 0.17),
      pigment,
      [0, 0, 0, t],
    )
  })
  body.grid(22, 4, (u, t) => {
    const a = tau * u,
      dz = Math.cos(a) * t,
      dy = Math.sin(a) * t
    // The dark opening and the wet outer lip use identical positions
    // and jaw weights along their entire common circular boundary.
    const x = start + reach * (0.09 + 0.66 * dz * dz - 0.39 * Math.cos(startFold) + 0.16 * (1 - t))
    emit(
      x,
      nose + dy * (arch + reach * 0.23 * Math.sin(startFold)) + 0.09 * reach * dz * dz,
      reach * dz * (0.91 + 0.12 * Math.sin(startFold)),
      0,
      dy * gape,
      -4,
      start + reach,
      (na + nb) * 0.5,
      new Color(0.048, 0.011, 0.012),
    )
  })
  for (const side of [-1, 1])
    body.grid(
      7,
      24,
      (column, t) => {
        const u = Math.min(1, (column * 7) / 6)
        const underside = column === 1
        // A tapered operculum that overlaps the lateral line. Its vent opens
        // as the lower jaw closes. It is part of the same textured body.
        const shape = Math.sin(Math.PI * t)
        const x =
          eye[0] +
          (fin[0] - eye[0]) * 0.62 +
          width *
            (0.042 * shape - 0.039 * t - 0.021 + 0.023 * (u - 0.5) * shape + (underside ? 0.003 * shape : 0))
        const [a, b, d] = profile(x)
        const q = clamp((x - start) / (peduncle - start))
        const phi = 0.945 + 1.67 * t
        const y = mix(a, b, 0.5 - 0.499 * Math.cos(phi))
        const cheek = Math.exp(-((((x - eye[0]) / width) * 8.2) ** 2))
        const z =
          d *
          Math.sin(phi) *
          (1 + 0.12 * Math.sin(Math.PI * q) ** 2 + 0.069 * cheek - 0.079 * Math.cos(phi) * (1 - cheek))
        const vent = underside ? 0 : side * u * shape ** 1.21
        const pigment = underside
          ? new Color(0.32, 0.129, 0.111)
          : new Color().setScalar(1 + 0.035 * shape * Math.sin(4.21 * u) - shape * 0.12 * u ** 7)
        // Bury both the forward lip and the two ends of the gill cover
        // inside the triangulated cheek, even on the coarsest small fish.
        const seat = Math.min(1, shape * 3.3, u * 5)
        const raise = underside ? -0.0037 : 0.00031 * shape + 0.00151 * u * shape - 0.0037 * (1 - seat)
        emit(x, y, side * (z + width * raise), 0, vent, -5, x, y, pigment)
      },
      // Orient the free edge inward and the cheek outward. The vent is
      // a fold in this grid and is visible from behind the fish.
      side > 0,
    )
  // The atlas is a single silhouette. Dorsal and anal rays can continue
  // well behind the last rib, above and below the base of the caudal fin.
  // Stitch the three zones with shared indices, including at the fork of
  // a double tail. No two copies of a ray can drift apart during a turn.
  const bands = ribbon ? 32 : 16,
    middle = ribs / 2
  const [neckTop, neckBottom] = profile(peduncle)
  const upper = mix(neckTop, neckBottom, 0.001)
  const lower = mix(neckTop, neckBottom, 0.999)
  const firstMembrane = body.faces.length
  const hinge: number[] = []
  // Spend more rows along the fine tips of the angelfish sails.
  const span = (t: number) => (ribbon ? 1 - (1 - t) ** 1.88 : t)
  function border(side: number, x: number) {
    const s = (x - start) / (peduncle - start)
    let edge = side > 0 ? top + height : top
    // The atlas contains other fish just beyond the longest rays. Leave
    // a gutter for the mip levels without shortening the visible edges.
    if (k === 'tetra' && side > 0) edge = Math.min(edge, 354 + clamp((x - 568) * 0.04) * 19)
    if (k === 'rasbora' && side < 0) edge = Math.max(edge, 355 + clamp((x - 555) * 0.021) * 22)
    if (ribbon && side < 0) edge += 68 * (1 - clamp((s - 0.65) / 0.38))
    // The long pelvic filaments are modelled separately. Stay in
    // the transparent valley between them and the triangular anal fin.
    if (ribbon && side > 0) edge = Math.min(edge, 961 + 1.7 * (x - (k === 'angel' ? 175 : 797)))
    if ((k === 'red' || k === 'blue') && side > 0) edge -= 36 * clamp((s - 0.81) / 0.19)
    return edge
  }
  for (const side of [-1, 1]) {
    const insertion = (side > 0 ? plan.chin : plan.crown)[0]
    body.grid(
      n,
      bands,
      (u, t) => {
        const s = mix(insertion, 1, ribbon && side > 0 ? 1 - (1 - u) ** 1.49 : u)
        const x = mix(start, peduncle, s)
        const [a, b] = profile(x)
        // Leave a buried cuff at the narrow rear of the body. A shallow
        // contact here projects to a hairline during a very tight turn.
        const cuff = Math.min((b - a) * 0.28, width * 0.0066)
        const inset = mix(2.5, cuff, clamp((s - 0.75) * 8)) * clamp((1 - s) * 18)
        const root = side > 0 ? mix(a, b, 0.999) - inset : mix(a, b, 0.001) + inset
        const edge = border(side, x)
        const y = mix(root, ribbon && side > 0 ? Math.max(edge, b) : edge, span(t))
        const z =
          Math.sin(t * 4 + s * 9) *
          Math.min(width * 0.006 * t, Math.abs(y - root) * 0.24) *
          clamp((1 - s) * 10)
        if (u === 1)
          hinge[bands + (side > 0 ? middle : 0) + side * Math.round(t * bands)] = body.points.length / 3
        emit(x, y, z, (y - root) / width, 0, 1, x, y, undefined, [0, (y - (a + b) * 0.5) / width, 0, 0])
      },
      side > 0,
    )
  }
  // Match the two converging sides of the last body ring point for point.
  // Separate body normals at this crease keep the two flanks rounded.
  for (let i = 1; i < middle; i++) {
    const y = mix(neckTop, neckBottom, 0.5 - 0.499 * Math.cos((tau * i) / ribs))
    hinge[bands + i] = body.points.length / 3
    emit(peduncle, y, 0, 0, 0, 1.15, peduncle, y, undefined, [0, (y - (upper + lower) * 0.5) / width, 0, 0])
  }
  const cols = small ? 22 : 34
  const split = twin ? 7 : 0
  let fork = hinge
  for (const lobe of twin ? [-1, 1] : [0]) {
    let previous = lobe === 1 ? fork : hinge
    for (let j = lobe === 1 ? split + 1 : 1; j <= cols; j++) {
      const s = ribbon ? (j / cols) ** 1.37 : j / cols
      const x = mix(peduncle, end, s)
      const high = border(-1, x),
        low = border(1, x)
      const branch = Math.max(0, (j - split) / (cols - split))
      const spread = lobe * branch ** 1.36
      const column: number[] = []
      for (let i = 0; i <= 2 * bands + middle; i++) {
        const r = i - bands
        const y =
          r < 0
            ? mix(upper, high, span(-r / bands))
            : r > middle
              ? mix(lower, low, span((r - middle) / bands))
              : mix(neckTop, neckBottom, 0.5 - 0.499 * Math.cos((tau * r) / ribs))
        const t = (y - high) / (low - high)
        const overhang = (y - clamp(y, upper, lower)) / width
        const q = clamp((x - peduncle) / (0.016 * width + 0.91 * width * Math.abs(overhang)))
        const fan = q * q * (3 - 2 * q)
        const lift = spread * (0.083 + 0.054 * Math.cos(6 * t + 0.3))
        const bow = s * 0.005 * Math.sin(t * 20 + s * 3) + lift
        const index = body.points.length / 3
        column.push(index)
        emit(x - (twin ? 21 * s * s : 0), y, width * bow, overhang, fan, 1.15, x, y, undefined, [
          s,
          (y - (upper + lower) * 0.5) / width,
          lobe * clamp(branch * 3),
          lift,
        ])
        if (i > 0) body.faces.push(previous[i - 1], previous[i], index - 1, index - 1, previous[i], index)
      }
      if (j === split) fork = column
      previous = column
    }
  }
  const blades = mask ? [edgeOfFin(body, frames, firstMembrane, mask)] : []
  function closeTip(sides: number, flip = false) {
    const rim = body.points.length / 3 - sides - 1
    for (let i = 1; i < sides - 1; i++)
      body.faces.push(rim, rim + i + (flip ? 1 : 0), rim + i + (flip ? 0 : 1))
  }
  for (const side of [-1, 1]) {
    // Shape the cornea on the real head profile. Store local iris
    // coordinates in the two flex channels that are unused by the eyes.
    const [x, y, r] = eye
    // Blend a nearly spherical cornea into the flatter orbit. Mapping
    // the complete eye to the contour of the cheek shears the pupils.
    function socket(px: number, py: number) {
      const [a, b, d] = profile(px)
      const q = clamp((px - start) / (peduncle - start))
      const rel = clamp((a + b - 2 * py) / Math.max(0.1, 0.998 * (b - a)), -1, 1)
      const cheek = Math.exp(-((((px - eye[0]) / width) * 8.2) ** 2))
      const wall = 1 + 0.12 * Math.sin(Math.PI * q) ** 2 + 0.069 * cheek - 0.079 * rel * (1 - cheek)
      return d * Math.sqrt(Math.max(0.016, 1 - rel * rel)) * wall
    }
    const seat = socket(x, y)
    const slopeX = clamp((socket(x + 0.43 * r, y) - socket(x - 0.43 * r, y)) / (0.86 * r), -0.24, 0.31)
    const slopeY = clamp((socket(x, y + 0.43 * r) - socket(x, y - 0.43 * r)) / (0.86 * r), -0.12, 0.19)
    const lensRows = small ? 7 : 12
    body.grid(
      small ? 20 : 32,
      lensRows + 2,
      (u, v) => {
        // Wrap the transparent dome down into the orbit. Ending the mesh
        // above the theoretical cheek leaves a sliver at grazing angles.
        const row = v * (lensRows + 2)
        const t = Math.min(1, row / lensRows),
          seatDepth = clamp((row - lensRows) * 0.5)
        const angle = u === 1 ? 0 : u * tau
        const ring = Math.sin(t * Math.PI * 0.5) * (1 - 0.077 * seatDepth * seatDepth)
        const dx = ring * Math.cos(angle)
        const dy = ring * Math.sin(angle)
        const px = x + dx * r,
          py = y + dy * r
        const wall = socket(px, py)
        const orb = seat + r * (slopeX * dx + slopeY * dy + 0.122 + 0.349 * Math.cos(t * Math.PI * 0.5))
        const lid = clamp((t - 0.5) * 2)
        const inset = seatDepth * Math.min(wall * 0.48, Math.max(0.26 * r, 0.008 * width))
        const z = mix(Math.max(wall + 0.024 * r, orb), wall + 0.012 * r, lid * lid * (3 - 2 * lid)) - inset
        emit(px, py, side * z, dx, -dy, -1, px, py, undefined, [side, r / w, r / h, 0])
      },
      side < 0,
    )
    const [x0, pivotY, x1, y1] = fin
    // Respect the available rib height. On a bottom swimmer the nominal
    // centre sits so low that a full fan would start below the abdomen.
    const [crown, belly] = profile(x0)
    const halfSpan = Math.min(
      (belly - crown) * 0.16,
      Math.hypot(x1 - x0, y1 - pivotY) * (twin ? 0.169 : carp ? 0.149 : 0.124),
    )
    const margin = halfSpan + 0.072 * (belly - crown)
    const y0 = clamp(pivotY, crown + margin, belly - margin)
    const finLength = Math.hypot(x1 - x0, y1 - y0)
    const direction = Math.atan2(y1 - y0, x1 - x0)
    // The upper and lower ray roots run across the stroke direction.
    // A vertical hinge pinches almost to a point when the fan points up.
    const hingeAngle = direction * 0.83
    const { arc, reach, roundness, taper } = profiles[k]!
    // Model each pectoral as a curved, individually articulated fan. Its own
    // frame is attached to the rib at the shoulder, not to the moving tip.
    const armStart = body.points.length / 3,
      rays = small ? 14 : 26,
      rows = small ? 9 : 16
    body.grid(
      rays,
      rows,
      (u, t) => {
        const edge = u * 2 - 1
        // Converge towards the shorter final rays with an elliptical rim.
        // The long leading ray of a bottom swimmer is on the ventral side.
        const angle = (u - 0.5) * arc + 0.039 * t * t
        const lobe = 1 - roundness * (1 - Math.sqrt(Math.max(0, 1 - edge * edge))) - taper * edge
        const scallop =
          (1 - edge * edge) *
          (0.008 * Math.cos(13 * tau * u) + 0.009 * Math.sin(tau * u * 3) + 0.005 * Math.sin(5.7 * tau * u))
        // At the shoulder all rays advance together, even the shortest
        // one. Starting it at its final length ratio makes a hooked corner
        // just where the folding membrane emerges through the scales.
        // The spacing tapers towards each ray's own tip instead.
        const f = (t * (lobe + t * t * scallop)) / (lobe + (1 - lobe) * t)
        const radius = finLength * f * reach
        const px = radius * Math.cos(direction + angle)
        const py = radius * Math.sin(direction + angle)
        // Seat every ray just inside the actual shoulder curve. A flat
        // pivot outside the body left daylight under a recovering fan.
        // A tall, fleshy base instead of a point hinge. Retain width
        // through the first quarter of the stroke. An overhead view then
        // reads as a shoulder even at maximum abduction.
        const originX = -Math.sin(hingeAngle) * edge * halfSpan
        const originY = Math.cos(hingeAngle) * edge * halfSpan
        const seat = (1 - t * t) ** 2
        const rootZ = socket(x0 + originX, y0 + originY) - width * 0.0108
        const dx = Math.cos(direction + angle * 0.75) * radius
        const dy = Math.sin(direction + angle * 0.75) * radius
        emit(
          x0 + px + originX * seat,
          y0 + py + originY * seat,
          side * rootZ,
          side * (t + 0.0001),
          u,
          1.6,
          x0 + dx,
          y0 + dy,
          undefined,
          [(x0 - left) / width - 0.5, (cy - y0 - originY) / width, originX / width, t],
        )
      },
      side < 0,
    )
    blades.push(edgeOfFan(body, frames, armStart, rays, rows))
    // A real tapered cross section keeps each pelvic filament visible
    // edge-on. The two shafts pivot on opposite sides of the belly.
    const thread = filaments[k]?.[side < 0 ? 0 : 1]
    if (thread) {
      const baseY = thread[0][0]
      const endY = thread.at(-1)![0]
      const drop = (endY - baseY) / width
      body.grid(10, 44, (u, t) => {
        const y = mix(baseY, endY, t)
        const [x, r, d] = section(thread, y)
        const angle = tau * u
        const slope =
          (section(thread, y + 0.25)[0] - section(thread, y - 0.25)[0]) * (t === 1 || t === 0 ? 4 : 2)
        const dx = Math.max(width * 0.00184, r) * Math.cos(angle)
        const z = side * width * (0.012 + 0.031 * t) + Math.max(width * 0.00187, d) * Math.sin(angle)
        // The rim is now geometric. Read pigment from inside the ray,
        // away from transparent texels at the atlas boundary.
        const sampleY = Math.min(y, endY - 9)
        const [sx, sr] = section(thread, sampleY)
        emit(x + dx, y, z, side, t, 1.26, sx + 0.67 * sr * Math.cos(angle), sampleY, undefined, [
          (x - left) / width - 0.5,
          Math.cos(angle),
          slope * drop,
          drop,
        ])
      })
      closeTip(10)
    }
    // Short sensory barbels on carp and bottom feeders move with the jaw.
    if (carp || k === 'cory') {
      for (let strand = 0; strand < (carp ? 1 : 3); strand++) {
        const len = carp ? 0.046 : 0.088 + 0.021 * strand
        const startX = start + width * 0.019
        const startY = nose + width * (0.004 + 0.001 * strand)
        const startZ = Math.min(0.015 * width, 0.68 * socket(startX, startY))
        const trail = 0.38 - strand * 0.33,
          fall = 0.95 - 0.22 * strand,
          spread = 0.4 + 0.24 * strand
        const tone = new Color(0.77, 0.66, 0.52)
        // Store the derivative of the centreline, so the shader can
        // transport each ring with the moving barbel without flattening it.
        const slope = new Float32Array(17 * 9 * 3)
        const first = body.points.length / 3
        blades.push({ first, support: slope })
        body.grid(
          8,
          16,
          (u, t) => {
            // Keep the section perpendicular to the curved shaft. A
            // horizontal ring collapses where a barbel turns outward.
            const a = 2 * t * trail,
              b = fall,
              c = side * 1.44 * spread * Math.cos(1.44 * t)
            const h = Math.hypot(a, b),
              d = Math.hypot(h, c)
            const rad = width * (carp ? 0.00251 : 0.00208) * (1 - 0.51 * t)
            const co = rad * Math.cos(u * tau),
              si = rad * Math.sin(u * tau)
            const px = startX + width * t * t * len * trail + (co * b) / h + (si * a * c) / (h * d)
            const py = startY + width * t * len * fall - (co * a) / h + (si * b * c) / (h * d)
            const pz = side * (startZ + width * len * spread * Math.sin(1.44 * t)) - (si * h) / d
            const index = body.points.length - first * 3
            slope[index] = a * len
            slope[index + 1] = c * len
            emit(px, py, pz, side * b * len, t, 1.88, start + width * 0.021, nose + 2, tone, [
              ((co * b) / h + (si * a * c) / (h * d)) / width,
              ((co * a) / h - (si * b * c) / (h * d)) / width,
              -(si * h) / d / width,
              rad / width,
            ])
          },
          true,
        )
        closeTip(8, true)
      }
    }
  }
  const geometry = body.finish()
  // Cross sections of the living flank, in body lengths. A pectoral can
  // fold over the belly or rise toward the back during its recovery. The
  // contact envelope has to follow both the station and the ray height.
  const flank = new Float32Array(flankGrid.count * 4)
  for (let j = 0; j < flankGrid.count; j++) {
    const x = fin[0] + (j - flankGrid.lead) * width * flankGrid.stride
    const [a, b, d] = profile(x)
    const t = clamp((x - start) / (peduncle - start))
    const cheek = Math.exp(-((((x - eye[0]) / width) * 8.2) ** 2))
    flank.set(
      [
        (cy - 0.5 * (a + b)) / width,
        (0.499 * (b - a)) / width,
        (d / width) * (1 + 0.12 * Math.sin(Math.PI * t) ** 2 + 0.069 * cheek),
        (d / width) * 0.079 * (1 - cheek),
      ],
      j * 4,
    )
  }
  geometry.userData.flank = flank
  geometry.setAttribute('anatomy', new Float32BufferAttribute(frames, 4))
  const support = new Float32Array(geometry.attributes.position.count * 3)
  for (const blade of blades) support.set(blade.support, blade.first * 3)
  geometry.setAttribute('finSupport', new Float32BufferAttribute(support, 3))
  const normal = geometry.attributes.normal
  // Thin transverse bodies have almost vertical normals at the dorsal edge.
  // Round them toward the fin normals to avoid a harsh highlight at the seam.
  for (let i = 0; i < (n + 1) * (ribs + 1); i++) {
    const theta = ((i % (ribs + 1)) / ribs) * tau
    const blend = 0.57 * Math.abs(Math.cos(theta)) ** 3 * Math.min(1, Math.abs(Math.sin(theta)) * 10)
    const z = normal.getZ(i)
    normal.setXYZ(
      i,
      normal.getX(i) * (1 - blend * 0.46),
      normal.getY(i) * (1 - blend),
      z * (1 - blend) + Math.sign(Math.sin(theta) || 1) * blend,
    )
  }
  // Weld the normal, not the UV, across the seam at the top of the back.
  for (let j = 0; j <= n; j++) {
    const a = j * (ribs + 1),
      b = a + ribs
    const x = normal.getX(a) + normal.getX(b),
      y = normal.getY(a) + normal.getY(b)
    normal.setXYZ(a, x, y, 0)
    normal.setXYZ(b, x, y, 0)
  }
  // Average the normals of the coincident left and right stations.
  for (const offset of [0, n * (ribs + 1)]) {
    for (let i = 0; i <= ribs / 2; i++) {
      const a = offset + i,
        b = offset + ribs - i
      const nx = normal.getX(a) + normal.getX(b),
        ny = normal.getY(a) + normal.getY(b)
      normal.setXYZ(a, nx, ny, 0)
      normal.setXYZ(b, nx, ny, 0)
    }
  }
  geometry.normalizeNormals()
  return geometry
}
