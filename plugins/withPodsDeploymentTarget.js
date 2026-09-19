/**
 * Expo config plugin: compile every CocoaPods target for the app's own iOS
 * deployment target.
 *
 * Why: the app requires iOS 18 (expo-build-properties), but pods keep their
 * podspec minimums -- React Native's post_install only raises them to its own
 * floor of 15.1. Compiling pods for an OS the app can never run on buys
 * nothing, and it turns every newer UIKit API into an availability error the
 * moment an SDK tightens its annotations. Xcode 27's iOS 27 SDK did exactly
 * that: expo-router's LinkPreviewNativeActionView sets UIAction.subtitle,
 * now annotated iOS 16+, and the whole build failed with
 *   error: 'subtitle' is only available in iOS 16.0 or newer
 *
 * Reads the target from Podfile.properties.json so it stays in step with
 * expo-build-properties. Inserted at the top of post_install; that is safe
 * because react_native_post_install's updateOSDeploymentTarget takes
 * max(15.1, current) and so never lowers what we set here.
 */
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '# withPodsDeploymentTarget';

module.exports = function withPodsDeploymentTarget(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const podfilePath = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      let podfile = fs.readFileSync(podfilePath, 'utf-8');

      if (podfile.includes(MARKER)) {
        return cfg;
      }

      const patch = `    ${MARKER}: compile all pods for the app's deployment target.
    pods_ios_target = podfile_properties['ios.deploymentTarget'] || '18.0'
    installer.pods_project.build_configurations.each do |build_config|
      build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = pods_ios_target
    end
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = pods_ios_target
      end
    end
`;

      const anchor = /(\n[ \t]*post_install do \|installer\|\n)/;
      if (!anchor.test(podfile)) {
        throw new Error('withPodsDeploymentTarget: could not find post_install block in Podfile');
      }
      podfile = podfile.replace(anchor, `$1${patch}`);
      fs.writeFileSync(podfilePath, podfile);
      return cfg;
    },
  ]);
};
