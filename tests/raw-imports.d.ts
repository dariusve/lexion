// Vite `?raw` imports (used by apps/docs, imported by its tests): the file's text.
declare module "*?raw" {
  const content: string;
  export default content;
}
