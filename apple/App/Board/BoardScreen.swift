import Core
import SwiftUI
import UIKit

/// The main screen: the plugin's ribbon of lists beside the calendar, one ribbon for Inbox, Soon and Today, the three
/// places it stands at; the system tab bar under it only says where it stands and moves it there, and the plus beside
/// the tab bar opens a new task.
struct BoardScreen: View {
    @State private var model = BoardModel()
    @State private var router = CaptureRouter.shared
    @State private var sync = ObsidianSync.shared
    @State private var sheet: BoardSheet?
    /// Where the system lays out the tab bar's search slot, on the screen.
    @State private var plusSlot: CGRect?
    @Environment(\.scenePhase) private var scene
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        NavigationStack(path: $model.fullScreen) {
            content
                // The board stands under the keyboard, which slides over it; each list and the calendar take the part
                // it covers as room to scroll (`keyboardRoom`), so nothing is cut ahead of the keyboard's own motion.
                .ignoresSafeArea(.keyboard, edges: .bottom)
                .toolbar {
                    if model.selecting { selectionBar } else { mainBar }
                }
                .navigationBarTitleDisplayMode(.inline)
                .navigationDestination(for: TaskItem.self) { item in TaskFullScreen(item: item, model: model).id(item.id) }
        }
        .overlay {
            // The tab bar hides while a task is typed, in Select Tasks and under a pushed page, as in every app. Its own
            // motion, scoped to it: whatever hides it (a push, the field, Select Tasks), it slides with the system's spring.
            ZStack {
                if barShown { bottomBar.transition(.move(edge: .bottom).combined(with: .opacity)) }
            }
            .animation(.snappy, value: barShown)
        }
        .background {
            TouchWatch { point in
                if model.found != nil { model.found = nil }
                model.touched(at: point)
            }
        }
        .notSyncedAlert(sync)
        // Obsidian hands the phone back after Sync: the board reads the file again.
        .onChange(of: sync.returns) { Task { await model.reload() } }
        .sheet(item: Binding(get: { model.entry.sheet }, set: { model.entry.sheet = $0 }), onDismiss: { model.entry.resume() }) { sheet in
            entrySheet(sheet)
        }
        .sheet(isPresented: Binding(get: { router.capturing }, set: { router.capturing = $0 }), onDismiss: { Task { await model.reloadIfChanged() } }) {
            // Under a filter a new task gets the filter's project, as the core says (`ProjectFilter.project`).
            CaptureView(focused: router.typing, project: model.filter?.project)
        }
        // Settings may have renamed a list or changed a colour: the screen reads again when it closes.
        .sheet(item: $sheet, onDismiss: { Task { await model.reloadIfChanged() } }) { sheet in
            switch sheet {
            case .search: SearchScreen(model: model)
            case .settings: NavigationStack { SettingsView() }
            case .calendars: NavigationStack { CalendarsView(model: model) }
            }
        }
        .boardSheets(model: model)
        .environment(\.listNames, model.funnelModel?.names ?? [:])
        .task { await model.reload() }
        .onChange(of: scene, initial: true) {
            // The tasks file changes outside the app too: back in front, the screen reads it again if it did or the clock
            // moved on; while in front, a coordinated write (iCloud, a reminder's button) tells the watch and the clock
            // ticks each minute.
            if scene == .active {
                model.watchFile()
                model.startClock()
                Task {
                    await model.reloadIfChanged()
                    await model.refreshNotes()
                }
            } else {
                model.stopWatching()
                model.stopClock()
            }
        }
    }

    private var barShown: Bool { model.barRests }

    /// The system tab bar with its search slot, laid out by iOS; the plus stands on that slot, the same size, so it can be
    /// carried while the bar keeps the system's layout. The view button stands left of the tab bar (board `V1PhoneCols`);
    /// where the view has no ribbon to walk (Rows, By project) the tab bar gives way and the button stands alone in its
    /// middle (`ViewChoice.wheel`).
    private var bottomBar: some View {
        let view = model.funnel?.view ?? model.firstView
        let wheel = model.presentation?.wheel ?? view?.wheel ?? true
        return GeometryReader { screen in ZStack(alignment: .topLeading) {
            let leading = wheel && view != nil ? Self.viewRoom : 0
            PlaceTabs(tabs: model.tabs, width: screen.size.width - leading, place: model.place, leading: leading, hidden: !wheel, choose: { model.go(to: $0) }, slot: {
                plusSlot = $0
                model.route.floor = $0.minY
                // Where the bar rests, never where it passes while it slides away under a field or a page.
                if model.barRests, model.barTop != $0.minY { model.barTop = $0.minY }
            })
            // Another set of places, or other names, is a new bar: the bar reads its titles' size as it first shows.
            .id(model.tabs)
            if let slot = plusSlot {
                if let view {
                    let size = slot.height
                    ViewButton(view: view, model: model, size: size)
                        .position(x: wheel ? Self.viewEdge + size / 2 : screen.size.width / 2, y: slot.midY)
                }
                CarriedPlus(model: model, accent: Palette.accent(scheme)) {
                    // By project the plus types where the view stands, in the part the core marks, and nothing where the core
                    // says it opens nothing (a folder, Done); elsewhere the new task's screen.
                    switch model.presentation?.plusTap ?? .newTask {
                    case .inPlace: model.entry.openFromPlus()
                    case .newTask: router.openTyping()
                    }
                }
                    .frame(width: slot.width, height: slot.height)
                    .offset(x: slot.minX, y: slot.minY)
            }
        } }
        .ignoresSafeArea()
    }

    /// Where the view button stands from the screen's left edge, and the room the tab bar leaves it.
    private static let viewEdge: CGFloat = 16
    private static let viewRoom: CGFloat = 60

    @ViewBuilder
    private var content: some View {
        if let snapshot = model.snapshot, !snapshot.screen.missing {
            VStack(alignment: .leading, spacing: 0) {
                if let filter = snapshot.funnel.filter {
                    FilterTitle(filter: filter, model: model)
                        .padding(.bottom, ColumnMetrics.headGap)
                }
                FunnelBody(snapshot: snapshot, model: model)
            }
                .overlay { ProjectsPanelView(model: model) }
                .modifier(ProjectsAsks(model: model))
                .overlay(alignment: .top) { problem }
                .overlay { if let stack = model.stackShown { TimelineStack(shown: stack, model: model) } }
                .overlay(alignment: .bottom) { NoteSuggestions(host: model.entry) }
                .animation(.snappy, value: model.entry.notes)
                .animation(.snappy, value: model.stackShown != nil)
                .onChange(of: model.entry.isOpen) { if !model.entry.isOpen { model.stackShown = nil } }
                // The Rows view's heights hold while a carry or a field stands in a list.
                .onChange(of: model.listsHeld) { model.metrics.release() }
        } else if let problem = model.problem {
            ContentUnavailableView {
                Label("Can’t Read Your Tasks", systemImage: "exclamationmark.triangle")
            } description: {
                Text(problem)
            } actions: {
                Button("Open Settings") { sheet = .settings }.buttonStyle(.glassProminent)
            }
        } else if model.snapshot?.screen.missing == true {
            ContentUnavailableView {
                Label("No Tasks File", systemImage: "doc.badge.plus")
            } description: {
                Text("Your vault has no tasks file yet.")
            } actions: {
                Button("Create Tasks File") { Task { await model.write("tasks.createFile", []) } }.buttonStyle(.glassProminent)
            }
        } else {
            ProgressView()
        }
    }

    @ViewBuilder
    private var problem: some View {
        if let problem = model.problem {
            Label(problem, systemImage: "exclamationmark.triangle.fill")
                .font(.footnote)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .glassEffect()
                .padding(.top, 4)
                .onTapGesture { Task { await model.reload() } }
        }
    }

    /// The bar's sheets over the field: its repeat, held by the entry until the task is written, and its date.
    @ViewBuilder
    private func entrySheet(_ sheet: QuickEntryHost.BarSheet) -> some View {
        let entry = model.entry
        switch sheet {
        case .repeating:
            if let state = entry.state {
                RepeatSheet(day: state.repeatDay, own: state.repeat ?? .null, model: model) { rule in entry.setRepeat(rule) }
            }
        case .date:
            EntryDateSheet(host: entry)
        }
    }

    @ToolbarContentBuilder
    private var mainBar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button("Undo", systemImage: "arrow.uturn.backward") { Task { await model.undo() } }
                .disabled(model.snapshot?.canUndo != true)
                .tint(.primary)
        }
        // Sync, Projects and «⋯» stand in one glass group, as iOS 26 groups the trailing items (Max, 11-12: the projects
        // button between Sync and «⋯»).
        ToolbarItem(placement: .topBarTrailing) {
            Button("Sync", systemImage: "arrow.triangle.2.circlepath") { Task { await ObsidianSync.shared.start() } }
                .disabled(ObsidianSync.shared.vault == nil)
                .tint(.primary)
        }
        ToolbarItem(placement: .topBarTrailing) {
            // Filled while the panel is out, as a selected toolbar item.
            Button("Projects", systemImage: model.panelShown ? "folder.fill" : "folder") { Task { await model.funnelState.togglePanel() } }
                .disabled(model.funnel?.panel == nil || model.entry.state?.locksPanel == true)
                .tint(.primary)
        }
        ToolbarItem(placement: .topBarTrailing) {
            if model.entry.isOpen {
                // While a task is typed the «⋯» gives way to the check that ends typing.
                Button("Done", systemImage: "checkmark") { model.entry.blur() }
                    .buttonStyle(.glassProminent)
                    .tint(Palette.accent(scheme))
            } else {
                more
            }
        }
    }

    /// A menu badge has one colour in iOS: orange and red alike.
    private var calendarsAlerted: Bool { (model.snapshot?.calendarsAlert ?? CalendarAlert.none) != CalendarAlert.none }

    private var more: some View {
            Menu("More", systemImage: "ellipsis") {
                Button("Search", systemImage: "magnifyingglass") { sheet = .search }
                Button("Select Tasks", systemImage: "checkmark.circle") { model.startSelection() }
                Divider()
                Button("Calendars", systemImage: calendarsAlerted ? "calendar.badge.exclamationmark" : "calendar") { sheet = .calendars }
                    .accessibilityValue(model.snapshot?.calendarWords.alert ?? "")
                Button("Settings", systemImage: "gear") { sheet = .settings }
            }
            .badge(calendarsAlerted ? 1 : 0)
            .tint(.primary)
    }

    /// Select Tasks, as the plugin's: in place of Undo and «⋯» a capsule with the cross that ends it and the number picked;
    /// in place of the plus a circle with «⋯». The number and «⋯» open the menu for every picked task, dimmed while none is.
    @ToolbarContentBuilder
    private var selectionBar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button("End Selecting", systemImage: "xmark") { model.endSelection() }
                .tint(.primary)
        }
        ToolbarItem(placement: .topBarLeading) {
            BulkMenu(model: model) {
                Text(verbatim: "\(model.picked.count)")
                    .font(.headline)
                    .monospacedDigit()
                    .frame(minWidth: 28)
            }
            .accessibilityLabel("\(model.picked.count) selected")
        }
        ToolbarSpacer(placement: .bottomBar)
        ToolbarItem(placement: .bottomBar) {
            BulkMenu(model: model) {
                Image(systemName: "ellipsis")
            }
            .buttonStyle(.glassProminent)
            .tint(Palette.accent(scheme))
            .accessibilityLabel("Actions for the selected tasks")
        }
    }
}

