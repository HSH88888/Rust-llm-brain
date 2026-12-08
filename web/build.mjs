// 3D 교실 화면을 HTML 한 파일로 묶는다(인터넷 없이 폰에서 돈다).
//   node build.mjs                → android/app/src/main/assets/classroom3d.html
//   node build.mjs --preview demo.js out.html → 데모 기록을 넣은 PC 미리보기
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const res = await build({ entryPoints: ["src/main.js"], bundle: true, minify: true, format: "iife", write: false, legalComments: "eof" });
const app = res.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>");
let html = readFileSync("template.html", "utf8").replace("<script>/*APP*/</script>", () => `<script>${app}</script>`);
if (args[0] === "--preview") {
  const demo = readFileSync(args[1], "utf8");
  html = html.replace("<!--DEMO-->", () => `<script>${demo}</script>`);
  writeFileSync(args[2], html);
  console.log(`미리보기 ${args[2]} (${(html.length / 1024).toFixed(0)} KB)`);
} else {
  html = html.replace("<!--DEMO-->", "");
  const out = "../android/app/src/main/assets/classroom3d.html";
  writeFileSync(out, html);
  console.log(`${out} (${(html.length / 1024).toFixed(0)} KB)`);
}
