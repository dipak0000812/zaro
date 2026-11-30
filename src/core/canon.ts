/**
 * Script + spelling normalisation.
 * Browser hi-IN speech recognition may return Devanagari, Roman, or a mix.
 * Everything is converted to lowercase Roman Hinglish; `canon()` then collapses spelling drift so
 * "Sharma" / "Sarma" / "शर्मा" and "udhaar" / "udhar" / "उधार" compare equal.
 */

const CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o",
};
const MATRAS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};
const SIGNS: Record<string, string> = { "ं": "n", "ँ": "n", "ः": "h" };
const VIRAMA = "्";
const NUKTA = "़";
const DEV_DIGITS = "०१२३४५६७८९";

/** Phonetic Devanagari -> Roman for one word (no spaces). Drops the word-final inherent 'a'. */
function translitRun(run: string): string {
  const chars = [...run];
  let out = "";
  let lastInherent = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const digit = DEV_DIGITS.indexOf(ch);
    if (digit >= 0) { out += digit; lastInherent = false; continue; }
    if (ch === "।" || ch === "॥") { out += ","; lastInherent = false; continue; }
    if (CONS[ch] !== undefined) {
      out += CONS[ch];
      let j = i + 1;
      if (chars[j] === NUKTA) j++;
      const nxt = chars[j];
      if (nxt !== undefined && MATRAS[nxt] !== undefined) { out += MATRAS[nxt]; i = j; lastInherent = false; }
      else if (nxt === VIRAMA) { i = j; lastInherent = false; }
      else { out += "a"; i = j - 1; lastInherent = true; }
      continue;
    }
    if (VOWELS[ch] !== undefined) { out += VOWELS[ch]; lastInherent = false; continue; }
    if (SIGNS[ch] !== undefined) { out += SIGNS[ch]; lastInherent = false; continue; }
  }
  if (lastInherent && out.length > 1 && out.endsWith("a")) out = out.slice(0, -1);
  return out;
}

/** Raw STT text (Devanagari / Roman / mixed) -> clean lowercase Roman Hinglish string. */
export function normalizeTranscript(raw: string): string {
  let s = raw.normalize("NFC").replace(/[\u200c\u200d]/g, "");
  s = s.replace(/[\u0900-\u097F]+/g, (m) => translitRun(m));
  s = s.replace(/₹/g, " rs ").toLowerCase();
  return s.replace(/\s+/g, " ").trim();
}

/** Tokens: words, numbers (with decimals), commas, and a pause marker for "..." */
export function tokenize(normalized: string): string[] {
  const t = normalized
    .toLowerCase()
    .replace(/(?<=\d),(?=\d{2,3}\b)/g, "")      // 1,500 -> 1500
    .replace(/\.{2,}|…/g, " … ")
    .replace(/(\d)\.(?!\d)/g, "$1 ");
  return t.match(/\d+(?:\.\d+)?|[a-z]+|…|,/g) ?? [];
}

/**
 * Canonical spelling key for lexicon lookup and fuzzy matching.
 * Lossy on purpose (aspirates, doubled letters, vowel length, nasals) but keeps 't' vs 'th' so
 * saat (7) and saath (60) stay distinct.
 */
export function canon(word: string): string {
  let s = word.toLowerCase();
  s = s.replace(/chh?/g, "x").replace(/sh/g, "s").replace(/ph/g, "f");
  s = s.replace(/([bdgjk])h/g, "$1");
  s = s.replace(/ee/g, "i").replace(/oo/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/uu/g, "u");
  s = s.replace(/w/g, "v").replace(/[ck]/g, "k").replace(/q/g, "k").replace(/z/g, "j");
  s = s.replace(/(.)\1+/g, "$1");
  // anusvara spelling drift (painsath/paisath). Short words keep their nasal so "anda" (egg) != "aadha" (half).
  if (s.length >= 5) s = s.replace(/[nm](?=[bdfgjklpqrstvxy])/g, "");
  s = s.replace(/(?<=[aeiou])h$/, "");
  return s;
}
