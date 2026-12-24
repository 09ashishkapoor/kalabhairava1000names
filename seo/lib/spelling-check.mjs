// Compares the source romanization (KAALAMAALAAYA) with the IAST built from the
// Devanagari (Kālamālāya). The source marks vowel length but not every
// consonant (t/ṭ, ś/ṣ, the nasals), so only what both can express is compared.

function collapse(value) {
	return value
		.replace(/[^a-zāīū]/gu, "")
		.replace(/w/gu, "v")
		.replace(/chh?/gu, "c")
		.replace(/sh/gu, "s")
		.replace(/ng(?=[gkm])/gu, "n")
		.replace(/m/gu, "n")
		.replace(/(.)\1+/gu, "$1");
}

export function foldSourceSpelling(value) {
	return collapse(
		String(value)
			.toUpperCase()
			.replace(/AA/gu, "ā")
			.replace(/II/gu, "ī")
			.replace(/UU/gu, "ū")
			.toLowerCase(),
	);
}

export function foldIast(value) {
	return collapse(
		String(value)
			.normalize("NFC")
			.toLowerCase()
			.replace(/ṛ/gu, "ri")
			.replace(/ṝ/gu, "rī")
			.replace(/ḷ/gu, "l")
			.replace(/[ṅñṇṃ]/gu, "n")
			.replace(/ṭ/gu, "t")
			.replace(/ḍ/gu, "d")
			.replace(/[śṣ]/gu, "s")
			.replace(/ḥ/gu, "h"),
	);
}

export function spellingsAgree(sourceSpelling, iast) {
	return foldSourceSpelling(sourceSpelling) === foldIast(iast);
}
