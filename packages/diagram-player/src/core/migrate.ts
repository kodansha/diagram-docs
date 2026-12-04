import { SPEC_VERSION } from './types.js';

export class SpecVersionError extends Error {}

/**
 * Upgrade a parsed system or flow document to the current SPEC_VERSION.
 *
 * Every published version must stay readable. When the format changes:
 *   1. bump SPEC_VERSION in types.ts
 *   2. add `if (v === N) { doc = upgradeNtoN1(doc); v = N + 1; }` below
 * Old spec files in other repositories then keep working without edits.
 */
export function migrate<T>(doc: unknown, file = '(inline)'): T {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new SpecVersionError(`${file}: JSONオブジェクトではありません`);
  }
  const v = (doc as { specVersion?: unknown }).specVersion;
  if (v === undefined) {
    throw new SpecVersionError(`${file}: specVersion がありません（現在のバージョンは ${SPEC_VERSION}）`);
  }
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    throw new SpecVersionError(`${file}: specVersion は 1 以上の整数にしてください（値: ${JSON.stringify(v)}）`);
  }
  if (v > SPEC_VERSION) {
    throw new SpecVersionError(
      `${file}: specVersion ${v} はこのバージョンの diagram-player では読めません（対応: ${SPEC_VERSION} まで）。diagram-player を更新してください`,
    );
  }
  // No upgrades yet: version 1 is the first format.
  return doc as T;
}
