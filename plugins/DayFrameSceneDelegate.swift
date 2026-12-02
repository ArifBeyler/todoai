import WidgetKit

final class DayFrameSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let windowScene = scene as? UIWindowScene,
          let app = UIApplication.shared.delegate as? AppDelegate else { return }
    var launchOptions = app.pendingLaunchOptions ?? [:]
    if let context = options.urlContexts.first { launchOptions[.url] = context.url }
    if let activity = options.userActivities.first {
      launchOptions[.userActivityDictionary] = ["UIApplicationLaunchOptionsUserActivityKey": activity]
    }
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    app.window = window
    // Same dark as the launch screen and the JS dot splash, so no white flash
    // while the bundle loads.
    let canvas = UIColor(red: 13 / 255, green: 15 / 255, blue: 19 / 255, alpha: 1)
    window.backgroundColor = canvas
    app.reactNativeFactory?.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)
    window.rootViewController?.view.backgroundColor = canvas
    app.pendingLaunchOptions = nil
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    WidgetCenter.shared.reloadTimelines(ofKind: "DayFrameWidget")
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    guard let app = UIApplication.shared.delegate as? AppDelegate else { return }
    for context in contexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [.openInPlace: context.options.openInPlace]
      options[.sourceApplication] = context.options.sourceApplication
      _ = app.application(.shared, open: context.url, options: options)
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    guard let app = UIApplication.shared.delegate as? AppDelegate else { return }
    _ = app.application(.shared, continue: userActivity, restorationHandler: { _ in })
  }
}
