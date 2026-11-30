import Core
import SwiftUI
import UIKit

/// One row of a menu, drawn the same by UIKit (a card's menu) and SwiftUI (a bar's menu).
indirect enum MenuNode {
    /// `opens`: it opens a sheet, an alert or a page, which UIKit shows only once the menu has gone.
    case action(title: String, symbol: String?, subtitle: String? = nil, tint: String? = nil, destructive: Bool = false, checked: Bool = false, keepsOpen: Bool = false, opens: Bool = false, disabled: Bool = false, run: @MainActor () -> Void)
    /// `destructive`: drawn in red, as a row whose answer removes or closes the task.
    case submenu(title: String, symbol: String, subtitle: String?, destructive: Bool = false, children: [MenuNode])
    /// A group between separators; `row` draws it as the row of icons over their titles on top of a menu.
    case group(row: Bool, children: [MenuNode])
    /// A question over its answers, on a page of the menu: the menu asks in place, as the plugin's does.
    case question(String, children: [MenuNode])
    /// A row whose page is read when it opens: a subtask's own menu.
    case deferred(title: String, symbol: String, subtitle: String?, load: @MainActor () async -> [MenuNode])

    /// What the row is, the same through a redraw of its menu: its title, or a group by its first row's.
    var key: String {
        switch self {
        case .action(let title, _, _, _, _, _, _, _, _, _): "a:" + title
        case .submenu(let title, _, _, _, _): "s:" + title
        case .group(_, let children): "g:" + (children.first?.key ?? "")
        case .question(let question, _): "q:" + question
        case .deferred(let title, _, _, _): "d:" + title
        }
    }

    var keepsOpen: Bool {
        if case .action(_, _, _, _, _, _, let keepsOpen, _, _, _) = self { return keepsOpen }
        return false
    }
}

/// The task's menu as iOS 26 draws a menu, in the plugin's order as the core gives it: the statuses, the priorities and
/// the labels as rows of icons, the moves, the edits, the pages, Delete last. Every row is the core's `TaskMenuModel`.
@MainActor
struct TaskMenu {
    let items: [TaskItem]
    let menu: TaskMenuModel
    let model: BoardModel
    /// Drawn on the full screen: Rename and Add Subtask type in its stack.
    var inStack = false
    /// The menu of the task its own full screen shows: no Open Full Screen.
    var ownPage = false
    /// On the task's own full screen, Description puts the caret in its description instead of opening the page again.
    var describe: (@MainActor () -> Void)?
    /// Opened by a card: Select Text lifts that card with its whole title selected.
    var selectsText = false

    private var single: Bool { items.count == 1 }

    /// The groups in the core's order (`menu.groups`), the plugin's: each drawn as iOS draws a menu's group.
    var nodes: [MenuNode] {
        menu.groups.compactMap(group)
    }

    private func group(_ id: String) -> MenuNode? {
        let model = model
        let children: [MenuNode]
        var row = true
        switch id {
        case "statuses":
            children = menu.statuses.map(status)
        case "levels":
            let items = targets("level")
            children = menu.levels.tiles.map { tile in
                .action(title: tile.mark.title, symbol: "flag.fill", tint: tile.mark.color, checked: tile.on, disabled: menu.levels.disabled) { Task { await model.togglePriority(items, tile.mark.title) } }
            }
        case "labels":
            let items = targets("label")
            children = menu.labels.tiles.map { tile in
                .action(title: model.labelTitle(tile.mark.title), symbol: model.tagSymbol(tile.mark.color), tint: tile.mark.color, checked: tile.on, keepsOpen: true, disabled: menu.labels.disabled) { Task { await model.toggleLabel(items, tile.mark.title) } }
            }
        case "moves":
            children = menu.moves.map { move in
                let items = targets(move.id == "pick" ? "pickDate" : move.id)
                return .action(title: MoveWords.title(move.id), symbol: MoveWords.symbol(move.id), opens: move.date == nil) {
                    if let date = move.date { Task { await model.postpone(items, to: date) } } else { model.dateFor = items }
                }
            }
        case "edits":
            children = editRows
            row = false
        case "opens":
            children = single ? opens : []
            row = false
        case "remove":
            children = remove.map { [$0] } ?? []
            row = false
        default:
            children = []
        }
        return children.isEmpty ? nil : .group(row: row, children: children)
    }

