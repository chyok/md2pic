# Wide table

| Service | Region | Owner | Status | Latency (p95) | Notes | Next review |
| --- | --- | --- | :-: | --: | --- | --- |
| Authentication gateway | us-east-1 | Identity team | Healthy | 120 ms | Rotating signing keys every 30 days; the previous key stays valid for 48 hours to avoid breaking long-lived sessions. | 2026-12-15 |
| Search indexer | eu-west-1 | Discovery | Degraded | 870 ms | Backfill of the product catalogue is still running and competes with live traffic for the same worker pool. | 2026-12-09 |
| Notifications | ap-southeast-1 | Messaging | Healthy | 95 ms | Supersupercalifragilisticexpialidocious_identifier_that_has_no_spaces_at_all_and_must_wrap_anyway | 2027-01-04 |
| Billing | us-west-2 | Payments | Healthy | 210 ms | &#x8D26;&#x5355;&#x670D;&#x52A1;&#x6BCF;&#x5929;&#x51CC;&#x6668;&#x4E24;&#x70B9;&#x8DD1;&#x4E00;&#x6B21;&#x5BF9;&#x8D26;&#x4EFB;&#x52A1;&#xFF0C;&#x5982;&#x679C;&#x4E0A;&#x6E38;&#x6E20;&#x9053;&#x8FD4;&#x56DE;&#x7684;&#x6570;&#x636E;&#x4E0D;&#x5B8C;&#x6574;&#xFF0C;&#x4F1A;&#x81EA;&#x52A8;&#x91CD;&#x8BD5;&#x4E09;&#x6B21;&#x5E76;&#x901A;&#x77E5;&#x503C;&#x73ED;&#x4EBA;&#x5458;&#x3002; | 2026-12-20 |
