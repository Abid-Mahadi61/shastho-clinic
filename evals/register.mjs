// Lets plain Node load the app's server modules, so the evals run the real tools, permission
// checks, audit rows and traces instead of copies. Used with: node --import ./evals/register.mjs
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SRC = path.resolve(import.meta.dirname, "../src");

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const file = path.join(SRC, specifier.slice(2));
      return next(pathToFileURL(path.extname(file) ? file : `${file}.js`).href, context);
    }
    return next(specifier, context);
  },
});
