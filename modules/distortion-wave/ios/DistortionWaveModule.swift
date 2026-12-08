import ExpoModulesCore

public class DistortionWaveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DistortionWave")

    /// The wave needs SwiftUI shaders (iOS 17) and a resolvable shader bundle.
    Constant("isSupported") { () -> Bool in
      if #available(iOS 17.0, *) { return DistortionWaveResources.bundle != nil }
      return false
    }

    View(DistortionWaveView.self) {
      Events("onFinish", "onError")

      Prop("before") { (view: DistortionWaveView, uri: String?) in view.setBefore(uri) }
      Prop("after") { (view: DistortionWaveView, uri: String?) in view.setAfter(uri) }
      Prop("revealed") { (view: DistortionWaveView, on: Bool) in view.setRevealed(on) }
      Prop("gentle") { (view: DistortionWaveView, on: Bool) in view.setGentle(on) }
      Prop("cornerRadius") { (view: DistortionWaveView, r: Double) in view.setCornerRadius(r) }
    }
  }
}
