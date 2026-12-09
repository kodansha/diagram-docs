/** Spec format version this build reads and writes. Bump when the shape changes; add an upgrade step in migrate.ts. */
export const SPEC_VERSION = 1;

export type StepType = 'request' | 'response' | 'async' | 'internal';
export const STEP_TYPES: readonly StepType[] = ['request', 'response', 'async', 'internal'];

export interface IconDef {
  /** SVG path data drawn in a 24×24 box, filled with one color. */
  path?: string;
  /**
   * An image file instead of a path (e.g. an official AWS Architecture Icon, used as is), relative to
   * system.json. It is drawn without the colored tile, since such icons bring their own background.
   */
  src?: string;
  /** Brand color without '#'. Omit for monochrome icons that follow the text color. */
  hex?: string;
  evenodd?: boolean;
}

export interface LayerSpec {
  id: string;
  label: string;
  /** Icon drawn before the column title. */
  icon?: string;
  /** Color for that icon, without '#'. Falls back to the icon's own color, then the muted text color. */
  color?: string;
}

/** A box drawn around nodes that belong together (e.g. "AWS", "CloudFront"). Groups can nest through `parent`. */
export interface GroupSpec {
  id: string;
  label: string;
  icon?: string;
  /** Border and label color, without '#'. A near-black color (e.g. AWS's 232F3E) follows the text color, so it shows in dark mode. */
  color?: string;
  /** Border line. AWS diagrams use solid for "AWS Cloud", dotted for a Region and dashed for a generic group. */
  style?: 'solid' | 'dashed' | 'dotted';
  /** id of the enclosing group. */
  parent?: string;
  /** Glossary terms that explain this group. */
  terms?: string[];
}

export interface NodeSpec {
  id: string;
  label: string;
  tech?: string;
  icon?: string;
  /** Color of the icon and its tile, without '#'. Overrides the icon's own color. */
  color?: string;
  /** id of the group the node belongs to. */
  group?: string;
  /** Glossary terms that explain this node (e.g. the AWS service it runs on). */
  terms?: string[];
  /** id of a layer (column). */
  layer: string;
  /** 0-based row inside the column. */
  row: number;
}

/** system.json — shared by every flow of one system. */
export interface SystemSpec {
  specVersion: number;
  name: string;
  layers: LayerSpec[];
  nodes: NodeSpec[];
  /** Project-specific icons, merged over the built-in set. */
  icons?: Record<string, IconDef>;
  /** Boxes around related nodes. When present, the column backgrounds and titles are not drawn. */
  groups?: GroupSpec[];
  /** Path to a glossary file, resolved relative to system.json. */
  glossary?: string;
}

/** What travelled on the wire for one step. `start` is the first line; every other key becomes a tab. */
export interface StepData {
  start?: string;
  [key: string]: unknown;
}

/** Tag text for the known `via` values. Other values are shown as written. */
export const VIA_LABELS: Record<string, string> = {
  http: 'HTTP', 'aws-api': 'AWS API', 'in-function': '関数内', 'external-api': '外部 API',
  dns: 'DNS', event: 'イベント', manual: '人の作業',
};

export interface StepSpec {
  from: string;
  to: string;
  type: StepType;
  label: string;
  /** How the step travels, shown as a small tag: a key of VIA_LABELS or any short text. */
  via?: string;
  /** Glossary terms worth reading for this step. */
  terms?: string[];
  note?: string;
  data?: StepData;
}

/** flows/<id>.json — one scenario played step by step. */
export interface FlowSpec {
  specVersion: number;
  /** Path to system.json, resolved relative to this flow file. */
  system?: string;
  id: string;
  title: string;
  summary?: string;
  steps: StepSpec[];
}

