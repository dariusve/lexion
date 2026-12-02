import { Extension } from "@lexion-rte/core";

/** A character a picker can insert, with the name people search for. */
export interface SpecialCharacter {
  readonly character: string;
  readonly title: string;
}

export interface SpecialCharacterCategory {
  /** Stable id (`"arrows"`, `"currency"`…). */
  readonly id: string;
  /** Label for a picker; translate it in the UI as needed. */
  readonly label: string;
  readonly characters: readonly SpecialCharacter[];
}

/** `"→:Rightwards arrow|…"` to `SpecialCharacter[]` (keeps the data small). */
const unpack = (packed: string): SpecialCharacter[] =>
  packed.split("|").map((entry) => {
    const colon = entry.indexOf(":");
    return { character: entry.slice(0, colon), title: entry.slice(colon + 1) };
  });

/**
 * The built-in categories, close to CKEditor 5's special characters plus the units and
 * symbols clinical reports use (`medical`).
 */
export const specialCharacterCategories: readonly SpecialCharacterCategory[] = [
  {
    id: "medical",
    label: "Medical and units",
    characters: unpack(
      "°:Degree sign|±:Plus-minus sign|×:Multiplication sign|µ:Micro sign|²:Superscript two|³:Superscript three|" +
        "¹:Superscript one|⁻:Superscript minus|½:Vulgar fraction one half|¼:Vulgar fraction one quarter|" +
        "¾:Vulgar fraction three quarters|‰:Per mille sign|≤:Less-than or equal to|≥:Greater-than or equal to|" +
        "≈:Almost equal to|≠:Not equal to|↑:Upwards arrow|↓:Downwards arrow|→:Rightwards arrow|←:Leftwards arrow|" +
        "Ø:Diameter (capital O with stroke)|♂:Male sign|♀:Female sign|†:Dagger|‡:Double dagger|℃:Degree Celsius|" +
        "Ω:Ohm sign|Δ:Greek capital delta|α:Greek small alpha|β:Greek small beta|γ:Greek small gamma|κ:Greek small kappa|" +
        "λ:Greek small lambda|σ:Greek small sigma|τ:Greek small tau"
    )
  },
  {
    id: "text",
    label: "Text",
    characters: unpack(
      "‹:Single left-pointing angle quotation mark|›:Single right-pointing angle quotation mark|" +
        "«:Left-pointing double angle quotation mark|»:Right-pointing double angle quotation mark|" +
        "‘:Left single quotation mark|’:Right single quotation mark|“:Left double quotation mark|" +
        "”:Right double quotation mark|‚:Single low-9 quotation mark|„:Double low-9 quotation mark|" +
        "¡:Inverted exclamation mark|¿:Inverted question mark|‥:Two dot leader|…:Horizontal ellipsis|" +
        "‡:Double dagger|‰:Per mille sign|‱:Per ten thousand sign|‼:Double exclamation mark|⁈:Question exclamation mark|" +
        "⁉:Exclamation question mark|⁇:Double question mark|©:Copyright sign|®:Registered sign|™:Trade mark sign|" +
        "§:Section sign|¶:Paragraph sign|⁋:Reversed paragraph sign|–:En dash|—:Em dash|•:Bullet|·:Middle dot|" +
        "\u00a0:No-break space|\u2009:Thin space"
    )
  },
  {
    id: "mathematical",
    label: "Mathematical",
    characters: unpack(
      "<:Less-than sign|>:Greater-than sign|≤:Less-than or equal to|≥:Greater-than or equal to|–:En dash|—:Em dash|" +
        "¯:Macron|‾:Overline|°:Degree sign|−:Minus sign|±:Plus-minus sign|÷:Division sign|⁄:Fraction slash|" +
        "×:Multiplication sign|ƒ:Latin small letter f with hook|∫:Integral|∑:N-ary summation|∞:Infinity|√:Square root|" +
        "∼:Tilde operator|≅:Approximately equal to|≈:Almost equal to|≠:Not equal to|≡:Identical to|∈:Element of|" +
        "∉:Not an element of|∋:Contains as member|∏:N-ary product|∧:Logical and|∨:Logical or|¬:Not sign|∩:Intersection|" +
        "∪:Union|∂:Partial differential|∀:For all|∃:There exists|∅:Empty set|∇:Nabla|∗:Asterisk operator|∝:Proportional to|∠:Angle"
    )
  },
  {
    id: "currency",
    label: "Currency",
    characters: unpack(
      "$:Dollar sign|€:Euro sign|¥:Yen sign|£:Pound sign|¢:Cent sign|₠:Euro-currency sign|₣:French franc sign|" +
        "₤:Lira sign|₧:Peseta sign|₨:Rupee sign|₩:Won sign|₪:New sheqel sign|₫:Dong sign|₭:Kip sign|₮:Tugrik sign|" +
        "₱:Peso sign|₲:Guarani sign|₴:Hryvnia sign|₵:Cedi sign|₸:Tenge sign|₹:Indian rupee sign|₺:Turkish lira sign|" +
        "₽:Ruble sign|₿:Bitcoin sign|¤:Currency sign"
    )
  },
  {
    id: "arrows",
    label: "Arrows",
    characters: unpack(
      "⇐:Leftwards double arrow|⇒:Rightwards double arrow|⇑:Upwards double arrow|⇓:Downwards double arrow|" +
        "⇔:Left right double arrow|⇕:Up down double arrow|←:Leftwards arrow|→:Rightwards arrow|↑:Upwards arrow|" +
        "↓:Downwards arrow|↔:Left right arrow|↕:Up down arrow|↖:North west arrow|↗:North east arrow|↘:South east arrow|" +
        "↙:South west arrow|⇄:Rightwards arrow over leftwards arrow|⇆:Leftwards arrow over rightwards arrow"
    )
  },
  {
    id: "latin",
    label: "Latin",
    characters: unpack(
      "À:Capital A with grave|Á:Capital A with acute|Â:Capital A with circumflex|Ã:Capital A with tilde|" +
        "Ä:Capital A with diaeresis|Å:Capital A with ring above|Æ:Capital AE|Ç:Capital C with cedilla|" +
        "È:Capital E with grave|É:Capital E with acute|Ê:Capital E with circumflex|Ë:Capital E with diaeresis|" +
        "Í:Capital I with acute|Ñ:Capital N with tilde|Ó:Capital O with acute|Ö:Capital O with diaeresis|" +
        "Ø:Capital O with stroke|Ú:Capital U with acute|Ü:Capital U with diaeresis|ß:Small sharp s|" +
        "à:Small a with grave|á:Small a with acute|â:Small a with circumflex|ã:Small a with tilde|" +
        "ä:Small a with diaeresis|å:Small a with ring above|æ:Small ae|ç:Small c with cedilla|è:Small e with grave|" +
        "é:Small e with acute|ê:Small e with circumflex|ë:Small e with diaeresis|í:Small i with acute|" +
        "ñ:Small n with tilde|ó:Small o with acute|ö:Small o with diaeresis|ø:Small o with stroke|ú:Small u with acute|" +
        "ü:Small u with diaeresis|œ:Small ligature oe|Œ:Capital ligature OE"
    )
  }
];

