<?php

declare(strict_types=1);

namespace App\Enums;

// The customer's and the pro's actions (design, section 7, "Fixed list").
enum VisitAction: string
{
    case ChangeDate = 'change_date';
    case AcceptProposal = 'accept_proposal';
    case DeclineProposal = 'decline_proposal';
    case MessageAssistant = 'message_assistant';
    case RequestPerson = 'request_person';
    case MoveInsideWindow = 'move_inside_window';
    case ProposeDates = 'propose_dates';
    case WithdrawProposal = 'withdraw_proposal';
}
