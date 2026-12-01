module.exports = {
  type: "widget",
  name: "DayFrameWidget",
  displayName: "Günün karesi",
  bundleIdentifier: ".widget",
  deploymentTarget: "17.0",
  entitlements: {
    "keychain-access-groups": [
      "$(AppIdentifierPrefix)com.arifbeyler.dayframe.frame",
    ],
  },
  frameworks: ["SwiftUI", "WidgetKit"],
};