    /// The tasks action `id` writes, as the core's layout says (`MenuAction.writes`): a folded card's shown step for
    /// what is about that one task, the menu's own tasks for what is about the card's place and colour.
    private func targets(_ id: String) -> [TaskItem] {
        menu.targets(of: id, items)
    }

    /// The edit rows in the core's order (`menu.edits`), each on the tasks the core's layout says it writes.
    private var editRows: [MenuNode] {
        let model = model, inStack = inStack, describe = describe, selectsText = selectsText, own = items.first?.id
        var rows: [MenuNode] = []
        for edit in menu.edits {
            let items = targets(edit)
            guard let item = items.first else { continue }
            switch edit {
            case "rename" where single:
                rows.append(.action(title: "Rename", symbol: "pencil") { if inStack { model.entry.renameInStack(item) } else { model.entry.rename(item) } })
                if selectsText { rows.append(.action(title: "Select Text", symbol: "selection.pin.in.out", opens: true) { CardControl.selectMenuTitle() }) }
            case "reminder" where single && !menu.reminders.isEmpty:
                rows.append(.submenu(title: "Reminder", symbol: "bell", subtitle: menu.reminders.first(where: \.checked).map { ReminderWords.title($0.kind) }, children: menu.reminders.map { reminder in
                    .action(title: ReminderWords.title(reminder.kind), symbol: nil, checked: reminder.checked) { Task { await model.setReminder(item, reminder.kind) } }
                }))
            case "description" where single:
                rows.append(.action(title: "Description", symbol: "text.alignleft", opens: true) { if let describe, item.id == own { describe() } else { model.describe(item) } })
            case "repeat" where single:
                rows.append(.action(title: "Repeat…", symbol: "repeat", subtitle: repeatValue, opens: true) { model.repeatFor = item })
            case "section":
                if let section = sectionPage { rows.append(section) }
            case "project":
                rows.append(projectPage)
            case "subtask" where single:
                let step = menu.subtaskOnStep ? menu.statusTasks.first : nil
                rows.append(.action(title: "Add Subtask", symbol: "arrow.turn.down.right", opens: true) {
                    if let step { model.stepSubtaskFor = StepSubtaskAsk(card: item, step: step) } else if inStack { model.entry.addSubtaskInStack(item) } else { model.entry.addSubtask(item) }
                })
            default: break
            }
        }
        return rows
    }

    /// The Repeat row's value, the core's (`menu.repeat`): the rule in words, or a weekly schedule's days by their letters
    /// in the week's order.
    private var repeatValue: String? {
        let row = menu.repeat
        if let days = row.days, !days.isEmpty { return model.weekLetters(days) }
        return row.value.isEmpty ? nil : row.value
    }

    /// The Project row and its page of checks: the whole tree of `## Projects` in its order (the screen's tree, handed in
    /// with the menu's screen), each checked while every task has it (a pick toggles it, `tasks.toggleProject`), No project
    /// in its own group, «New project…» last; a subtask's row shows its parent's projects and can't be pressed. The words
    /// are the core's.
    private var projectPage: MenuNode {
        let page = menu.project, items = targets("project"), model = model
        let subtitle = page.value.isEmpty ? nil : page.value
        guard !page.disabled else {
            return .action(title: "Project", symbol: "folder", subtitle: subtitle, disabled: true) {}
        }
        let rows = ProjectPage.nodes(page, keepsOpen: true, pick: { name in
            Task { if let name { await model.toggleProject(items, name) } else { await model.setProject(items, nil) } }
        }, new: { model.askNewProject(.tasks(items)) })
        return .submenu(title: "Project", symbol: "folder", subtitle: subtitle, children: rows)
    }

