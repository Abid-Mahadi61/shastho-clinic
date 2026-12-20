import { randomUUID } from "node:crypto";

/** A short random id for test rows, so parallel tests and reruns never collide. */
export const uid = () => randomUUID().replaceAll("-", "").slice(0, 10);

/** Patient names allow letters only, so encode the unique part as letters. */
export const letters = (n = 8) =>
  uid()
    .replace(/[0-9]/g, (d) => "ghijklmnop"[d])
    .slice(0, n);
