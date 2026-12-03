// Claude Code が範囲を決めた頼み方（prompt.txt）から作った資料。
// エージェントが書いた設定に、公開用の 3 か所（root・場所・repoUrl）だけ人が手を入れた。
export default {
  title: 'diagram-docs 開発者資料',
  // 人が追加: コードへのリンクがこのリポジトリの packages/ に届くよう、リポジトリの一番上を root にする
  root: '../../..',
  sourceDir: 'examples/agents/code-scoped/docs',
  flowsDir: 'examples/agents/code-scoped/docs/flows',
  outDir: 'packages/diagram-docs/dist/examples/code-scoped',
  flowOrder: ['build', 'dev-save'],
  repoUrl: 'https://github.com/kodansha/diagram-docs',
};
