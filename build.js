"use strict";

// Keep the editable modules separate, but ship an offline page with no sibling dependencies.
const fs = require("node:fs");
const path = require("node:path");

const read = (file, encoding = "utf8") => fs.readFileSync(path.join(__dirname, file), encoding);
const styles = read("styles.css").replace(/url\("(fonts\/[^"]+\.woff2)"\)/g,
    (_, file) => `url("data:font/woff2;base64,${read(file, "base64")}")`);
const licenses = ["manrope", "plex"].map(name => read(`fonts/${name}-LICENSE.txt`)).join("\n");
const scripts = [];
const page = read("source.html")
    .replace(/src="(sources\/[^"]+\.(png|jpg))"/g, (_, file, extension) =>
        `src="data:image/${extension === "jpg" ? "jpeg" : "png"};base64,${read(file, "base64")}"`)
    .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${styles}\n</style>`)
    .replace(/\s*<script defer src="([^"]+)"><\/script>/g, (_, file) => {
        scripts.push(`// ${file}\n${read(file)}`);
        return "";
    })
    .replace("</body>", () => `<script>\n(() => {\n${scripts.join("\n")}\n})();\n</script>
<!-- Embedded font licenses:
${licenses}
-->
</body>`);

fs.writeFileSync(path.join(__dirname, "index.html"), page);
