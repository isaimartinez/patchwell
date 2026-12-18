<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

// `{ "option_id": "pd_…" | "po_…" }`, an id from `move-options` (design, section 7). Whether it
// is one the visit can move to now is a business rule: MoveVisit answers 409 when it is not.
final class MoveVisitRequest extends FormRequest
{
    // The route authorizes with `can:move,visit`, before the idempotency check.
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
            'option_id' => ['required', 'string'],
        ];
    }

    public function optionId(): string
    {
        return $this->string('option_id')->toString();
    }
}
