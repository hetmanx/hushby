/**
 * Manual mock for expo-brightness.
 */
export const getBrightnessAsync = jest.fn().mockResolvedValue(0.5);
export const setBrightnessAsync = jest.fn().mockResolvedValue(undefined);
export const getSystemBrightnessAsync = jest.fn().mockResolvedValue(0.5);
export const setSystemBrightnessAsync = jest.fn().mockResolvedValue(undefined);
export const usePermissions = jest.fn().mockReturnValue([
  { granted: true },
  jest.fn().mockResolvedValue({ granted: true }),
]);
