import SwiftUI
import WidgetKit
import Security

private struct Frame: TimelineEntry {
    let date: Date
    var title: String?
    var image: UIImage?
}

private struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Frame { Frame(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (Frame) -> Void) { completion(read()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Frame>) -> Void) {
        completion(Timeline(entries: [read()], policy: .after(Date().addingTimeInterval(1800))))
    }
    func read() -> Frame {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "DayFrameWidget:no-auth",
            kSecAttrAccount as String: Data("latestFrame".utf8),
            kSecReturnData as String: true,
        ]
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data,
              let frame = try? JSONDecoder().decode(Snapshot.self, from: data),
              let bytes = Data(base64Encoded: frame.png), let image = UIImage(data: bytes)
        else { return Frame(date: Date()) }
        return Frame(date: Date(), title: frame.title, image: image)
    }
    private struct Snapshot: Decodable { let title: String; let png: String }
}

@main
struct DayFrameWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DayFrameWidget", provider: Provider()) { entry in
            ZStack(alignment: .bottomLeading) {
                if let image = entry.image {
                    GeometryReader { proxy in
                        Image(uiImage: image).interpolation(.none).resizable().aspectRatio(contentMode: .fill)
                            .frame(width: proxy.size.width, height: proxy.size.height).clipped()
                    }
                    Text(entry.title ?? "").font(.caption.bold()).lineLimit(2).foregroundStyle(.black)
                        .padding(7).background(.white.opacity(0.95), in: RoundedRectangle(cornerRadius: 8)).padding(8)
                } else {
                    VStack(alignment: .leading, spacing: 7) {
                        Image(systemName: "square.grid.2x2.fill").foregroundStyle(.indigo)
                        Text("Günün karesi").font(.headline)
                        Text("İlk görevini tamamla.").font(.caption)
                    }.padding()
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .containerBackground(.background, for: .widget).widgetURL(URL(string: "dayframe://home"))
        }.contentMarginsDisabled().configurationDisplayName("Günün karesi")
            .description("Son tamamladığın görevi piksel karakterinle gör.").supportedFamilies([.systemSmall, .systemMedium])
    }
}
