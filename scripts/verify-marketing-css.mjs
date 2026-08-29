import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const chunksDirectory = path.join(process.cwd(), ".next", "static", "chunks");
const filenames = (await readdir(chunksDirectory)).filter((filename) => filename.endsWith(".css"));
const stylesheets = await Promise.all(
  filenames.map((filename) => readFile(path.join(chunksDirectory, filename), "utf8")),
);
const compiledCss = stylesheets.join("\n");
const requiredSelectors = [
  ".marketing-hero",
  ".ecosystem-header",
  ".product-section",
  ".pricing-page-new",
];
const missingSelectors = requiredSelectors.filter((selector) => !compiledCss.includes(selector));

if (missingSelectors.length > 0) {
  throw new Error(
    `Build CSS incomplet. Sélecteurs marketing absents : ${missingSelectors.join(", ")}`,
  );
}

console.log(`Marketing CSS verified in ${filenames.length} compiled stylesheet(s).`);
