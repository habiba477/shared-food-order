
// Mock React Native AsyncStorage.
jest.mock(
  '@react-native-async-storage/async-storage',
  () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// Mock React Native WebView native module.
jest.mock('react-native-webview', () => 'WebView');

// Use the official NetInfo Jest mock.
// Prevents native network listeners from running during tests.
jest.mock(
  '@react-native-community/netinfo',
  () => require('@react-native-community/netinfo/jest/netinfo-mock.js')
);
