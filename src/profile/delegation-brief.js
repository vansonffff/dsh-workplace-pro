/**
 * Is this delegation brief usable by an Agent that cannot see the conversation?
 *
 * ## Why a check at the seam, not just a line in the prompt
 *
 * A Workspace Subagent inherits **zero** parent context. The failure this module
 * exists for is the one that looks like success: the delegating model repeats the
 * user's sentence verbatim — "帮我看看这个合同有什么风险" — and the child starts,
 * burns a model call, and answers a question it could not have understood. The
 * tool description has always said to write a standalone brief; that is advice,
 * and advice loses to the shortest path. {@link assessDelegationBrief} turns the
 * same rule into a property of the call: a brief that is *only* the user's
 * wording is refused before any child resource exists, and the refusal tells the
 * caller what a brief has to contain.
 *
 * ## What is actually checked
 *
 * Three signals, chosen because they are visible in the text and cheap to
 * explain — never because they prove understanding:
 *
 * 1. **Length.** A real brief is longer than a sentence. Below
 *    {@link BRIEF_MIN_LENGTH} non-whitespace characters nothing can stand alone.
 * 2. **A concrete anchor.** A path, a quoted passage, inline code, a URL, a
 *    number, or a list. Without one, a short text has no object the child could
 *    read, count or verify.
 * 3. **Deixis without a reference.** "这个 / 上面 / 刚才 / 继续 / this / the
 *    above" point at the parent's conversation. They are tolerable in a long
 *    brief that itself supplies the object, and fatal in a short one that does
 *    not.
 *
 * The thresholds are deliberately conservative: a long brief is never refused for
 * its wording, and a short one is accepted as soon as it names something the
 * child can act on. The check is a floor, not a style rule.
 *
 * ## What it deliberately does not do
 *
 * It cannot tell whether the brief is *good*, only whether it is *empty* in one
 * of these three ways. It never compares against the user's message: a genuinely
 * self-contained instruction may legitimately be forwarded verbatim, and reading
 * the parent's conversation to judge that would put case facts in the dispatch
 * path for no gain in precision.
 *
 * @module dsh-workspace-profile/delegation-brief
 */

/**
 * The shortest text that can possibly stand alone, in non-whitespace characters.
 *
 * Twelve CJK characters is about one short clause; twelve Latin characters about
 * two words. Below this, the text is a title, not a task.
 */
export const BRIEF_MIN_LENGTH = 12;

/**
 * The length at or above which prose alone is accepted as a brief.
 *
 * A brief that names no path, quote, code, URL, number or list can still be
 * complete if it states its own subject, facts and ask — which takes sentences.
 * Sixty characters (non-whitespace) is two to three CJK sentences: the point
 * where "它自己有上下文" becomes plausible.
 */
export const BRIEF_PROSE_MIN_LENGTH = 60;

/**
 * Phrases that point at the parent's conversation rather than at an object.
 *
 * Kept as data so the error can name what it found, and so the list can grow from
 * a real failure instead of from a guess. Chinese markers are matched as
 * substrings; English ones on word boundaries.
 */
export const DEICTIC_MARKERS = Object.freeze([
  '这个',
  '那个',
  '这些',
  '那些',
  '这份',
  '那份',
  '该案',
  '该合同',
  '该文件',
  '该项',
  '此项',
  '此案',
  '上述',
  '上面',
  '前述',
  '刚才',
  '前面提到',
  '之前提到',
  '接着',
  '继续',
  '照旧',
  '按原',
  '如上',
  '还是按',
  '照上次',
]);

/** English deictic markers, matched case-insensitively on word boundaries. */
const DEICTIC_MARKERS_EN = Object.freeze([
  'this',
  'that',
  'these',
  'those',
  'the above',
  'as above',
  'as before',
  'the previous',
  'continue',
  'keep going',
]);

