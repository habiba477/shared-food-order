import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

const COMPLAINT_IMAGES_DIR =
  `${FileSystem.documentDirectory}complaint-images/`;

async function ensureComplaintImagesDirectory() {
  const info = await FileSystem.getInfoAsync(COMPLAINT_IMAGES_DIR);

  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(COMPLAINT_IMAGES_DIR, {
      intermediates: true,
    });
  }
}

function getImageExtension(asset) {
  const source = `${asset.fileName || ''} ${asset.uri || ''}`;
  const extension = source
    .match(/\.([a-z0-9]+)(?:[?#]|\s|$)/i)?.[1]
    ?.toLowerCase();

  const mimeType = asset.mimeType ||
    ({
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    })[extension];

  const mimeExtensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  if (!mimeExtensions[mimeType]) {
    throw new Error('Choose JPG, PNG or WEBP images only.');
  }

  return {
    extension: mimeExtensions[mimeType],
    mimeType,
  };
}

export async function pickComplaintImage() {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    allowsMultipleSelection: true,
    quality: 0.85,
    selectionLimit: 5,
  });

  if (result.canceled) return [];

  await ensureComplaintImagesDirectory();

  const preparedAssets = [];

  for (const asset of result.assets || []) {
    const { extension, mimeType } = getImageExtension(asset);

    const fileName =
      `complaint-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${extension}`;

    const permanentUri = `${COMPLAINT_IMAGES_DIR}${fileName}`;

    await FileSystem.copyAsync({
      from: asset.uri,
      to: permanentUri,
    });

    preparedAssets.push({
      ...asset,
      uri: permanentUri,
      mimeType,
      fileName,
    });
  }

  return preparedAssets;
}