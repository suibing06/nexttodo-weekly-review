// Build dev/test-<page>.html from the shared mock host + each real built plugin page.
// Style, body markup and module script all come from the shipped bundle, so the smoke tests
// exercise the exact code users get.
import { readFileSync, writeFileSync } from "node:fs";

const mock = readFileSync("dev/mock.html", "utf8");
for (const page of ["index", "settings", "next"]) {
  const built = readFileSync(`dist/plugin/${page}.html`, "utf8");
  const style = built.match(/<style>[\s\S]*?<\/style>/g)?.join("\n") ?? "";
  const script = built.match(/<script type="module">[\s\S]*?<\/script>/g)?.join("\n") ?? "";
  const body = (built.match(/<body[^>]*>([\s\S]*?)<\/body>/) || [])[1] ?? "";
  if (!style || !script || !body.trim()) throw new Error(`Could not extract built style/script/body from ${page}.html`);
  const html = mock.replace("<!--INJECT_PLUGIN-->", () => `${style}\n${body}\n${script}`);
  writeFileSync(`dev/test-${page}.html`, html);
  console.log(`Wrote dev/test-${page}.html`);
}
