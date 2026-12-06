/**
 * `@lexion-rte/starter-kit/mathematics`: inline and block formulas stored as LaTeX, in an
 * entry of their own. The app supplies the renderer (for example KaTeX); Lexion does not
 * depend on one.
 */
export {
  BlockMath,
  InlineMath,
  Mathematics,
  lexionMathClassNames
} from "./extensions/mathematics.js";
export type {
  MathNodeOptions,
  MathRenderer,
  MathematicsOptions
} from "./extensions/mathematics.js";
