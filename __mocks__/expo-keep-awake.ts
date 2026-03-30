/**
 * Manual mock for expo-keep-awake.
 */
export const activateKeepAwakeAsync = jest.fn().mockResolvedValue(undefined);
export const deactivateKeepAwake = jest.fn();
export const useKeepAwake = jest.fn();
