// Browser entry: importing this file registers <flow-player>.
// mount() is exported for hosts that want to draw without the custom element (e.g. inside a React tree).
export { FlowPlayerElement } from './element.js';
export { mount, renderIssues, type Controller, type MountOptions, type Theme, type View, type Fit } from './core/render.js';
export { loadFlows, fromBundle, type LoadResult } from './core/load.js';
export { validateBundle, validateFlow, validateGlossary, validateSystem, validateTermRefs } from './core/validate.js';
export { migrate } from './core/migrate.js';
export * from './core/types.js';
// <decision-player>: a decision (first matching rule wins) drawn as a ladder with worked examples.
export { DecisionPlayerElement } from './decision.js';
export { validateDecision } from './core/validate.js';
// <states-player>: a state machine with scenarios played through it.
export { StatesPlayerElement } from './states.js';
export { validateStates } from './core/validate.js';
