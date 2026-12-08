import Foundation
import Security
import UIKit
import WidgetKit

// The widget's own gift fetch, independent of the app process.
// Server: supabase/migrations/20261221_widget_background.sql (widget_feed,
// set_widget_push_token), called with the public anon key and the scoped
// installation secret the app stored in "widgetInstall" (src/pixel/widgetInstallation.ts).
// No Supabase session or token is ever read here.

// MARK: - Shared keychain (same attributes as expo-secure-store)

enum SharedKeychain {
    /// expo-secure-store appends ":no-auth" to the service for items without biometrics.
    private static let service = "DayFrameWidget:no-auth"

    private static func base(_ key: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: Data(key.utf8),
        ]
    }

    static func read(_ key: String) -> Data? {
        var query = base(key)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess else { return nil }
        return result as? Data
    }

    @discardableResult
    static func write(_ key: String, _ data: Data) -> Bool {
        let status = SecItemUpdate(base(key) as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecSuccess { return true }
        guard status == errSecItemNotFound else { return false }
        var item = base(key)
        item[kSecAttrGeneric as String] = Data(key.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        item[kSecValueData as String] = data
        return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
    }

    static func delete(_ key: String) {
        SecItemDelete(base(key) as CFDictionary)
    }

    static func decode<T: Decodable>(_ type: T.Type, _ key: String) -> T? {
        read(key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }
}

// MARK: - Installation (written by the app)

struct WidgetInstall: Decodable {
    let v: Int
    let id: String
    let secret: String
    let owner: String
    let url: String
    let anonKey: String

    static func current() -> WidgetInstall? {
        guard let install = SharedKeychain.decode(WidgetInstall.self, "widgetInstall"), install.v == 1,
              !install.secret.isEmpty, !install.anonKey.isEmpty,
              let url = URL(string: install.url), url.scheme == "https" || url.scheme == "http"
        else { return nil }
        return install
    }

    func rpc(_ name: String, _ body: [String: Any?]) -> URLRequest? {
        guard let url = URL(string: "\(url)/rest/v1/rpc/\(name)"),
              let json = try? JSONSerialization.data(withJSONObject: body.mapValues { $0 ?? NSNull() })
        else { return nil }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
        request.httpMethod = "POST"
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(anonKey)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = json
        return request
    }
}

let widgetSession: URLSession = {
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 12
    config.timeoutIntervalForResource = 15
    config.waitsForConnectivity = false
    return URLSession(configuration: config)
}()

func parseISODate(_ s: String?) -> Date? {
    guard let s else { return nil }
    let fractional = ISO8601DateFormatter()
    fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let d = fractional.date(from: s) { return d }
    return ISO8601DateFormatter().date(from: s)
}

// MARK: - Gift (last answer per installation, kept offline)

struct GiftRecord: Codable, Equatable {
    static let presets: Set<String> = ["couple", "cafe"]
    let id: String
    let preset: String
    let createdAt: String

    var date: Date? { parseISODate(createdAt) }
    /// Bundled 360 px picture (Assets.xcassets), same as the app's preset.
    var image: UIImage? { UIImage(named: "gift-\(preset)") }
}

private struct GiftCache: Codable {
    var v = 1
    let install: String
    let gift: GiftRecord?
    let checkedAt: String
}

enum GiftStore {
    private static let key = "widgetGift"

    /// The last definite answer, only if it belongs to the current installation.
    static func load(for install: WidgetInstall?) -> GiftRecord? {
        guard let install, let cache = SharedKeychain.decode(GiftCache.self, key),
              cache.v == 1, cache.install == install.id
        else { return nil }
        return cache.gift
    }

    static func save(_ gift: GiftRecord?, for install: WidgetInstall) {
        let cache = GiftCache(install: install.id, gift: gift,
                              checkedAt: ISO8601DateFormatter().string(from: Date()))
        if let data = try? JSONEncoder().encode(cache) { SharedKeychain.write(key, data) }
    }

    static func clear() { SharedKeychain.delete(key) }
}

enum FeedAnswer {
    /// Definite: this is the newest gift (or none / opted out).
    case gift(GiftRecord?)
    /// Definite: the installation is unknown or its owner no longer qualifies.
    case revoked
    /// Offline, timeout, server error, unexpected shape: keep what is stored.
    case failed
}

enum GiftFeed {
    static func fetch(_ install: WidgetInstall) async -> FeedAnswer {
        guard let request = install.rpc("widget_feed", ["p_secret": install.secret]),
              let (data, response) = try? await widgetSession.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let status = body["status"] as? String
        else { return .failed }
        switch status {
        case "revoked":
            return .revoked
        case "ok":
            if body["gift"] == nil || body["gift"] is NSNull { return .gift(nil) }
            guard let g = body["gift"] as? [String: Any], let id = g["id"] as? String, !id.isEmpty,
                  let preset = g["preset"] as? String, let createdAt = g["created_at"] as? String,
                  parseISODate(createdAt) != nil
            else { return .failed }
            // A newer preset this build does not bundle: nothing to show for it.
            guard GiftRecord.presets.contains(preset) else { return .gift(nil) }
            return .gift(GiftRecord(id: id, preset: preset, createdAt: createdAt))
        default:
            return .failed
        }
    }

    /// Fetches and stores the answer; returns the gift to consider now.
    static func refresh() async -> (install: WidgetInstall?, gift: GiftRecord?) {
        guard let install = WidgetInstall.current() else {
            GiftStore.clear()
            return (nil, nil)
        }
        switch await fetch(install) {
        case .gift(let gift): GiftStore.save(gift, for: install)
        case .revoked: GiftStore.clear()
        case .failed: break
        }
        if #available(iOS 26.0, *), let info = await WidgetCenter.shared.currentPushInfo {
            WidgetPush.tokenChanged(info.token)
        }
        await WidgetPush.flush(install)
        // Re-read: the app may have rotated the installation meanwhile.
        let now = WidgetInstall.current()
        return (now, GiftStore.load(for: now))
    }
}

// MARK: - iOS 26 widget push token (same scoped registration)

private struct PushState: Codable {
    let token: String?
    let environment: String
    var sentTo: String?
}

enum WidgetPush {
    private static let key = "widgetPush"

    /// 'sandbox' for development-signed builds (embedded profile says so), else 'production'.
    static let environment: String = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let text = String(data: data, encoding: .isoLatin1),
              let r = text.range(of: "<key>aps-environment</key>")
        else { return "production" }
        return text[r.upperBound...].prefix(120).contains("<string>development</string>") ? "sandbox" : "production"
    }()

    static func tokenChanged(_ token: Data?) {
        let hex = token.map { $0.map { String(format: "%02x", $0) }.joined() }
        if let previous = SharedKeychain.decode(PushState.self, key),
           previous.token == hex, previous.environment == environment { return }
        let state = PushState(token: hex, environment: environment, sentTo: nil)
        if let data = try? JSONEncoder().encode(state) { SharedKeychain.write(key, data) }
    }

    /// Uploads the stored token to the current installation once.
    static func flush(_ install: WidgetInstall?) async {
        guard let install, let state = SharedKeychain.decode(PushState.self, key),
              state.sentTo != install.id,
              let request = install.rpc("set_widget_push_token", [
                  "p_secret": install.secret,
                  "p_token": state.token,
                  "p_environment": state.token == nil ? nil : state.environment,
              ]),
              let (data, response) = try? await widgetSession.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              body["status"] as? String == "ok"
        else { return }
        // Only mark sent if the token did not change while uploading.
        guard var latest = SharedKeychain.decode(PushState.self, key), latest.token == state.token else { return }
        latest.sentTo = install.id
        if let data = try? JSONEncoder().encode(latest) { SharedKeychain.write(key, data) }
    }
}

@available(iOS 26.0, *)
struct GiftPushHandler: WidgetPushHandler {
    init() {}

    func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
        // No widget placed: clear the token server-side so no pushes are sent.
        WidgetPush.tokenChanged(widgets.isEmpty ? nil : pushInfo.token)
        Task { await WidgetPush.flush(WidgetInstall.current()) }
    }
}
