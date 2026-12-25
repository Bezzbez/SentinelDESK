import next from '@next/eslint-plugin-next';
import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const block = (group, message) => ({ group, message });
const restrict = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });
const noPrototype = block(['**/design/**'], 'The prototype is a visual target, not app code.');
const noPrisma = block(
  ['@prisma/*', '**/database/src/generated/**'],
  'Use the scoped functions from @sentineldesk/database.',
);

export default tseslint.config(
  {
    ignores: [
      '**/node_modules',
      '**/.next*',
      '**/generated',
      '**/dist',
      'design',
      '**/next-env.d.ts',
      'playwright-report*',
      'test-results*',
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      eqeqeq: 'error',
      'no-console': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  // What each part may import: docs/architecture.md, "Repository".
  {
    files: ['apps/web/**'],
    plugins: { '@next/next': next, 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      ...next.configs.recommended.rules,
      ...next.configs['core-web-vitals'].rules,
      '@next/next/no-html-link-for-pages': 'off',
      ...restrict(
        noPrototype,
        noPrisma,
        block(
          ['@sentineldesk/database', '@sentineldesk/api', '**/apps/api/**'],
          'The web app only knows the contracts.',
        ),
      ),
    },
  },
  {
    files: ['apps/api/**'],
    rules: restrict(
      noPrototype,
      noPrisma,
      block(['@sentineldesk/web', '**/apps/web/**'], 'The API does not know the web app.'),
    ),
  },
  {
    files: ['packages/contracts/**'],
    rules: restrict(
      noPrototype,
      noPrisma,
      block(['@sentineldesk/*'], 'Contracts import nothing internal.'),
    ),
  },
  {
    files: ['packages/database/**'],
    rules: restrict(
      noPrototype,
      block(['@sentineldesk/*'], 'The database package imports nothing internal.'),
    ),
  },
  { files: ['apps/api/src/cli/**', 'scripts/**'], rules: { 'no-console': 'off' } },
);
