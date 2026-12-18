<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

// Demo sign-in: only the seeded people exist, and nobody has a password to type.
final class IssueTokenRequest extends FormRequest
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
            'email' => ['required', 'string', 'email'],
            // The build's brand. It only narrows the search: a person of another brand gets the
            // same 404 as one who does not exist (#14).
            'brand' => ['required', 'string', 'max:40', 'regex:/^[a-z0-9][a-z0-9-]*$/'],
        ];
    }
}
