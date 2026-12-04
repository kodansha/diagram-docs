import { migrate, SpecVersionError } from './migrate.js';
import type { Bundle, FlowSpec, GlossarySpec, Issue, SystemSpec } from './types.js';
import { fetchJSON } from './fetch-json.js';
import { validateBundle } from './validate.js';

export type LoadResult =
  | { ok: true; bundle: Bundle; issues: Issue[] }
  | { ok: false; issues: Issue[] };

const fail = (file: string, message: string): LoadResult => ({ ok: false, issues: [{ level: 'error', file, path: '', message }] });

/**
 * Load flow files (and the system.json each one points to) in the browser.
 * A flow's `system` path is resolved relative to the flow file's own URL, not the page.
 * Every flow in one player must point to the same system.
 */
export async function loadFlows(srcs: string[], base = document.baseURI): Promise<LoadResult> {
  if (srcs.length === 0) return fail('<flow-player>', 'src 属性にフローのJSONファイルを指定してください');
  const flows: FlowSpec[] = [];
  const flowFiles: string[] = [];
  let systemUrl: string | null = null;
  for (const src of srcs) {
    const url = new URL(src, base).href;
    let flow: FlowSpec;
    try { flow = migrate<FlowSpec>(await fetchJSON(url), src); }
    catch (e) { return fail(src, e instanceof SpecVersionError ? e.message : `${(e as Error).message}: ${url}`); }
    if (!flow.system) return fail(src, 'system（system.json へのパス）がありません');
    const sys = new URL(flow.system, url).href;
    if (systemUrl && sys !== systemUrl) return fail(src, `1つのプレーヤーに別々の system は混ぜられません（${systemUrl} と ${sys}）`);
    systemUrl = sys;
    flows.push(flow); flowFiles.push(src);
  }
  let system: SystemSpec;
  const sysName = systemUrl!.split('/').pop() ?? 'system.json';
  try { system = migrate<SystemSpec>(await fetchJSON(systemUrl!), sysName); }
  catch (e) { return fail(sysName, e instanceof SpecVersionError ? e.message : `${(e as Error).message}: ${systemUrl}`); }
  // Image icons are written relative to system.json; the page that shows them may live elsewhere.
  for (const def of Object.values(system.icons ?? {})) {
    if (def && typeof def.src === 'string') def.src = new URL(def.src, systemUrl!).href;
  }
  // The glossary is optional; it lives in its own file next to system.json.
  let glossary: GlossarySpec['terms'] | undefined;
  let glossaryName: string | undefined;
  if (typeof system.glossary === 'string') {
    const gUrl = new URL(system.glossary, systemUrl!).href;
    glossaryName = gUrl.split('/').pop() ?? 'glossary.json';
    try { glossary = migrate<GlossarySpec>(await fetchJSON(gUrl), glossaryName).terms; }
    catch (e) { return fail(glossaryName, e instanceof SpecVersionError ? e.message : `${(e as Error).message}: ${gUrl}`); }
  }
  return fromBundle({ system, flows, glossary }, { system: sysName, flows: flowFiles, glossary: glossaryName });
}

/** Validate an in-memory bundle (e.g. set through the `data` property). */
export function fromBundle(bundle: Bundle, files?: { system?: string; flows?: string[]; glossary?: string }): LoadResult {
  try {
    bundle = {
      system: migrate<SystemSpec>(bundle.system, files?.system ?? 'system'),
      flows: bundle.flows.map((f, i) => migrate<FlowSpec>(f, files?.flows?.[i] ?? `flows[${i}]`)),
      glossary: bundle.glossary,
    };
  } catch (e) {
    return fail(files?.system ?? 'bundle', (e as Error).message);
  }
  if (!bundle.flows.length) return fail('bundle', 'flows が空です');
  const issues = validateBundle(bundle, files);
  if (issues.some(i => i.level === 'error')) return { ok: false, issues };
  return { ok: true, bundle, issues };
}
