import js from "@eslint/js";
import playwright from "eslint-plugin-playwright";
import globals from "globals";

export default [
  { ignores: ["node_modules/**", "playwright-report/**", "test-results/**", ".auth/**"] },
  js.configs.recommended,
  { languageOptions: { globals: globals.node, ecmaVersion: "latest", sourceType: "module" } },
  {
    ...playwright.configs["flat/recommended"],
    files: ["tests/**/*.js"],
    rules: {
      ...playwright.configs["flat/recommended"].rules,
      // Page objects and helpers hold the assertions; generated tests build titles from data.
      "playwright/expect-expect": "off",
      "playwright/valid-title": "off",
      "playwright/no-conditional-in-test": "off",
      "playwright/no-conditional-expect": "off",
      "playwright/no-networkidle": "off",
    },
  },
];
