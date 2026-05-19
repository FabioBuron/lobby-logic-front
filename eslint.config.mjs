import convex from '@convex-dev/eslint-plugin'
import nextPlugin from 'eslint-config-next'

export default [
  ...nextPlugin,
  {
    files: ['convex/**/*.ts'],
    plugins: {
      '@convex-dev': convex,
    },
    rules: {
      ...convex.configs.recommended[0].rules,
      '@convex-dev/no-collect-in-query': 'error',
      '@convex-dev/no-filter-in-query': 'error',
    },
  },
]
