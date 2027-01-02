<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\RescheduleReason;
use App\Models\ProDay;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use LogicException;

// `{ "option_ids": ["pd_…"], "reason", "note" }` (design, section 7, #17): one to three different
// `pd_` ids from `move-options`, a reason from the fixed list, and a note, required when the
// reason says so (`other`, rule 5). Whether each day can be offered now is a business rule:
// ProposeDates answers 409 when it cannot.
final class ProposeDatesRequest extends FormRequest
{
    // The route authorizes with `can:propose,visit`, before the idempotency check.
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
            'option_ids' => ['required', 'array', 'list', 'min:1', 'max:'.config()->integer('patchwell.proposal.max_options')],
            'option_ids.*' => ['required', 'string', 'encoding:UTF-8', 'distinct', 'starts_with:'.ProDay::PREFIX],
            'reason' => ['required', Rule::enum(RescheduleReason::class)],
            'note' => [
                'nullable',
                'string',
                'encoding:UTF-8',
                'max:'.config()->integer('patchwell.proposal.note_length'),
                Rule::requiredIf(fn () => $this->enum('reason', RescheduleReason::class)?->noteRequired() ?? false),
            ],
        ];
    }

    /** @return list<string> the pro's days, without their `pd_` prefix */
    public function proDayIds(): array
    {
        /** @var list<string> $ids */
        $ids = $this->validated('option_ids');

        return array_map(fn (string $id) => substr($id, strlen(ProDay::PREFIX)), $ids);
    }

    public function reason(): RescheduleReason
    {
        // Required by the rules above, so it is always there once validated.
        return $this->enum('reason', RescheduleReason::class) ?? throw new LogicException('The reason was not validated.');
    }

    public function note(): ?string
    {
        $note = $this->validated('note');

        return is_string($note) ? $note : null;
    }
}
