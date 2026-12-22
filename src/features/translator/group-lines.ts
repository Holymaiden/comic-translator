export type Line = { text: string; left: number; top: number; width: number; height: number };
export type Group = { text: string; left: number; top: number; right: number; bottom: number };

/** Kana and CJK ideographs. Page numbers, watermarks and stray Latin letters have none. */
const KANA_ONLY = /^[\u3040-\u30ff\s]+$/;
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;

const isVertical = (line: Line) => line.height > line.width * 1.3;
/** Thickness of a text line is about one character, whichever way it runs. */
const charSize = (line: Line) => Math.min(line.width, line.height);

function near(a: Line, b: Line) {
  const gap = Math.min(charSize(a), charSize(b)) * 0.8;
  return (
    a.left - gap < b.left + b.width &&
    b.left - gap < a.left + a.width &&
    a.top - gap < b.top + b.height &&
    b.top - gap < a.top + a.height
  );
}

/**
 * OCR returns separate columns and rows; touching ones belong to one bubble.
 * ponytail: proximity only, so two bubbles that nearly touch merge; needs bubble detection to fix.
 */
export function groupLines(lines: Line[]): Group[] {
  const groups: Line[][] = [];
  for (const line of lines) {
    const touching = groups.filter((group) => group.some((other) => near(line, other)));
    const merged = [line, ...touching.flat()];
    for (const group of touching) groups.splice(groups.indexOf(group), 1);
    groups.push(merged);
  }

  return groups
    .map((group) => {
      // Vertical text reads right to left, horizontal text top to bottom.
      const vertical = group.filter(isVertical).length * 2 >= group.length;
      group.sort((a, b) => (vertical ? b.left - a.left || a.top - b.top : a.top - b.top || a.left - b.left));
      // Furigana (the small reading beside a kanji) is not part of the sentence. The box still covers it.
      const largest = Math.max(...group.map(charSize));
      const words = group.filter((line) => charSize(line) > largest * 0.55 || !KANA_ONLY.test(line.text));
      return {
        text: words.map((line) => line.text).join(''),
        left: Math.min(...group.map((l) => l.left)),
        top: Math.min(...group.map((l) => l.top)),
        right: Math.max(...group.map((l) => l.left + l.width)),
        bottom: Math.max(...group.map((l) => l.top + l.height)),
      };
    })
    .filter((group) => CJK.test(group.text));
}

/**
 * Swaps names for their spelling before translation, which leaves Latin words alone.
 * The machine translator otherwise turns a name into its sound or literal meaning.
 * One "original=Name" per line.
 */
export function applyGlossary(text: string, glossary: string) {
  return (
    glossary
      .split('\n')
      .map((line) => line.split(/[=＝]/).map((part) => part.trim()))
      .filter((pair) => pair.length === 2 && pair[0] && pair[1])
      // Longest first, so a full name wins over a part of it.
      .sort((a, b) => b[0].length - a[0].length)
      .reduce((result, [original, name]) => result.replaceAll(original, ` ${name} `), text)
  );
}
