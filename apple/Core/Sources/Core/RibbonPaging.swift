/// The ribbon of lists (Inbox, Soon, Today; Inbox, This month, This week, Today while Soon is split) paged by the finger: one swipe moves it one place at most, as the plugin's
/// screen swipe. Where it lands is the core's (`rules.swipeLanding`); this type only keeps that answer to the places
/// next to the one the swipe started from, whatever the answer, the glide or the finger's speed.
public struct RibbonPaging: Sendable, Equatable {
    /// Where each place's left edge stands in the ribbon, left to right.
    public let stops: [Double]

    public init(stops: [Double]) {
        self.stops = stops
    }

    /// The place nearest `offset`.
    public func nearest(_ offset: Double) -> Int {
        stops.indices.min { abs(stops[$0] - offset) < abs(stops[$1] - offset) } ?? 0
    }

    /// The place a swipe starts from, fixed when the finger touches the ribbon: the place a running glide is headed to,
    /// else the place nearest where the ribbon stands.
    public func start(at offset: Double, gliding headedTo: Int?) -> Int {
        if let headedTo, stops.indices.contains(headedTo) { return headedTo }
        return nearest(offset)
    }

    /// How far the finger may draw the ribbon: no further than the places next to `from`.
    public func clamp(_ offset: Double, from: Int) -> Double {
        let low = stops[max(0, from - 1)]
        let high = stops[min(stops.count - 1, from + 1)]
        return min(high, max(low, offset))
    }

    /// The place a swipe started at `from` lands on, let go at `offset` with `speed` (points per millisecond, onward
    /// positive): `rule` is the core's `swipeLanding(moved, distance, speed)`; its answer is kept to one place either way.
    public func landing(from: Int, offset: Double, speed: Double, rule: (_ moved: Double, _ distance: Double, _ speed: Double) -> Int) -> Int {
        let moved = offset - stops[from]
        let next = moved > 0 ? from + 1 : from - 1
        guard moved != 0, stops.indices.contains(next) else { return from }
        let shift = rule(moved, abs(stops[next] - stops[from]), speed)
        let onward = shift == 0 ? from : next
        return min(stops.count - 1, max(0, onward))
    }
}

/// The widths of the ribbon's columns, as the plugin's screen: at every place of lists (Inbox and Soon; Inbox, This month
/// and This week while Soon is split) the two columns shown split the screen in half; only at Today the divider sets the
/// day list's width (`list`) against the calendar. Between the last place of lists and Today the day list's edge glides
/// from the half to the divider with the ribbon (`toToday`); the calendar keeps its width and slides along, so it never
/// reflows.
public struct RibbonColumns: Sendable, Equatable {
    /// The screen's width.
    public let width: Double
    /// The day list's width at Today, the divider's.
    public let list: Double
    /// Whether the Done column the search opens stands left of Inbox.
    public let done: Bool
    /// How many places of lists stand left of Today, each a column half the screen wide: the core's stops that halve
    /// the screen (`FunnelModel.halfStops`), two with Soon whole.
    public let lists: Int

    public init(width: Double, list: Double, done: Bool, lists: Int = 2) {
        self.width = width
        self.list = list
        self.done = done
        self.lists = max(1, lists)
    }

    /// Every list column's width (Inbox's, Soon's or a part's, Done's): half the screen, whatever the divider.
    public var half: Double { width / 2 }
    /// Where the Done column stands while shown: the ribbon's start.
    public var doneStop: Double { 0 }
    /// How far Inbox stands right of the ribbon's start: the Done column's width while shown.
    public var lead: Double { done ? half : 0 }
    /// Where each place's left edge stands: Done (while shown), each place of lists, Today.
    public var stops: [Double] { (done ? [doneStop] : []) + (0...lists).map { lead + Double($0) * half } }
    /// The calendar's width: the screen less the divider's list.
    public var calendar: Double { width - list }
    /// Where the last place of lists stands, the one next to Today.
    private var lastList: Double { lead + Double(lists - 1) * half }

    /// How far the ribbon at `offset` has come from the last place of lists to Today, 0 to 1.
    public func toToday(at offset: Double) -> Double {
        min(1, max(0, (offset - lastList) / max(1, width - half)))
    }

    /// The day list's width with the ribbon `toToday` of the way from the last place of lists to Today.
    public func dayList(toToday: Double) -> Double {
        half + (list - half) * min(1, max(0, toToday))
    }
}
