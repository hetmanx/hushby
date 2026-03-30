/**
 * Manual mock for expo-camera.
 */
export const CameraView = 'CameraView';

export const useCameraPermissions = jest.fn().mockReturnValue([
  { granted: true },
  jest.fn().mockResolvedValue({ granted: true }),
]);

export const Camera = {
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  getCameraPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
};
