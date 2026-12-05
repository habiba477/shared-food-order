
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    'expo-dev-client',
    'expo-asset',
    [
      'expo-image-picker',
      {
        photosPermission: 'Allow Akeela to choose complaint photos.',
        cameraPermission:
          'Camera access is used to scan group invitation QR codes.',
        microphonePermission: false,
      },
    ],
  ],
});
