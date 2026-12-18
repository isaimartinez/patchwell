<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\HandoffReason;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class RequestPersonRequest extends FormRequest
{
    // The route authorizes with `can:requestPerson,visit`, before the idempotency check.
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
            'reason' => ['required', Rule::enum(HandoffReason::class)],
        ];
    }

    public function reason(): HandoffReason
    {
        return $this->enum('reason', HandoffReason::class) ?? HandoffReason::Other;
    }
}