/** One entry of the glossary: a service or idea the flows use, explained for someone new to it. */
export interface TermSpec {
  id: string;
  /** Short name, e.g. "Route 53". */
  title: string;
  /** What the title covers here, shown smaller beside it, e.g. "ホストゾーン・NS の委譲・ALIAS". */
  subtitle?: string;
  /** One sentence: what it is. */
  summary: string;
  /** Icon (and its color, without '#') for the term. Defaults to the icon of the first node or group that points at it. */
  icon?: string;
  color?: string;
  /**
   * Text fields are paragraphs (an array, or blank-line separated). Lines starting with "- " make a list;
   * `code`, **bold** and [text](https://…) work inline. A paragraph starting with "**Heading**：" opens a
   * section with that heading.
   *
   * `about`: what it is, in general.
   */
  about?: string | string[];
  /** More sections of general explanation (e.g. "NS の委譲", "ALIAS"). */
  body?: string | string[];
  /** How this system uses it. Shown in its own box, headed "<system name> では". */
  here?: string | string[];
  /** What tends to trip people up. Shown as a caution. */
  pitfalls?: string | string[];
  links?: { label: string; url: string }[];
  /** Date the text was last checked against the sources (YYYY-MM-DD). */
  checked?: string;
}

/** glossary.json — explanations shown beside the diagram. */
export interface GlossarySpec {
  specVersion: number;
  terms: TermSpec[];
}

/** Everything one player needs: a system and one or more flows on it. */
export interface Bundle {
  system: SystemSpec;
  flows: FlowSpec[];
  /** Terms from the system's glossary file, if it has one. */
  glossary?: TermSpec[];
}

export interface Issue {
  level: 'error' | 'warning';
  /** Which file or object the issue is in, e.g. "flows/checkout.json". */
  file: string;
  /** JSON-path-like location, e.g. "steps[2].to". */
  path: string;
  message: string;
}

/**
 * A decision: rules read top to bottom, the first that matches decides (an if / else-if ladder, such as
 * a request handler). Cases are worked examples: picking one shows which rules it passes and where it stops.
 */
export type DecisionOutcome = 'reject' | 'redirect' | 'pass' | 'rewrite' | 'error';

export interface DecisionRule {
  id: string;
  /** The condition, in words. `code` spans are drawn as code. */
  when: string;
  /** What happens when it matches, short. */
  then: string;
  outcome: DecisionOutcome;
  /** Why this rule is here, or why at this place in the order. */
  why?: string;
  terms?: string[];
}

export interface DecisionInput {
  key: string;
  label: string;
  /** What this value is and where it comes from. */
  note?: string;
  /** Glossary term that explains this value. */
  term?: string;
  /**
   * What the value really looks like (e.g. a decoded JWT), filled in from each example. In `parts`, a string
   * that is exactly "{{field}}" becomes that field of the example's value (looked up in `values` when given);
   * a field the example does not have is left out. A part that is a string is shown as text.
   */
  sample?: { title: string; note?: string; parts: Record<string, Record<string, unknown> | string>; values?: Record<string, Record<string, unknown>> };
  /**
   * How to read a particular value: the first entry whose `match` fits explains it. `match: null` fits a
   * missing value; an object fits a value that has all of its fields with the same values.
   */
  values?: { match: Record<string, unknown> | null; note: string }[];
}

export interface DecisionCase {
  id: string;
  label: string;
  /** Input values by key (see DecisionSpec.inputs). Objects are shown as JSON; null as "（無し）". */
  input: Record<string, unknown>;
  /** id of the rule that decides this case. */
  rule: string;
  /**
   * The result: a response (status; code for an error, location for a redirect), a rewritten path (uri), or
   * what goes on in words (value). data is part of what comes out, shown as is.
   */
  expect: { uri?: string; status?: number; code?: string; location?: string; value?: string; data?: Record<string, unknown> };
}

export interface DecisionSpec {
  specVersion: 1;
  kind: 'decision';
  id: string;
  title: string;
  summary?: string;
  /** Path of the code that implements the decision (shown as a reference). */
  code?: string;
  /** Glossary file (relative to this file), for the terms rules point at. */
  glossary?: string;
  /** Heading over the input values, saying what they are, e.g. "関数に入ってくるもの". */
  inputsTitle?: string;
  inputs: DecisionInput[];
  /** Headings of the result, e.g. { uri: "S3 に取りに行くパス" }. Defaults: 書き換えたパス / 応答 / 結果. */
  resultLabels?: { uri?: string; status?: string; value?: string };
  rules: DecisionRule[];
  cases: DecisionCase[];
}

