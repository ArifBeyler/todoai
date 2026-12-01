const fs = require("node:fs");
const path = require("node:path");
const { withInfoPlist, withAppDelegate } = require("expo/config-plugins");

module.exports = function withIosScene(config) {
  withInfoPlist(config, result => {
    result.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [{
          UISceneConfigurationName: "DayFrame",
          UISceneClassName: "UIWindowScene",
          UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).DayFrameSceneDelegate",
        }],
      },
    };
    return result;
  });
  return withAppDelegate(config, result => {
    const source = result.modResults.contents;
    if (source.includes("class DayFrameSceneDelegate")) return result;
    const startup = /#if os\(iOS\) \|\| os\(tvOS\)\s*window = UIWindow\(frame: UIScreen.main.bounds\)[\s\S]*?#endif/;
    if (!startup.test(source)) throw new Error("Expo app delegate startup changed; check scene initialization");
    result.modResults.contents = source
      .replace("var window: UIWindow?", "var window: UIWindow?\n  var pendingLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?")
      .replace(startup, "    pendingLaunchOptions = launchOptions")
      + "\n" + fs.readFileSync(path.join(__dirname, "DayFrameSceneDelegate.swift"), "utf8");
    return result;
  });
};
