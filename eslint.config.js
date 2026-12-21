// One flat ESLint config for every package. Each package's `lint` script runs `eslint .`.
// .project-flow/scripts/complexity.mjs layers its complexity rules on top of this config.
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**', '**/dist/**', '**/.expo/**', '**/coverage/**',
      '**/ios/**', '**/android/**', '**/drizzle/**', '**/expo-env.d.ts',
      '.project-flow/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['apps/mobile/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: reactHooks.configs.flat.recommended.rules,
  },
  {
    // Maestro's script engine provides `output`.
    files: ['apps/mobile/.maestro/scripts/*.js'],
    languageOptions: { globals: { output: 'writable' } },
  },
  {
    files: ['apps/mobile/*.config.js', 'apps/mobile/babel.config.js', 'apps/mobile/metro.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
)
