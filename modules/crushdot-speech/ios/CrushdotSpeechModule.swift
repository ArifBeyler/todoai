import AVFoundation
import ExpoModulesCore
import Speech
import UIKit

// Turkish and English dictation that never leaves the phone. Microphone buffers go from the
// AVAudioEngine tap straight into an SFSpeechRecognizer request that is forced to run
// on-device, so no audio is uploaded. Nothing here stores or logs audio or transcripts;
// text only reaches JS through the onResult event.
//
// All session state is touched on the main queue: JS entry points run there
// (runOnQueue(.main)), and recognizer callbacks and notifications hop to it.
// Each session gets a generation number so late callbacks from an old task, or a
// grace timer from an old stop, can never touch a newer session.

private let legacyLocale = "tr-TR"
/// How long to wait for the final result after the microphone stops.
private let finalGrace: TimeInterval = 3

private struct AudioSetup {
  let category: AVAudioSession.Category
  let mode: AVAudioSession.Mode
  let options: AVAudioSession.CategoryOptions
}

public final class CrushdotSpeechModule: Module {
  private var engine: AVAudioEngine?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var recognizer: SFSpeechRecognizer?
  private var generation = 0
  /// JS session id of the running session; nil when idle.
  private var activeId: Int?
  private var permissionId: Int?
  /// Set once the microphone was stopped on purpose; the session then only waits for the final text.
  private var stopReason: String?
  private var graceTimer: DispatchWorkItem?
  private var previousAudio: AudioSetup?
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("CrushdotSpeech")
    Events("onResult", "onEnd")

    OnCreate {
      DispatchQueue.main.async { self.observe() }
    }

    OnDestroy {
      DispatchQueue.main.async {
        for observer in self.observers { NotificationCenter.default.removeObserver(observer) }
        self.observers = []
        self.finish(reason: "cancelled", emit: false)
      }
    }

    /// Legacy JS bundles use Turkish. New ones select their session language explicitly.
    Function("isSupported") { () -> Bool in
      Self.isSupported(legacyLocale)
    }

    Function("isSupportedForLocale") { (locale: String) -> Bool in
      Self.isSupported(locale)
    }

    /// Current speech and microphone authorization. Never prompts.
    Function("permissionStatus") { () -> [String: String] in
      Self.permissions()
    }

    /// Asks for speech recognition first, then the microphone. Asks nothing when on-device
    /// recognition is unsupported, and skips the microphone prompt when speech was refused.
    AsyncFunction("requestPermissions") { (sessionId: Int) async -> [String: String] in
      await self.requestPermissions(sessionId, locale: legacyLocale)
    }

    AsyncFunction("requestPermissionsForLocale") { (sessionId: Int, locale: String) async -> [String: String] in
      await self.requestPermissions(sessionId, locale: locale)
    }

    /// Starts listening. Returns ["sessionId": id] or ["error": code]; never prompts.
    AsyncFunction("start") { (sessionId: Int) -> [String: Any] in
      self.start(sessionId, locale: legacyLocale)
    }.runOnQueue(.main)

    AsyncFunction("startForLocale") { (sessionId: Int, locale: String) -> [String: Any] in
      self.start(sessionId, locale: locale)
    }.runOnQueue(.main)

    /// Stops the microphone and waits briefly for the final transcript, then emits onEnd.
    /// Ignored unless `sessionId` is the running session, so a late call can't end a newer one.
    AsyncFunction("stop") { (sessionId: Int) -> Void in
      guard self.activeId == sessionId else { return }
      self.stop(reason: "stopped")
    }.runOnQueue(.main)

