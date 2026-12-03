// An independently authored fictional event-registration service, shared by demos and tests.
export default {
  title: 'diagram-docs インタラクティブデモ',
  sourceDir: 'examples/tsudoi/docs/dev',
  flowsDir: 'examples/tsudoi/docs/dev/flows',
  flowOrder: ['reservation', 'seat-race', 'waitlist-offer', 'accept-offer', 'checkin', 'notification-retry', 'notification-giveup', 'login'],
  outDir: 'packages/diagram-docs/dist',
  // 各ページの下に、元の Markdown への GitHub のリンクを出す
  repoUrl: 'https://github.com/kodansha/diagram-docs',
  // メニューの見出しの順。用語集は「参照」に入る
  groups: ['はじめに', '構成', '流れ', '仕組み', '参照'],
  brandColors: '#1748bf',
  flowsPage: {
    summary: '最後の1席、キャンセル待ち、通知の失敗。同じ地図で流れを切り替え、通信内容と判断の理由を追う。',
  },
};
