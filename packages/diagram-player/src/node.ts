// DOM-free entry for Node tooling: migrate + reference checks, no rendering.
export { migrate, SpecVersionError } from './core/migrate.js';
export { validateBundle, validateFlow, validateGlossary, validateSystem, validateTermRefs, BUILTIN_ICON_NAMES } from './core/validate.js';
export * from './core/types.js';
// Layout is DOM-free too; exported so tests can check that routes never cross a node.
export { G, Layout } from './core/geometry.js';