    private var sectionPage: MenuNode? {
        guard let sections = menu.sections else { return nil }
        let items = targets("section"), model = model
        var rows: [MenuNode] = sections.options.map { option in
            .action(title: option.name ?? sections.choice.ungrouped, symbol: nil, checked: option.checked) { Task { await model.toSection(items, option.name) } }
        }
        if sections.create {
            rows = [.group(row: false, children: rows), .group(row: false, children: [.action(title: "New Section…", symbol: "plus", opens: true) { model.newSection = items.first }])]
        }
        let current = sections.options.first(where: \.checked).map { $0.name ?? sections.choice.ungrouped }
        return .submenu(title: "Section", symbol: "rectangle.stack", subtitle: current, children: rows)
    }

    private func status(_ status: MenuStatus) -> MenuNode {
        let targets = menu.targets(ofStatus: status.id, items), model = model
        let title = StatusWords.title(status.id), symbol = StatusWords.symbol(status.id)
        let pick: @MainActor () -> Void = { Task { await model.pickStatus(targets, status.id) } }
        guard status.confirm else { return .action(title: title, symbol: symbol, run: pick) }
        return asking(single ? "\(title) “\(targets.first?.title ?? "")”?" : "\(title) \(targets.count) Tasks?", title: title, symbol: symbol, answer: title, destructive: false, run: pick)
    }

    /// A row whose answer the menu asks for first, on its own page; red, row and answer, only when it removes (Delete),
    /// as the plugin's.
    private func asking(_ question: String, title: String, symbol: String, answer: String, destructive: Bool, run: @escaping @MainActor () -> Void) -> MenuNode {
        .submenu(title: title, symbol: symbol, subtitle: nil, destructive: destructive, children: [.question(question, children: [.action(title: answer, symbol: nil, destructive: destructive, run: run)])])
    }

    private var remove: MenuNode? {
        guard let remove = menu.remove else { return nil }
        let items = targets("delete"), model = model, single = single
        let delete: @MainActor () -> Void = { Task { await model.remove(items) } }
        guard remove.confirm && single else { return .action(title: single ? "Delete" : "Delete \(items.count) Tasks", symbol: "trash", destructive: true, run: delete) }
        return asking("Delete “\(items.first?.title ?? "")”?", title: "Delete", symbol: "trash", answer: "Delete", destructive: true, run: delete)
    }

    /// The pages a task opens: its full screen, its line in Obsidian; a folded card's shown step's, as the core's layout says.
    private var opens: [MenuNode] {
        let model = model
        var opens: [MenuNode] = []
        if !ownPage, let item = targets("openFull").first { opens.append(.action(title: "Open Full Screen", symbol: "arrow.up.left.and.arrow.down.right", opens: true) { Task { await model.openFullScreen(item) } }) }
        if let item = targets("openInObsidian").first { opens.append(.action(title: "Open in Obsidian", symbol: "arrow.up.forward.app") { Task { await model.openInObsidian(item) } }) }
        return opens
    }
}

// MARK: UIKit: a card's menu

extension MenuNode {
    /// `later`: a row that opens a sheet, an alert or a page runs once the menu has gone, as the menu's own end tells.
    /// The most medium tiles UIKit lays out side by side with their captions.
    private static let tilesInRow = 3

    @MainActor
    static func uiMenu(_ nodes: [MenuNode], later: @escaping (@escaping @MainActor () -> Void) -> Void, palette: @escaping (String) -> UIColor?) -> UIMenu {
        UIMenu(children: nodes.map { $0.element(later, palette) })
    }

