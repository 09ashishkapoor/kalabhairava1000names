// Every name in one small file, for the chanting view and the saved names:
// [position, Devanagari, IAST, one-line meaning, page slug].
import { getStaticNamesData } from "../lib/staticNames.js";
import { shortMeaning } from "../lib/pothi.js";

export function GET() {
	const rows = getStaticNamesData().entries.map((entry) => [
		entry.index,
		entry.devanagari,
		entry.iast,
		shortMeaning(entry.english_one_line),
		entry.page_slug,
	]);
	return new Response(JSON.stringify(rows), {
		headers: { "Content-Type": "application/json; charset=utf-8" },
	});
}
