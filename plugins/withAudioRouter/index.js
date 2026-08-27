/**
 * Expo config plugin — adds a tiny Objective-C native module (RNAudioRouter)
 * to the iOS Hushby target during `expo prebuild`.
 *
 * Why: react-native-webrtc activates iOS AVAudioSession as PlayAndRecord +
 * VoiceChat, which iOS routes to the earpiece. expo-av's setAudioModeAsync
 * cannot override that (no output-routing option). There is no speaker /
 * overrideOutputAudioPort API exposed by react-native-webrtc 124.x's JS or
 * native bridge. So we ship a minimal native module that calls
 * AVAudioSession.overrideOutputAudioPort(.speaker) on demand, and call it
 * from useChildStation / useWhiteNoise.
 *
 * Android is intentionally NOT handled here. User tested on iPhone XS only;
 * on Android we'd need AudioManager.setSpeakerphoneOn via a ReactPackage
 * registered in MainApplication.kt. Deferred.
 *
 * Applied automatically during prebuild — see app.config.ts `plugins` array.
 */
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const HEADER_NAME = 'RNAudioRouter.h';
const IMPL_NAME = 'RNAudioRouter.m';

module.exports = function withAudioRouter(config) {
  // Step 1: copy the native source files into ios/<ProjectName>/.
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const projectRoot = cfg.modRequest.platformProjectRoot;
      const projectName = cfg.modRequest.projectName;
      if (!projectName) {
        throw new Error('withAudioRouter: projectName is unavailable');
      }
      const destDir = path.join(projectRoot, projectName);
      const templateDir = __dirname;

      for (const name of [HEADER_NAME, IMPL_NAME]) {
        const src = path.join(templateDir, name);
        const dest = path.join(destDir, name);
        const contents = fs.readFileSync(src, 'utf-8');
        fs.writeFileSync(dest, contents);
      }
      return cfg;
    },
  ]);

  // Step 2: register the .m file in the Xcode project sources build phase
  // so it gets compiled and linked into the Hushby target. (.h is not added
  // to the project tree — Hushby-Bridging-Header.h is unused here since this
  // is pure Obj-C, and React will discover the module via RCT_EXPORT_MODULE.)
  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectName = cfg.modRequest.projectName;
    if (!projectName) {
      throw new Error('withAudioRouter: projectName is unavailable');
    }

    const groupPath = projectName;
    const group = project.findPBXGroupKey({ name: groupPath });
    if (!group) {
      throw new Error(
        `withAudioRouter: could not find PBXGroup named "${groupPath}" in the Xcode project`,
      );
    }

    const implRelPath = `${projectName}/${IMPL_NAME}`;
    const headerRelPath = `${projectName}/${HEADER_NAME}`;

    // Idempotency: skip if a file with the same path is already in the project.
    // Xcode stores the group-relative path ("Hushby/RNAudioRouter.m"), not the
    // bare basename, so compare against implRelPath — matching IMPL_NAME never
    // fired and left this guard dead.
    const alreadyHasImpl = Object.values(project.pbxFileReferenceSection()).some(
      (ref) =>
        ref &&
        typeof ref === 'object' &&
        ref.path &&
        ref.path.replace(/"/g, '') === implRelPath,
    );

    if (!alreadyHasImpl) {
      project.addSourceFile(
        implRelPath,
        { target: project.getFirstTarget().uuid },
        group,
      );
      project.addHeaderFile(
        headerRelPath,
        { target: project.getFirstTarget().uuid },
        group,
      );
    }

    return cfg;
  });

  return config;
};
