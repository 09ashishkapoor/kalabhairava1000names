import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The version in public/version.json, shown in the footer and used to cache-bust assets. */
export const siteVersion =
	JSON.parse(readFileSync(join(process.cwd(), "public", "version.json"), "utf8")).version || "1.0";
