import {
  Mention,
  SlashCommands,
  StarterKit,
  type MentionItem,
  type SlashCommandItem
} from "@lexion-rte/starter-kit";
import { createSuggestionMenu } from "@lexion-rte/ui";

import { createDemo, doc, p, type Demo } from "./demo.js";

const people = [
  "Ada Lovelace",
  "Alan Turing",
  "Grace Hopper",
  "Linus Torvalds",
  "Margaret Hamilton"
];

export const mount = (host: HTMLElement): Demo =>
  createDemo(host, {
    extensions: [
      StarterKit,
      Mention.configure({
        items: ({ query }) =>
          people
            .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
            .map((name) => ({ id: name.toLowerCase().replace(/\s+/g, "-"), label: name })),
        render: createSuggestionMenu<MentionItem>({ itemLabel: (item) => item.label })
      }),
      SlashCommands.configure({
        render: createSuggestionMenu<SlashCommandItem>({
          itemLabel: (item) => item.title,
          itemDescription: (item) => item.description
        })
      })
    ],
    doc: doc(p("Type @ to mention someone, or / at the start of a line for commands."))
  });
