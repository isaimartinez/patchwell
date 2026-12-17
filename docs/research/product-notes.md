# Product research: lawn care marketplaces

Researched on 2026-12-17 as a prospective customer, up to the payment screen. Nothing was booked and no account was created. Products: LawnStarter, Lawn Love and Home Gnome. Screenshots are kept out of this repository; this file holds written conclusions.

## What was and was not checked

| Area | Status |
| --- | --- |
| Landing page to price request, all three sites | Walked in a browser, with a public museum's address |
| LawnStarter price, date selection and checkout screen | Walked with the project owner's consent. Stopped before entering an email or a card |
| Lawn Love and Home Gnome after the contact step | **Unverified** |
| Policies (fees, rescheduling, minimums) | Read in the LawnStarter help center and FAQ |
| Pro sign-up and job flow | Read on public pages only. No pro account was created |
| In-app behavior | **Unverified.** Inferred from help articles and reviews |
| Reviews | LawnStarter's customer and pro apps on the App Store, counted. Google Play listings only skimmed |

## Flows

### Customer, LawnStarter
1. The landing page asks for a street address and promises an exact price in seconds.
2. After an address is picked, the same form adds two required fields: name and phone number.
3. Submitting without them shows a "required" error. No price is shown.
4. The alternative entry point opens a form with name, address and phone. Its small print includes consent to marketing contact by automated systems and acceptance of the terms.
5. A loading screen says the lawn is being measured from satellite images (seen by the project owner, not captured).
6. **Plan and price.** For the test address: $73.70 per visit weekly, $77 every two weeks, $77 monthly. Weekly is preselected and marked as recommended. The earliest start date is two days out. A $3.99 Trust & Safety fee per visit appears in small print under the total. This screen says the frequency can always be changed later, and neither it nor its FAQ mentions the three-visit minimum.
7. **Account and payment, on one screen.** Name, email, card and acceptance of the terms. There is no way to create an account or look around the app without a card. The three-visit minimum, the long grass fee and the 48-hour rule are listed here, below the card fields and the terms checkbox.
8. The walk stopped here. Taxes were not shown up to this point.

### Customer, Lawn Love and Home Gnome
Same pattern: address first, then name and phone appear. Home Gnome asks for the service before the address. Lawn Love also publishes starting prices per service for a 5,000 sq ft property.

### Customer, after booking (from help articles)
- Visits have a two-day window, with no arrival time.
- Customers can move or skip a visit up to 48 hours before. The calendar shows the pro's available dates, and **the pro has to accept**.
- If the pro does not answer a one-time reschedule within 24 hours, the request expires and the visit stays where it was. The help center gives this as the reason a customer may not have heard back.

### Pro (from public pages)
1. Apply, create an account, pass a background check, add bank details.
2. Nearby jobs appear in the app with the payout shown. The pro claims the ones they want.
3. Complete the work, mark it done, get paid weekly. The company keeps a commission.
4. Ratings and reliability move pros between tiers, and higher tiers see jobs earlier.

## What reviews say

**Method.** Apple's public feed returned the 500 most recent written reviews of the customer app (375 with 1 to 3 stars) and all 280 it holds for the pro app (188 with 1 to 3 stars). An agent read the opening of the newest low-star reviews and coded them by theme. A review can have more than one theme.

**Read these as themes among unhappy reviewers, not as rates among customers.** Written reviews skew negative: the customer app averages 4.6 stars over 16,657 ratings.

Customer app, 110 newest low-star reviews (2026-05-12 to 2026-12-06):

| Theme | Reviews | Share |
| --- | --- | --- |
| Pro did not show up, cancelled, or kept rescheduling | 59 | 54% |
| Forced update or unable to sign in | 18 | 16% |
| Damage to the property or lawn | 13 | 12% |
| Three-visit minimum, cancellation fee, or unable to cancel | 6 | 5% |

- 28 of those 59 mention rescheduling explicitly.
- 12 of the update complaints fall on two days, 2026-05-14 and 15, which looks like one release incident.
- Cross-check: a keyword rule for the first theme agreed with the manual coding on 53 of 59 reviews and flagged 5 that the manual coding had not. Over all 375 low-star reviews it matched 169 (45%).

Pro app, 90 newest low-star reviews (2024-09-11 to 2026-12-13):

| Theme | Reviews | Share |
| --- | --- | --- |
| Account suspended or deactivated | 23 | 26% |
| Not paid, or paid late | 17 | 19% |
| Low payout or high commission | 14 | 16% |
| Ranking penalized for things outside their control | 14 | 16% |

Eight of the 90 describe trouble tied to a reschedule or a customer cancellation, such as rain or a lawn that had already been cut.

## Friction points

