# Family progress: prototype and release gates

Status: **database prototype only; not migrated, deployed, or available to users.**
The SQL is deliberately in `supabase/drafts/`, not the migration directory. Do not
apply it to a live project without the design, privacy and security work below.

## Product decisions

- Initial audience is 13 and older. Self-declaration is not age verification,
  proof of guardianship, or a substitute for a jurisdiction-specific review.
- Opt in before recording account activity. Playing without progress remains possible.
- Participation is separate from verified completion: iframe game starts are
  not wins, completed games, active playtime, or evidence of learning. A start
  can award at most one participation point per game per UTC day, up to ten per
  day. No completion points are implemented: no trusted completion integration
  has yet been identified. Rewards are not money, investments or benefits.
- Either side may start pairing: a random, one-use bearer code expires in 24
  hours; the other signed-in participant must opt in and accept. Pairing shares
  starts with the linked parent; each participant may unlink. A code itself does
  not verify that someone is a parent. Unlinking deletes the link and suggestions
  and invalidates outstanding invitations created by either participant.
- A linked parent can suggest games directly or gently. Both variants must be
  clearly identified to the player as a parent's suggestion, with no secret
  ranking, hidden monitoring, forced play, or unsolicited pressure. The player
  retains the choice to ignore a suggestion.
- Disabling progress deletes the user's stored starts, outgoing invitations,
  links and associated recommendations. Account erasure also cascades. No
  public leaderboard, screen capture, keystroke or in-game telemetry is intended.

## References considered

- [Gami.Fied](https://github.com/gami-fied/gami.fied): event/rule-based XP,
  idempotency and streaks. Server is AGPL-3.0; no code or dependency was copied.
- [Trophy UI](https://github.com/trophyso/ui): MIT gamification UI components.
  It depends on Tailwind/shadcn; no code or dependency was copied.
- [FamilyGuard](https://github.com/hamxa8769/familyguard): transparency and
  consent as design principles, not a vetted implementation for this project.
- [FTC COPPA rule](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule): for services subject to it,
  under-13 collection has specific notice and verifiable parental-consent rules.
  Other countries and ages can have different requirements. This is not legal advice.

## What the isolated prototype covers

`supabase/drafts/family_progress.sql` defines opt-in rows, bounded participation
starts, hashed invitation codes, relationships and explicit recommendations.
RLS limits reads to owners and linked participants; writes go through RPCs.
`tests/family-progress.test.js` applies the draft only in isolated PGlite and
checks basic owner/stranger access, duplicate and daily caps, both pairing
orders, one-use codes, recommendations, unlink and opt-out deletion.

## Blocking work before applying or enabling

1. Design and implement 12-language UI, including clear opt-in, 13+ declaration,
   informed sharing consent, invitation role and expiry, confirmation of both
   participants, revocation, deletion, and accessible parent/player dashboards.
   Test switching users and invitation acceptance after either account is created.
2. Choose and publish a retention period; implement and test automated deletion
   rather than retaining start history indefinitely. Assess lawful basis, age
   assurance, guardian verification where required, parental rights, account
   deletion, notices, and the embedded providers' data practices before release.
3. Current draft RPC accepts a syntactically valid game ID from an authenticated
   browser, not a trusted catalog event. It can be fabricated and cannot prove
   actual play. Before release, validate IDs against an authoritative catalog,
   rate-limit and abuse-test invitations and calls, and label participation as
   unverified. Restrict arbitrary direct RPC use as appropriate. No completion
   points should be introduced without an authenticated provider integration.
4. Threat-model and test simultaneous invite acceptance, unlink/opt-out races,
   RLS, multiple parents/players, expired and leaked codes, account deletion,
   brute-force attempts and privacy leakage. Review database locks and service
   role privileges independently; current isolated test is not a security audit.
5. Add realistic integration/browser tests with mocked providers and separate
   test accounts, without using a real child's account. Verify production only
   after deployment, consent/privacy review and explicit release approval.
