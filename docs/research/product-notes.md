# Product research: lawn care marketplaces

Researched on 2026-12-17 as a prospective customer, up to the payment screen. Nothing was booked and no account was created. Products: LawnStarter, Lawn Love and Home Gnome. Screenshots are kept out of this repository; this file holds written conclusions.

## What was and was not checked

| Area | Status |
| --- | --- |
| Landing page to price request, all three sites | Walked in a browser, with a public museum's address |
| LawnStarter price, date selection and checkout screen | Walked with the project owner's consent. Stopped before entering an email or a card |
| Lawn Love and Home Gnome after the contact step | **Unverified** |
| Policies (fees, rescheduling, minimums) | Read in the LawnStarter customer help center, FAQ, and pro help center |
| Pro sign-up and job flow | Read on public pages only. No pro account was created |
| In-app screens | Seen only in material the company publishes: App Store screenshots and a pro app walkthrough video from November 2026. Not used first-hand |
| How a customer sees a visit moved by the pro | **Unverified.** Described in the pro help center, no screen found |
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
- What happens when the pro does not answer is **documented two ways**. The customer help center says a one-time reschedule expires after 24 hours and the visit stays where it was. The pro help center says it is accepted automatically, after 6 hours for visits in the next 4 days and 24 hours otherwise. The customer article was last updated a year ago, so it may be out of date.

### Pro (from public pages)
1. Apply, create an account, pass a background check, add bank details.
2. Nearby jobs appear in the app with the payout shown. The pro claims the ones they want.
3. Complete the work, mark it done, get paid weekly. The company keeps a commission.
4. Rating, completion rate and cancellation rate set a pro's tier. The weakest of the three decides it, and higher tiers see jobs earlier.

### How a pro moves a visit today
From the company's walkthrough video and pro help center:
1. In the job, the pro opens the issue menu and picks "Reschedule your service".
2. The form asks for **one** new date, one of nine reasons, and a note of at least 30 characters (optional for some weather reasons).
3. The change applies on submit. No customer approval step is documented. The customer gets the new date by text, email and push.
4. For several reasons, including bad weather, the email only says there was an unexpected issue. The pro's note reaches the customer's chat only when the new date is outside the customer's service window.
5. **The pro's app does not show that service window.** Yet a move outside it counts against the pro's completion rate, and a move inside it does not. The help center suggests asking the customer when unsure.
6. Automatic checks react to how often a pro reschedules, whatever the reason.

**The product already has the missing pattern.** When grass is over 15 inches, the pro offers several days and the customer approves and picks one.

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
| 1 | The pro picks the new date alone, without seeing the customer's window, and the customer is told afterwards | Pro walkthrough video and pro help center. 28 of the 110 reviews mention rescheduling; several describe three to seven moves without one completed visit | High for the documented flow |
| 2 | The customer and pro help centers disagree on what happens to an unanswered reschedule request: it expires, or it is accepted | Scheduling FAQ (customer), reschedule notifications article (pro) | High that they disagree; which one is current is unknown |
| 3 | The help center is unclear on expired service-window changes: one line says the change slips to the following week, the next says expired requests are approved automatically | Appointment FAQ, same answer | High |
| 4 | The price needs a name and phone number, after a promise that the address is enough | Seen on all three sites | High |
| 5 | The site promises no contracts and free cancellation, but mowing has a three-visit minimum. At checkout it first appears below the card fields | LawnStarter FAQ and checkout, Home Gnome FAQ | High |
| 6 | Late changes are described two ways: a $15 same-day fee, and possibly the full price of the visit inside 48 hours | Fee FAQ, Policy FAQ | High |
| 7 | Customers report long grass fees after the platform's own delays | 4 of the 110 reviews say they were charged or asked to pay one; one was later refunded | Medium, self-reported |
| 8 | Moving a visit for rain can lower a pro's completion rate, and so can a customer cancelling the service | Pro help center (weather and tier articles), matching the pro reviews | High |

## Where the product is heading