| # | Finding | Evidence | Confidence |
| --- | --- | --- | --- |
| 1 | Visits get moved repeatedly and the customer has no say | 28 of the 110 reviews mention rescheduling; several describe three to seven moves without one completed visit | High that customers perceive this; the in-app flow is unverified, because it needs a paid booking |
| 2 | A customer's reschedule request can expire without a notification | Appointment FAQ and Scheduling FAQ | High for the documented policy |
| 3 | The help center is unclear on expired service-window changes: one line says the change slips to the following week, the next says expired requests are approved automatically | Appointment FAQ, same answer | High |
| 4 | The price needs a name and phone number, after a promise that the address is enough | Seen on all three sites | High |
| 5 | The site promises no contracts and free cancellation, but mowing has a three-visit minimum. At checkout it first appears below the card fields | LawnStarter FAQ and checkout, Home Gnome FAQ | High |
| 6 | Late changes are described two ways: a $15 same-day fee, and possibly the full price of the visit inside 48 hours | Fee FAQ, Policy FAQ | High |
| 7 | Customers report long grass fees after the platform's own delays | 4 of the 110 reviews say they were charged or asked to pay one; one was later refunded | Medium, self-reported |
| 8 | Pros say rescheduling for rain hurts their ranking | Pro reviews. No official page with the scoring rules was found | Medium, self-reported |

## Opportunities

| | Opportunity | Metric it would move | Side | Size |
| --- | --- | --- | --- | --- |
| A | **Reschedule handshake.** A pro who cannot make it proposes new windows with a reason. The customer accepts one or asks for another pro. No answer by the deadline notifies both sides | Share of moved visits completed within 7 days of the original date; then 60-day retention | Both | M |
| B | **Price before contact details.** Show a price range from the address, and ask for a phone number to book | Address-to-quote and quote-to-book rate | Customer | S |
| C | **Fair reliability score.** Excuse verified reasons (rain, customer cancellation, locked gate) and show pros how each job counted | Pro acceptance rate and 90-day pro retention | Pro | M |
| D | **Day-before confirmation with a backup pro.** An unconfirmed visit is offered to other pros before the customer is let down | No-show rate, first-visit completion | Both | L |
| E | **Long grass fee protection.** Waive the fee when the delay came from the platform or the pro | Fee disputes, first-month cancellations | Both | S |

## Recommendation: A, the reschedule handshake

- **It targets the most common complaint** in the sample, and the same event hurts both sides.
- **It is truly two-sided.** A pro acts, a customer decides, and the API holds the rules. That exercises Laravel (state machine, queue, policies) and React Native (two roles, live state, motion).
- **It fits in four small tickets:**
  1. API: a pro proposes up to three windows with a reason. States, permissions, idempotency, analytics events.
  2. Mobile, customer: review the proposal, then accept a window or ask for another pro.
  3. API: a queued job expires unanswered proposals and notifies both sides.
  4. Mobile, pro: propose windows and see the outcome.
- **The metric comes from events**, with one SQL query. Demo numbers will come from seeded data and will be labeled that way.

**What it does not solve:** pros who vanish without saying anything. That is D, and it can build on the same states later.

**Main risk:** one more step could slow down harmless moves. Guardrail metric: median time from proposal to confirmed window.

**Runner-up:** B is cheaper and sits closest to revenue, but it barely touches the pro side, and the phone number may be a deliberate trade-off for sales follow-up.

## Sources

- LawnStarter: [home](https://www.lawnstarter.com/), [FAQ](https://www.lawnstarter.com/faq), [for lawn care businesses](https://www.lawnstarter.com/lawn-care-businesses), [becoming a pro](https://www.lawnstarter.com/blog/lawnstarter/become-a-lawnstarter-pro/)
- LawnStarter help center: [appointments](https://support.lawnstarter.com/hc/en-us/articles/24388025160338--Customer-Appointment-FAQs), [scheduling](https://support.lawnstarter.com/hc/en-us/articles/24388859261202--Customer-Scheduling-FAQs), [changing a schedule](https://support.lawnstarter.com/hc/en-us/articles/24340656902674--Customer-How-to-Change-Upcoming-Service-Schedules), [policies](https://support.lawnstarter.com/hc/en-us/articles/24262731140498--Customer-Customer-Policy-FAQs), [fees](https://support.lawnstarter.com/hc/en-us/articles/24416094582162--Customer-Fee-FAQs)
- [Lawn Love](https://lawnlove.com/) and its [pricing](https://lawnlove.com/pricing), [Home Gnome](https://homegnome.com/)
- App Store: [customer app](https://apps.apple.com/us/app/lawnstarter/id968630246), [pro app](https://apps.apple.com/us/app/id963343083)
- Google Play: [customer app](https://play.google.com/store/apps/details?id=com.lawnstarter.lawnstarter), [pro app](https://play.google.com/store/apps/details?id=com.lawnstarter.pros)
