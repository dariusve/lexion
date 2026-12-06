import { HtmlKit } from "@lexion-rte/starter-kit";

/**
 * The one editor configuration of this app. Import it wherever HTML is parsed or written:
 * the editor, server code (`generateJSON`, `checkHTML`, `serverHTMLConverter`) and tests.
 */
export const extensions = [HtmlKit];