/**
 * A state machine: states placed on a small grid, transitions between them (or back to the same state:
 * a run that changed nothing worth a new state), and scenarios that play a path through them.
 */
export type StateTone = 'wait' | 'progress' | 'ok' | 'error';

export interface StateSpec {
  id: string;
  label: string;
  tone: StateTone;
  /** Grid cell. */
  pos: { col: number; row: number };
  /** What the screen shows in this state. */
  screen?: string;
  /** What the scheduled job (or system) does while in this state. */
  job?: string;
  /** What a person does or can do in this state. */
  person?: string;
  /** Free fields, shown where `fields.state` of the states JSON lists them. */
  fields?: StateFieldValues;
  terms?: string[];
}

export interface StateTransition {
  id: string;
  from: string;
  to: string;
  /** Who makes it happen: the scheduled job (or the system on its own), or a person (screen, CLI). */
  by?: 'job' | 'person';
  /** Short label on the arrow. */
  label: string;
  /** When it happens. */
  when?: string;
  /** What is done on the way. */
  does?: string[];
  /** Notice sent (only when one is). */
  notify?: string;
  /** Operation log action written (only when one is). */
  log?: string;
  /** Free fields, shown where `fields.transition` of the states JSON lists them. */
  fields?: StateFieldValues;
}

/** A free field's text, or a list shown as bullets. */
export type StateFieldValues = Record<string, string | string[]>;

/** One row of a card: a standard property or a free field, its heading, and what to show when it has no value. */
export interface StateFieldDef {
  key: string;
  /** Heading. Omitted: the standard heading for a standard key, else the key itself. */
  label?: string;
  /** Shown when the value is missing. Omitted: the row is left out. */
  empty?: string;
}

/** Which rows the cards show, in order. A list that is left out shows the standard rows. */
export interface StatesFields {
  transition?: StateFieldDef[];
  state?: StateFieldDef[];
}

/** Words that are not a row heading: the values of `by` (also the legend) and the head of the state box. */
export interface StatesLabels {
  job?: string;
  person?: string;
  current?: string;
}

/** The words used when the JSON's `labels` does not say otherwise. Keep docs/spec.md in step. */
export const STATES_LABELS: Required<StatesLabels> = {
  job: 'システム',
  person: '人（画面・CLI）',
  current: 'いまの状態',
};

/** Standard rows: the transition and state properties the player knows, with their default headings. */
export const STATES_TRANSITION_FIELDS: readonly (StateFieldDef & { label: string })[] = [
  { key: 'by', label: '担当' },
  { key: 'when', label: 'いつ' },
  { key: 'does', label: '処理内容' },
  { key: 'notify', label: '通知', empty: 'なし' },
  { key: 'log', label: '操作ログ', empty: '記録しない' },
];
/** The `job` heading follows `labels.job` unless a `fields.state` entry gives one. */
export const STATES_STATE_FIELDS: readonly (StateFieldDef & { label: string })[] = [
  { key: 'screen', label: '画面' },
  { key: 'job', label: 'システム' },
  { key: 'person', label: '人' },
];

export interface StatesSpec {
  specVersion: 1;
  kind: 'states';
  id: string;
  title: string;
  summary?: string;
  code?: string;
  glossary?: string;
  /** Which rows the cards show, in order, and their headings. */
  fields?: StatesFields;
  /** Overrides for the words that are not row headings. */
  labels?: StatesLabels;
  states: StateSpec[];
  /** How the first state is entered (e.g. registration by a person). */
  start: { to: string; label: string; does?: string[] };
  transitions: StateTransition[];
  scenarios: { id: string; label: string; from?: string; steps: string[] }[];
}
