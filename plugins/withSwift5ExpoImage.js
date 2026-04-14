/**
 * Expo config plugin that forces Swift 5 mode for ExpoImage pod.
 * Fixes Xcode 26.4 strict concurrency errors.
 * Applied automatically during prebuild — no manual Podfile editing needed.
 */
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withSwift5ExpoImage(config) {
  return withDangerousMod(config, [
    'ios',
    async (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      let podfile = fs.readFileSync(podfilePath, 'utf-8');

      if (podfile.includes('SWIFT_STRICT_CONCURRENCY')) {
        return config;
      }

      const patch = `    # Xcode 26.4: force Swift 5 only for ExpoImage (concurrency errors)
    installer.pods_project.targets.each do |target|
      if target.name == 'ExpoImage'
        target.build_configurations.each do |build_config|
          build_config.build_settings['SWIFT_VERSION'] = '5.0'
          build_config.build_settings['SWIFT_STRICT_CONCURRENCY'] = 'minimal'
        end
      end
    end
`;

      const marker = /(\n[ \t]*post_install do \|installer\|\n)/;
      if (!marker.test(podfile)) {
        throw new Error('withSwift5ExpoImage: could not find post_install block in Podfile');
      }
      podfile = podfile.replace(marker, `$1${patch}`);
      fs.writeFileSync(podfilePath, podfile);

      return config;
    },
  ]);
};
