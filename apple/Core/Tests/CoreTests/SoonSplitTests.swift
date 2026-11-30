import Foundation
import Testing
@testable import Core

/// Soon in two (`docs/superpowers/specs/2026-11-30-soon-split-design.md`): with Split Soon on, the ribbon has a place more,
/// every place of lists still halves the screen, one swipe still moves one place, and every list the core names is drawn.
@Suite struct SoonSplitTests {
    static let file = [
        "## Inbox", "", "- [ ] Call the bank", "", "## Now", "", "- [ ] Today's", "",
        "## Soon", "", "### This week", "- [ ] Reply to Vanya", "#### Evening", "- [ ] Gym 📅 2026-11-09",
        "### This month", "- [ ] Start the blog", "", "## Backlog", "", "## Done", "",
    ].joined(separator: "\n")

    let core = try! PhoneCore(script: Fixtures.phoneScript)

    func board(split: Bool) -> TaskBoard {
        let vault = FakeVault(Self.file)
        vault.settings = split ? #"{"soonSplit": true}"# : ""
        return TaskBoard(core: core, vault: vault, clock: { Fixtures.date(7, 9) })
    }

    @Test func splitTheFunnelHasFourPlacesAndTheirNames() throws {
        let model = try board(split: true).funnel()
        #expect(model.split)
        #expect(model.places == ["inbox", "soonFar", "soonNear", "calendar"])
        #expect(model.halfColumns == ["inbox", "soonFar", "soonNear"])
        #expect(model.halfStops == 3)
        #expect(model.names["soonFar"] == "This month" && model.names["soonNear"] == "This week")
        #expect(model.place(leftOf: "soonNear") == "soonNear")
        #expect(model.place(leftOf: "day") == "calendar")
    }

    @Test func wholeTheFunnelIsAsBefore() throws {
        let model = try board(split: false).funnel()
        #expect(!model.split)
        #expect(model.places == ["inbox", "soon", "calendar"])
        #expect(model.halfColumns == ["inbox", "soon"])
        #expect(model.halfStops == 2)
    }

    @Test func everyPlaceOfListsHalvesTheScreenAndOnlyTodayTakesTheDivider() {
        for list in [120.0, 201, 300] {
            let columns = RibbonColumns(width: 402, list: list, done: false, lists: 3)
            #expect(columns.half == 201)
            #expect(columns.stops == [0, 201, 402, 603])
            #expect(columns.toToday(at: 402) == 0)
            #expect(columns.dayList(toToday: columns.toToday(at: 402)) == 201)
            #expect(columns.toToday(at: 603) == 1)
            #expect(columns.dayList(toToday: 1) == list)
        }
    }

    @Test func betweenThisWeekAndTodayTheEdgeGlides() {
        let columns = RibbonColumns(width: 400, list: 300, done: false, lists: 3)
        #expect(columns.toToday(at: 200) == 0)
        #expect(columns.toToday(at: 400) == 0)
        #expect(columns.toToday(at: 500) == 0.5)
        #expect(columns.dayList(toToday: 0.5) == 250)
    }

    @Test func theDoneColumnMovesEveryPlaceByHalfSplitToo() {
        let columns = RibbonColumns(width: 400, list: 120, done: true, lists: 3)
        #expect(columns.stops == [0, 200, 400, 600, 800])
        #expect(columns.toToday(at: 800) == 1)
    }

    @Test func wholeTheColumnsAreTheOldOnes() {
        for done in [false, true] {
            let old = RibbonColumns(width: 402, list: 300, done: done)
            let counted = RibbonColumns(width: 402, list: 300, done: done, lists: 2)
            #expect(old == counted)
            #expect(old.stops == counted.stops)
        }
    }

    /// Max, three times: one swipe moves the lists one place, never two; with a place more, still.
    @Test func oneSwipeMovesOnePlaceOverEveryStopSplit() throws {
        let board = board(split: true)
        let model = try board.funnel()
        let rule = { (moved: Double, distance: Double, speed: Double) in
            (try? board.swipeLanding(moved: moved, distance: distance, speed: speed)) ?? 0
        }
        for done in [false, true] {
            let columns = RibbonColumns(width: 402, list: 260, done: done, lists: model.halfStops)
            #expect(columns.stops.count == model.places.count + (done ? 1 : 0))
            let paging = RibbonPaging(stops: columns.stops)
            for from in paging.stops.indices {
                for offset in stride(from: -100.0, through: 1100, by: 50) {
                    for speed in [-9.0, -0.5, 0, 0.5, 9] {
                        let landed = paging.landing(from: from, offset: paging.clamp(offset, from: from), speed: speed, rule: rule)
                        #expect(abs(landed - from) <= 1, "from \(from) at \(offset), speed \(speed) → \(landed)")
                    }
                }
            }
            let first = done ? 1 : 0
            #expect(paging.landing(from: first, offset: paging.stops[first + 1], speed: 9, rule: rule) == first + 1)
            #expect(paging.landing(from: first + 1, offset: paging.stops[first + 2], speed: 9, rule: rule) == first + 2)
            #expect(paging.landing(from: first + 3, offset: paging.stops[first + 2], speed: -9, rule: rule) == first + 2)
        }
    }