enum BoardSheet: String, Identifiable {
    case search, settings, calendars
    var id: String { rawValue }
}

/// The screen beside the calendar for the view the core gives (`FunnelPresentation.body`), one switch over it. The ribbon
/// stays mounted under every other view, hidden and off the screen: its scroll position, its swipe and its lists live on,
/// so coming back to Columns draws it where it stood, nothing rebuilt and nothing scrolled.
private struct FunnelBody: View {
    let snapshot: BoardSnapshot
    @Bindable var model: BoardModel

    var body: some View {
        let presentation = snapshot.presentation
        let ribbon = presentation.isRibbon
        GeometryReader { box in
            ZStack(alignment: .topLeading) {
                Ribbon(snapshot: snapshot, model: model, dormant: !ribbon)
                    .opacity(ribbon ? 1 : 0)
                    .offset(x: ribbon ? 0 : 2 * box.size.width + 100)
                    .allowsHitTesting(ribbon)
                    .accessibilityHidden(!ribbon)
                switch presentation.body {
                case .ribbon:
                    EmptyView()
                case .rows(let lists, _):
                    RowsView(snapshot: snapshot, lists: lists, model: model)
                case .byProject:
                    ByProjectView(snapshot: snapshot, model: model)
                case .allColumns(let columns):
                    AllColumnsView(snapshot: snapshot, columns: columns, model: model)
                }
            }
        }
    }
}

