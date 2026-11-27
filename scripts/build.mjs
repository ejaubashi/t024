import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve, join, relative } from "node:path";

const project = resolve(import.meta.dirname, "..");
const source = join(project, "site");
const output = join(project, "dist");
const baseArgument = process.argv.find((argument) => argument.startsWith("--base="));
let base = baseArgument ? baseArgument.slice("--base=".length) : "/";
if (!base.startsWith("/") || /[?#"'<>\\]/.test(base) || base.split("/").includes("..")) {
  throw new Error("The base must be an absolute URL path, such as /t024/.");
}
if (!base.endsWith("/")) base += "/";

const imageMap = JSON.parse(await readFile(join(source, "image-map.json"), "utf8"));
function localPath(path) {
  return base + path.replace(/^\//, "");
}

function adaptHtml(html) {
  const withLocalImages = html.replace(/\/_vercel\/image\?[^\s"'<>]+/g, (url) => {
    const decoded = url.replaceAll("&amp;", "&");
    const image = new URL(decoded, "https://20.kategora.com").searchParams.get("url");
    if (!imageMap[image]) throw new Error("Missing downloaded image: " + image);
    return localPath(imageMap[image]);
  });

  return withLocalImages
    .replace(/(\b(?:src|href|data-src)=["'])(\/[^"']*)(["'])/g, (match, start, path, end) => {
      if (path.startsWith("//") || (base !== "/" && path.startsWith(base))) return match;
      return start + localPath(path) + end;
    })
    .replace(/(<script type="importmap">)([\s\S]*?)(<\/script>)/g, (match, start, json, end) => {
      const map = JSON.parse(json);
      for (const key of Object.keys(map.imports)) {
        map.imports[key] = localPath(map.imports[key]);
      }
      return start + JSON.stringify(map) + end;
    })
    .replace('app:{baseURL:"/"', 'app:{baseURL:' + JSON.stringify(base))
    .replace('href="https://20.kategora.com"', 'href="' + base + '"')
    .replace(/token:"[^"]*"/g, 'token:""');
}

async function processDirectory(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await processDirectory(path);
      continue;
    }

    if (!/\.(?:html|css|js)$/.test(entry.name)) continue;
    let text = await readFile(path, "utf8");
    if (entry.name.endsWith(".html")) text = adaptHtml(text);
    if (entry.name.endsWith(".js")) {
      text = text.replace(/(["'`])\/fonts\//g, "$1" + base + "fonts/");
    }

    if (entry.name === "D9CUfqcI.js") {
      text = text.replaceAll("url:" + String.fromCharCode(96) + "https://20.kategora.com" + String.fromCharCode(96), "url:" + JSON.stringify(base));
    }

    if (entry.name === "BDggz0lb.js") {
      const provider = 'getImage:(e,{modifiers:t,baseURL:n=`/_vercel/image`},r)=>{';
      if (!text.includes(provider)) throw new Error("The image provider bundle has changed.");
      const fallback = 'getImage:(e,{modifiers:t,baseURL:n=`https://20.kategora.com/_vercel/image`},r)=>{';
      text = "const __localImages=" + JSON.stringify(imageMap) + ";\n"
        + text.replace(provider, fallback
          + "if(__localImages[e])return{url:" + JSON.stringify(base)
          + "+__localImages[e].slice(1)};");
    }
    await writeFile(path, text);
  }
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
await processDirectory(output);
await rm(join(output, "image-map.json"));
await writeFile(join(output, ".nojekyll"), "");
console.log("Built Kategora at " + relative(project, output) + " with base " + base);
