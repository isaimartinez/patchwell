<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Notifications\NotificationCursor;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class ListNotificationsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'cursor' => ['nullable', 'string', function (string $attribute, mixed $value, Closure $fail) {
                if (! is_string($value) || NotificationCursor::decode($value) === null) {
                    $fail('The cursor is not valid. Start again from the first page.');
                }
            }],
        ];
    }

    public function cursor(): ?NotificationCursor
    {
        $cursor = $this->validated('cursor');

        return is_string($cursor) ? NotificationCursor::decode($cursor) : null;
    }
}
