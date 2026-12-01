import "remixicon/fonts/remixicon.css";
import { categoryOrder, pages } from "./content.js";
import type { Demo } from "./examples/demo.js";
import { examples } from "./examples/index.js";
import { renderMarkdown } from "./markdown.js";
import logo from "../../../assets/images/logo.png";
import "./styles.css";

const appElement = document.getElementById("app");

if (!appElement) {
  throw new Error("Missing #app root element");
}

const app: HTMLElement = appElement;

const pagesById = new Map(pages.map((page) => [page.id, page]));
const examplesById = new Map(examples.map((example) => [example.id, example]));
let activeDemo: Demo | null = null;
let mountToken = 0;

const escapeHTML = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const defaultPageId = pages[0]?.id ?? "";

function getActivePageId(): string {
  const hash = window.location.hash.slice(1);
  return pagesById.has(hash) || examplesById.has(hash) ? hash : defaultPageId;
}

function renderExamplesNav(activePageId: string): string {
  const links = examples
    .map((example) => {
      const activeClass = example.id === activePageId ? "is-active" : "";
      return `<a href="#${example.id}" class="nav-link ${activeClass}">${example.title}</a>`;
    })
    .join("");
  return `
    <section class="nav-group">
      <h2>Live Examples</h2>
      <div class="nav-links">${links}</div>
    </section>
  `;
}

function renderNav(activePageId: string): string {
  return (
    renderExamplesNav(activePageId) +
    categoryOrder
      .map((category) => {
        const categoryPages = pages.filter((page) => page.category === category);
        if (categoryPages.length === 0) {
          return "";
        }

        const links = categoryPages
          .map((page) => {
            const activeClass = page.id === activePageId ? "is-active" : "";
            return `<a href="#${page.id}" class="nav-link ${activeClass}">${page.title}</a>`;
          })
          .join("");

        return `
        <section class="nav-group">
          <h2>${category}</h2>
          <div class="nav-links">${links}</div>
        </section>
      `;
      })
      .join("")
  );
}

function renderExample(activePageId: string): string | null {
  const example = examplesById.get(activePageId);
  if (!example) {
    return null;
  }
  return `
    <header class="doc-header">
      <h1>${example.title}</h1>
      <p>${example.summary}</p>
      <p class="doc-source">Source: <code>apps/docs/src/examples/${example.id.replace(/^example-/, "")}.ts</code></p>
    </header>
    <section class="demo" id="demo-host"></section>
    <section class="doc-content">
      <h2>Code</h2>
      <pre><code>${escapeHTML(example.source)}</code></pre>
    </section>
  `;
}

function renderPage(activePageId: string): string {
  const exampleHTML = renderExample(activePageId);
  if (exampleHTML !== null) {
    return exampleHTML;
  }
  const page = pagesById.get(activePageId);
  if (!page) {
    return "<p>Document not found.</p>";
  }

  return `
    <header class="doc-header">
      <h1>${page.title}</h1>
      <p>${page.summary}</p>
      <p class="doc-source">Source: <code>${page.sourcePath}</code></p>
    </header>
    <section class="doc-content">${renderMarkdown(page.markdown)}</section>
  `;
}

function mount(): void {
  activeDemo?.destroy();
  activeDemo = null;
  const activePageId = getActivePageId();
  app.innerHTML = `
    <main class="page">
      <header class="hero">
        <div class="hero-brand">
          <img src="${logo}" alt="Lexion logo" class="hero-logo" />
          <h1>Lexion Documentation</h1>
        </div>
        <p>Complete project documentation index across architecture, APIs, extensions, adapters, and operations.</p>
      </header>
      <div class="layout">
        <aside class="sidebar">${renderNav(activePageId)}</aside>
        <article class="viewer">${renderPage(activePageId)}</article>
      </div>
    </main>
  `;
  const demoHost = document.getElementById("demo-host");
  const example = examplesById.get(activePageId);
  if (demoHost && example) {
    const token = (mountToken += 1);
    demoHost.textContent = "Loading example…";
    void example.load().then((module) => {
      // Ignore a load that finished after the user moved to another page.
      if (token === mountToken && demoHost.isConnected) {
        demoHost.textContent = "";
        activeDemo = module.mount(demoHost);
      }
    });
  }
}

if (defaultPageId && !window.location.hash) {
  window.location.hash = `#${defaultPageId}`;
}

window.addEventListener("hashchange", mount);
mount();
