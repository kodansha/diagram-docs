export const esc = (s: unknown) =>
  String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const fmtJSON = (v: unknown) =>
  esc(JSON.stringify(v, null, 2)).replace(
    /(&quot;(?:\\.|(?!&quot;)[^\\])*&quot;)(\s*:)?|(-?\b\d+(?:\.\d+)?\b)|\b(true|false|null)\b/g,
    (_m, str?: string, colon?: string, num?: string, lit?: string) =>
      str ? (colon ? `<span class="sk">${str}</span>${colon}` : `<span class="ss">${str}</span>`)
        : num ? `<span class="sn">${num}</span>` : `<span class="sl">${lit}</span>`,
  );

const SQLKW = /\b(SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|DELETE|SET|JOIN|LEFT|ON|AND|OR|BEGIN|COMMIT|ROLLBACK|LIMIT|ORDER|BY|GROUP|RETURNING|CONFLICT|DO|NOTHING|EX)\b/g;

/** Render one `data` entry as highlighted HTML. Keys get a format by name; anything else is shown as JSON. */
export function formatData(key: string, v: unknown): string {
  if (key === 'headers' && v && typeof v === 'object' && !Array.isArray(v)) {
    return Object.entries(v).map(([k, x]) => `<span class="sk">${esc(k)}</span>: ${esc(x)}`).join('\n');
  }
  if (typeof v === 'string') {
    return key === 'sql' || key === 'command' ? esc(v).replace(SQLKW, '<span class="kw">$1</span>') : esc(v);
  }
  return fmtJSON(v);
}

export const TAB_LABELS: Record<string, string> = {
  headers: 'Headers', body: 'Body', query: 'Query', sql: 'SQL', params: 'Params', rows: 'Rows',
  command: 'Command', reply: 'Reply', code: 'Code', result: 'Result', job: 'Job', event: 'Event', message: 'Message',
  ui: '画面', cli: 'CLI',
};

/** A tab's label. A key without a set label keeps its spelling, with a lowercase first letter raised to match the others. */
export function tabLabel(key: string): string {
  return TAB_LABELS[key] ?? key.replace(/^[a-z]/, c => c.toUpperCase());
}
