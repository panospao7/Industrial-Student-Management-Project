// commitlint.config.js
// Configuration for commitlint, enforcing Conventional Commits.
// See: https://commitlint.js.org/#/reference-configuration

module.exports = {
  // Use the standard conventional commit rules
  extends: ['@commitlint/config-conventional'],
  // Add any custom rules here if needed in the future
  rules: {
    // Example: Allow specific scopes like 'frontend', 'backend', 'core'
    // 'scope-enum': [2, 'always', ['frontend', 'backend', 'core', 'ci', 'docs']],
  },
};
