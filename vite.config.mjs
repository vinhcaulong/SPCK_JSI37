// Mục đích file: Cấu hình Vite, danh sách trang build và sao chép script JavaScript cổ điển.

import { cpSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = resolve(process.cwd());
const pages = [
  "assistant",
  "customers",
  "dashboard",
  "index",
  "inventory",
  "login",
  "order",
  "products",
  "register",
  "revenue",
  "settings",
];
const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1];

export default defineConfig({
  base: process.env.GITHUB_ACTIONS === "true" && repositoryName
    ? `/${repositoryName}/`
    : "/",
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        pages.map((page) => [page, resolve(root, `${page}.html`)]),
      ),
    },
  },
  plugins: [
    {
      name: "copy-classic-scripts",
      apply: "build",
      closeBundle() {
        cpSync(resolve(root, "js"), resolve(root, "dist/js"), {
          recursive: true,
        });
      },
    },
  ],
});
