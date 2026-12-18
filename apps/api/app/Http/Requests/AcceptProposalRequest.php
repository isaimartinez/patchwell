<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

// `{ "option_id": "po_…" }`, one of the proposal's own options (design, section 7).
final class AcceptProposalRequest extends FormRequest
{
    // The route authorizes with `can:answer,proposal`, before the idempotency check.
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
            'option_id' => ['required', 'string', Rule::in($this->proposal()->options->map->publicId()->all())],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['option_id.in' => 'Pick one of the dates offered.'];
    }

    public function option(): ProposalOption
    {
        $id = $this->string('option_id')->after(ProposalOption::PREFIX)->toString();

        return $this->proposal()->options->firstOrFail(fn (ProposalOption $option) => $option->id === $id);
    }

    private function proposal(): RescheduleProposal
    {
        /** @var RescheduleProposal $proposal */
        $proposal = $this->route('proposal');

        return $proposal->loadMissing('options');
    }
}