/// The ribbon: the core's strip of columns side by side (`FunnelModel.strip`), Inbox over Backlog, Soon (or This month and
/// This week while Soon is split), the day list and the calendar, each a fixed width the whole time, as if the ones off
/// the screen stood just past its edges. Every list column is half the screen, so each place of lists fills the screen
/// with two of them; at Today the divider sets the day list against the calendar (`RibbonColumns`,
/// `2026-11-07-ios-timeline-drag-design.md`). A swipe is the system's paging scroll between them.
struct Ribbon: View {
    let snapshot: BoardSnapshot
    @Bindable var model: BoardModel
    /// Mounted under another view: its lists and calendar take no carry and draw nothing until it shows again.
    var dormant = false
    @State private var position = ScrollPosition(idType: RibbonPlace.self)
    /// How far the ribbon has come from the last place of lists to Today, 0 to 1: the divider's handle shows at Today.
    @State private var toToday: CGFloat = 0
    @State private var phase = ScrollPhase.idle
    /// The place the ribbon last came to rest on.
    @State private var rested: RibbonPlace?
    /// How far the ribbon stands from Inbox now.
    @State private var offset: CGFloat = 0
    /// The finger's swipe of the ribbon: where it took the ribbon from, and the scroll view it lets go.
    @State private var swipe = RibbonSwipe()

