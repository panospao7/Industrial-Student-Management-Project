<?php

namespace Database\Factories;

use App\Models\Module;
use Illuminate\Database\Eloquent\Factories\Factory;

class ModuleFactory extends Factory
{
    protected $model = Module::class;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $code = 'MOD'.fake()->unique()->numberBetween(1000, 9999);

        return [
            'module_code' => $code,
            'module_name' => fake()->words(3, true),
            'description' => fake()->sentence(),
            'credits' => 15,
            'min_capacity' => 5,
            'semester' => 'FLEXIBLE',
            'is_active' => true,
        ];
    }

    /**
     * Indicate that the module is inactive.
     */
    public function inactive(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_active' => false,
        ]);
    }
}