    @MainActor
    private func element(_ later: @escaping (@escaping @MainActor () -> Void) -> Void, _ palette: @escaping (String) -> UIColor?) -> UIMenuElement {
        switch self {
        case .action(let title, let symbol, let subtitle, let tint, let destructive, let checked, let keepsOpen, let opens, let disabled, let run):
            var image = symbol.flatMap { UIImage(systemName: $0) }
            // A tile shown but not pressed (a label's while the task has a priority, a level's while it has labels) is
            // dimmed as the plugin dims it (`--tc-tile-off-opacity`): its colour drawn as is would read as pressable.
            if let tint, let color = palette(tint) { image = image?.withTintColor(disabled ? color.withAlphaComponent(CardMetrics.tileOffOpacity) : color, renderingMode: .alwaysOriginal) }
            var attributes: UIMenuElement.Attributes = destructive ? [.destructive] : []
            if keepsOpen { attributes.insert(.keepsMenuPresented) }
            if disabled { attributes.insert(.disabled) }
            let action = UIAction(title: title, image: image, attributes: attributes, state: checked ? .on : .off) { _ in
                if opens { later { run() } } else { run() }
            }
            action.subtitle = subtitle
            return action
        case .submenu(let title, let symbol, let subtitle, let destructive, let children):
            let menu = UIMenu(title: title, image: UIImage(systemName: symbol), options: destructive ? .destructive : [], children: children.map { $0.element(later, palette) })
            menu.subtitle = subtitle
            return menu
        case .group(let row, let children):
            let elements = children.map { $0.element(later, palette) }
            guard row else { return UIMenu(options: .displayInline, children: elements) }
            // Tiles keep their captions (a label's name, a level's): rows of at most three medium tiles, never the
            // caption-less small ones however many labels the settings hold.
            let rows = stride(from: 0, to: elements.count, by: Self.tilesInRow).map { start in
                let tiles = UIMenu(options: .displayInline, children: Array(elements[start..<min(start + Self.tilesInRow, elements.count)]))
                tiles.preferredElementSize = .medium
                return tiles
            }
            return rows.count == 1 ? rows[0] : UIMenu(options: .displayInline, children: rows)
        case .question(let question, let children):
            return UIMenu(title: question, options: .displayInline, children: children.map { $0.element(later, palette) })
        case .deferred(let title, let symbol, let subtitle, let load):
            let rows = UIDeferredMenuElement.uncached { completion in
                Task { @MainActor in completion(await load().map { $0.element(later, palette) }) }
            }
            let menu = UIMenu(title: title, image: UIImage(systemName: symbol), children: [rows])
            menu.subtitle = subtitle
            return menu
        }
    }
}

// MARK: SwiftUI: a bar's menu

/// The same rows inside a SwiftUI `Menu`: the bulk menu's «⋯» and the full screen's. A row's flag or tag is drawn in its
/// level's or label's colour (`palette`), as the card's UIKit menu draws it.
struct MenuNodes: View {
    let nodes: [MenuNode]
    let palette: (String) -> UIColor?

    var body: some View {
        // Each row keyed by what it is, not by its place: a menu drawn again after a pick (the Project page's checks)
        // keeps the page that is open.
        ForEach(Array(nodes.enumerated()), id: \.element.key) { _, node in
            switch node {
            case .action(let title, let symbol, let subtitle, let tint, let destructive, let checked, let keepsOpen, _, let disabled, let run):
                let button = Button(role: destructive ? .destructive : nil) { run() } label: {
                    if let symbol { Label { Text(title) } icon: { icon(checked ? "checkmark" : symbol, tint: checked ? nil : tint) } } else if checked { Label(title, systemImage: "checkmark") } else { Text(title) }
                    if let subtitle { Text(subtitle) }
                }
                if keepsOpen { button.menuActionDismissBehavior(.disabled).disabled(disabled) } else { button.disabled(disabled) }
            case .submenu(let title, let symbol, let subtitle, let destructive, let children):
                Menu {
                    MenuNodes(nodes: children, palette: palette)
                } label: {
                    Label(title, systemImage: symbol)
                    if let subtitle { Text(subtitle) }
                }
                .foregroundStyle(destructive ? .red : .primary)
            case .group(let row, let children):
                if row {
                    // A row whose tiles keep the menu open (the labels) keeps it open as a whole: SwiftUI reads the
                    // behaviour from the group, not from its buttons.
                    ControlGroup { MenuNodes(nodes: children, palette: palette) }
                        .controlGroupStyle(.menu)
                        .menuActionDismissBehavior(children.contains(where: \.keepsOpen) ? .disabled : .automatic)
                } else {
                    Section { MenuNodes(nodes: children, palette: palette) }
                }
            case .question(let question, let children):
                Section(question) { MenuNodes(nodes: children, palette: palette) }
            case .deferred(let title, let symbol, let subtitle, let load):
                DeferredMenu(title: title, symbol: symbol, subtitle: subtitle, palette: palette, load: load)
            }
        }
    }

