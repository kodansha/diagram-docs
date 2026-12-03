// Claude Code が架空の議事録 2 本（notes/）から作った資料（prompt.txt）。
// エージェントが書いた設定に、公開用の 3 か所（root・場所・repoUrl）だけ人が手を入れた。
export default {
  title: 'つどい 開発者向け資料',
  root: '../../..',
  sourceDir: 'examples/agents/notes/docs',
  flowsDir: 'examples/agents/notes/docs/flows',
  outDir: 'packages/diagram-docs/dist/examples/notes',
  groups: ['はじめに', '仕組み', '計画', '議事録'],
  repoUrl: 'https://github.com/kodansha/diagram-docs',
};
