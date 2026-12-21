import UIKit
import WebKit
import UniformTypeIdentifiers
import UserNotifications
import AVFoundation
import ImageIO

final class TrainingViewController: UIViewController, WKUIDelegate, WKNavigationDelegate, UIDocumentPickerDelegate {
    private(set) var webView: WKWebView!
    private let store: Result<StateStore, Error>
    private var exportURL: URL?
    private var exportKind: DocumentKind?
    private var restGeneration = UUID()
    private lazy var chime: AVAudioPlayer? = Self.makeChime()
    private var importing = false
    private var light = false
    private let assetRoot = Bundle.main.url(forResource: "assets", withExtension: nil)!
    private var pageURL: URL { assetRoot.appendingPathComponent("index.html") }

    private enum DocumentKind {
        case backup, raw, journey, poster
        var file: (prefix: String, suffix: String, message: String) {
            switch self {
            case .backup: return ("日跻备份", "json", "备份已保存")
            case .raw: return ("日跻原始数据", "txt", "原始数据已保存")
            case .journey: return ("日跻训练长卷", "svg", "长卷图片已保存")
            case .poster: return ("日跻训练海报", "png", "训练海报已保存")
            }
        }
    }

    init(store: Result<StateStore, Error> = Result { try StateStore.applicationStore() }) {
        self.store = store
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("Use init(store:)") }
    override var preferredStatusBarStyle: UIStatusBarStyle { light ? .darkContent : .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let configuration = WKWebViewConfiguration()
        // No browser database/cookies or cloud-backed web storage.
        configuration.websiteDataStore = .nonPersistent()
        let bridgeURL = Bundle.main.url(forResource: "native-bridge", withExtension: "js")!
        guard let bridge = try? String(contentsOf: bridgeURL, encoding: .utf8) else {
            showFailure("应用资源缺失，请重新安装同签名版本")
            return
        }
        configuration.userContentController.addUserScript(
            WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
        ])
        applyTheme(false)
        NotificationCenter.default.addObserver(self, selector: #selector(pauseAnimation),
                                               name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(notifySystemTheme),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
        // Defence in depth alongside the shared page CSP and navigation allowlist.
        let rules = """
        [
          {"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},
          {"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}},
          {"trigger":{"url-filter":"^ftp://"},"action":{"type":"block"}}
        ]
        """
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "RijiOffline", encodedContentRuleList: rules) {
            [weak self] list, error in
            guard let self = self else { return }
            guard let list = list, error == nil else {
                self.showFailure("离线保护加载失败，请重新打开 App")
                return
            }
            configuration.userContentController.add(list)
            self.webView.loadFileURL(self.pageURL, allowingReadAccessTo: self.assetRoot)
        }
    }

    private func showFailure(_ text: String) {
        let label = UILabel()
        label.text = text
        label.numberOfLines = 0
        label.textColor = .white
        label.textAlignment = .center
        label.frame = view.bounds.insetBy(dx: 24, dy: 80)
        label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.backgroundColor = UIColor(red: 40/255, green: 39/255, blue: 44/255, alpha: 1)
        view.addSubview(label)
    }

    private func isLocalPage(_ url: URL?) -> Bool {
        guard let url = url, url.isFileURL else { return false }
        return url.standardizedFileURL.path == pageURL.standardizedFileURL.path
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.targetFrame?.isMainFrame == true &&
                        isLocalPage(navigationAction.request.url) ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        guard prompt == "__RIJI_NATIVE__", frame.isMainFrame, isLocalPage(frame.request.url),
              let bytes = defaultText?.data(using: .utf8),
              let request = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any],
              let method = request["method"] as? String else {
            completionHandler(nil)
            return
        }
        do {
            let value = try handle(method: method, value: request["value"])
            completionHandler(reply(["ok": true, "value": value ?? NSNull()]))
        } catch {
            completionHandler(reply(["ok": false, "error": "本地文件操作失败：\(error.localizedDescription)"]))
        }
    }

    private func reply(_ value: [String: Any]) -> String {
        String(data: try! JSONSerialization.data(withJSONObject: value), encoding: .utf8)!
    }

    private func handle(method: String, value: Any?) throws -> Any? {
        switch method {
        case "load": return try store.get().load()
        case "snapshot": return (try? store.get().snapshot()) ?? false
        case "previous": return (try? store.get().previous()) ?? ""
        case "motionData":
            guard let path = value as? String,
                  path.range(of: #"^animations/[0-9]{2,3}-[a-z0-9_-]+/animation\.webp$"#,
                             options: .regularExpression) != nil,
                  let data = try? Data(contentsOf: assetRoot.appendingPathComponent(path)),
                  data.count <= 2 * 1024 * 1024 else { return "" }
            return data.base64EncodedString()
        case "save":
            try store.get().save(value as? String ?? "")
            return true
        case "systemLight":
            let style = view.window?.traitCollection.userInterfaceStyle ?? traitCollection.userInterfaceStyle
            return style != .dark
        case "setTheme":
            applyTheme(value as? Bool ?? false)
        case "feedback":
            guard let flags = value as? [String: Bool] else { throw StateStore.StoreError.invalidData }
            if UIApplication.shared.applicationState == .active {
                if flags["vibrate"] == true { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
                if flags["sound"] == true { chime?.currentTime = 0; chime?.play() }
            }
        case "scheduleRest":
            guard let millis = value as? Double, millis.isFinite else { throw StateStore.StoreError.invalidData }
            scheduleRest(deadline: Date(timeIntervalSince1970: millis / 1000))
        case "exportBackup", "exportJourney", "exportRaw":
            guard let text = value as? String, !text.isEmpty, text.utf8.count <= StateStore.maximumBytes else {
                throw StateStore.StoreError.invalidData
            }
            let kind: DocumentKind = method == "exportJourney" ? .journey : method == "exportRaw" ? .raw : .backup
            DispatchQueue.main.async { [weak self] in self?.exportDocument(Data(text.utf8), kind: kind) }
        case "exportPoster":
            guard let options = value as? [String: Any], let png = options["png"] as? String,
                  let share = options["share"] as? Bool, let bytes = Self.posterData(png) else {
                throw StateStore.StoreError.invalidData
            }
            DispatchQueue.main.async { [weak self] in self?.exportDocument(bytes, kind: .poster, share: share) }
        case "importBackup":
            DispatchQueue.main.async { [weak self] in self?.importBackup() }
        default: throw StateStore.StoreError.invalidData
        }
        return nil
    }

    static func posterData(_ base64: String) -> Data? {
        guard base64.utf8.count <= 4 * ((StateStore.maximumBytes + 2) / 3),
              let data = Data(base64Encoded: base64), data.count <= StateStore.maximumBytes,
              data.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]),
              data.suffix(8).elementsEqual([73, 69, 78, 68, 174, 66, 96, 130]),
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              CGImageSourceGetStatus(source) == .statusComplete,
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let width = properties[kCGImagePropertyPixelWidth] as? Int,
              let height = properties[kCGImagePropertyPixelHeight] as? Int,
              height > 0, width > 0, width <= 16_000_000 / height else { return nil }
        return data
    }

    // A short, softly tapered tone, generated in memory. Ambient audio respects
    // the mute switch and can coexist with music playing in another app.
    private static func makeChime() -> AVAudioPlayer? {
        let rate = 22_050
        let frames = rate / 8
        var wav = Data()
        func tag(_ text: String) { wav.append(contentsOf: text.utf8) }
        func word<T: FixedWidthInteger>(_ value: T) {
            var little = value.littleEndian
            withUnsafeBytes(of: &little) { wav.append(contentsOf: $0) }
        }
        tag("RIFF"); word(UInt32(36 + frames * 2)); tag("WAVEfmt ")
        word(UInt32(16)); word(UInt16(1)); word(UInt16(1))
        word(UInt32(rate)); word(UInt32(rate * 2)); word(UInt16(2)); word(UInt16(16))
        tag("data"); word(UInt32(frames * 2))
        for i in 0..<frames {
            let envelope = sin(Double.pi * Double(i) / Double(frames))
            word(Int16(8500 * envelope * sin(2 * Double.pi * 880 * Double(i) / Double(rate))))
        }
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        return try? AVAudioPlayer(data: wav)
    }

    private func scheduleRest(deadline: Date) {
        let id = "riji-rest"
        let generation = UUID()
        restGeneration = generation
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [id])
        center.removeDeliveredNotifications(withIdentifiers: [id])
        guard deadline.timeIntervalSinceNow > 0 else { return }
        center.requestAuthorization(options: [.alert, .sound]) { [weak self] granted, _ in
            DispatchQueue.main.async {
                guard let self = self, generation == self.restGeneration else { return }
                guard granted else {
                    self.callback("nativeMessage", text: "未允许通知，休息计时仍可在应用内查看")
                    return
                }
                let remaining = deadline.timeIntervalSinceNow
                guard remaining > 0 else { return }
                let content = UNMutableNotificationContent()
                content.title = "组间休息结束"
                content.body = "轻触返回日跻"
                content.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: remaining, repeats: false)
                center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger)) {
                    [weak self] error in
                    if error != nil {
                        DispatchQueue.main.async {
                            guard self?.restGeneration == generation else { return }
                            self?.callback("nativeMessage", text: "休息提醒设置失败，请在应用内查看计时")
                        }
                    }
                }
            }
        }
    }

    private func applyTheme(_ isLight: Bool) {
        light = isLight
        // Keep inherited system traits separate from the user's page palette.
        view.backgroundColor = isLight ? UIColor(red: 246/255, green: 247/255, blue: 246/255, alpha: 1)
            : UIColor(red: 20/255, green: 23/255, blue: 22/255, alpha: 1)
        webView?.backgroundColor = view.backgroundColor
        setNeedsStatusBarAppearanceUpdate()
    }

    override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        if previousTraitCollection?.userInterfaceStyle != traitCollection.userInterfaceStyle {
            notifySystemTheme()
        }
    }

    @objc private func notifySystemTheme() {
        webView?.evaluateJavaScript("window.systemThemeChanged?.()", completionHandler: nil)
    }

    @objc private func pauseAnimation() {
        webView?.evaluateJavaScript("window.pauseExerciseAnimation && window.pauseExerciseAnimation()", completionHandler: nil)
    }

    private func callback(_ name: String, text: String) {
        // JSON-encode arguments; avoid interpolating backup text as JavaScript.
        // The classic API also avoids WebKit bug 293831 on the iOS 18.5 simulator.
        let bytes = try! JSONSerialization.data(withJSONObject: [name, text])
        let arguments = String(data: bytes, encoding: .utf8)!
        webView.evaluateJavaScript("((args) => window[args[0]](args[1]))(\(arguments))", completionHandler: nil)
    }

    private func exportDocument(_ bytes: Data, kind: DocumentKind, share: Bool = false) {
        guard presentedViewController == nil else {
            callback("nativeMessage", text: "请先关闭当前系统窗口，再试一次")
            return
        }
        clearExport()
        do {
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let formatter = DateFormatter()
            formatter.dateFormat = "yyyy-MM-dd"
            formatter.locale = Locale(identifier: "en_US_POSIX")
            let file = kind.file
            let url = folder.appendingPathComponent("\(file.prefix)-\(formatter.string(from: Date())).\(file.suffix)")
            exportKind = kind
            exportURL = url
            try bytes.write(to: url, options: [.atomic, .completeFileProtection])
            if share {
                let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                sheet.popoverPresentationController?.sourceView = view
                sheet.popoverPresentationController?.sourceRect = CGRect(
                    x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                sheet.completionWithItemsHandler = { [weak self] _, _, _, error in
                    guard let self = self, self.exportURL == url else { return }
                    self.clearExport()
                    if error != nil { self.callback("nativeMessage", text: "分享失败，请先保存海报") }
                }
                present(sheet, animated: true)
                return
            }
            let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
            picker.delegate = self
            importing = false
            present(picker, animated: true)
        } catch {
            clearExport()
            callback("nativeMessage", text: "导出失败，请检查可用存储空间")
        }
    }

    private func importBackup() {
        guard presentedViewController == nil else { return }
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json, .data], asCopy: true)
        picker.allowsMultipleSelection = false
        picker.delegate = self
        importing = true
        present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        defer { clearExport() }
        guard let url = urls.first else { return }
        if importing {
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                callback("receiveImport", text: try StateStore.readText(url))
            } catch {
                callback("nativeMessage", text: "无法读取备份，请选择不超过 16 MiB 的 UTF-8 JSON 文件")
            }
        } else if let kind = exportKind {
            if kind == .backup { webView.evaluateJavaScript("window.backupSaved?.()", completionHandler: nil) }
            callback("nativeMessage", text: kind.file.message)
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { clearExport() }

    private func clearExport() {
        if let url = exportURL { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
        exportURL = nil
        exportKind = nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.loadFileURL(pageURL, allowingReadAccessTo: assetRoot)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        clearExport()
    }
}