/** Case- and accent-insensitive form for matching. */
const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Characters of `categories` whose title contains every word of `query`, or that are the
 * query itself, without repeats (first category wins). An empty query returns `[]`.
 */
export const searchSpecialCharacters = (
  categories: readonly SpecialCharacterCategory[],
  query: string
): SpecialCharacter[] => {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const words = fold(trimmed).split(/\s+/);
  const seen = new Set<string>();
  const found: SpecialCharacter[] = [];
  for (const category of categories) {
    for (const item of category.characters) {
      const title = fold(item.title);
      const hit = item.character === trimmed || words.every((word) => title.includes(word));
      if (hit && !seen.has(item.character)) {
        seen.add(item.character);
        found.push(item);
      }
    }
  }
  return found;
};

// Control characters, and anything that would split or join text in surprising ways.
const unsafeCharacter = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;

/** Whether `value` can be inserted as a special character (1–8 characters, no controls). */
export const isInsertableCharacter = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  Array.from(value).length <= 8 &&
  !unsafeCharacter.test(value);

export interface SpecialCharactersOptions {
  /** Built-in category ids to offer, in order. Default all of `specialCharacterCategories`. */
  readonly categories: readonly string[];
  /** Extra categories (your own), offered after the built-in ones. Default `[]`. */
  readonly extraCategories: readonly SpecialCharacterCategory[];
}

export interface SpecialCharactersStorage {
  /** The categories this editor offers. */
  readonly categories: readonly SpecialCharacterCategory[];
  /** `searchSpecialCharacters` over `categories`. */
  readonly search: (query: string) => SpecialCharacter[];
}

/**
 * Special characters for a picker: `editor.storage.specialCharacters` has the configured
 * categories and a `search(query)` over their names, and `insertSpecialCharacter(character)`
 * inserts one at the selection (with the marks there, like typing). No UI of its own.
 */
export const SpecialCharacters = Extension.create<
  SpecialCharactersOptions,
  SpecialCharactersStorage
>({
  name: "specialCharacters",
  addOptions: () => ({
    categories: specialCharacterCategories.map((category) => category.id),
    extraCategories: []
  }),
  addStorage: ({ options }) => {
    const builtIn = options.categories
      .map((id) => specialCharacterCategories.find((category) => category.id === id))
      .filter((category): category is SpecialCharacterCategory => category !== undefined);
    const extra = options.extraCategories
      .map((category) => ({
        ...category,
        characters: category.characters.filter((item) => isInsertableCharacter(item.character))
      }))
      .filter((category) => category.characters.length > 0);
    const categories = [...builtIn, ...extra];
    return { categories, search: (query) => searchSpecialCharacters(categories, query) };
  },
  addCommands: () => ({
    insertSpecialCharacter: (context, character) => {
      if (!isInsertableCharacter(character)) {
        return false;
      }
      const { state } = context;
      if (!state.selection.$from.parent.inlineContent) {
        return false;
      }
      const marks = state.storedMarks ?? state.selection.$from.marks();
      context.dispatch?.(
        state.tr.replaceSelectionWith(state.schema.text(character, marks), false).scrollIntoView()
      );
      return true;
    }
  })
});

// Typed `editor.execute()` / `editor.commands` and `editor.storage`.
declare module "@lexion-rte/core" {
  interface LexionCommands {
    insertSpecialCharacter: [character: string];
  }
  interface LexionStorage {
    specialCharacters: SpecialCharactersStorage;
  }
}
