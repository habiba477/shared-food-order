// Tests set `camera.permission` and `camera.request` to simulate the device.
export const camera = {
  permission: null,
  requests: 0,
  checks: 0,
  request: async () => {},
};

const requestPermission = async () => {
  camera.requests += 1;
  return camera.request();
};

const getPermission = async () => {
  camera.checks += 1;
};

export function useCameraPermissions() {
  return [camera.permission, requestPermission, getPermission];
}
