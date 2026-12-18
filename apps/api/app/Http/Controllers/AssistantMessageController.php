<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\AnswerMessage;
use App\Actions\ShowConversation;
use App\Http\Requests\SendAssistantMessageRequest;
use App\Http\Resources\AssistantReplyResource;
use App\Http\Resources\ConversationResource;
use App\Http\Resources\VisitResource;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Container\Attributes\CurrentUser;

// Authorized by the routes (`can:messageAssistant,visit`).
final class AssistantMessageController extends Controller
{
    public function index(Visit $visit, ShowConversation $show): ConversationResource
    {
        return new ConversationResource($show->handle($visit));
    }

    public function store(SendAssistantMessageRequest $request, Visit $visit, #[CurrentUser] User $user, AnswerMessage $answer): AssistantReplyResource
    {
        return new AssistantReplyResource($answer->handle($visit->load(VisitResource::WITH), $user, $request->body()));
    }
}
