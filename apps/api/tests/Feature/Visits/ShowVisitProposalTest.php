<?php

use App\Models\RescheduleProposal;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// Row 5 of the table in docs/system-design.md, section 4, and "The proposal in a visit" in
// section 7. "Now" is Thursday, December 17, 2026 at 12:00 in Mexico City. Dana cannot make
// Thursday, December 24 and offers Saturday the 26th and Monday the 28th.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-28', '2026-12-26']);
    $this->show = fn () => $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk();
});

it('shows the customer the open proposal: reason and note, the dates, the deadline and what happens with no answer', function () {
    Sanctum::actingAs($this->scene->customer);

    ($this->show)()
        ->assertJsonPath('data.proposal', [
            'id' => $this->proposal->id,
            'status' => 'pending',
            'title' => 'Dana can’t make Thursday, December 24',
            'reason' => ['code' => 'equipment', 'label' => 'Equipment problem'],
            'note' => 'Mower is in the shop until Saturday.',
            'expires_at' => '2026-12-18T18:00:00Z',
            'expires_label' => 'Answer by Friday, December 18, 12:00 pm.',
            'no_answer_label' => 'With no answer, Thursday, December 24 stays booked and we look for another pro.',
            'decline_label' => 'Thursday, December 24 stays booked. Dana leaves this visit and we look for someone else. We can’t be sure we’ll find one for that day.',
            // Only the pro can withdraw (#17).
            'withdraw_label' => null,
            'options' => [
                [
                    'id' => ProposalScene::option($this->proposal, '2026-12-26'), 'date' => '2026-12-26', 'label' => 'Saturday, December 26',
                    'parts' => ['weekday' => 'Sat', 'day' => '26', 'month' => 'December'],
                ],
                [
                    'id' => ProposalScene::option($this->proposal, '2026-12-28'), 'date' => '2026-12-28', 'label' => 'Monday, December 28',
                    'parts' => ['weekday' => 'Mon', 'day' => '28', 'month' => 'December'],
                ],
            ],
        ])
        ->assertJsonPath('data.notice', ['code' => 'answer_needed', 'label' => 'Waiting for you'])
        ->assertJsonPath('data.allowed_actions', ['accept_proposal', 'decline_proposal', 'request_person'])
        ->assertJsonPath('data.blocked_actions', [[
            'action' => 'change_date',
            'code' => 'proposal_open',
            'label' => 'Answer Dana’s dates first',
        ]])
        ->assertJsonPath('data.last_move', null)
        ->assertJsonPath('data.pro', ['name' => 'Dana Fields', 'first_name' => 'Dana']);
});

it('gives option ids that start with po_', function () {
    Sanctum::actingAs($this->scene->customer);

    expect(($this->show)()->json('data.proposal.options.*.id'))->each->toStartWith('po_');
});

it('marks the visit "Waiting for you" in the customer\'s list', function () {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson('/api/v1/visits')
        ->assertOk()
        ->assertJsonPath('data.0.id', $this->scene->visit->id)
        ->assertJsonPath('data.0.notice', ['code' => 'answer_needed', 'label' => 'Waiting for you'])
        ->assertJsonPath('data.0.proposal.status', 'pending');
});

it('shows the pro the same proposal, waiting for the customer, with no customer actions', function () {
    Sanctum::actingAs($this->scene->pro);

    ($this->show)()
        ->assertJsonPath('data.proposal.id', $this->proposal->id)
        ->assertJsonPath('data.customer', ['name' => 'Morgan Hale', 'first_name' => 'Morgan'])
        ->assertJsonPath('data.notice', ['code' => 'answer_needed', 'label' => 'Waiting for Morgan'])
        ->assertJsonPath('data.allowed_actions', [])
        ->assertJsonPath('data.blocked_actions', []);
});

it('keeps the answers open inside the last 48 hours, where the customer cutoff does not apply', function () {
    $this->travelTo('2026-12-23 12:00:00');
    RescheduleProposal::query()->update(['expires_at' => '2026-12-23 20:00:00']);
    Sanctum::actingAs($this->scene->customer);

    ($this->show)()
        ->assertJsonPath('data.allowed_actions', ['accept_proposal', 'decline_proposal', 'request_person'])
        ->assertJsonPath('data.blocked_actions.*.code', ['proposal_open']);
});

it('lists neither answer nor a date change once the deadline has passed, until #18 expires the proposal', function () {
    $this->travelTo('2026-12-18 18:00:00');
    Sanctum::actingAs($this->scene->customer);

    ($this->show)()
        ->assertJsonPath('data.proposal.status', 'pending')
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.allowed_actions', ['request_person'])
        ->assertJsonPath('data.blocked_actions', []);
});

it('keeps a closed proposal for the record, with no answers', function () {
    $this->proposal->update(['status' => 'withdrawn', 'closed_at' => now()]);
    Sanctum::actingAs($this->scene->customer);

    ($this->show)()
        ->assertJsonPath('data.proposal.status', 'withdrawn')
        // Row 9: the visit is still on the date the pro missed, so it stands (#17).
        ->assertJsonPath('data.notice', ['code' => 'pro_kept_date', 'label' => 'Dana can make it after all. Thursday, December 24 stands.'])
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person'])
        ->assertJsonPath('data.blocked_actions', []);
});

it('says nothing about a withdrawn proposal once the visit is on another date', function () {
    $this->proposal->update(['status' => 'withdrawn', 'closed_at' => now()]);
    $this->scene->visit->update(['scheduled_date' => '2026-12-25']);
    Sanctum::actingAs($this->scene->customer);

    ($this->show)()->assertJsonPath('data.proposal.status', 'withdrawn')->assertJsonPath('data.notice', null);
});

it('sends a visit with no proposal as null', function () {
    $other = ProposalScene::make();
    Sanctum::actingAs($other->customer);

    $this->getJson("/api/v1/visits/{$other->visit->id}")->assertJsonPath('data.proposal', null);
});