    @Test func theScreenDrawsBothPartsSplitAndSoonWhole() throws {
        let split = try board(split: true).snapshot(day: nil, measures: FunnelViewTests.measures)
        #expect(Set(split.lists.keys) == [.inbox, .backlog, .soonFar, .soonNear, .day])
        #expect(split.lists[.soonFar]?.title == "This month")
        #expect(split.lists[.soonNear]?.title == "This week")
        #expect(split.lists[.soonFar]?.cards.map(\.item.title) == ["Start the blog"])
        #expect(split.lists[.soonNear]?.cards.map(\.item.title) == ["Reply to Vanya"])
        #expect(split.lists[.soonFar]?.titleDrop?["list"].string == "soonFar")
        #expect(split.model.split)
        #expect(split.screen.soonNear.map(\.title) == ["Reply to Vanya"])
        let whole = try board(split: false).snapshot(day: nil, measures: FunnelViewTests.measures)
        #expect(Set(whole.lists.keys) == [.inbox, .backlog, .soon, .day])
        #expect(whole.lists[.soon]?.title == "Soon")
        #expect(whole.screen.soonFar.isEmpty && whole.screen.soonNear.isEmpty)
    }

    @Test func theTwoColumnsViewLaysOutBothParts() throws {
        let view = try board(split: true).funnelView()
        #expect(view.view.layout.columns.map(\.id) == [.inbox, .soonFar, .soonNear, .day, .timeline])
        let rows = try board(split: true)
        try rows.setViewMode(.rows)
        #expect(try rows.snapshot(day: nil, measures: FunnelViewTests.measures).presentation.body == .rows(lists: [.inbox, .backlog, .soonFar, .soonNear, .day], scrolls: true))
    }

    @Test func aSwipeWalksThePartsOnePlaceEach() throws {
        let board = board(split: true)
        #expect(try board.stepFunnel(mode: "inbox", date: "2026-11-07", shift: 1)?.mode == "soonFar")
        #expect(try board.stepFunnel(mode: "soonFar", date: "2026-11-07", shift: 1)?.mode == "soonNear")
        #expect(try board.stepFunnel(mode: "soonNear", date: "2026-11-07", shift: 1)?.mode == "calendar")
    }

    @Test func aDragBetweenThePartsMovesTheLine() throws {
        let vault = FakeVault(Self.file)
        vault.settings = #"{"soonSplit": true}"#
        let board = TaskBoard(core: core, vault: vault, clock: { Fixtures.date(7, 9) })
        let snapshot = try board.snapshot(day: nil, measures: FunnelViewTests.measures)
        let blog = try #require(snapshot.lists[.soonFar]?.cards.first)
        let to = try #require(snapshot.lists[.soonNear]?.titleDrop)
        let tasks: JSONValue = [["key": blog.item.key.json, "from": "soonFar"]]
        let preview = try board.dropPreview(tasks, to: to, over: snapshot, measures: FunnelViewTests.measures)
        #expect(preview.snapshot.lists[.soonNear]?.cards.map(\.item.title).contains("Start the blog") == true)
        try board.write("tasks.drop", [tasks, to, .string(snapshot.day)])
        let after = try board.snapshot(day: nil, measures: FunnelViewTests.measures)
        #expect(after.lists[.soonNear]?.cards.map(\.item.title).contains("Start the blog") == true)
        #expect(after.lists[.soonFar]?.cards.isEmpty == true)
    }

    /// A found task: the ribbon goes where the core says its list shows, staying where it shows already.
    @Test func aFoundTaskGoesWhereTheCoreShowsItsList() throws {
        let board = board(split: true)
        let showing = { (list: String, spot: String) -> String? in
            try? board.read("days.funnelPlaceShowing", [.string(list), .string(spot)], over: board.settingsOnly()).string
        }
        #expect(showing("soonFar", "inbox") == "inbox")
        #expect(showing("soonNear", "inbox") == "soonFar")
        #expect(showing("soon", "calendar") == "soonNear")
        #expect(showing("backlog", "soonNear") == "inbox")
        let shown: [String]? = try? board.read("days.viewEntryLists", [.string("twoColumns"), .string("soonFar")], over: board.settingsOnly()).decode([String].self)
        #expect(shown == ["soonFar", "soonNear"])
        #expect(try board.read("days.funnelPlaceShowing", [.string("soon"), .string("inbox")], over: self.board(split: false).settingsOnly()).string == "inbox")
    }

    @Test func theSettingsOfferTheSwitchAndThePartNames() throws {
        let board = board(split: false)
        let form: SettingsForm = try board.read("settings.form", over: board.settingsOnly())
        #expect(!form.soonSplit)
        #expect(form.soonPartOrder == ["soonFar", "soonNear"])
        #expect(form.sections["soonFar"] == "This month")
    }
}

/// Decision 30: a Soon part renamed in the settings renames its heading in the tasks file, so its tasks stay in it.
@Suite struct SoonPartRenameTests {
    @Test func aPartRenamedKeepsItsTasks() throws {
        let vault = FakeVault(SoonSplitTests.file)
        vault.settings = #"{"soonSplit": true}"#
        let core = try PhoneCore(script: Fixtures.phoneScript)
        let board = TaskBoard(core: core, vault: vault, clock: { Fixtures.date(7, 9) })
        try board.writeSettings("settings.setSection", [.string("soonNear"), .string("Next days")])
        #expect(vault.text.contains("### Next days\n- [ ] Reply to Vanya"))
        #expect(!vault.text.contains("### This week"))
    }
}
