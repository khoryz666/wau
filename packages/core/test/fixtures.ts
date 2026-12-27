// Shared fixtures: the example marketing course in /examples, read once for all tests.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const examples = path.resolve(here, "../../../examples/marketing");
export const notes = readFileSync(path.join(examples, "notes.md"), "utf8");
export const paper2024 = readFileSync(path.join(examples, "past-paper-2024.md"), "utf8");
export const paper2023 = readFileSync(path.join(examples, "past-paper-2023.md"), "utf8");