/** A filesystem path: POSIX, home-relative, Windows drive, or dot-relative. */
const PATH_LIKE = /(?:^|[\s（(【「『“"'`])(?:~?\/[^\s，。；、,;!?！？）)】」』”"']+|[A-Za-z]:[\\/][^\s]+|\.{1,2}\/[^\s]+)/;

/** A filename with a known extension, even without a directory part. */
const FILE_LIKE =
  /\b[\w.-]+\.(?:docx?|pdf|xlsx?|pptx?|csv|md|txt|json|ya?ml|tsx?|jsx?|py|html?|zip|eml)\b/i;

/** A quotation, which pins the passage the child is asked about. */
const QUOTED = /[「『《“"][^」』》”"]{2,}[」』》”"]/;

/** Inline code, which pins an identifier. */
const CODE = /`[^`]+`/;

/** A URL. */
const URL_LIKE = /https?:\/\//i;

/** Any digit: article numbers, amounts, dates, counts. */
const DIGITS = /\d/;

/** A list item on its own line — a brief that enumerates its parts. */
const LIST_LIKE = /(?:^|\n)\s*(?:[-*•]|\d+[.)])\s+\S/;

/**
 * An explicit statement that this task needs no material.
 *
 * A knowledge question ("explain the difference between X and Y") legitimately
 * has no file to read, and without this escape the only way to satisfy the check
 * would be to pad the brief to {@link BRIEF_PROSE_MIN_LENGTH}. Declaring "no
 * material" is both the honest answer and the useful one: a child that is told
 * there is nothing to read will not go looking for a file.
 *
 * It does **not** resolve deixis: "这个案子无材料" still fails to say which case.
 */
const DECLARES_NO_MATERIAL =
  /(?:无材料|没有材料|不含材料|无需材料|不需要读取|不需读取|不必读取|不读文件|无附件|没有附件|仅凭以下|基于以下|以下事实|仅依据下列|no files?|no materials?|without reading|no attachments?)/i;

/**
 * Text that names something the child can act on without the parent's history.
 *
 * `strong` anchors carry their own object (a path, a quotation, code, a URL);
 * `weak` ones make a short text specific enough to be about something (a number,
 * a list). The distinction matters only for deixis: "这个" next to a path is
 * resolvable, "这个" next to a bare number is not.
 *
 * @param {string} text - the candidate brief.
 * @returns {{ strong: boolean, weak: boolean, declared: boolean }} which anchors are present.
 */
export function briefAnchors(text) {
  const strong = PATH_LIKE.test(text) || FILE_LIKE.test(text) || QUOTED.test(text) || CODE.test(text) || URL_LIKE.test(text);
  const weak = DIGITS.test(text) || LIST_LIKE.test(text);
  const declared = DECLARES_NO_MATERIAL.test(text);
  return { strong, weak, declared };
}

/**
 * The deictic markers present in a text.
 *
 * @param {string} text - the candidate brief.
 * @returns {string[]} the markers found, deduplicated, in list order.
 */
export function deicticMarkersIn(text) {
  /** @type {string[]} */
  const found = [];
  const lower = text.toLowerCase();
  for (const marker of DEICTIC_MARKERS) {
    if (text.includes(marker)) found.push(marker);
  }
  for (const marker of DEICTIC_MARKERS_EN) {
    if (new RegExp(`(?:^|[^a-z])${marker.replace(/ /g, '\\s+')}(?:[^a-z]|$)`, 'i').test(lower)) found.push(marker);
  }
  return found;
}

/**
 * Assess one delegation brief.
 *
 * @param {string} task - the text the delegating model wrote.
 * @returns {{ ok: boolean, length: number, reasons: string[], deictic: string[], anchors: { strong: boolean, weak: boolean } }}
 *   `ok === false` means the brief must be rewritten; `reasons` names why, in the
 *   order a reader should fix them.
 */
export function assessDelegationBrief(task) {
  const text = typeof task === 'string' ? task.trim() : '';
  const length = [...text.replace(/\s+/g, '')].length;
  /** @type {string[]} */
  const reasons = [];
  const anchors = briefAnchors(text);
  const deictic = deicticMarkersIn(text);

  if (text === '') {
    return { ok: false, length: 0, reasons: ['empty-task'], deictic: [], anchors };
  }
  if (length < BRIEF_MIN_LENGTH) {
    reasons.push('too-short');
  } else if (length < BRIEF_PROSE_MIN_LENGTH) {
    // A short text has to name its own object, or say that it needs none. Prose
    // gets until BRIEF_PROSE_MIN_LENGTH to prove it carries its own context.
    if (!anchors.strong && !anchors.weak && !anchors.declared) reasons.push('no-concrete-anchor');
    // Deixis next to a bare number ("这个案子适用第 46 条吗") is still unresolved:
    // the child knows the rule but not which matter. Declaring "no material" does
    // not resolve it either — only a strong anchor names the object.
    if (deictic.length > 0 && !anchors.strong) reasons.push('deictic-without-reference');
  }

  return { ok: reasons.length === 0, length, reasons, deictic, anchors };
}
