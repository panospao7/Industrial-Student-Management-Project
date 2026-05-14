<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

class UpdateTrackRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // Authorization handled by middleware
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $track = $this->route('track');
        $trackId = is_object($track) ? $track->track_id : ($track ?? $this->route('trackId'));

        return [
            'track_name' => [
                'required',
                'string',
                'max:255',
                Rule::unique('tracks', 'track_name')->ignore($trackId, 'track_id'),
            ],
            'track_code' => [
                'required',
                'string',
                'max:50',
                Rule::unique('tracks', 'track_code')->ignore($trackId, 'track_id'),
            ],
            'description' => 'nullable|string',
            'color_hex' => 'nullable|string|regex:/^#[0-9A-Fa-f]{6}$/',
            'is_active' => 'boolean',
            'min_students' => 'nullable|integer|min:0',
            'coreModuleIds' => 'array',
            'coreModuleIds.*' => 'exists:modules,module_id',
            'optionalModuleIds' => 'array',
            'optionalModuleIds.*' => 'exists:modules,module_id',
            'optionalModulesMinRequired' => 'nullable|integer|min:1',
        ];
    }

    /**
     * Configure the validator instance.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function ($validator) {
            $data = $this->all();
            $optionalIds = $data['optionalModuleIds'] ?? [];
            $optionalMin = $data['optionalModulesMinRequired'] ?? null;
            $isActive = ($data['is_active'] ?? false) === true;

            // Validate that optionalModulesMinRequired doesn't exceed available optional modules
            if (! empty($optionalIds) && isset($optionalMin)) {
                if ($optionalMin > count($optionalIds)) {
                    $validator->errors()->add(
                        'optionalModulesMinRequired',
                        "Cannot require {$optionalMin} modules when only ".count($optionalIds).' optional modules are provided'
                    );
                }
            }

            // If publishing, ensure at least one core module is present
            if ($isActive && empty($data['coreModuleIds'] ?? [])) {
                $validator->errors()->add(
                    'coreModuleIds',
                    'At least one core module is required to publish a track'
                );
            }

            // Publishing requires optional selection count when optional modules exist
            if ($isActive && ! empty($optionalIds) && empty($optionalMin)) {
                $validator->errors()->add(
                    'optionalModulesMinRequired',
                    'Provide the mandatory number of optional modules before publishing'
                );
            }

            // Validate no overlap between core and optional
            $coreIds = $data['coreModuleIds'] ?? [];
            if (! empty($coreIds) && ! empty($optionalIds)) {
                $overlap = array_intersect($coreIds, $optionalIds);
                if (! empty($overlap)) {
                    $validator->errors()->add(
                        'overlap',
                        'Modules cannot be in both core and optional lists'
                    );
                }
            }
        });
    }

    /**
     * Handle a failed validation attempt.
     */
    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            response()->json([
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422)
        );
    }
}