    /// The symbol in its colour, kept by the menu as drawn (`.alwaysOriginal`); a row with no colour takes the menu's.
    private func icon(_ symbol: String, tint: String?) -> Image {
        if let tint, let color = palette(tint), let image = UIImage(systemName: symbol)?.withTintColor(color, renderingMode: .alwaysOriginal) {
            return Image(uiImage: image)
        }
        return Image(systemName: symbol)
    }
}

/// A row whose page is read as the menu shows it.
private struct DeferredMenu: View {
    let title: String
    let symbol: String
    let subtitle: String?
    let palette: (String) -> UIColor?
    let load: @MainActor () async -> [MenuNode]
    @State private var nodes: [MenuNode] = []

    var body: some View {
        Menu {
            MenuNodes(nodes: nodes, palette: palette)
        } label: {
            Label(title, systemImage: symbol)
            if let subtitle { Text(subtitle) }
        }
        .task { nodes = await load() }
    }
}

/// A Project page as every one draws it (a task's menu, the bulk menu, the quick entry's button, the New Task sheet): the
/// tree's projects in its order, a subproject with its parent's name under its own (a menu row has no indent, and one
/// faked with spaces wraps a long name back under its parent), No project in its own group, then «New project…» last
/// (`MenuProject.newLabel`). A pick hands the project's name, No project nil. The words are the core's.
enum ProjectPage {
    @MainActor
    /// `keepsOpen`: a page of checks (a task's menu) stays open after a pick, drawn again for the next; a page of one
    /// choice (the quick entry's button, the New Task sheet) closes.
    static func nodes(_ page: MenuProject, keepsOpen: Bool = false, pick: @escaping @MainActor (String?) -> Void, new: @escaping @MainActor () -> Void) -> [MenuNode] {
        let options: [MenuNode] = page.options.map { option in
            .action(title: option.project.name, symbol: nil, subtitle: option.project.path.dropLast().last, checked: option.checked, keepsOpen: keepsOpen, disabled: option.disabled) { pick(option.project.name) }
        }
        let none: MenuNode = .action(title: page.noneLabel, symbol: nil, checked: page.none) { pick(nil) }
        let create: MenuNode = .action(title: page.newLabel, symbol: "plus", opens: true) { new() }
        return (options.isEmpty ? [] : [.group(row: false, children: options)]) + [.group(row: false, children: [none]), .group(row: false, children: [create])]
    }
}

enum StatusWords {
    static func title(_ id: String) -> String {
        switch id {
        case "done": "Done"
        case "inProgress": "In Progress"
        case "stopProgress": "Stop Progress"
        case "wontDo": "Won’t Do"
        case "stop": "Stop Repeating"
        default: id
        }
    }

    static func symbol(_ id: String) -> String {
        switch id {
        case "done": "checkmark.circle"
        case "inProgress": "play.circle"
        case "stopProgress": "pause.circle"
        case "wontDo": "xmark.circle"
        case "stop": "stop.circle"
        default: "circle"
        }
    }
}

enum MoveWords {
    static func title(_ id: String) -> String {
        switch id {
        case "today": "Today"
        case "tomorrow": "Tomorrow"
        default: "Pick a Date…"
        }
    }

    static func symbol(_ id: String) -> String {
        switch id {
        case "today": "sun.max"
        case "tomorrow": "sunrise"
        default: "calendar"
        }
    }
}

enum ReminderWords {
    static func title(_ kind: String) -> String {
        switch kind {
        case "live": "Live Activity"
        case "notification": "Notification"
        case "alarm": "Alarm"
        case "none": "Off"
        default: kind
        }
    }
}
