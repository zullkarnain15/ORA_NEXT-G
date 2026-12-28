import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';

export default [
  { ignores: ['dist', 'node_modules', 'test-results'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      globals: {
        document: 'readonly',
        URLSearchParams: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        window: 'readonly',
        console: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        AbortController: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        Event: 'readonly',
        innerWidth: 'readonly',
        caches: 'readonly',
        HTMLDivElement: 'readonly',
        HTMLElement: 'readonly',
        HTMLFormElement: 'readonly',
        File: 'readonly',
        FormData: 'readonly',
        URL: 'readonly',
        HTMLParagraphElement: 'readonly',
        RequestInit: 'readonly',
        crypto: 'readonly',
      },
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: 'module' },
    },
    plugins: { '@typescript-eslint': tseslint, 'react-hooks': reactHooks },
    rules: {
      ...tseslint.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    files: ['src/**/*.{test,spec}.{ts,tsx}'],
    languageOptions: {
      globals: {
        beforeEach: 'readonly',
        describe: 'readonly',
        expect: 'readonly',
        it: 'readonly',
        vi: 'readonly',
      },
    },
  },
  {
    files: ['e2e/**/*.{ts,tsx}'],
    languageOptions: { globals: { document: 'readonly', URL: 'readonly' } },
  },
  {
    files: ['src/sw-template.js'],
    languageOptions: {
      globals: {
        __ASSETS__: 'readonly',
        self: 'readonly',
        caches: 'readonly',
        HTMLDivElement: 'readonly',
        HTMLElement: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
      },
    },
  },
  {
    files: [
      'playwright.config.ts',
      'playwright.pwa.config.ts',
      'vite.config.ts',
      'vitest.config.ts',
    ],
    languageOptions: { globals: { process: 'readonly' } },
  },
];
