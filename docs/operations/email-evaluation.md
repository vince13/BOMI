# Email evaluation

Status: **Resend is recommended. Pending owner approval. No provider is integrated.**

The message types are transactional: sign-in, approval requests, and operational notices. One provider is enough.

|                                               | Resend                                                                                                                          | Postmark                                                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free tier                                     | 3,000 messages a month, 100 a day                                                                                               | 100 messages a month                                                                                                                               |
| First paid tier                               | $20 for 50,000                                                                                                                  | $15 for 10,000 on Basic                                                                                                                            |
| 50,000 messages                               | $20                                                                                                                             | $55 on Basic                                                                                                                                       |
| Domain authentication, API, webhooks, bounces | Yes                                                                                                                             | Yes                                                                                                                                                |
| Why it lost or won                            | Recommended. The daily cap means the free tier is for building, not for a live pilot that sends more than 100 messages in a day | Strong deliverability reputation. Costs more at the volume a multi-client platform reaches, and the free tier is too small to build on comfortably |

Amazon SES is not retained. A second provider is not added "for fallback" until a real delivery failure shows that one provider is not enough.

Sources: Resend pricing and Postmark pricing, checked 29 November 2026. Re-check before subscribing. Prices exclude tax.
