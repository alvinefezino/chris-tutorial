# Architecture notes

## Source of truth

| Concern | Authority |
|---|---|
| Who may do what | `roles`, `role_permissions`, checked by `has_permission()` in RLS and RPCs |
| Verification status | `students.verification_status`, changed only by `submit_verification` and `review_verification` |
| Subscriptions | `subscriptions` rows per payment and subject. `has_subject_access()` computes access at query time. |
| Payments | `payments.reference`. New bank transfers are confirmed by billing staff through `confirm_manual_payment()`, which grants subscriptions and creates a receipt. Legacy payment records remain intact. |
| Exam timing and submission | Server timestamps, one attempt per student/exam, and Postgres functions that lock and score the attempt |
| Results visibility | Student results are returned only after `exams.results_published_at` is set by an authorized results publisher |

## Decisions

- Registration does not equal verification. A new account starts as `registered`.
- Permission keys are stable strings. Non-system roles can be edited by users with `roles.manage`.
- Subject codes in the seed are placeholders and can be edited by administrators.
- The wordmark in the header is text. No logo is invented. Add the official logo when supplied.
- Bank transfer proofs are private storage objects readable only by the student who uploaded them and billing staff. A subscription is granted only after staff verify the transfer and confirm it.
