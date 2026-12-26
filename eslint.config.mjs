export default [{
  files: ["app/src/main/assets/www/js/**/*.js"],
  languageOptions: { ecmaVersion: 2020, sourceType: "script", globals: {} },
  rules: {
    "no-dupe-keys": "error", "no-redeclare": "error", "no-unreachable": "error", "no-dupe-else-if": "error",
    "no-self-assign": "error", "no-unused-vars": ["warn", { vars: "local", args: "none", caughtErrors: "none" }],
    "no-func-assign": "off", "no-cond-assign": "warn", "no-empty": "off", "no-unsafe-finally": "error",
    "use-isnan": "error", "valid-typeof": "error", "no-sparse-arrays": "warn", "no-duplicate-case": "error",
    "no-shadow-restricted-names": "error", "no-loss-of-precision": "error", "no-constant-condition": ["warn", { checkLoops: false }]
  }
}];
