---
kind: 構成
nav: AWS 構成の詳細
summary: AWS 公式アイコンで画面配信・申込の保存・通知の配置を見渡し、同じ図の上で通信を追う。応答が途中で途切れた場合も追う。
flow: aws-reservation
terms: [aws-alb, aws-fargate, aws-rds, idempotency]
---

# AWS 構成図の読み方

## まず、どこで動くかを見る

上段は公開 URL と画面配信。中央の VPC には公開サブネットの ALB・NAT Gateway と、プライベートサブネットの ECS・RDS があります。下段には、通知タスクを起動する Scheduler と、配信結果を保存する CloudWatch Logs が並びます。ノードを押すと、それぞれの役割と設定の注意点を読めます。

## 次に、通信を追う

- **画面配信**。CloudFront は申込画面の HTML を S3 から取得します（[2](flows/aws-reservation.json#step-2)）。
- **申込**。フォームの POST は CloudFront から ALB、申込 API へ。API は RDS に申込と通知予定を一緒に保存してから、参加確定を返します（[8](flows/aws-reservation.json#step-8)）。
- **通知**。EventBridge Scheduler が起動したワーカーは RDS から送信可能な通知を取得し（[14](flows/aws-reservation.json#step-14)。同時に動くタスクと取り合わないよう [SKIP LOCKED](flows/glossary.json#skip-locked) を使う）、NAT Gateway 経由で外部のメール配信 API を呼びます（[17](flows/aws-reservation.json#step-17)）。配信側の応答コードは CloudWatch Logs で調べられます（[21](flows/aws-reservation.json#step-21)）。

アプリケーション側の役割は[全体の構成](architecture/README.md)、配信に失敗した場合は[通知と再試行](notifications.md)で追えます。AWS の構成例では、再試行時刻に達した通知を次の定期起動で処理します。

## 応答が途中で途切れたら

経路上の各サービスには、それぞれ待つ時間の上限があります。いちばん短い上限を超えると、その手前で応答が切れます。その後ろの処理が止まるとは限りません。

```flow sequence
aws-timeout
```

- DB のロック待ちが長引き、CloudFront が 30 秒で 504 を返す（[5](flows/aws-timeout.json#step-5)）。この時点で、参加者には申込が保存されたか分からない。
- API はその後もロックを待ち、申込を保存してコミットする（[7](flows/aws-timeout.json#step-7)）。返した 201 は届かず、ALB のログには 460 が残る（[9](flows/aws-timeout.json#step-9)）。
- 画面は同じ操作キーで送り直す。API は保存済みの結果を返し、席もメールも 1 回分のまま（[16](flows/aws-timeout.json#step-16)）。

| 待つ側 | 上限 | 超えたとき |
|---|---|---|
| CloudFront → ALB | 応答タイムアウト 30 秒（既定） | 閲覧者に 504 を返す |
| ALB → 申込 API | アイドルタイムアウト 60 秒（既定） | 閲覧者側に 504 を返す。先に CloudFront が切れれば 460 を記録 |
| 申込 API → RDS | `lock_timeout` 45 秒（この例の設定） | トランザクションを取り消し、API がエラーを返す |

:::rule 内側ほど早くあきらめる
上限は内側（DB）が短く、外側（CloudFront）が長いのが基本です。この例はわざと逆にして、外側だけがあきらめる状況を作っています。それでも二重申込にならないのは、操作キーと結果を同じトランザクションで保存しているからです。
:::

:::note この図の粒度
架空の配置例です。サブネットと RDS の Multi-AZ 構成は役割ごとにまとめています。図はサービス間の経路を中心に示し、ルートテーブル、インターネットゲートウェイ、セキュリティグループは省略しています。
:::
