import ExpoModulesCore
import WidgetKit

/// Lets JS ask WidgetKit to redraw right after the shared keychain item
/// ("latestFrame") was written or removed, instead of waiting for the next
/// timeline refresh or the app going to the background. Lives in this pod only
/// because it is already linked into the app; it has no tie to the wave view.
public class DayFrameWidgetCenterModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DayFrameWidgetCenter")

    // WidgetKit may already have issued the token before a TestFlight upgrade
    // or an account switch. Ask for its current value as well as listening
    // for token changes in the extension.
    AsyncFunction("currentWidgetPushToken") { () async -> String? in
      guard #available(iOS 26.0, *),
            let token = await WidgetCenter.shared.currentPushInfo?.token else { return nil }
      return token.map { String(format: "%02x", $0) }.joined()
    }

    Function("reloadTimelines") { (kind: String) in
      WidgetCenter.shared.reloadTimelines(ofKind: kind)
    }
  }
}