The sections above describe what hurts today. This one looks at what the company says it will build, from its public job postings, and at what a competitor already shipped.

| Signal | Source | Confidence |
| --- | --- | --- |
| The customer app, pro onboarding and job distribution were rebuilt over the last two years. Next: more service categories, dynamic pricing and AI features at scale | Quality engineer posting, official careers site, open on 2026-12-17 | High |
| AI agents that act, not only answer: skip, reschedule or book inside a conversation, hand off to a person, and accept requests from a customer's own assistant. Errors on reschedules, skips and bookings must stay under a set bar | AI agents product manager posting, read on Built In, which removed it on 2026-11-16 | Medium: the role may be filled or changed |
| Scheduling is a named problem: customers try to skip or reschedule a visit and get it wrong | Consumer experience product manager posting, dated 2026-12-02, read on an aggregator | Medium |
| Nobody formally owns whether visits are completed on time. A new role will | Service delivery operations posting, official careers site, open on 2026-12-17 | High |
| Cross-sell runs on a recommendation model that already exists | Data scientist posting, official careers site, open on 2026-12-17 | High |
| Angi launched an app inside ChatGPT on 2026-03-04. The announcement covers finding and hiring a pro, and says nothing about managing a visit that is already booked | Angi press release | High |

**What users say about AI.** No review asking for an assistant was found. In the 780 saved reviews, 6 complain about automated or AI support (4 customers, 2 pros), all with one star: it went in circles or did not address the problem. The case for an assistant comes from the company's direction, not from user demand.

## Opportunities

| | Opportunity | Metric it would move | Side | Size |
| --- | --- | --- | --- | --- |
| A | **Reschedule handshake.** A pro who cannot make it sees the customer's window and offers up to three dates with the real reason. The customer picks one or asks for another pro. A date the customer agreed to does not hurt the pro | Share of moved visits completed within 7 days of the original date; then 60-day retention | Both | M |
| B | **Price before contact details.** Show a price range from the address, and ask for a phone number to book | Address-to-quote and quote-to-book rate | Customer | S |
| C | **Fair reliability score.** Excuse verified reasons (rain, customer cancellation, locked gate) and show pros how each job counted | Pro acceptance rate and 90-day pro retention | Pro | M |
| D | **Day-before confirmation with a backup pro.** An unconfirmed visit is offered to other pros before the customer is let down | No-show rate, first-visit completion | Both | L |
| E | **Long grass fee protection.** Waive the fee when the delay came from the platform or the pro | Fee disputes, first-month cancellations | Both | S |
| F | **Scheduling assistant (new feature).** The customer says what they need in their own words. The assistant finds dates that work for both sides and prepares the change, and the customer confirms with one tap | Share of schedule changes completed without a person; guardrail: wrong changes | Both | M on its own, S on top of A |

## Recommendation: A, the reschedule handshake, then F on top of it

- **It targets the most common complaint** in the sample, and the same event hurts both sides: the customer gets a date they did not choose, and the pro loses standing for guessing wrong.
- **It extends a pattern users already know** from the long grass flow, so it is a smaller bet than it looks.
- **It is truly two-sided.** A pro acts, a customer decides, and the API holds the rules. That exercises Laravel (state machine, queue, policies) and React Native (two roles, live state, motion).
- **It fits in four small tickets:**
  1. API: a pro proposes up to three dates with a reason. States, permissions, idempotency, analytics events.
  2. Mobile, customer: see the reason, then pick a date or ask for another pro.
  3. API: a queued job expires unanswered proposals and notifies both sides.
  4. Mobile, pro: see the customer's window, propose dates, follow the outcome.
- **The metric comes from events**, with one SQL query. Demo numbers will come from seeded data and will be labeled that way.

### The new feature: F, the scheduling assistant
A fixes the rules for moving a visit. F is a new way to use them, and it is where the product is heading.

