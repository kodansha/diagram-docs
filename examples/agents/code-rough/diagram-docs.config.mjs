// Claude Code が「packages/diagram-docs の仕組みを図にして。」から作った資料（prompt.txt）。
// エージェントが書いた設定に、公開用の 3 か所（root・場所・repoUrl）だけ人が手を入れた。
export default {
  title: 'diagram-docs 開発者向け資料',
  // 人が追加: コードへのリンクがこのリポジトリの packages/ に届くよう、リポジトリの一番上を root にする
  root: '../../..',
  sourceDir: 'examples/agents/code-rough/docs/dev',
  flowsDir: 'examples/agents/code-rough/docs/dev/flows',
  outDir: 'packages/diagram-docs/dist/examples/code-rough',
  flowOrder: ['build', 'dev', 'browse'],
  repoUrl: 'https://github.com/kodansha/diagram-docs',
};
