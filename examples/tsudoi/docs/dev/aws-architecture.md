---
kind: はじめに
nav: AWS 構成の詳細
summary: AWS 公式アイコンで画面配信・申込の保存・通知の配置を見渡し、同じ図の上で通信を追う。
flow: aws-reservation
terms: [aws-alb, aws-fargate, aws-rds]
---

# AWS 構成図の読み方

## まず、どこで動くかを見る

上段は公開 URL と画面配信。中央の VPC には公開サブネットの ALB・NAT Gateway と、プライベートサブネットの ECS・RDS があります。下段には、通知タスクを起動する Scheduler と、配信結果を保存する CloudWatch Logs が並びます。ノードを押すと、それぞれの役割と設定の注意点を読めます。

## 次に、通信を追う

- **画面配信**。CloudFront は申込画面の HTML を S3 から取得します（[2](flows/aws-reservation.json#step-2)）。
- **申込**。フォームの POST は CloudFront から ALB、申込 API へ。API は RDS に申込と通知予定を一緒に保存してから、参加確定を返します（[8](flows/aws-reservation.json#step-8)）。
- **通知**。EventBridge Scheduler が起動したワーカーは RDS から送信可能な通知を取得し、NAT Gateway 経由で外部のメール配信 API を呼びます（[17](flows/aws-reservation.json#step-17)）。配信側の応答コードは CloudWatch Logs で調べられます（[21](flows/aws-reservation.json#step-21)）。

アプリケーション側の役割は[全体の構成](architecture.md)、配信に失敗した場合は[通知と再試行](notifications.md)で追えます。AWS の構成例では、再試行時刻に達した通知を次の定期起動で処理します。

:::note この図の粒度
架空の配置例です。サブネットと RDS の Multi-AZ 構成は役割ごとにまとめています。図はサービス間の経路を中心に示し、ルートテーブル、インターネットゲートウェイ、セキュリティグループは省略しています。
:::
