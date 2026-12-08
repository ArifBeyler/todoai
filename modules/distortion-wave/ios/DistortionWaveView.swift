import ExpoModulesCore
import SwiftUI
import UIKit

/// State shared between the React props and the SwiftUI stage.
final class DistortionWaveModel: ObservableObject {
  @Published var before: UIImage?
  @Published var after: UIImage?
  @Published var gentle = false
  @Published var revealed = false
  @Published var cornerRadius: Double = 28
}

/// Hosts the wave: the finest photo mosaic carried into the finished pixel art.
final class DistortionWaveView: ExpoView {
  let onFinish = EventDispatcher()
  let onError = EventDispatcher()

  private let model = DistortionWaveModel()
  private var host: UIViewController?
  private var beforeUri: String?
  private var afterUri: String?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .clear
    if #available(iOS 17.0, *) {
      let root = WaveRoot(model: model) { [weak self] in self?.onFinish([:]) }
      let controller = UIHostingController(rootView: root)
      controller.view.backgroundColor = .clear
      addSubview(controller.view)
      host = controller
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }

  func setBefore(_ uri: String?) {
    guard uri != beforeUri else { return }
    beforeUri = uri
    load(uri) { [weak self] image in
      guard let self, self.beforeUri == uri else { return }
      self.model.before = image
    }
  }

  func setAfter(_ uri: String?) {
    guard uri != afterUri else { return }
    afterUri = uri
    load(uri) { [weak self] image in
      guard let self, self.afterUri == uri else { return }
      self.model.after = image
    }
  }

  func setGentle(_ on: Bool) { model.gentle = on }
  func setRevealed(_ on: Bool) { model.revealed = on }
  func setCornerRadius(_ r: Double) { model.cornerRadius = r }

  private func load(_ uri: String?, done: @escaping (UIImage?) -> Void) {
    guard let uri, !uri.isEmpty else { return done(nil) }
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      var data: Data?
      if uri.hasPrefix("data:"), let comma = uri.firstIndex(of: ",") {
        data = Data(base64Encoded: String(uri[uri.index(after: comma)...]))
      } else if let url = URL(string: uri) {
        data = try? Data(contentsOf: url)
      }
      let image = data.flatMap(UIImage.init(data:))
      DispatchQueue.main.async {
        if image == nil { self?.onError(["uri": String(uri.prefix(40))]) }
        done(image)
      }
    }
  }
}

@available(iOS 17.0, *)
private struct WaveRoot: View {
  @ObservedObject var model: DistortionWaveModel
  let finished: () -> Void
  @State private var go = false

  private var ready: Bool { model.before != nil && model.after != nil }

  var body: some View {
    GeometryReader { geo in
      if ready {
        DistortionWave(
          isRevealed: go,
          source: CGRect(x: geo.size.width / 2 - 22, y: geo.size.height / 2 - 22, width: 44, height: 44),
          style: style(for: geo.size),
          onFinish: { if go { finished() } }
        ) {
          picture(model.before)
        } revealed: {
          picture(model.after)
        }
      } else if let before = model.before {
        picture(before)
      }
    }
    .ignoresSafeArea()
    .task(id: ready && model.revealed) {
      guard ready && model.revealed else { go = false; return }
      // Let the wave draw once out of sight (its shader warm-up) before it runs.
      try? await Task.sleep(for: .milliseconds(220))
      guard !Task.isCancelled else { return }
      go = true
    }
  }

  private func picture(_ image: UIImage?) -> some View {
    Color.black.overlay {
      if let image {
        Image(uiImage: image)
          .resizable()
          .interpolation(.none)
          .aspectRatio(contentMode: .fill)
      }
    }
    .clipped()
  }

  /// The kit is tuned for a full screen; a card-sized frame wants it smaller and quicker.
  private func style(for size: CGSize) -> DistortionWaveStyle {
    var s = DistortionWaveStyle.center
    let k = max(0.45, min(1, max(size.width, size.height) / 430))
    s.anticipation = 0.32
    s.travel = 1.5
    s.rimFade = 1.7
    s.hairlineFade = 1.6
    s.hairlineLinger = 0.3
    s.particleLife = 1.4
    s.pull *= k
    s.inhale *= k
    s.amplitude *= k
    s.lensWidth *= k
    s.swell *= k
    s.blur *= k
    s.blurAhead *= k
    s.blurBehind *= k
    s.lead *= k
    s.tail *= k
    s.rimWidth *= k
    s.particleReach *= k
    s.particleGap *= k
    s.particleCount = 40
    s.cornerRadius = model.cornerRadius
    if model.gentle {
      s.travel = 2.2
      s.returnSpeed = 1
      s.easing = DistortionWaveEasing(0.35, 0.12, 0.45, 1)
      s.lensWidth *= 1.4
      s.amplitude *= 0.55
    }
    s.palette = .green
    return s
  }
}
