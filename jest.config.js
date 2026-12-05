module.exports = {
  preset: 'jest-expo',

  testMatch: [
    '<rootDir>/__tests__/**/*.test.{js,jsx}',
  ],

  setupFilesAfterEnv: [
    'expo-sqlite-mock/src/setup.ts',
    '<rootDir>/__tests__/support/jest.setup.js',
  ],

  moduleNameMapper: {
    '\\.css$': '<rootDir>/__tests__/support/styleStub.js',
  },

  testTimeout: 10000,
};