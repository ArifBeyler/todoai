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
    // iOS 26 widget push (GiftPushHandler). Xcode export switches it to
    // production for distribution signing.
    "aps-environment": "development",
  },
  frameworks: ["SwiftUI", "WidgetKit"],
};
