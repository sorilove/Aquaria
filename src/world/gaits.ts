import type { Kind } from './catalog.ts'

// Animation targets, in seconds, radians and body lengths. Related colour
// morphs share the same mechanics. Individual clocks and effort vary per fish.
// See docs/swimming.md for the footage and the limits of these estimates.
const swim = (
  hz: number,
  amplitude: number,
  wavelength: number,
  action: number,
  coast: number,
  rudder: number,
  pivot = 0.38,
) => ({ hz, amplitude, wavelength, action, coast, rudder, pivot })

// Separation of the two strokes at low speed, vertical component of the
// power stroke, blade compliance, and travel along the dorsal/anal margin.
const fins = (fanHz: number, split: number, lift: number, pliancy: number, fringe: number) => ({
  fanHz,
  split,
  lift,
  pliancy,
  fringe,
})

// Geometry at full extension. The renderer bends each ray around the
// same arc used to construct the membrane in the undeformed mesh.
const blade = (arc: number, reach: number, roundness: number, taper: number) => ({
  arc,
  reach,
  roundness,
  taper,
})

// Typical interval and duration of a stop, work done by the paired fins
// there, fraction of trunk power at low speed, and brief trim strokes.
const rest = (gap: number, stay: number, scull: number, slowTail: number, trim: number, period: number) => ({
  gap,
  stay,
  scull,
  slowTail,
  trim,
  period,
})

const disc = {
  ...swim(1.14, 0.32, 1.21, 1.68, 1.55, 0.79),
  ...fins(2.49, 1.67, 0.31, 0.64, 1),
  ...blade(1.02, 1.08, 0.35, 0.139),
  ...rest(8.6, 2.85, 0.74, 0.19, 0.055, 1.48),
}
const sail = {
  ...swim(1.22, 0.36, 1.16, 1.76, 1.48, 0.77),
  ...fins(2.74, 2.19, 0.34, 0.76, 0.83),
  ...blade(0.88, 1.1, 0.42, 0.172),
  ...rest(9.6, 2.52, 0.82, 0.26, 0.081, 1.23),
}
const dart = {
  ...swim(3.84, 0.57, 0.97, 0.41, 0.49, 1.09),
  ...fins(4.34, 1.12, 0.22, 0.37, 0.27),
  ...blade(0.96, 1.04, 0.55, 0.11),
  ...rest(8.7, 0.94, 0.54, 0.71, 0.138, 0.73),
}
const pond = {
  ...swim(1.23, 0.63, 1.06, 1.84, 1.65, 1.03),
  ...fins(1.46, 0.83, 0.24, 0.58, 0.23),
  ...blade(0.99, 1.19, 0.51, 0.138),
  ...rest(16.2, 2.15, 0.51, 0.77, 0.087, 1.84),
}
const veil = {
  ...swim(1.39, 0.59, 1.12, 1.28, 0.99, 1.01, 0.31),
  ...fins(2.31, 1.53, 0.43, 1, 0.51),
  ...blade(1.06, 1.18, 0.64, 0.117),
  ...rest(10.5, 2.64, 0.94, 0.53, 0.146, 1.26),
}
const bottom = {
  ...swim(2.78, 0.62, 0.98, 0.54, 1.17, 0.93),
  ...fins(2.67, 0.52, 0.18, 0.32, 0.14),
  ...blade(0.76, 1.07, 0.27, -0.149),
  ...rest(5.1, 2.14, 0.12, 0.67, 0.076, 1.41),
}
type Gait = typeof disc

export const profiles: Partial<Record<Kind, Gait>> = {
  red: disc,
  blue: disc,
  angel: sail,
  koiAngel: sail,
  tetra: dart,
  rasbora: {
    ...swim(3.39, 0.51, 1.03, 0.52, 0.59, 1.04),
    ...fins(3.91, 1.55, 0.28, 0.45, 0.32),
    ...blade(0.92, 1.07, 0.53, 0.095),
    ...rest(8.5, 1.13, 0.62, 0.63, 0.113, 0.93),
  },
  rainbow: {
    ...swim(2.23, 0.5, 1.05, 1.3, 0.95, 0.96),
    ...fins(2.8, 1.12, 0.29, 0.46, 0.54),
    ...blade(0.89, 1.14, 0.51, 0.147),
    ...rest(11.8, 1.36, 0.67, 0.58, 0.121, 1.01),
  },
  cory: bottom,
  gold: veil,
  cap: veil,
  kohaku: pond,
  showa: pond,
  clown: {
    ...swim(2.66, 0.52, 1.02, 0.82, 0.66, 1.07),
    ...fins(3.61, 1.27, 0.37, 0.71, 0.54),
    ...blade(1.44, 1.08, 0.71, 0.042),
    ...rest(7.4, 1.84, 0.96, 0.59, 0.213, 0.68),
  },
  yellow: {
    ...swim(1.68, 0.39, 1.18, 1.65, 1.01, 0.86),
    ...fins(2.46, 0.54, 0.54, 0.56, 0.74),
    ...blade(1.03, 1.29, 0.64, 0.153),
    ...rest(9.2, 2.32, 0.96, 0.12, 0.045, 1.49),
  },
  regal: {
    ...swim(1.93, 0.43, 1.14, 1.56, 1.07, 0.91),
    ...fins(3.13, 0.83, 0.52, 0.54, 0.42),
    ...blade(0.782, 1.15, 0.47, 0.163),
    ...rest(11.3, 1.88, 0.82, 0.29, 0.071, 1.28),
  },
  copper: {
    ...swim(1.27, 0.34, 1.23, 1.57, 1.51, 0.8),
    ...fins(2.98, 1.78, 0.44, 0.65, 0.94),
    ...blade(1.09, 1.14, 0.53, 0.115),
    ...rest(7.1, 2.36, 0.87, 0.17, 0.066, 1.14),
  },
  emperor: {
    ...swim(1.52, 0.4, 1.2, 1.68, 1.12, 0.86),
    ...fins(2.64, 0.76, 0.43, 0.59, 0.68),
    ...blade(0.93, 1.06, 0.51, 0.135),
    ...rest(12.5, 2.08, 0.79, 0.33, 0.08, 1.58),
  },
  anthias: {
    ...swim(2.42, 0.44, 1.14, 0.84, 0.73, 0.91),
    ...fins(3.86, 1.48, 0.35, 0.5, 0.52),
    ...blade(0.93, 1.13, 0.48, 0.178),
    ...rest(7.1, 1.39, 0.72, 0.45, 0.16, 0.81),
  },
  chromis: {
    ...swim(3.42, 0.49, 1.07, 0.59, 0.58, 1.03),
    ...fins(4.42, 0.75, 0.49, 0.45, 0.45),
    ...blade(0.88, 1.12, 0.46, 0.184),
    ...rest(6.7, 1.12, 0.81, 0.32, 0.131, 0.86),
  },
  gramma: {
    ...swim(2.34, 0.42, 1.16, 0.77, 0.82, 0.94),
    ...fins(3.49, 2.31, 0.26, 0.62, 0.63),
    ...blade(1.16, 1.05, 0.63, 0.057),
    ...rest(6.1, 2.74, 0.72, 0.27, 0.108, 1.27),
  },
}

export { disc, sail, veil, pond, bottom }
