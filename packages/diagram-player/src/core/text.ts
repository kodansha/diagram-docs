/** Small text helpers shared by the decision and state diagrams. */
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Plain text with `code` spans. */
export const rich = (s: string) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