    var body: some View {
        GeometryReader { box in
            let width = box.size.width
            // As the plugin's screen: every place of lists (Inbox and Soon, or Inbox and Soon's two parts) splits the
            // screen in half wherever the divider stands; at Today the divider sets the day list against the calendar, the
            // list's edge gliding there from the half on the way from the last place of lists (`RibbonColumns`, tested:
            // Max asked for this three times).
            let funnel = snapshot.model
            let columns = RibbonColumns(width: Double(width), list: Double(listWidth(width)), done: model.doneShown, lists: funnel.halfStops)
            let half = CGFloat(columns.half)
            let list = CGFloat(columns.list)
            let dayList = CGFloat(columns.dayList(toToday: Double(toToday)))
            let stops = columns.stops.map { CGFloat($0) }
            ScrollView(.horizontal) {
                HStack(spacing: 0) {
                    if model.doneShown {
                        DoneColumn(model: model)
                            .frame(width: half)
                            .frame(maxHeight: .infinity, alignment: .top)
                    }
                    // The columns of lists the core's strip names; Inbox's is Inbox over Backlog, each exactly the column's
                    // width.
                    ForEach(funnel.halfColumns, id: \.self) { key in
                        column(key, half, in: funnel) {
                            if key == BoardColumn.inbox.rawValue {
                                VStack(alignment: .leading, spacing: 0) {
                                    lists(.inbox).frame(width: half)
                                    lists(.backlog).frame(width: half)
                                }
                            } else if let list = BoardColumn(rawValue: key) {
                                lists(list)
                            }
                        }
                    }
                    // The day list and the calendar show one day; when it changes, each slides it within itself. The
                    // calendar keeps the divider's width and slides with the list's edge, so it never reflows.
                    ZStack(alignment: .topLeading) {
                        TimelineColumn(timeline: snapshot.timeline, model: model, dormant: dormant)
                            .equatable()
                            .frame(width: width - list)
                            .frame(maxHeight: .infinity, alignment: .top)
                            .offset(x: dayList)
                        lists(.day, dayArrows: true)
                            .frame(width: dayList)
                            .frame(maxHeight: .infinity, alignment: .top)
                    }
                    .overlay(alignment: .leading) { ListDivider(model: model, width: width, shown: toToday).offset(x: dayList) }
                    .frame(width: width, alignment: .leading)
                    .frame(maxHeight: .infinity, alignment: .top)
                    .id(RibbonPlace.today)
                }
                .scrollTargetLayout()
                .background { RibbonHooks(model: model, swipe: swipe, distance: width - list) }
                }
            .scrollTargetBehavior(OnePlacePerSwipe(swipe: swipe, model: model))
            .onChange(of: stops, initial: true) { _, stops in swipe.use(stops) }
            .scrollPosition($position, anchor: .leading)
            .scrollIndicators(.hidden)
            .onScrollGeometryChange(for: CGFloat.self) { geometry in
                geometry.contentOffset.x
            } action: { _, x in
                offset = x
                // At rest (a tab's scroll, the size changing) the ribbon stands where the next swipe starts; under the
                // finger it goes no further than the next place either way, as the plugin's screen.
                swipe.moved(within: stops)
                toToday = CGFloat(columns.toToday(at: Double(x)))
                // The selection moves along with the ribbon, whatever moves it; a tab's own scroll leaves it on the tab
                // chosen until it comes to rest or a finger takes the ribbon.
                if swipe.heading.target != nil { return }
                let near = nearest(x, columns, funnel)
                if near != model.place { model.place = near }
            }
            .onScrollPhaseChange { _, new in
                phase = new
                if new == .idle {
                    // Off the Done column, onto Inbox: it closes until the next search, the place where it stood.
                    if model.doneShown, abs(offset - CGFloat(columns.doneStop)) > half / 2 {
                        var instant = Transaction()
                        instant.disablesAnimations = true
                        withTransaction(instant) {
                            model.closeDone()
                            position.scrollTo(id: model.place, anchor: .leading)
                        }
                        return
                    }
                    // At rest the tab bar names where the ribbon stands, whatever moved it there. A touch that stops a tab's
                    // scroll on its way ends that move and leaves the ribbon between two places: it goes on to the nearer
                    // one once the finger lifts, unless the finger takes it (`RibbonHeading`).
                    let near = nearest(offset, columns, funnel)
                    if !model.doneShown, model.place != near { model.place = near }
                    if !model.doneShown, let stop = swipe.rest(at: offset) {
                        swipe.settle(on: CGFloat(stop))
                        return
                    }
                }
                // The ribbon at rest on another place finishes the task being typed, as a tap elsewhere.
                guard new == .idle, model.place != rested else { return }
                rested = model.place
                model.entry.placeSettled(model.place)
            }
            .onAppear {
                rested = model.place
                position.scrollTo(id: model.place, anchor: .leading)
            }
            // Split Soon switched: the places stand elsewhere in the ribbon; it stands at the place the screen keeps.
            .onChange(of: funnel.places) {
                var instant = Transaction()
                instant.disablesAnimations = true
                withTransaction(instant) { position.scrollTo(id: model.place, anchor: .leading) }
            }
            .onChange(of: model.asked) {
                guard let asked = model.asked else { return }
                guard asked.done else {
                    // A tab moves the ribbon by the scroll view's own animation, which a finger on the ribbon stops where
                    // it is: a swipe begun while it runs starts from where the ribbon stands, never from a place an
                    // animation still carries it to.
                    let stop = stopOf(asked.place, columns, funnel)
                    if swipe.scroll != nil {
                        swipe.head(to: stop)
                    } else {
                        withAnimation(.smooth) { position.scrollTo(id: asked.place, anchor: .leading) }
                    }
                    return
                }
                // The Done column is laid out first, then the ribbon goes to it.
                DispatchQueue.main.async { withAnimation(.smooth) { position.scrollTo(x: CGFloat(columns.doneStop)) } }
            }
        }
    }

