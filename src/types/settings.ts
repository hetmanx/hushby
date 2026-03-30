/**
 * User-persisted settings stored in AsyncStorage.
 */

export type StationMode = 'child' | 'parent';

export type CameraFacing = 'front' | 'back';

export interface AppSettings {
  mode: StationMode | null;
  cameraFacing: CameraFacing;
  audioEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  mode: null,
  cameraFacing: 'back',
  audioEnabled: true,
};
