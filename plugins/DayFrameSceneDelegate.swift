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
    app.reactNativeFactory?.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)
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
