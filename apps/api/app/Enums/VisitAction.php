<?php

declare(strict_types=1);

namespace App\Enums;

// Only the actions that exist so far. The rest of the list in the design arrive with their tickets.
enum VisitAction: string
{
    case ChangeDate = 'change_date';
    case AcceptProposal = 'accept_proposal';
    case DeclineProposal = 'decline_proposal';
    case MessageAssistant = 'message_assistant';
    case RequestPerson = 'request_person';
}
