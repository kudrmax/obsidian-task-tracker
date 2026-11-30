import Foundation

/// `FunnelModel` (`tasks.funnel`, docs/door.md «Soon in two»): the ribbon's places, columns, stops and names, Soon whole or
/// split, ready to draw. The app lists none of them itself.
public struct FunnelModel: Decodable, Hashable, Sendable {
    /// A place the ribbon rests at: the two columns it shows, left and right, and whether they split the screen in half
    /// (every place of lists) or the divider sets the day list against the calendar (the calendar's).
    public struct Stop: Decodable, Hashable, Sendable {
        public let place: String
        public let columns: [String]
        public let lists: [String]
        public let halves: Bool
    }

    /// An icon of the plugin's wheel: its glyph's key, its words, the list it brings into sight.
    public struct WheelIcon: Decodable, Hashable, Sendable {
        public let key: String
        public let name: String
        public let shows: String?
    }

    public let split: Bool
    /// The ribbon's places left to right.
    public let places: [String]
    /// The ribbon's columns left to right, Inbox over Backlog first, the timeline last.
    public let strip: [String]
    public let stops: [Stop]
    public let wheel: [WheelIcon]
    /// Each list's name, as the settings name it.
    public let names: [String: String]
    public let calendar: String

    /// The columns of lists left of the day list, each half the screen wide.
    public var halfColumns: [String] { Array(strip.prefix { $0 != "day" }) }

    /// How many places split the screen in half: every one but the calendar's.
    public var halfStops: Int { stops.filter(\.halves).count }

    /// The place whose stop has `column` at its left: the ribbon's scroll target for that column. Where to go to show a
    /// list is the core's `days.funnelPlaceShowing`, never this.
    public func place(leftOf column: String) -> String? {
        stops.first { $0.columns.first == column }?.place
    }
}

extension TaskBoard {
    /// The funnel under the settings as they are now (`tasks.funnel`).
    public func funnel(now: Date? = nil) throws -> FunnelModel {
        try read("tasks.funnel", [], over: settingsOnly(now: now))
    }
}
