import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import path from "node:path";

const docsDir = path.resolve("docs");
const wikiDir = path.resolve("wiki");

const repoServer = process.env.GITHUB_SERVER_URL ?? "https://github.com";
const repoSlug = process.env.GITHUB_REPOSITORY;
const repoBaseUrl = repoSlug ? `${repoServer}/${repoSlug}` : null;

const pageMap = new Map([
  ["GETTING_STARTED.md", "Getting-Started.md"],
  ["START_FROM_HTML.md", "Start-From-HTML.md"],
  ["LEXION_OVERVIEW.md", "Lexion-Overview.md"],
  ["ARCHITECTURE_GUIDE.md", "Architecture-Guide.md"],
  ["LICENSING_MODEL.md", "Licensing-Model.md"],
  ["PACKAGE_APIS.md", "Package-APIs.md"],
  ["DATA_EXAMPLES.md", "Data-Examples.md"],
  ["EXTENSION_DEVELOPMENT.md", "Extension-Development.md"],
  ["EXTENSIONS_REFERENCE.md", "Extensions-Reference.md"],
  ["ADAPTER_EXAMPLES.md", "Adapter-Examples.md"],
  ["BACKEND_SERVICES.md", "Backend-Services.md"],
  ["MIGRATING.md", "Migrating.md"],
  ["WPROOFREADER.md", "WProofreader.md"],
  ["README.md", "Project-README.md"]
]);

const sidebarSections = [
  {
    title: "Foundations",
    pages: [
      "Home.md",
      "Getting-Started.md",
      "Start-From-HTML.md",
      "Lexion-Overview.md",
      "Architecture-Guide.md",
      "Licensing-Model.md"
    ]
  },
  {
    title: "Reference",
    pages: [
      "Package-APIs.md",
      "Extensions-Reference.md",
      "Adapter-Examples.md",
      "Backend-Services.md",
      "Data-Examples.md",
      "Migrating.md",
      "WProofreader.md"
    ]
  },
  {
    title: "Operations",
    pages: ["Extension-Development.md", "Project-README.md"]
  }
];

const pageLabel = (filename) => filename.replace(/\.md$/, "").replace(/-/g, " ");
const pageLink = (filename) => filename.replace(/\.md$/, "");

// Wiki page name for a repository path such as "docs/PACKAGE_APIS.md" or "README.md".
const wikiPageByRepoPath = new Map(
  [...pageMap.entries()].map(([source, target]) => [
    source === "README.md" ? "README.md" : `docs/${source}`,
    pageLink(target)
  ])
);

const isExternalLink = (target) => /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target);

const rewriteLink = (match, label, target, sourceDir) => {
  // Only plain relative file paths, optionally with an anchor: skips URLs and code look-alikes.
  if (isExternalLink(target) || !/^[\w./-]+(#[\w-]*)?$/.test(target)) {
    return match;
  }

  const isImage = label.startsWith("!");
  const hashIndex = target.indexOf("#");
  const filePart = hashIndex === -1 ? target : target.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : target.slice(hashIndex);
  const repoPath = path.posix.normalize(path.posix.join(sourceDir, filePart));

  const wikiPage = wikiPageByRepoPath.get(repoPath);
  if (wikiPage && !isImage) {
    return `${label}(${wikiPage}${hash})`;
  }

  if (!repoBaseUrl || repoPath.startsWith("..")) {
    return match;
  }

  return `${label}(${repoBaseUrl}/${isImage ? "raw" : "blob"}/main/${repoPath}${hash})`;
};

// Rewrites relative Markdown links in a page whose source lives in `sourceDir` (relative to the
// repository root): links to synced docs become wiki page links (anchors kept); links to other
// repository files point at GitHub when the repository is known. Fenced code is left untouched.
const rewriteContent = (content, sourceDir) =>
  content
    .split(/(^```[^\n]*\n[\s\S]*?^```[ \t]*$)/m)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(/(!?\[[^\]]*\])\(([^)\s]+)\)/g, (match, label, target) =>
            rewriteLink(match, label, target, sourceDir)
          )
    )
    .join("");

const cleanWikiMarkdown = () => {
  for (const entry of readdirSync(wikiDir)) {
    const entryPath = path.join(wikiDir, entry);
    if (!statSync(entryPath).isFile()) {
      continue;
    }
    if (entry.endsWith(".md")) {
      rmSync(entryPath);
    }
  }
};

const syncDocs = () => {
  for (const [sourceName, targetName] of pageMap.entries()) {
    const sourceDir = sourceName === "README.md" ? "." : "docs";
    const sourcePath = path.join(sourceDir === "." ? path.resolve(".") : docsDir, sourceName);
    const targetPath = path.join(wikiDir, targetName);
    const content = readFileSync(sourcePath, "utf8");
    writeFileSync(targetPath, rewriteContent(content, sourceDir));
  }
};

const buildHome = () => `# Lexion Wiki

Welcome to the Lexion GitHub Wiki.

Lexion is a framework-agnostic, headless rich text editor platform built on ProseMirror and distributed as an open-core product.

## Start Here

- [Getting Started](Getting-Started)
- [Start from HTML](Start-From-HTML)
- [Lexion Overview](Lexion-Overview)
- [Architecture Guide](Architecture-Guide)
- [Licensing Model](Licensing-Model)

## Community Packages

- \`@lexion-rte/core\`
- \`@lexion-rte/starter-kit\`
- \`@lexion-rte/tools\`
- \`@lexion-rte/ui\`
- \`@lexion-rte/image-tools\`
- \`@lexion-rte/wproofreader\`
- Framework adapters: \`@lexion-rte/web\`, \`@lexion-rte/react\`, \`@lexion-rte/vue\`, \`@lexion-rte/vue2\`, \`@lexion-rte/angular\`, \`@lexion-rte/svelte\`, \`@lexion-rte/solid\`, \`@lexion-rte/astro\`, \`@lexion-rte/next\`, \`@lexion-rte/nuxt\`

## Commercial Track

- private commercial packages kept outside this public repository
- hosted commercial services and future premium packages

## Reference

- [Package APIs](Package-APIs)
- [Extensions Reference](Extensions-Reference)
- [Adapter Examples](Adapter-Examples)
- [Backend Services](Backend-Services)
- [Data Examples](Data-Examples)
- [Migrating to Lexion](Migrating)
- [WProofreader](WProofreader)

## Operations

- [Extension Development](Extension-Development)
- [Project README](Project-README)
`;

const buildSidebar = () =>
  sidebarSections
    .map(
      (section) =>
        `## ${section.title}\n\n${section.pages
          .map((page) => `- [${pageLabel(page)}](${pageLink(page)})`)
          .join("\n")}`
    )
    .join("\n\n");

mkdirSync(wikiDir, { recursive: true });
cleanWikiMarkdown();
syncDocs();
writeFileSync(path.join(wikiDir, "Home.md"), buildHome());
writeFileSync(path.join(wikiDir, "_Sidebar.md"), buildSidebar());

if (repoBaseUrl) {
  const logoSource = path.resolve("assets/images/logo.png");
  const logoTarget = path.join(wikiDir, "logo.png");
  try {
    copyFileSync(logoSource, logoTarget);
  } catch {
    // Ignore missing local logo asset; wiki content still renders without it.
  }
}
