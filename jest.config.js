module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/__tests__/**/*.test.{js,jsx}'],
  // App.jsx imports "./global.css" (NativeWind). Jest cannot parse CSS, and no test needs the styles.
  moduleNameMapper: {
    '\\.css$': '<rootDir>/__tests__/support/styleStub.js',
  },
};