    /// The place nearest the ribbon's offset: the tab bar's selection moves along with a swipe. The Done column counts as
    /// Inbox, beside it.
    private func nearest(_ x: CGFloat, _ columns: RibbonColumns, _ funnel: FunnelModel) -> RibbonPlace {
        var stops: [(RibbonPlace, CGFloat)] = funnel.places.map { RibbonPlace(key: $0) }.map { ($0, stopOf($0, columns, funnel)) }
        if columns.done { stops.append((.inbox, CGFloat(columns.doneStop))) }
        return stops.min { abs($0.1 - x) < abs($1.1 - x) }?.0 ?? .today
    }

    /// Where a place's left edge stands in the ribbon: the core's places stand at the ribbon's stops in their order, after
    /// the Done column while it shows.
    private func stopOf(_ place: RibbonPlace, _ columns: RibbonColumns, _ funnel: FunnelModel) -> CGFloat {
        let stops = columns.stops.dropFirst(columns.done ? 1 : 0)
        guard let index = funnel.places.firstIndex(of: place.key), index < stops.count else { return CGFloat(stops.last ?? 0) }
        return CGFloat(stops[stops.startIndex + index])
    }

    /// The day list's width for its saved share of the screen, within the bounds the core gives (`rules.listWidths`).
    private func listWidth(_ width: CGFloat) -> CGFloat {
        model.listWidths(share: model.listShare, viewWidth: width).map { CGFloat($0.width) } ?? width / 2
    }

    /// A column of lists, known to the scroll position by the place that shows it at the screen's left edge.
    private func column(_ key: String, _ width: CGFloat, in funnel: FunnelModel, @ViewBuilder content: () -> some View) -> some View {
        content()
            .frame(width: width, alignment: .leading)
            .frame(maxHeight: .infinity, alignment: .top)
            .id(RibbonPlace(key: funnel.place(leftOf: key) ?? key))
    }

