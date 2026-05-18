import convex from '@convex-dev/eslint-plugin'

export default [
  {
    plugins: {
      '@convex-dev': convex,
    },
    rules: {
      ...convex.configs.recommended[0].rules,
      '@convex-dev/no-collect-in-query': 'error',
    },
  },
]
