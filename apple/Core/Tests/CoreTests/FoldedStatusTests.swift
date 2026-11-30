import Foundation
import Testing
@testable import Core

/// Max, 2026-11-12: a folded card's menu is the whole task's (a move takes all its subtasks), but Done, In Progress and
/// Won't Do are for the step the card shows, the task he looks at. Max, issue #71: the folded card is that step, so its
/// marks, Rename, Notes, Delete and the opens are the step's too, and its colour is the task's labels and the step's.
@Suite struct FoldedStatusTests {
    static let day = "2026-11-11"
    static let file = [
        "## Inbox", "",
        "- [ ] Навести порядок #label/Calm 📁",
        "\t- [/] Проверить проекты #label/Quick",
        "\t\t- Сначала рабочие",
        "\t- [ ] Раскидать Inbox",
        "- [ ] Разобрать почту 📁",
        "\t- [ ] Ответить Ане", "",
        "## Now", "", "## Soon", "", "## Backlog", "", "## Done", "",
    ].joined(separator: "\n")
    static let settings = #"{"labels":[{"name":"Quick","color":"green"},{"name":"Calm","color":"blue"}]}"#
    static let measures = TimelineMeasures(hour: 50, cardHeight: 35, cardGap: 2, itemInset: 1, itemGap: 2, overlayInset: 18)

    let core = try! PhoneCore(script: Fixtures.phoneScript)

    func vault() -> FakeVault {
        let vault = FakeVault(Self.file)
        vault.settings = Self.settings
        return vault
    }

    func folded(_ title: String = "Навести порядок") throws -> (BoardCard, TaskMenuModel) {
        let board = TaskBoard(core: core, vault: vault(), projectsScreen: MemoryText(), clock: { Fixtures.date(7, 9) })
        let snapshot = try board.snapshot(day: Self.day, measures: Self.measures, now: Fixtures.date(7, 9))
        let card = try #require(snapshot.lists.values.flatMap(\.cards).first { $0.item.title == title })
        return (card, try #require(snapshot.menus[card.item.id]))
    }

    @Test func theStatusRowsOfAFoldedCardWriteItsShownStep() throws {
        let (card, menu) = try folded()
        #expect(menu.statusTasks.map(\.title) == ["Проверить проекты"])
        for status in menu.statuses {
            #expect(menu.targets(ofStatus: status.id, [card.item]).map(\.title) == ["Проверить проекты"], "\(status.id)")
        }
    }

    @Test func whatIsAboutTheOneTaskWritesTheShownStepAndThePlaceAndColourTheWholeTask() throws {
        let (card, menu) = try folded()
        let titles = { (id: String) in menu.targets(of: id, [card.item]).map(\.title) }
        for id in ["rename", "delete", "openFull", "openInObsidian"] {
            #expect(menu.writes(id) == .shown, "\(id)")
            #expect(titles(id) == ["Проверить проекты"], "\(id)")
        }
        for id in ["today", "tomorrow", "pickDate", "repeat", "level", "label", "project", "subtask"] {
            #expect(menu.writes(id) == .whole, "\(id)")
            #expect(titles(id) == ["Навести порядок"], "\(id)")
        }
    }

    @Test func notesAreOfferedForTheShownStepAndWriteIt() throws {
        let (_, busy) = try folded()
        #expect(busy.writes("description") == nil)
        let (card, menu) = try folded("Разобрать почту")
        #expect(menu.writes("description") == .shown)
        #expect(menu.targets(of: "description", [card.item]).map(\.title) == ["Ответить Ане"])
    }

    @Test func aFoldedCardDrawsItsShownStepsMarksAndTheColoursOfBoth() throws {
        let (card, _) = try folded()
        #expect(card.face.inProgress)
        #expect(card.face.hasDescription)
        #expect(card.item.colors == ["blue"])
        #expect(card.item.card.colors == ["green", "blue"])
        let board = TaskBoard(core: core, vault: vault())
        let green = try board.rule("rules.shadesOf", ["green", "dark"], as: Shades.self)
        let blue = try board.rule("rules.shadesOf", ["blue", "dark"], as: Shades.self)
        #expect(card.paint?.colors.map(\.dark) == [green, blue])
    }

    /// Max, issue #71: Subtask on a folded card goes last under the step it shows; the task stays folded, showing it.
    @Test func subtaskOnAFoldedCardGoesUnderItsShownStepAndTheCardShowsIt() throws {
        let vault = vault()
        let board = TaskBoard(core: core, vault: vault, projectsScreen: MemoryText(), clock: { Fixtures.date(7, 9) })
        let snapshot = try board.snapshot(day: Self.day, measures: Self.measures, now: Fixtures.date(7, 9))
        let cards = snapshot.lists.values.flatMap(\.cards)
        let card = try #require(cards.first { $0.item.title == "Разобрать почту" })
        #expect(try #require(snapshot.menus[card.item.id]).subtaskOnStep)
        try board.write("tasks.stepSubtask", [card.item.key.json, "Позвонить"])
        #expect(vault.text.contains("\t- [ ] Ответить Ане\n\t\t- [ ] Позвонить\n"))
        let after = try board.snapshot(day: Self.day, measures: Self.measures, now: Fixtures.date(7, 9))
        let folded = try #require(after.lists.values.flatMap(\.cards).first { $0.item.title == "Разобрать почту" })
        #expect(folded.item.card.text == "Позвонить")
    }
}
