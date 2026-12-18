<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A day offered in a proposal. The API shows it as `po_` and its id (design, section 7). */
#[Fillable(['proposal_id', 'pro_day_id'])]
#[WithoutTimestamps]
class ProposalOption extends Model
{
    use HasUlids;

    public const PREFIX = 'po_';

    /** @return BelongsTo<RescheduleProposal, $this> */
    public function proposal(): BelongsTo
    {
        return $this->belongsTo(RescheduleProposal::class, 'proposal_id');
    }

    /** @return BelongsTo<ProDay, $this> */
    public function proDay(): BelongsTo
    {
        return $this->belongsTo(ProDay::class);
    }

    public function publicId(): string
    {
        return self::PREFIX.$this->id;
    }
}
