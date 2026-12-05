
module.exports = function (api) {
  api.cache(true);

  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],

    // Apply this transformation only during Jest tests.
    env: {
      test: {
        plugins: ['dynamic-import-node'],
      },
    },
  };
};
