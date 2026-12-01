/**
 * Expo config plugin: moves the iOS app onto the UIScene lifecycle.
 *
 * Why: iOS 27 enforces scene adoption. An app without a
 * UIApplicationSceneManifest never gets its window shown -- Hushby sat on the
 * launch screen forever on an iPhone 17, and the simulator traps in
 * _UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption. Expo SDK 54's
 * AppDelegate template still creates and starts its window in
 * didFinishLaunching, so prebuild output alone does not boot on iOS 27.
 *
 * What it does:
 *   1. Info.plist: declares a single-scene manifest pointing at SceneDelegate.
 *   2. AppDelegate.swift: drops the window creation / startReactNative block
 *      (the factory itself is still built there).
 *   3. Copies SceneDelegate.swift into ios/<ProjectName>/ and adds it to the
 *      target; it creates the window from the UIWindowScene and starts React
 *      Native in it, and forwards URLs / universal links.
 *
 * Remove this plugin once the Expo SDK's template adopts scenes itself.
 */
const {
  withAppDelegate,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const FILE_NAME = 'SceneDelegate.swift';

// The block Expo's SDK 54 template uses to create and start the window.
const WINDOW_BLOCK =
  /#if os\(iOS\) \|\| os\(tvOS\)\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\s*factory\.startReactNative\([\s\S]*?\)\s*#endif\n?/;
const MARKER = '// Window is created and React Native started in SceneDelegate.';

function withSceneManifest(config) {
  return withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return cfg;
  });
}

function withAppDelegateWithoutWindow(config) {
  return withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      throw new Error('withSceneLifecycle: expected a Swift AppDelegate');
    }
    const src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;
    if (!WINDOW_BLOCK.test(src)) {
      throw new Error(
        'withSceneLifecycle: could not find the window/startReactNative block in AppDelegate.swift. ' +
          'The Expo template changed -- check whether it now adopts scenes and this plugin can go.',
      );
    }
    cfg.modResults.contents = src.replace(WINDOW_BLOCK, `${MARKER}\n\n`);
    return cfg;
  });
}

function withSceneDelegateFile(config) {
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const projectName = cfg.modRequest.projectName;
      if (!projectName) throw new Error('withSceneLifecycle: projectName is unavailable');
      fs.copyFileSync(
        path.join(__dirname, FILE_NAME),
        path.join(cfg.modRequest.platformProjectRoot, projectName, FILE_NAME),
      );
      return cfg;
    },
  ]);

  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectName = cfg.modRequest.projectName;
    if (!projectName) throw new Error('withSceneLifecycle: projectName is unavailable');

    const group = project.findPBXGroupKey({ name: projectName });
    if (!group) {
      throw new Error(`withSceneLifecycle: no PBXGroup named "${projectName}" in the Xcode project`);
    }

    const relPath = `${projectName}/${FILE_NAME}`;
    const present = Object.values(project.pbxFileReferenceSection()).some(
      (ref) => ref && typeof ref === 'object' && ref.path && ref.path.replace(/"/g, '') === relPath,
    );
    if (!present) {
      project.addSourceFile(relPath, { target: project.getFirstTarget().uuid }, group);
    }
    return cfg;
  });
}

module.exports = function withSceneLifecycle(config) {
  config = withSceneManifest(config);
  config = withAppDelegateWithoutWindow(config);
  config = withSceneDelegateFile(config);
  return config;
};
