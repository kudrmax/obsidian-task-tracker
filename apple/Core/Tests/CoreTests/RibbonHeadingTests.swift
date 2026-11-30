import Testing
@testable import Core

/// QA, 11-30: a tab tapped, a swipe at once while the ribbon still glided there, and the next tab tap did nothing (or the
/// ribbon stopped a place short): the tap's move outlived the swipe that stopped it.
@Suite struct RibbonHeadingTests {
    /// Inbox, This month, This week, Today.
    static let paging = RibbonPaging(stops: [0, 201, 402, 603])

    @Test func aFingerEndsTheTabsMove() {
        var heading = RibbonHeading()
        heading.head(to: 603, from: 0)
        #expect(heading.target == 603)
        heading.taken()
        #expect(heading.target == nil)
        #expect(heading.landing(201, in: Self.paging) == 201)
    }

    @Test func aMoveStoppedShortByATouchIsOverAndTheRibbonSettlesOnThePlaceNearest() {
        var heading = RibbonHeading()
        heading.head(to: 603, from: 0)
        #expect(heading.rest(at: 198.3, in: Self.paging) == 201)
        #expect(heading.target == nil)
    }

    @Test func aMoveArrivedRestsWhereItIs() {
        var heading = RibbonHeading()
        heading.head(to: 402, from: 0)
        #expect(heading.rest(at: 402, in: Self.paging) == nil)
        #expect(heading.target == nil)
    }

    @Test func theNextTabMoveLandsWhereItHeadsNotWhereTheLastOneStopped() {
        var heading = RibbonHeading()
        heading.head(to: 603, from: 0)
        _ = heading.rest(at: 198.3, in: Self.paging)
        heading.head(to: 0, from: 201)
        #expect(heading.landing(201, in: Self.paging) == 0)
    }

    @Test func aTabForThePlaceShownStartsNoMove() {
        var heading = RibbonHeading()
        heading.head(to: 201, from: 201.2)
        #expect(heading.target == nil)
    }
}
