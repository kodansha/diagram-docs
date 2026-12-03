// An independently authored fictional event-registration service, shared by demos and tests.
export default {
  root: 'examples/tsudoi',
  title: 'diagram-docs インタラクティブデモ',
  sourceDir: 'docs/dev',
  flowsDir: 'docs/dev/flows',
  flowOrder: ['reservation', 'seat-race', 'waitlist-offer', 'accept-offer', 'checkin', 'notification-retry', 'notification-giveup', 'login'],
  outDir: '../../packages/diagram-docs/dist',
  brandColors: '#1748bf',
  flowsPage: {
    summary: '最後の1席、キャンセル待ち、通知の失敗。同じ地図で流れを切り替え、通信内容と判断の理由を追う。',
  },
};
