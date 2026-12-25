import js from '@eslint/js';
import ts from 'typescript-eslint';
export default ts.config(
  { ignores: ['dist', 'dist-dev', 'src-tauri', 'node_modules', 'test-results'] },
  js.configs.recommended, ...ts.configs.recommended,
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off', 'no-undef': 'off', eqeqeq: 'error', 'prefer-const': 'error' } },
  { files: ['**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  // Die Simulation darf weder DOM noch Uhr noch Math.random kennen.
  { files: ['src/sim/**', 'src/config/**'], rules: {
    'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'navigator', 'performance'],
    'no-restricted-properties': ['error', { object: 'Math', property: 'random' }, { object: 'Date', property: 'now' }],
    'no-restricted-imports': ['error', { patterns: ['../render/*', '../ui/*', '../platform/*', '../audio/*'] }] } },
);