- **Example.** A customer writes "I can't do Thursday, the weekend is better". The assistant reads the visit, checks the dates that work for the pro, and shows a card with the exact change. Nothing happens until the customer taps confirm.
- **It calls the same API as the buttons.** The model has no path of its own to the data, so permissions, states and idempotency hold even when it is wrong.
- **It answers the six complaints.** It always shows the exact change before making it, offers a person at any point, and passes the context along.
- **It is tested with evals.** About 20 fixed conversations, scored on whether the prepared change is right. They include vague dates, past dates, a visit that belongs to someone else, an angry customer, and instructions hidden in a pro's note. The bar is set before the first run.
- **It can be turned off.** A feature flag hides it, and the buttons from A keep working.
- **Later:** the same tools can be exposed through an MCP server, so a customer's own assistant can use them.

**What it does not solve:** pros who vanish without saying anything. That is D, and it can build on the same states later.

**Main risk:** today a move is instant, so waiting for an answer could leave a visit in limbo. The system design has to define what happens on no answer, and moves inside the customer's window may not need approval at all. Guardrail metric: median time from proposal to confirmed date.

**Runner-up:** B is cheaper and sits closest to revenue, but it barely touches the pro side, and the phone number may be a deliberate trade-off for sales follow-up.

## Sources

- LawnStarter: [home](https://www.lawnstarter.com/), [FAQ](https://www.lawnstarter.com/faq), [for lawn care businesses](https://www.lawnstarter.com/lawn-care-businesses), [becoming a pro](https://www.lawnstarter.com/blog/lawnstarter/become-a-lawnstarter-pro/)
- LawnStarter help center: [appointments](https://support.lawnstarter.com/hc/en-us/articles/24388025160338--Customer-Appointment-FAQs), [scheduling](https://support.lawnstarter.com/hc/en-us/articles/24388859261202--Customer-Scheduling-FAQs), [changing a schedule](https://support.lawnstarter.com/hc/en-us/articles/24340656902674--Customer-How-to-Change-Upcoming-Service-Schedules), [policies](https://support.lawnstarter.com/hc/en-us/articles/24262731140498--Customer-Customer-Policy-FAQs), [fees](https://support.lawnstarter.com/hc/en-us/articles/24416094582162--Customer-Fee-FAQs)
- LawnStarter for pros: [help center](https://pro.help-center.guide/), [notifying customers of a reschedule](https://pro.help-center.guide/help-center/notifying-customers-of-a-reschedule/), [reschedule reasons](https://pro.help-center.guide/help-center/choosing-the-right-reschedule-reason/), [weather](https://pro.help-center.guide/help-center/deciding-whether-to-reschedule-for-weather/), [tiers](https://pro.help-center.guide/help-center/tier-progression-roadmap-personalized-how-to-reach-gold/), [walkthrough video](https://www.youtube.com/watch?v=wGweF5kz3SY)
- [Lawn Love](https://lawnlove.com/) and its [pricing](https://lawnlove.com/pricing), [Home Gnome](https://homegnome.com/)
- Job postings: [quality engineer](https://apply.workable.com/lawnstarter/j/FB65B0DA30/), [service delivery operations](https://apply.workable.com/lawnstarter/j/41E82625B9/), [data scientist](https://apply.workable.com/lawnstarter/j/4FD2AC1C50/), [AI agents product manager](https://builtin.com/job/lead-product-manager-ai-agents/11995960), [consumer experience product manager](https://freehire.me/jobs/lead-product-manager-consumer-experience-lawnstarter-7wfzef55)
- Angi: [ChatGPT app announcement](https://www.globenewswire.com/news-release/2026/03/04/3249401/0/en/Angi-Launches-the-Angi-App-in-ChatGPT.html)
- App Store: [customer app](https://apps.apple.com/us/app/lawnstarter/id968630246), [pro app](https://apps.apple.com/us/app/id963343083)
- Google Play: [customer app](https://play.google.com/store/apps/details?id=com.lawnstarter.lawnstarter), [pro app](https://play.google.com/store/apps/details?id=com.lawnstarter.pros)
