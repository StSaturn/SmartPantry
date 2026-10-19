# Documentation index

Use this page as a context router. Load only what the current task needs.

| Task type                                                       | Read                                                           |
| --------------------------------------------------------------- | -------------------------------------------------------------- |
| Product scope or acceptance criteria                            | `product/vision.md`, `product/mvp.md`                          |
| Founder/product decision                                        | `product/open-questions.md` plus the relevant product document |
| User experience or navigation                                   | `product/user-flows.md`, `product/mvp.md`                      |
| Repository or service design                                    | `architecture/overview.md`                                     |
| Database or inventory logic                                     | `architecture/data-model.md`                                   |
| Barcode, retailer, coupon, or recipe provider                   | `architecture/integrations.md`                                 |
| Authentication, sharing, privacy, or purchases                  | `architecture/security-privacy.md`                             |
| AI recipe generation or prompt work                             | `ai/prompting.md`, `architecture/data-model.md`                |
| Prompting Claude to plan, code, or review                       | `ai/claude-workflow.md`                                        |
| Roadmap, phases, or user stories                                | `product/roadmap.md`, `product/user-stories.md`                |
| New implementation task                                         | `tasks/TEMPLATE.md` plus the relevant rows above               |
| Lasting technical decision                                      | `decisions/README.md`                                          |
| Delivery status, who owns what, or the next task                | `delivery/status.md` first                                     |
| Team roles, handoffs, review independence, escalation           | `delivery/team-charter.md`                                     |
| Moving a task through gates, migration approval, task report    | `delivery/phase-gates.md`                                      |
| Phase 2 sequencing, dependencies, risks, acceptance journey     | `delivery/phase-2-plan.md`                                     |
| Test evidence, QA traceability, hosted verification and cleanup | `delivery/quality-strategy.md`                                 |

## Authority order

When documents disagree, use this order:

1. An explicit decision record marked `Accepted`
2. The active task's acceptance criteria
3. `product/mvp.md`
4. Architecture documents
5. Brainstorming notes

Unresolved ideas are not requirements.

The `delivery/` documents govern process only: who does what, in which order, with
what evidence. They never override product scope, an Accepted decision record, or
`CLAUDE.md`. For delivery state, `delivery/status.md` is canonical.
