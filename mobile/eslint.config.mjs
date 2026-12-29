import expoConfig from 'eslint-config-expo/flat.js';

export default [
  ...expoConfig,
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'android/**',
      'ios/**',
      // Copies of the web, checked there (tools/sync-club.mjs).
      'lib/club-design.ts',
      'lib/club/{day,facts,week,family-words,calendar,local-date}.ts',
      'lib/attendance/{queue,types}.ts',
      // Made from the web (tools/sync-demo.mjs).
      'lib/demo/sample-club.js',
    ],
  },
];
