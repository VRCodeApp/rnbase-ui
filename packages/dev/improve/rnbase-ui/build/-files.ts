import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export function relativeSpecifier(from: string, to: string) {
  const path = relative(dirname(from), to).replaceAll("\\", "/");
  return path.startsWith(".") ? path : `./${path}`;
}

export function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const name = entry.name;
    const path = join(directory, name);
    if (entry.isDirectory() && name !== "node_modules" && !name.startsWith(".")) {
      files.push(...sourceFiles(path));
    }
    if (
      entry.isFile() &&
      /\.[jt]sx?$/.test(name) &&
      !name.startsWith("+") &&
      !/\.(spec|test|template)\.[jt]sx?$/.test(name) &&
      !name.includes("test-utils")
    ) {
      files.push(path);
    }
  }
  return files.sort();
}

export function copySources(source: string, target: string) {
  for (const file of sourceFiles(source)) {
    const output = join(target, relative(source, file));
    mkdirSync(dirname(output), { recursive: true });
    cpSync(file, output);
  }
}
