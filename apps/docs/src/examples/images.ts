import { StarterKit } from "@lexion-rte/starter-kit";

import { createDemo, doc, p, type Demo } from "./demo.js";

// A fake upload: waits a second and returns the file as a data URL.
const upload = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => setTimeout(() => resolve(String(reader.result)), 1000);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export const mount = (host: HTMLElement): Demo => {
  const demo = createDemo(host, {
    extensions: [
      StarterKit.configure({
        image: {
          allowBase64: true,
          upload,
          onUploadError: (error) => window.alert(`Upload failed: ${String(error)}`)
        }
      })
    ],
    doc: doc(p("Paste or drop an image file here, or use the buttons."))
  });
  demo.button("Insert from URL", () => {
    demo.editor.commands.setImage({
      src: "https://picsum.photos/seed/lexion/320/180",
      alt: "Random photo"
    });
  });
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.addEventListener("change", () => {
    if (input.files?.[0]) {
      demo.editor.commands.uploadImage(input.files[0]);
    }
    input.value = "";
  });
  demo.button("Upload a file…", () => input.click());
  return demo;
};
