// An independently authored fictional event-registration service, shared by demos and tests.
export default {
  title: 'diagram-docs インタラクティブデモ',
  sourceDir: 'examples/sekitori/docs/dev',
  flowsDir: 'examples/sekitori/docs/dev/flows',
  flowOrder: ['reservation', 'seat-race', 'waitlist-offer', 'accept-offer', 'checkin', 'notification-retry', 'notification-giveup', 'login'],
  outDir: 'packages/diagram-docs/dist',
  // 各ページの下に、元の Markdown への GitHub のリンクを出す
  repoUrl: 'https://github.com/kodansha/diagram-docs',
  // メニューの見出し。diagram-docs の説明（はじめに）と、題材「セキトリ」の資料（デモ）を分ける。
  // どちらも開け閉めでき、最初は開いている。用語集は「参照」に入る
  groups: [
    { name: 'はじめに' },
    { name: 'デモ', groups: ['構成', '機能ごとの流れ', '仕組み', '参照'] },
  ],
  logo: 'packages/diagram-docs/docs/brand/mark.svg',
  brandColors: '#1748bf',
  flowsPage: {
    // 「すべての流れを再生」も、機能ごとの流れの見出しに入れる
    group: '機能ごとの流れ',
    summary: '最後の1席、キャンセル待ち、通知の失敗。同じ構成図の上で流れを切り替え、通信内容と判断の理由を追う。',
  },
};