    @ViewBuilder
    private func lists(_ column: BoardColumn, dayArrows: Bool = false) -> some View {
        if let list = snapshot.lists[column] {
            ListColumn(list: list, model: model, dayArrows: dayArrows, dormant: dormant)
                .equatable()
        }
    }
}

/// The menu for every picked task (`tasks.bulkMenu`), the plugin's bulk menu: the statuses, priorities, labels, moves,
/// Section, Project, Delete. Any action ends Select Tasks but a label, which keeps the menu and the picks for the next.
struct BulkMenu<Label: View>: View {
    @Bindable var model: BoardModel
    @ViewBuilder let label: Label
    @State private var menu: TaskMenuModel?
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let items = model.pickedItems
        // The label is drawn by SwiftUI (its glass); the menu is the system's UIKit menu over it, as a card's, so a page
        // left open (the Project page's checks, a label set) is drawn again in place after each pick instead of closing
        // back to the first page.
        Button {} label: { label }
            .allowsHitTesting(false)
            .overlay {
                BulkMenuButton(nodes: menu.map { TaskMenu(items: items, menu: $0, model: model).nodes } ?? [], palette: { model.ink($0, dark: scheme == .dark) })
                    .accessibilityHidden(true)
            }
            .tint(.primary)
            .disabled(items.isEmpty)
            .task(id: BulkRead(picked: model.picked, file: model.snapshot?.tasksText)) { menu = items.isEmpty ? nil : await model.bulkMenu() }
    }
}

/// The bulk menu's button: a clear UIKit button over the label, opening the menu on a tap; the menu, while up, drawn
/// again in place on the page that shows (`MenuOpener.refresh`'s way), a row that opens a sheet run once it has gone.
private struct BulkMenuButton: UIViewRepresentable {
    let nodes: [MenuNode]
    let palette: (String) -> UIColor?

    func makeUIView(context: Context) -> MenuButton {
        let button = MenuButton()
        button.showsMenuAsPrimaryAction = true
        button.preferredMenuElementOrder = .fixed
        return button
    }

    func updateUIView(_ button: MenuButton, context: Context) {
        button.isEnabled = !nodes.isEmpty
        button.show(MenuNode.uiMenu(nodes, later: { [weak button] work in button?.later.append(work) }, palette: palette))
    }

    final class MenuButton: UIButton {
        var later: [@MainActor () -> Void] = []
        private var showing = false
        /// The menu as last drawn, up or not: what a redraw compares with.
        private var drawn: MenuShape?
        /// The menu read while one was up: the button takes it once that one has gone. Setting the button's menu while it
        /// is up puts the system's menu back on its first page under the finger.
        private var pending: UIMenu?

        func show(_ next: UIMenu) {
            let shape = MenuOpener.shape(next)
            let shown = drawn
            drawn = shape
            guard showing, let interaction = contextMenuInteraction else {
                menu = next
                return
            }
            pending = next
            guard MenuShape.needsUpdate(shown: shown, next: shape) else { return }
            interaction.updateVisibleMenu { visible in
                guard let path = MenuShape.path(toPage: visible.title, in: shape) else { return visible }
                return MenuOpener.page(at: path, in: next) ?? visible
            }
        }

        override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, willDisplayMenuFor configuration: UIContextMenuConfiguration, animator: (any UIContextMenuInteractionAnimating)?) {
            super.contextMenuInteraction(interaction, willDisplayMenuFor: configuration, animator: animator)
            showing = true
        }

        override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, willEndFor configuration: UIContextMenuConfiguration, animator: (any UIContextMenuInteractionAnimating)?) {
            super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
            showing = false
            if let pending {
                menu = pending
                self.pending = nil
            }
            let work = later
            later = []
            guard !work.isEmpty else { return }
            if let animator {
                animator.addCompletion { work.forEach { $0() } }
            } else {
                work.forEach { $0() }
            }
        }
    }
}

/// The bulk menu is read again for other picks and after each write: a label set keeps the menu open, ticked anew.
private struct BulkRead: Equatable {
    let picked: Set<String>
    let file: String?
}

