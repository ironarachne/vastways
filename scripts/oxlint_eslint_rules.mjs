// Oxlint's parser rejects these in strict modules, but accepts legacy syntax in scripts.
// Keep the original ESLint diagnostics for files with no imports or exports.
import { builtinRules } from 'eslint/use-at-your-own-risk';

export default {
  rules: {
    'no-dupe-args': builtinRules.get('no-dupe-args'),
    'no-octal': builtinRules.get('no-octal'),
  },
};
