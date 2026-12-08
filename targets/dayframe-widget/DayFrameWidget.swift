import SwiftUI
import WidgetKit

private var useEnglish: Bool {
    let language = SharedKeychain.decode(String.self, "appLanguage") ?? Locale.preferredLanguages.first ?? "en"
    return !language.lowercased().hasPrefix("tr")
}

private struct Frame: TimelineEntry {
    let date: Date
    var title: String?
    /// The other person of a joint frame; shown whole, never truncated away.
    var peer: String?
    var image: UIImage?
}

/// Title and peer of a payload. Older apps wrote only "<title> · <peer> ile".
private func label(title: String, peer: String?) -> (title: String, peer: String?) {
    let trimmedTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
    if let peer = peer?.trimmingCharacters(in: .whitespacesAndNewlines), !peer.isEmpty {
        return (trimmedTitle, peer)
    }
    if trimmedTitle.hasSuffix(" ile"), let sep = trimmedTitle.range(of: " · ", options: .backwards),
       sep.upperBound <= trimmedTitle.index(trimmedTitle.endIndex, offsetBy: -4) {
        let name = trimmedTitle[sep.upperBound..<trimmedTitle.index(trimmedTitle.endIndex, offsetBy: -4)]
            .trimmingCharacters(in: .whitespaces)
        if !name.isEmpty {
            return (String(trimmedTitle[..<sep.lowerBound]).trimmingCharacters(in: .whitespaces), name)
        }
    }
    return (trimmedTitle, nil)
}

/// The app's latest frame ("latestFrame"): own, shared, event or drop frame.
private struct LocalFrame {
    let title: String
    let peer: String?
    let image: UIImage
    /// When that frame happened; nil for payloads of older app builds.
    let at: Date?

    static func read() -> LocalFrame? {
        guard let frame = SharedKeychain.decode(Snapshot.self, "latestFrame"),
              // Older builds wrote gifts here; gifts now come only from the feed.
              !(frame.frameId?.hasPrefix("gift:") ?? false),
              let bytes = Data(base64Encoded: frame.png), let image = UIImage(data: bytes)
        else { return nil }
        let parts = label(title: frame.title, peer: frame.peer)
        return LocalFrame(title: parts.title, peer: parts.peer, image: image, at: parseISODate(frame.at))
    }

    private struct Snapshot: Decodable {
        let title: String
        let png: String
        let peer: String?
        let frameId: String?
        let at: String?
    }
}

/// The newer of the app's frame and the received gift (a gift wins only when
/// it is newer than the frame, or the frame's time is unknown).
private func compose(local: LocalFrame?, gift: GiftRecord?) -> Frame {
    if let gift, let giftImage = gift.image, let giftAt = gift.date {
        let localIsNewer = local?.at.map { $0 >= giftAt } ?? false
        if !localIsNewer {
            return Frame(date: Date(), title: nil, peer: nil, image: giftImage)
        }
    }
    guard let local else { return Frame(date: Date()) }
    return Frame(date: Date(), title: local.title, peer: local.peer, image: local.image)
}

private struct Provider: TimelineProvider {
    /// Periodic refresh; WidgetKit may stretch it within the daily budget.
    static let refreshInterval: TimeInterval = 30 * 60

    func placeholder(in context: Context) -> Frame { Frame(date: Date()) }

    /// Snapshots never touch the network: what is stored on the device.
    func getSnapshot(in context: Context, completion: @escaping (Frame) -> Void) {
        completion(compose(local: LocalFrame.read(), gift: GiftStore.load(for: WidgetInstall.current())))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Frame>) -> Void) {
        Task {
            let (_, gift) = await GiftFeed.refresh()
            let entry = compose(local: LocalFrame.read(), gift: gift)
            completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(Self.refreshInterval))))
        }
    }
}

private struct FrameLabel: View {
    @Environment(\.widgetFamily) private var family
    let title: String
    let peer: String?

    var body: some View {
        if let peer {
            let withPeer = Text(verbatim: useEnglish ? "With \(peer)" : "\(peer) ile").font(.caption.bold()).lineLimit(3).minimumScaleFactor(0.6)
                .fixedSize(horizontal: false, vertical: true)
            if family == .systemSmall || title.isEmpty {
                // Small widget: the peer alone, whole, however long the title is.
                box(withPeer)
            } else {
                box(VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.caption2).lineLimit(1).truncationMode(.tail)
                    withPeer.layoutPriority(1)
                })
            }
        } else if !title.isEmpty {
            box(Text(title).font(.caption.bold()).lineLimit(2))
        }
        // No title and no peer (a gift): no label at all.
    }

    private func box<V: View>(_ content: V) -> some View {
        content.foregroundStyle(.black).padding(7)
            .background(.white.opacity(0.95), in: RoundedRectangle(cornerRadius: 8)).padding(8)
    }
}

/// iOS 26+ gets the same widget with a push handler (server pushes reload the
/// timeline); older systems the plain one. Same kind, so placed widgets stay.
@main
struct WidgetEntrypoint {
    @MainActor static func main() {
        if #available(iOS 26.0, *) {
            PushDayFrameWidget.main()
        } else {
            DayFrameWidget.main()
        }
    }
}

@available(iOS 26.0, *)
struct PushDayFrameWidget: Widget {
    var body: some WidgetConfiguration {
        DayFrameWidget().body.pushHandler(GiftPushHandler.self)
    }
}

struct DayFrameWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DayFrameWidget", provider: Provider()) { entry in
            ZStack(alignment: .bottomLeading) {
                if let image = entry.image {
                    GeometryReader { proxy in
                        Image(uiImage: image).interpolation(.none).resizable().aspectRatio(contentMode: .fill)
                            .frame(width: proxy.size.width, height: proxy.size.height).clipped()
                    }
                    FrameLabel(title: entry.title ?? "", peer: entry.peer)
                } else {
                    VStack(alignment: .leading, spacing: 7) {
                        Image(systemName: "square.grid.2x2.fill").foregroundStyle(.indigo)
                        Text(verbatim: useEnglish ? "Today’s frame" : "Günün karesi").font(.headline)
                        Text(verbatim: useEnglish ? "Complete your first task." : "İlk görevini tamamla.").font(.caption)
                    }.padding()
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .containerBackground(.background, for: .widget).widgetURL(URL(string: "dayframe://home"))
        }.contentMarginsDisabled().configurationDisplayName(Text(verbatim: useEnglish ? "Today’s frame" : "Günün karesi"))
            .description(Text(verbatim: useEnglish ? "See your latest completed task with your pixel character." : "Son tamamladığın görevi piksel karakterinle gör.")).supportedFamilies([.systemSmall, .systemMedium])
    }
}
