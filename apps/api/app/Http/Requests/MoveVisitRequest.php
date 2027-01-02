<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\RescheduleReason;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

// `{ "option_id": "pd_…" | "po_…" }`, an id from `move-options` (design, section 7). Whether it
// is one the visit can move to now is a business rule: MoveVisit answers 409 when it is not. A
// pro also sends `reason`, from the fixed list, and `note`, required when the reason says so
// (`other`, rule 5, #17).
// A customer's `reason` and `note` are ignored.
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
            'option_id' => ['required', 'string', 'encoding:UTF-8'],
            ...($this->byPro() ? [
                'reason' => ['required', Rule::enum(RescheduleReason::class)],
                'note' => [
                    'nullable',
                    'string',
                    'encoding:UTF-8',
                    'max:'.config()->integer('patchwell.proposal.note_length'),
                    // The same answer `move-options` gives the app as `note_required`. The closure
                    // runs before the reason is validated, so a reason that is not a string is
                    // left to its own rule instead of reaching `tryFrom`.
                    Rule::requiredIf(fn () => is_string($reason = $this->input('reason'))
                        && (RescheduleReason::tryFrom($reason)?->noteRequired() ?? false)),
                ],
            ] : []),
        ];
    }

    public function optionId(): string
    {
        return $this->string('option_id')->toString();
    }

    /** The pro's reason, or null for the customer. */
    public function reason(): ?RescheduleReason
    {
        return $this->byPro() ? $this->enum('reason', RescheduleReason::class) : null;
    }

    /** The pro's note, or null for the customer and for no note. */
    public function note(): ?string
    {
        $note = $this->byPro() ? $this->validated('note') : null;

        return is_string($note) ? $note : null;
    }

    private function byPro(): bool
    {
        $user = $this->user();

        return $user instanceof User && $user->isPro();
    }
}