/// The ribbon's own scroll view, reached from inside it: SwiftUI keeps no switch for these.
/// - It stops at Inbox and at Today as it stops at Soon: no rubber band past its ends that the places between have not.
/// - At Today a sideways swipe that the core's `days.stepFunnel` leads to another day's calendar carries the day, as the
///   plugin's swipe does: the ribbon stays, the day slides under the finger (`BoardModel.followDaySwipe`), and let go it
///   runs on or springs back. Any other swipe is the ribbon's own paging, which waits for this one to decline.
private struct RibbonHooks: UIViewRepresentable {
    let model: BoardModel
    let swipe: RibbonSwipe
    /// How far the finger carries a whole day: the calendar's width, the column under the finger (the plugin's lead lane).
    let distance: CGFloat

    func makeUIView(context: Context) -> Probe { Probe(swipe: context.coordinator, ribbon: swipe) }

    func updateUIView(_ probe: Probe, context: Context) {
        context.coordinator.model = model
        context.coordinator.distance = distance
    }

    func makeCoordinator() -> DaySwipe { DaySwipe() }

    final class Probe: UIView {
        let swipe: DaySwipe
        let ribbon: RibbonSwipe

        init(swipe: DaySwipe, ribbon: RibbonSwipe) {
            self.swipe = swipe
            self.ribbon = ribbon
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { fatalError("not from a storyboard") }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            var view = superview
            while let next = view, !(next is UIScrollView) { view = next.superview }
            guard let ribbon = view as? UIScrollView else { return }
            ribbon.bounces = false
            self.ribbon.attach(to: ribbon)
            swipe.attach(to: ribbon)
        }
    }
}

/// The day carried by the finger on the calendar, as the plugin's `Swipe` and `ScreenPager`: it follows the finger up to a
/// whole day, and let go it arrives when the day has come half the way or a flick sends it on, else it springs back.
@MainActor
final class DaySwipe: NSObject, UIGestureRecognizerDelegate {
    weak var model: BoardModel?
    var distance: CGFloat = 1
    private weak var ribbon: UIScrollView?
    private var shift = 0

    func attach(to ribbon: UIScrollView) {
        guard self.ribbon !== ribbon else { return }
        self.ribbon = ribbon
        let pan = UIPanGestureRecognizer(target: self, action: #selector(pan(_:)))
        pan.delegate = self
        ribbon.addGestureRecognizer(pan)
        // A lift takes the touch before the pan has seen it move, so the pan would stay waiting the whole carry and keep
        // the ribbon's pan waiting on it (a dropped section's rows then came in under the rows below): it fails then.
        model?.carryBegins = { [weak pan] in
            guard let pan, pan.state == .possible else { return }
            pan.isEnabled = false
            pan.isEnabled = true
        }
        ribbon.panGestureRecognizer.require(toFail: pan)
    }

    func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
        guard let pan = recognizer as? UIPanGestureRecognizer, let ribbon, let model else { return false }
        let atToday = abs(ribbon.contentOffset.x - (ribbon.contentSize.width - ribbon.bounds.width)) < 1
        let velocity = pan.velocity(in: ribbon)
        guard atToday, abs(velocity.x) > abs(velocity.y) else { return false }
        shift = velocity.x < 0 ? 1 : -1
        return model.beginDaySwipe(shift)
    }

    @objc private func pan(_ pan: UIPanGestureRecognizer) {
        guard let model, let ribbon else { return }
        let dx = pan.translation(in: ribbon).x
        let share = -CGFloat(shift) * dx / max(1, distance)
        switch pan.state {
        case .changed:
            model.followDaySwipe(share)
        case .ended:
            // A quick flick can end with no step after its start: the day takes the finger's last place first, so the
            // let-go never reads a day that has not moved.
            model.followDaySwipe(share)
            let speed = -CGFloat(shift) * pan.velocity(in: ribbon).x / 1000
            Task { await model.endDaySwipe(speed: speed) }
        case .cancelled, .failed:
            Task { await model.endDaySwipe(speed: 0) }
        default:
            break
        }
    }
}

/// The finger's swipe of the ribbon, kept by reference so the scroll's target, asked as the finger lets go, reads it then.
/// The place a swipe starts from is fixed the moment the finger touches the ribbon (`began`), never left to an earlier
/// scroll: right after launch nothing has scrolled yet, and a swipe then once ran on past Soon (`RibbonPaging`).
@MainActor
final class RibbonSwipe: NSObject {
    /// The ribbon's own scroll view.
    private(set) weak var scroll: UIScrollView?
    private(set) var paging = RibbonPaging(stops: [0])
    /// The place the swipe under the finger started from.
    private(set) var from: Int?
    /// The place the last swipe sent the ribbon to, while it still glides there.
    private var headedTo: Int?