    /// Drops the session immediately: no final result, audio released at once.
    AsyncFunction("cancel") { (sessionId: Int) -> Void in
      if self.permissionId == sessionId { self.permissionId = nil }
      guard self.activeId == sessionId else { return }
      self.generation += 1
      self.finish(reason: "cancelled", emit: true)
    }.runOnQueue(.main)
  }

  // MARK: - Session

  private func start(_ id: Int, locale: String) -> [String: Any] {
    guard UIApplication.shared.applicationState != .background else { return ["error": "unavailable"] }
    finish(reason: "replaced", emit: true)

    guard Self.isSupported(locale), let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)) else {
      return ["error": "unsupported"]
    }
    guard SFSpeechRecognizer.authorizationStatus() == .authorized, Self.micStatus() == "granted" else {
      return ["error": "permission"]
    }
    guard recognizer.isAvailable else { return ["error": "unavailable"] }

    let session = AVAudioSession.sharedInstance()
    previousAudio = AudioSetup(category: session.category, mode: session.mode, options: session.categoryOptions)
    do {
      try session.setCategory(.record, mode: .measurement)
      try session.setActive(true)
    } catch {
      releaseAudioSession()
      return ["error": "audio"]
    }

    let request = SFSpeechAudioBufferRecognitionRequest()
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    request.taskHint = .dictation
    request.addsPunctuation = true

    let engine = AVAudioEngine()
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else {
      releaseAudioSession()
      return ["error": "audio"]
    }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
      request.append(buffer)
    }

    generation += 1
    let gen = generation
    self.engine = engine
    self.request = request
    self.recognizer = recognizer
    activeId = id
    stopReason = nil

    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      let text = result?.bestTranscription.formattedString
      let isFinal = result?.isFinal ?? false
      DispatchQueue.main.async {
        self?.handle(gen: gen, text: text, isFinal: isFinal, error: error)
      }
    }

    engine.prepare()
    do {
      try engine.start()
    } catch {
      finish(reason: "audio", emit: false)
      return ["error": "audio"]
    }
    return ["sessionId": id]
  }

  private func handle(gen: Int, text: String?, isFinal: Bool, error: Error?) {
    guard gen == generation, let id = activeId else { return }
    if let text, !text.isEmpty {
      sendEvent("onResult", ["sessionId": id, "text": text, "isFinal": isFinal])
    }
    if isFinal {
      finish(reason: stopReason ?? "final", emit: true)
    } else if let error {
      let kind = Self.kind(of: error)
      finish(reason: kind == "noSpeech" ? kind : (stopReason ?? kind), emit: true)
    }
  }

  private func stop(reason: String) {
    guard activeId != nil, stopReason == nil else { return }
    stopReason = reason
    releaseAudio()
    request?.endAudio()
    let gen = generation
    let timer = DispatchWorkItem { [weak self] in
      guard let self, gen == self.generation else { return }
      self.finish(reason: reason, emit: true)
    }
    graceTimer = timer
    DispatchQueue.main.asyncAfter(deadline: .now() + finalGrace, execute: timer)
  }

  /// Ends the session, frees the tap, engine, task and audio session. Safe to call repeatedly.
  private func finish(reason: String, emit: Bool) {
    guard let id = activeId else { return }
    activeId = nil
    generation += 1
    graceTimer?.cancel()
    graceTimer = nil
    releaseAudio()
    request?.endAudio()
    task?.cancel()
    task = nil
    request = nil
    recognizer = nil
    stopReason = nil
    if emit {
      sendEvent("onEnd", ["sessionId": id, "reason": reason])
    }
  }

  private func releaseAudio() {
    guard let engine else { return }
    self.engine = nil
    engine.inputNode.removeTap(onBus: 0)
    if engine.isRunning { engine.stop() }
    releaseAudioSession()
  }

  private func releaseAudioSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setActive(false, options: .notifyOthersOnDeactivation)
    if let previous = previousAudio {
      try? session.setCategory(previous.category, mode: previous.mode, options: previous.options)
    }
    previousAudio = nil
  }

  // MARK: - System events

  private func observe() {
    let center = NotificationCenter.default
    let session = AVAudioSession.sharedInstance()
    observers = [
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: session, queue: .main) { [weak self] note in
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
        self?.stop(reason: "interrupted")
      },
      center.addObserver(forName: AVAudioSession.routeChangeNotification, object: session, queue: .main) { [weak self] note in
        guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
        self?.stop(reason: "interrupted")
      },
      center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: session, queue: .main) { [weak self] _ in
        self?.finish(reason: "error", emit: true)
      },
      center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { [weak self] note in
        guard let self, let engine = self.engine, (note.object as AnyObject?) === engine else { return }
        self.stop(reason: "interrupted")
      },
      center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
        self?.permissionId = nil
        self?.stop(reason: "background")
      },
    ]
  }

  // MARK: - Capability and permissions

  private static func isSupported(_ locale: String) -> Bool {
    guard locale == "tr-TR" || locale == "en-US" else { return false }
    return SFSpeechRecognizer(locale: Locale(identifier: locale))?.supportsOnDeviceRecognition == true
  }

  private func requestPermissions(_ sessionId: Int, locale: String) async -> [String: String] {
    guard Self.isSupported(locale) else { return Self.permissions() }
    await MainActor.run { self.permissionId = sessionId }
    if SFSpeechRecognizer.authorizationStatus() == .notDetermined {
      await Self.requestSpeech()
    }
    let stillRequested = await MainActor.run { self.permissionId == sessionId }
    guard stillRequested, SFSpeechRecognizer.authorizationStatus() == .authorized else { return Self.permissions() }
    if Self.micStatus() == "undetermined" {
      await Self.requestMic()
    }
    await MainActor.run { if self.permissionId == sessionId { self.permissionId = nil } }
    return Self.permissions()
  }

  private static func permissions() -> [String: String] {
    ["speech": speechStatus(), "microphone": micStatus()]
  }

  private static func speechStatus() -> String {
    switch SFSpeechRecognizer.authorizationStatus() {
    case .authorized: return "granted"
    case .denied: return "denied"
    case .restricted: return "restricted"
    default: return "undetermined"
    }
  }

  private static func micStatus() -> String {
    if #available(iOS 17.0, *) {
      switch AVAudioApplication.shared.recordPermission {
      case .granted: return "granted"
      case .denied: return "denied"
      default: return "undetermined"
      }
    }
    switch AVAudioSession.sharedInstance().recordPermission {
    case .granted: return "granted"
    case .denied: return "denied"
    default: return "undetermined"
    }
  }

  private static func requestSpeech() async {
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      SFSpeechRecognizer.requestAuthorization { _ in done.resume() }
    }
  }

  private static func requestMic() async {
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      if #available(iOS 17.0, *) {
        AVAudioApplication.requestRecordPermission { _ in done.resume() }
      } else {
        AVAudioSession.sharedInstance().requestRecordPermission { _ in done.resume() }
      }
    }
  }

  /// Maps recognizer errors to stable codes without inspecting or logging any text.
  private static func kind(of error: Error) -> String {
    let error = error as NSError
    if error.domain == "kAFAssistantErrorDomain" {
      switch error.code {
      case 203, 1110: return "noSpeech"
      case 216, 301: return "cancelled"
      default: break
      }
    }
    return "error"
  }
}
