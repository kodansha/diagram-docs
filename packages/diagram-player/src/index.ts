// Browser entry: importing this file registers <flow-player>.
// mount() is exported for hosts that want to draw without the custom element (e.g. inside a React tree).
export { FlowPlayerElement } from './element';
export { mount, renderIssues, type Controller, type MountOptions, type Theme, type View } from './core/render';
export { loadFlows, fromBundle, type LoadResult } from './core/load';
export { validateBundle, validateFlow, validateGlossary, validateSystem, validateTermRefs } from './core/validate';
export { migrate } from './core/migrate';
export * from './core/types';
// <decision-player>: a decision (first matching rule wins) drawn as a ladder with worked examples.
export { DecisionPlayerElement } from './decision';
export { validateDecision } from './core/validate';
// <states-player>: a state machine with scenarios played through it.
export { StatesPlayerElement } from './states';
export { validateStates } from './core/validate';
