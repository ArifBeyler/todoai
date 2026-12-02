import Foundation

/// Finds the pod's shader bundle. The vendored kit used SwiftPM's `.module`,
/// which doesn't exist under CocoaPods.
enum DistortionWaveResources {
  private final class Anchor {}

  static let resolved: Bundle? = {
    for host in [Bundle(for: Anchor.self), Bundle.main] {
      if let url = host.url(forResource: "DistortionWaveShaders", withExtension: "bundle"),
         let bundle = Bundle(url: url),
         bundle.url(forResource: "default", withExtension: "metallib") != nil {
        return bundle
      }
    }
    return nil
  }()

  static var bundle: Bundle { resolved ?? .main }
}