    func attach(to scroll: UIScrollView) {
        guard self.scroll !== scroll else { return }
        self.scroll = scroll
        scroll.panGestureRecognizer.addTarget(self, action: #selector(panned(_:)))
    }

    /// The ribbon's move no finger makes (a tab's, its settling on a place), while it runs: the tab bar keeps the tab
    /// chosen meanwhile. The one owner of every such move: the scroll view's own animation, which a touch stops.
    private(set) var heading = RibbonHeading()

    /// The ribbon moves to `stop` by itself, as a tab asks.
    func head(to stop: CGFloat) {
        guard let scroll else { return }
        heading.head(to: Double(stop), from: Double(scroll.contentOffset.x))
        guard heading.target != nil else { return }
        scroll.setContentOffset(CGPoint(x: stop, y: scroll.contentOffset.y), animated: true)
    }

    /// The ribbon came to rest at `offset`: the move under way is over; the place it should settle on, between two.
    func rest(at offset: CGFloat) -> Double? {
        heading.rest(at: Double(offset), in: paging)
    }

    /// The ribbon left between two places goes on to `stop` once no finger holds it; a finger that takes it meanwhile
    /// swipes it instead.
    func settle(on stop: CGFloat) {
        guard let scroll else { return }
        if scroll.isTracking {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in self?.settle(on: stop) }
            return
        }
        guard !scroll.isDragging, !scroll.isDecelerating, abs(scroll.contentOffset.x - stop) >= 0.5 else { return }
        head(to: stop)
    }

    @objc private func panned(_ pan: UIPanGestureRecognizer) {
        guard pan.state == .began, let scroll else { return }
        heading.taken()
        from = paging.start(at: Double(scroll.contentOffset.x), gliding: scroll.isDecelerating ? headedTo : nil)
    }

    /// Where the places stand, from the ribbon's first layout on, so a swipe right after launch knows them.
    func use(_ stops: [CGFloat]) {
        let paging = RibbonPaging(stops: stops.map(Double.init))
        if paging != self.paging { self.paging = paging }
    }

    /// The ribbon moved within `stops`. Under the finger it goes no further than the places next to where the swipe
    /// started, either way.
    func moved(within stops: [CGFloat]) {
        use(stops)
        guard let scroll, scroll.isDragging, let from, paging.stops.indices.contains(from) else { return }
        let x = Double(scroll.contentOffset.x)
        let held = paging.clamp(x, from: from)
        if held != x { scroll.contentOffset.x = CGFloat(held) }
    }

    /// Where the ribbon let go at `proposed` lands: one place at most from where the finger took it, as the core's
    /// `swipeLanding` says; a scroll with no finger on it lands where the ribbon's own move heads, else on the nearest
    /// place (the size changing).
    func landing(_ proposed: CGFloat, rule: (Double, Double, Double) -> Int) -> CGFloat {
        guard let scroll, scroll.panGestureRecognizer.state != .possible, let from, paging.stops.indices.contains(from) else {
            return CGFloat(heading.landing(Double(proposed), in: paging))
        }
        let speed = -Double(scroll.panGestureRecognizer.velocity(in: scroll).x) / 1000
        let landed = paging.landing(from: from, offset: Double(scroll.contentOffset.x), speed: speed, rule: rule)
        headedTo = landed
        self.from = nil
        return CGFloat(paging.stops[landed])
    }
}

/// The ribbon follows the finger and, let go, goes on to the next place or back to the one it was taken from, as the
/// plugin's screen swipe: the core's `swipeLanding` decides, never further than the next place. A scroll with no finger
/// (a tab, the size changing) settles on the nearest place.
private struct OnePlacePerSwipe: ScrollTargetBehavior {
    let swipe: RibbonSwipe
    let model: BoardModel

    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        let proposed = target.rect.minX
        target.rect.origin.x = MainActor.assumeIsolated {
            swipe.landing(proposed) { moved, distance, speed in
                model.swipeLanding(moved: CGFloat(moved), distance: CGFloat(distance), speed: CGFloat(speed))
            }
        }
    }
}

/// The plus, the cancel target while a carry is under way: it alone reads whether one is, so a carry lifted or landing
/// redraws the plus, not the board.
private struct CarriedPlus: View {
    let model: BoardModel
    let accent: Color
    let open: () -> Void

    var body: some View {
        PlusButton(open: open, accent: accent, cancelling: model.showsCancelTarget, drag: model.drag, onCarry: { model.startCarryingPlus() })
    }
}
