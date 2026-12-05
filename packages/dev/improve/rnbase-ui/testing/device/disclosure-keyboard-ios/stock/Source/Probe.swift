import UIKit

@MainActor
func trace(_ message: String) {
    let url = URL.documentsDirectory.appending(path: "probe.log")
    if !FileManager.default.fileExists(atPath: url.path) {
        FileManager.default.createFile(atPath: url.path, contents: nil)
    }
    guard let file = try? FileHandle(forWritingTo: url) else { return }
    defer { try? file.close() }
    _ = try? file.seekToEnd()
    try? file.write(contentsOf: Data("\(message)\n".utf8))
}

func codes(_ presses: Set<UIPress>) -> String {
    presses.map {
        "\($0.key?.keyCode.rawValue ?? -1):\($0.phase.rawValue):\($0.type.rawValue)"
    }.sorted().joined(separator: ",")
}

final class ProbeWindow: UIWindow {
    override func sendEvent(_ event: UIEvent) {
        if let presses = event as? UIPressesEvent {
            let focus = (UIFocusSystem(for: self)?.focusedItem as? UIView)?.accessibilityIdentifier ?? "-"
            trace("window press \(focus) \(codes(presses.allPresses))")
        }
        if event.type == .touches, let touches = event.allTouches {
            for touch in touches where [.began, .ended, .cancelled].contains(touch.phase) {
                trace("window touch \(touch.view?.accessibilityIdentifier ?? "-") \(touch.phase.rawValue)")
            }
        }
        super.sendEvent(event)
    }
}

final class AccessibleView: UIView {
    override var canBecomeFocused: Bool { true }

    override func accessibilityActivate() -> Bool {
        trace("view accessibilityActivate")
        return true
    }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        trace("view began \(codes(presses))")
        super.pressesBegan(presses, with: event)
    }

    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        trace("view ended \(codes(presses))")
        super.pressesEnded(presses, with: event)
    }

    override func pressesCancelled(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        trace("view cancelled \(codes(presses))")
        super.pressesCancelled(presses, with: event)
    }
}

final class ProbeController: UIViewController {
    private var focusTarget: UIView?
    private var controls: [String: UIView] = [:]

    override var preferredFocusEnvironments: [any UIFocusEnvironment] {
        if let focusTarget { return [focusTarget] }
        return super.preferredFocusEnvironments
    }

    override var keyCommands: [UIKeyCommand]? {
        guard ProcessInfo.processInfo.arguments.contains("--priority-key-commands") else {
            return super.keyCommands
        }
        return [" ", "\r"].map { input in
            let command = UIKeyCommand(input: input, modifierFlags: [], action: #selector(priorityCommand(_:)))
            command.wantsPriorityOverSystemBehavior = true
            return command
        }
    }

    @objc private func priorityCommand(_ command: UIKeyCommand) {
        let name = command.input == " " ? "space" : "return"
        trace("priority command \(name)")
    }

    private func addButton(_ name: String, enabled: Bool = true, to stack: UIStackView) {
        let button = UIButton(type: .system)
        button.setTitle(name, for: .normal)
        button.accessibilityIdentifier = name
        button.isEnabled = enabled
        button.addAction(UIAction { _ in trace("\(name) primaryAction") }, for: .primaryActionTriggered)
        button.addAction(UIAction { _ in trace("\(name) touchUpInside") }, for: .touchUpInside)
        button.addAction(UIAction { _ in trace("\(name) touchCancel") }, for: .touchCancel)
        controls[name] = button
        stack.addArrangedSubview(button)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -20),
        ])
        addButton("Stock first", to: stack)
        let custom = AccessibleView()
        custom.backgroundColor = .systemGray4
        custom.accessibilityIdentifier = "Accessible View"
        custom.accessibilityLabel = "Accessible View"
        custom.accessibilityTraits = .button
        custom.isAccessibilityElement = true
        custom.heightAnchor.constraint(equalToConstant: 50).isActive = true
        controls["Accessible View"] = custom
        stack.addArrangedSubview(custom)
        addButton("Stock disabled", enabled: false, to: stack)
        addButton("Stock next", to: stack)
        let editor = UITextField()
        editor.accessibilityIdentifier = "Editor"
        editor.placeholder = "Editor"
        editor.borderStyle = .roundedRect
        editor.addAction(UIAction { _ in trace("editor input \(editor.text ?? "-")") }, for: .editingChanged)
        editor.addAction(UIAction { _ in trace("editor return") }, for: .editingDidEndOnExit)
        stack.addArrangedSubview(editor)
        controls["Editor"] = editor
        let wanted = ProcessInfo.processInfo.arguments.dropFirst().first
        focusTarget = wanted.flatMap { controls[$0] }
        if let wanted { trace("preferred \(wanted)") }
    }

    override func didUpdateFocus(in context: UIFocusUpdateContext, with coordinator: UIFocusAnimationCoordinator) {
        let before = (context.previouslyFocusedItem as? UIView)?.accessibilityIdentifier ?? "-"
        let after = (context.nextFocusedItem as? UIView)?.accessibilityIdentifier ?? "-"
        trace("focus \(before) -> \(after)")
        super.didUpdateFocus(in: context, with: coordinator)
    }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        trace("controller began \(codes(presses))")
        super.pressesBegan(presses, with: event)
    }

    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        trace("controller ended \(codes(presses))")
        super.pressesEnded(presses, with: event)
    }

    override func pressesCancelled(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        trace("controller cancelled \(codes(presses))")
        super.pressesCancelled(presses, with: event)
    }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class ProbeSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = ProbeWindow(windowScene: scene)
        window.rootViewController = ProbeController()
        window.makeKeyAndVisible()
        self.window = window
        trace("probe started")
    }

    func sceneWillResignActive(_ scene: UIScene) {
        trace("resign active")
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        trace("became active")
    }
}
