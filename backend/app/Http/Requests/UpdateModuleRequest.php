<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

class UpdateModuleRequest extends FormRequest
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
        // Handle different route parameter naming conventions
        $module = $this->route('module');
        if (is_object($module)) {
            $moduleId = $module->module_id;
        } else {
            // module is just the ID (string/int)
            $moduleId = $module ?? $this->route('moduleId');
        }

        return [
            'module_code' => [
                'required',
                'string',
                'max:20',
                Rule::unique('modules', 'module_code')->ignore($moduleId, 'module_id'),
            ],
            'module_name' => 'required|string|max:255',
            'credits' => 'integer|min:0',
            'min_capacity' => 'nullable|integer|min:0',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
            'semester' => 'nullable|string|in:SEMESTER_1,SEMESTER_2,FULL_YEAR,FLEXIBLE',
            'isCommonAll' => 'boolean',
            'allTracks' => 'boolean',
            'trackIds' => 'array',
            'trackIds.*' => 'integer|exists:tracks,track_id',
        ];
    }

    /**
     * Configure the validator instance.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function ($validator) {
            $data = $this->all();

            // Validate conflicting assignment choices (COMMON_ALL cannot be combined with explicit track assignments)
            if (($data['isCommonAll'] ?? false) === true &&
                (($data['allTracks'] ?? false) === true || ! empty($data['trackIds'] ?? []))) {
                $validator->errors()->add(
                    'assignments',
                    'When isCommonAll is true, do not provide trackIds or allTracks'
                );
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
