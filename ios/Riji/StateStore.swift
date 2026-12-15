import Foundation
import Darwin

/// The live file and its private recovery files never enter system backup.
final class StateStore {
    static let maximumBytes = 16 * 1024 * 1024
    let directory: URL
    var stateURL: URL { directory.appendingPathComponent("training.json") }
    var previousURL: URL { directory.appendingPathComponent("before-replace.json") }
    var pendingURL: URL { directory.appendingPathComponent("before-replace.pending.json") }
    private enum Phase { case opening, idle, staged, awaitingPromotion }
    private var phase: Phase = .opening

    init(directory: URL) {
        self.directory = directory
    }

    static func applicationStore() throws -> StateStore {
        let base = try FileManager.default.url(for: .applicationSupportDirectory,
                                              in: .userDomainMask, appropriateFor: nil, create: true)
        return StateStore(directory: base.appendingPathComponent("Riji", isDirectory: true))
    }

    func load() throws -> String {
        try recoverInterruptedReplacement()
        guard FileManager.default.fileExists(atPath: stateURL.path) else { return "" }
        return try Self.readText(stateURL)
    }

    func save(_ text: String) throws {
        try recoverInterruptedReplacement()
        do {
            let bytes = Data(text.utf8)
            guard bytes.count <= Self.maximumBytes,
                  (try? JSONSerialization.jsonObject(with: bytes)) is [String: Any] else {
                throw StoreError.invalidData
            }
            try write(bytes, to: stateURL)
        } catch {
            if phase == .staged { discardCandidate() }
            throw error
        }
        if phase == .staged { promoteCandidate() }
    }

    // An interrupted replacement leaves its original bytes in pendingURL.
    // If the live atomic file has not changed, the old recovery file wins.
    // Only check the filesystem at first use, never on each ordinary save.
    private func recoverInterruptedReplacement() throws {
        guard phase == .opening else { return }
        guard FileManager.default.fileExists(atPath: pendingURL.path) else {
            phase = .idle
            return
        }
        let pending = try Self.readText(pendingURL)
        let current = try Self.readText(stateURL)
        if current.utf8.elementsEqual(pending.utf8) {
            try FileManager.default.removeItem(at: pendingURL)
            phase = .idle
        } else {
            promoteCandidate()
        }
    }

    private func discardCandidate() {
        do {
            try FileManager.default.removeItem(at: pendingURL)
            phase = .idle
        } catch {
            // Retry cleanup before any later write can change the live file.
            phase = .opening
        }
    }

    private func promoteCandidate() {
        // Same-directory rename atomically replaces the previous recovery file.
        // If it cannot be renamed, keep serving the verified candidate and
        // retry before staging another import. The live write already succeeded.
        phase = Darwin.rename(pendingURL.path, previousURL.path) == 0 ? .idle : .awaitingPromotion
    }

    func snapshot() -> Bool {
        do {
            try recoverInterruptedReplacement()
            if phase == .staged { return true }
            if phase == .awaitingPromotion { promoteCandidate() }
            guard phase == .idle else { return false }
            let current = try load()
            if current.isEmpty { return true }
            let bytes = Data(current.utf8)
            try write(bytes, to: pendingURL)
            phase = .staged
            guard try Data(contentsOf: pendingURL) == bytes else {
                discardCandidate()
                return false
            }
            return true
        } catch {
            if phase == .staged { discardCandidate() }
            return false
        }
    }

    func previous() -> String {
        try? recoverInterruptedReplacement()
        let url = phase == .staged || phase == .awaitingPromotion ? pendingURL : previousURL
        return (try? Self.readText(url)) ?? ""
    }

    private func write(_ bytes: Data, to url: URL) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var folder = directory
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        try bytes.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static func readText(_ url: URL) throws -> String {
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        var bytes = Data()
        while bytes.count <= maximumBytes {
            let count = min(64 * 1024, maximumBytes + 1 - bytes.count)
            guard let chunk = try file.read(upToCount: count), !chunk.isEmpty else { break }
            bytes.append(chunk)
        }
        guard bytes.count <= maximumBytes, let text = String(data: bytes, encoding: .utf8) else {
            throw StoreError.invalidData
        }
        return text
    }

    enum StoreError: LocalizedError {
        case invalidData
        var errorDescription: String? { "数据无效或超过 16 MiB，请检查备份文件" }
    }
}
