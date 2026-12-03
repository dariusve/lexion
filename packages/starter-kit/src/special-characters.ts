/**
 * `@lexion-rte/starter-kit/special-characters`: the `SpecialCharacters` extension and its
 * data, in an entry of their own so editors without a picker do not load the tables.
 */
export {
  SpecialCharacters,
  isInsertableCharacter,
  searchSpecialCharacters,
  specialCharacterCategories
} from "./extensions/special-characters.js";
export type {
  SpecialCharacter,
  SpecialCharacterCategory,
  SpecialCharactersOptions,
  SpecialCharactersStorage
} from "./extensions/special-characters.js";
