# Review of #105

One reviewer: correctness, in its own subagent, by reading only. The contract does not change, so the architecture and integration reviewers were not run. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- None.
### Low
- `apps/api/app/Actions/ListVisits.php:92` (correctness): the properties close to today are read before the visits. Failure: a visit whose date moves to today, or that is given to this pro, in the milliseconds between those queries → it is listed with the rest, though it is still upcoming, until the next read. Not fixed. The old code had the same gap when the person had no other visit in that zone, and it could list or miss a visit that changed between its two pages of queries. Closing it needs one snapshot for all the queries of a read.

## Dismissed
- `apps/api/app/Http/Resources/VisitResource.php:34` (correctness): each visit reads the clock again for its actions and notice. Reason: true, and older than this change. The ticket asks for one instant for the order, so that no visit is listed twice or left out.
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php:111` (correctness): no test shows that the expiry of late proposals uses the same instant. Reason: `ExpireProposal` checks the time again on its own, so a second clock there cannot list a visit twice or leave it out.

## Fixes applied
- None.
