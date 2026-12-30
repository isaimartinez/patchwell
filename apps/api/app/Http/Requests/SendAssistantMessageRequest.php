<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

// `{ "body" }`, 1 to 500 characters once trimmed (design, section 9, "Limits").
final class SendAssistantMessageRequest extends FormRequest
{
    // The route authorizes with `can:messageAssistant,visit`.
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        // The global middleware trims strings and turns an empty one into null.
        return [
            'body' => ['required', 'string', 'encoding:UTF-8', 'max:'.config()->integer('patchwell.assistant.message_length')],
        ];
    }

    public function body(): string
    {
        return $this->string('body')->toString();
    }
}
