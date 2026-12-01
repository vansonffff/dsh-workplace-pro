/** Detect controls added or removed inside a replacement subtree, including a portal. */
export function touchesControl(change: MutationRecord, selector: string): boolean {
  if (change.target instanceof Element && change.target.closest(selector)) return true
  return [...change.addedNodes, ...change.removedNodes].some(node =>
    node instanceof Element && (node.matches(selector) || node.querySelector(selector) !== null))
}
