import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The editor fragments are linked into one scope by build-studio2.
  // Top-level functions are shared. Continue linting all locals and parameters.
  {
    files: ["studio2/*.js"],
    ignores: ["studio2/engine.js", "studio2/planner.js", "studio2/check.js"],
    languageOptions: { sourceType: "script", parserOptions: { sourceType: "script" } },
    rules: { "@typescript-eslint/no-unused-vars": ["warn", { vars: "local", ignoreRestSiblings: true, argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "public/studio-runtime/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
