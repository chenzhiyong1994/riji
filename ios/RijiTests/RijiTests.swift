import XCTest
import WebKit
import UIKit
@testable import Riji

@MainActor
final class RijiTests: XCTestCase {
    private var folder: URL!
    private var window: UIWindow!
    private var controller: TrainingViewController!
    private var originalController: UIViewController?

    override func setUp() async throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        window = try XCTUnwrap((UIApplication.shared.delegate as? AppDelegate)?.window)
        originalController = window.rootViewController
        try await reopen()
    }

    override func tearDown() async throws {
        await dismissPicker()
        window.rootViewController = originalController
        originalController = nil
        controller = nil
        window = nil
        try? FileManager.default.removeItem(at: folder)
    }

    private func reopen() async throws {
        controller = TrainingViewController(store: .success(StateStore(directory: folder)))
        window.rootViewController = controller
        window.makeKeyAndVisible()
        for _ in 0..<100 {
            if (try? await js("typeof window.handleBack === 'function'")) as? Bool == true {
                _ = try await js("document.querySelector('#welcome')?.click(); true")
                return
            }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        XCTFail("Offline app did not load")
        throw StateStore.StoreError.invalidData
    }

    private func js(_ source: String) async throws -> Any? {
        try await withCheckedThrowingContinuation { continuation in
            controller.webView.evaluateJavaScript(source) { value, error in
                if let error = error { continuation.resume(throwing: error) }
                else { continuation.resume(returning: value) }
            }
        }
    }

    private func click(_ selector: String) async throws {
        _ = try await js("document.querySelector('\(selector)').click(); true")
    }

    private func waitForPicker() async throws -> UIDocumentPickerViewController {
        for _ in 0..<100 {
            if let picker = controller.presentedViewController as? UIDocumentPickerViewController,
               !picker.isBeingPresented { return picker }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        let message = try await js("document.querySelector('#toast').textContent")
        XCTFail("File picker not presented. Presented: \(String(describing: controller.presentedViewController)); toast: \(String(describing: message))")
        throw StateStore.StoreError.invalidData
    }

    private func dismissPicker() async {
        guard controller?.presentedViewController != nil else { return }
        await withCheckedContinuation { continuation in
            controller.dismiss(animated: false) { continuation.resume() }
        }
    }

    func testWorkoutSurvivesNativeReopenAndBackupRoundTrip() async throws {
        try await click("[data-action=newWorkout]")
        _ = try await js("document.querySelector('#new-title').value = 'iOS 测试训练'")
        try await click("[data-action=startWorkout]")
        try await click("[data-action=pick][data-id=benchpress]")
        try await click("[data-action=confirmPicker]")
        _ = try await js("""
        for (const [field, value] of [['weight','60'],['reps','10']]) {
          const input = document.querySelector('[data-field='+field+']');
          input.value = value; input.dispatchEvent(new Event('change', {bubbles:true}));
        }
        true
        """)
        try await click("[data-action=toggleSet]")
        try await click("[data-action=toggleWeightMode]")
        try await reopen()
        let weight = try await js("document.querySelector('[data-field=weight]').value") as? String
        XCTAssertEqual(weight, "30")
        let stored = try await js("JSON.parse(NativeStore.load()).active.exercises[0].sets[0].weight") as? Int
        XCTAssertEqual(stored, 60)
        let consumed = try await js("window.handleBack()") as? Bool
        XCTAssertEqual(consumed, true)
        try await click("[data-action=resumeWorkout]")
        let done = try await js("document.querySelectorAll('.set-row.done').length") as? Int
        XCTAssertEqual(done, 1)
        try await click("[data-action=finish]")
        try await click("[data-action=confirmFinish]")
        let total = try await js("TrainCore.workoutStats(JSON.parse(NativeStore.load()).sessions[0]).volume") as? Int
        XCTAssertEqual(total, 600)
        let backup = try await js("TrainCore.exportBackup(JSON.parse(NativeStore.load()))") as! String
        let backupURL = folder.appendingPathComponent("roundtrip.json")
        try Data(backup.utf8).write(to: backupURL)
        try await click("[data-tab=me]")
        try await click("[data-action=import]")
        let picker = try await waitForPicker()
        // Exercise the production file-reading delegate and native-to-JS callback.
        controller.documentPicker(picker, didPickDocumentsAt: [backupURL])
        await dismissPicker()
        for _ in 0..<50 {
            if (try await js("!!document.querySelector('[data-action=applyImport]')")) as? Bool == true { break }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        let confirm = try await js("document.querySelector('[role=dialog]').textContent.includes('导入备份')") as? Bool
        XCTAssertEqual(confirm, true)
        try await click("[data-action=applyImport]")
        try await reopen()
        let restored = try await js("JSON.parse(NativeStore.load()).sessions[0].title") as? String
        XCTAssertEqual(restored, "iOS 测试训练")
        let perSide = try await js("JSON.parse(NativeStore.load()).sessions[0].exercises[0].perSide") as? Bool
        XCTAssertEqual(perSide, true)
        try await click("[data-tab=history]")
        try await click(".fp-entry [data-action=copyHistory]")
        let repeated = try await js("""
          (() => {
            const {active, sessions} = JSON.parse(NativeStore.load());
            const e = active.exercises[0];
            return active.date === TrainCore.dateKey() && active.id !== sessions[0].id &&
              e.perSide && e.sets.length === 1 && e.sets[0].weight === 60 &&
              document.querySelector('[data-field=weight]').value === '30' &&
              !e.sets[0].done && TrainCore.workoutStats(active).volume === 0 &&
              sessions.length === 1 && TrainCore.workoutStats(sessions[0]).volume === 600;
          })()
        """) as? Bool
        XCTAssertEqual(repeated, true)
        let privateFolder = try folder.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(privateFolder.isExcludedFromBackup, true)
    }

    func testInvalidImportAndFailedSavePreserveExistingData() async throws {
        try await click("[data-tab=me]")
        try await click("[data-action=theme]")
        let before = try StateStore(directory: folder).load()
        _ = try await js("window.receiveImport('{\"format\":\"jilian-backup\",\"version\":1,\"data\":{}}'); true")
        XCTAssertEqual(try StateStore(directory: folder).load(), before)
        // A file at the directory path makes the next atomic write fail.
        try FileManager.default.removeItem(at: folder)
        try Data("unavailable".utf8).write(to: folder)
        try await click("[data-action=theme]")
        let message = try await js("document.querySelector('#toast').textContent") as? String
        XCTAssertTrue(message?.contains("本地文件操作失败") == true)
        let stillLight = try await js("document.body.classList.contains('light')") as? Bool
        XCTAssertEqual(stillLight, true)
    }

    func testOfflineMediaAndDocumentPickers() async throws {
        try await click("[data-tab=movements]")
        try await click("[data-action=detail][data-id=benchpress]")
        var loaded = false
        for _ in 0..<50 {
            loaded = (try await js("document.querySelector('.detail-image')?.naturalWidth > 0 && document.querySelector('.motion-canvas')?.hidden === false")) as? Bool == true
            if loaded { break }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        XCTAssertTrue(loaded, "Bundled animated WebP should decode")
        _ = try await js("window.pauseExerciseAnimation(); true")
        let source = try await js("document.querySelector('.detail-image').getAttribute('src')") as? String
        XCTAssertTrue(source?.hasSuffix("/poster.webp") == true)
        try await click("[data-action=close]")
        try await click("[data-tab=me]")
        try await click("[data-action=export]")
        _ = try await waitForPicker()
        await dismissPicker()
        try await click("[data-action=import]")
        _ = try await waitForPicker()
        await dismissPicker()
        let originalURL = controller.webView.url
        _ = try await js("window.location.href = 'https://example.com'; true")
        try await Task.sleep(nanoseconds: 300_000_000)
        XCTAssertEqual(controller.webView.url, originalURL)
    }

    func testStorageRejectsOversizeAndCorruptionWithoutOverwrite() throws {
        let store = StateStore(directory: folder)
        try store.save("{\"sessions\":[]}")
        XCTAssertThrowsError(try store.save("[]"))
        XCTAssertThrowsError(try store.save(String(repeating: "x", count: StateStore.maximumBytes + 1)))
        XCTAssertEqual(try store.load(), "{\"sessions\":[]}")
        let other = folder.appendingPathComponent("large.json")
        try Data(repeating: 65, count: StateStore.maximumBytes + 1).write(to: other)
        XCTAssertThrowsError(try StateStore.readText(other))
    }

    func testSnapshotKeepsOriginalBytesAndRejectsOversizeUTF8() throws {
        let store = StateStore(directory: folder)
        XCTAssertTrue(store.snapshot())
        XCTAssertEqual(store.previous(), "")
        let original = "{ \"title\":\"首份原始训练\" }"
        try store.save(original)
        XCTAssertTrue(store.snapshot())
        try store.save("{}")
        XCTAssertEqual(StateStore(directory: folder).previous(), original)
        let oversized = "{\"text\":\"" + String(repeating: "记", count: StateStore.maximumBytes / 3) + "\"}"
        XCTAssertThrowsError(try store.save(oversized))
        XCTAssertEqual(try store.load(), "{}")
        XCTAssertEqual(store.previous(), original)
        XCTAssertTrue(store.snapshot())
        XCTAssertEqual(store.previous(), "{}")
    }

    func testFailedReplacementPreservesTheEarlierRecoveryFile() throws {
        let store = StateStore(directory: folder)
        let first = "{\"name\":\"历史副本\"}"
        let current = "{\"name\":\"当前记录\"}"
        try store.save(first)
        XCTAssertTrue(store.snapshot())
        try store.save(current)
        XCTAssertEqual(store.previous(), first)

        XCTAssertTrue(store.snapshot())
        XCTAssertThrowsError(try store.save("[]"))
        XCTAssertEqual(try store.load(), current)
        XCTAssertEqual(store.previous(), first)
        XCTAssertEqual(StateStore(directory: folder).previous(), first)
        XCTAssertFalse(FileManager.default.fileExists(atPath: store.pendingURL.path))

        // A later ordinary save must not advance a discarded snapshot.
        try store.save("{}")
        XCTAssertEqual(store.previous(), first)
        XCTAssertTrue(store.snapshot())
        try store.save(first)
        XCTAssertEqual(try store.load(), first)
        XCTAssertEqual(store.previous(), "{}")
    }

    func testFailedDiskWriteDuringRestoreLeavesOriginalRecoveryIntact() throws {
        let store = StateStore(directory: folder)
        let first = "{\"name\":\"可用副本\"}"
        let current = "{\"name\":\"当前记录\"}"
        try store.save(first)
        XCTAssertTrue(store.snapshot())
        try store.save(current)
        let restore = store.previous()
        XCTAssertTrue(store.snapshot())
        // Simulate an unwritable destination in this test's private directory.
        let original = folder.appendingPathComponent("moved-by-test.json")
        try FileManager.default.moveItem(at: store.stateURL, to: original)
        try FileManager.default.createDirectory(at: store.stateURL, withIntermediateDirectories: false)
        XCTAssertThrowsError(try store.save(restore))
        XCTAssertEqual(store.previous(), first)
        try FileManager.default.removeItem(at: store.stateURL)
        try FileManager.default.moveItem(at: original, to: store.stateURL)
        XCTAssertEqual(try store.load(), current)
        XCTAssertEqual(StateStore(directory: folder).previous(), first)
    }

    func testInterruptedReplacementUsesTheLastCommittedState() throws {
        let first = StateStore(directory: folder)
        try first.save("{\"id\":1}")
        XCTAssertTrue(first.snapshot())
        try first.save("{\"id\":2}")
        XCTAssertTrue(first.snapshot())
        // Restart before the live write. The staged candidate must be dropped.
        let second = StateStore(directory: folder)
        XCTAssertEqual(try second.load(), "{\"id\":2}")
        XCTAssertEqual(second.previous(), "{\"id\":1}")
        XCTAssertTrue(second.snapshot())
        // Restart after the atomic write but before recovery-file promotion.
        try Data("{\"id\":3}".utf8).write(to: second.stateURL, options: .atomic)
        let third = StateStore(directory: folder)
        XCTAssertEqual(try third.load(), "{\"id\":3}")
        XCTAssertEqual(third.previous(), "{\"id\":2}")
        XCTAssertFalse(FileManager.default.fileExists(atPath: third.pendingURL.path))
    }

    func testPosterAndBackupCompletionAreSeparate() async throws {
        let image = UIGraphicsImageRenderer(size: CGSize(width: 8, height: 8)).pngData { context in
            UIColor.green.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 8, height: 8))
        }
        XCTAssertEqual(TrainingViewController.posterData(image.base64EncodedString()), image)
        XCTAssertNil(TrainingViewController.posterData("data:image/png;base64," + image.base64EncodedString()))
        XCTAssertNil(TrainingViewController.posterData(Data("not an image".utf8).base64EncodedString()))
        _ = try await js("window.didSave = 0; window.backupSaved = () => {window.didSave++}; true")
        _ = try await js("NativeStore.exportPoster('\(image.base64EncodedString())', false); true")
        let imagePicker = try await waitForPicker()
        controller.documentPicker(imagePicker, didPickDocumentsAt: [folder.appendingPathComponent("poster.png")])
        await dismissPicker()
        let afterPoster = try await js("window.didSave") as? Int
        XCTAssertEqual(afterPoster, 0)
        _ = try await js("NativeStore.exportBackup('{}'); true")
        controller.documentPickerWasCancelled(try await waitForPicker())
        await dismissPicker()
        let afterCancel = try await js("window.didSave") as? Int
        XCTAssertEqual(afterCancel, 0)
        _ = try await js("NativeStore.exportBackup('{}'); true")
        let backupPicker = try await waitForPicker()
        controller.documentPicker(backupPicker, didPickDocumentsAt: [folder.appendingPathComponent("backup.json")])
        await dismissPicker()
        let afterBackup = try await js("window.didSave") as? Int
        XCTAssertEqual(afterBackup, 1)
    }

    func testMotionDataIsRestrictedToPackagedAnimations() async throws {
        let valid = try await js("""
            [1, 18, 120, 121, 503].every(index => {
              const item = Object.values(EXERCISE_ANIMATIONS).find(m => m.index === index);
              return item && NativeStore.motionData(item.animation).startsWith('UklGR');
            })
        """) as? Bool
        XCTAssertEqual(valid, true)
        let invalid = try await js("""
            ['../../training.json', 'animations/../training.json', 'file:///app.js',
             'https://example.com', EXERCISE_ANIMATIONS.benchpress.poster].every(
              value => NativeStore.motionData(value) === '')
        """) as? Bool
        XCTAssertEqual(invalid, true)
    }
}
