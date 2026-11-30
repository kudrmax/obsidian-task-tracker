import SwiftUI
import UIKit

/// A tab of the tab bar: a place of the ribbon, its words and its glyph.
struct PlaceTab: Hashable {
    let place: RibbonPlace
    let name: String
    let symbol: String
}

/// The system tab bar as iOS 26 lays it out with its trailing search button: a `UITabBarController` with the ribbon's
/// places (three, four while Soon is split) and a search-role tab whose round slot the plus stands on. Its tabs hold nothing: the one ribbon lies
/// under it, and every touch outside the bar's own controls passes through to it. A tab chosen moves the ribbon; the
/// search slot never becomes the selected tab.
struct PlaceTabs: UIViewControllerRepresentable {
    let tabs: [PlaceTab]
    /// The bar's width on the screen, the view button's room left out: whether the titles fit is read from it.
    let width: CGFloat
    let place: RibbonPlace
    /// Room the bar leaves at its left for the view button.
    var leading: CGFloat = 0
    /// The tabs give way (a view with no ribbon to walk): only the search slot's place is still laid out, for the plus.
    var hidden = false
    let choose: (RibbonPlace) -> Void
    /// Where the search slot's round button stands on the screen, as the system laid it out.
    let slot: (CGRect) -> Void

    func makeUIViewController(context: Context) -> TabsHost {
        let host = TabsHost()
        host.tabs.width = width
        update(host.tabs)
        return host
    }

    func updateUIViewController(_ host: TabsHost, context: Context) {
        host.leading = leading
        update(host.tabs)
    }

    private func update(_ controller: TabsController) {
        controller.choose = choose
        controller.slot = slot
        controller.use(tabs)
        controller.show(place)
        controller.give(way: hidden)
    }
}

/// Holds the tab bar controller in a view that lets every touch outside the bar through to the ribbon under it.
final class TabsHost: UIViewController {
    let tabs = TabsController()
    var leading: CGFloat = 0 {
        didSet { if leading != oldValue { view.setNeedsLayout() } }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let frame = CGRect(x: leading, y: 0, width: view.bounds.width - leading, height: view.bounds.height)
        if tabs.view.frame != frame { tabs.view.frame = frame }
    }

    override func loadView() {
        view = PassThroughView()
        view.backgroundColor = .clear
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        addChild(tabs)
        tabs.view.frame = view.bounds
        view.addSubview(tabs.view)
        tabs.didMove(toParent: self)
    }
}

final class TabsController: UITabBarController, UITabBarControllerDelegate {
    var choose: (RibbonPlace) -> Void = { _ in }
    var slot: (CGRect) -> Void = { _ in }
    /// The bar's width on the screen, the view button's room left out.
    var width: CGFloat = 0
    private let search = UISearchTab { _ in TabsController.empty() }
    private var reported: CGRect?

    static let plusTitle = String(localized: "New Task")

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear
        search.title = Self.plusTitle
        search.image = UIImage(systemName: "plus")
        build()
        delegate = self
        tabBarMinimizeBehavior = .never
    }

    /// The tabs hidden and untouchable, or back: the bar stays laid out, so the plus keeps its slot.
    func give(way: Bool) {
        let alpha: CGFloat = way ? 0 : 1
        defer { given = true }
        guard tabBar.alpha != alpha else { return }
        tabBar.isUserInteractionEnabled = !way
        // The first screen stands as it is from its first frame: no bar fading out under a view that has none.
        guard given else { return tabBar.alpha = alpha }
        UIView.animate(withDuration: 0.25) { self.tabBar.alpha = alpha }
    }

    private var given = false
    /// The places' tabs as last laid out: built again only when the places or their names change.
    private var shown: [PlaceTab] = []

    /// The places as the core gives them now, the search slot after them.
    func use(_ places: [PlaceTab]) {
        guard places != shown else { return }
        shown = places
        build()
    }

    private func build() {
        let kept = selectedTab?.identifier
        let titled = titlesFit
        setTabs(shown.map { tab in
            let made = UITab(title: titled ? tab.name : "", image: UIImage(systemName: tab.symbol), identifier: tab.place.key) { _ in Self.empty() }
            made.viewController?.tabBarItem.accessibilityLabel = tab.name
            return made
        } + [search], animated: false)
        if let kept, let tab = tabs.first(where: { $0.identifier == kept }) { selectedTab = tab }
    }

    /// Every title fits its tab (the bar gives every tab the same width): else, as with Soon split into two names of two
    /// words, the tabs show their glyphs alone, each named to VoiceOver, rather than run a title under the next tab.
    private var titlesFit: Bool {
        let font = UIFont.systemFont(ofSize: 10, weight: .semibold)
        let room = (width - Self.searchRoom) / CGFloat(max(1, shown.count)) - Self.titleGap
        return width <= 0 || shown.allSatisfy { ($0.name as NSString).size(withAttributes: [.font: font]).width <= room }
    }

    /// The bar's width the search slot and the glass's insets take, and the least room between two titles.
    private static let searchRoom: CGFloat = 115
    private static let titleGap: CGFloat = 12

    func show(_ place: RibbonPlace) {
        guard let tab = tabs.first(where: { $0.identifier == place.key }), selectedTab !== tab else { return }
        selectedTab = tab
    }

    func tabBarController(_ tabBarController: UITabBarController, shouldSelectTab tab: UITab) -> Bool {
        if tab === search { return false }
        if shown.contains(where: { $0.place.key == tab.identifier }) { choose(RibbonPlace(key: tab.identifier)) }
        return true
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        reportSlot()
        // The bar lays its own parts out after this pass (the view moved for the view button): told again once it has.
        DispatchQueue.main.async { [weak self] in
            self?.tabBar.layoutIfNeeded()
            self?.reportSlot()
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        reportSlot()
    }

    /// The search slot as laid out: the round view the bar stands beside its glass, the one square of the bar's own parts.
    private func reportSlot() {
        guard let window = view.window, let button = tabBar.subviews.first(where: { abs($0.bounds.width - $0.bounds.height) < 1 && $0.bounds.width >= 40 }) else { return }
        let frame = button.convert(button.bounds, to: window)
        guard frame.width > 0, frame != reported else { return }
        reported = frame
        slot(frame)
    }

    private static func empty() -> UIViewController {
        let controller = UIViewController()
        controller.view = PassThroughView()
        controller.view.backgroundColor = .clear
        return controller
    }
}

/// A view that takes no touch itself: the tabs' placeholders and the containers that fill the screen let every touch
/// through to the ribbon under them; only the bar's own small parts answer.
final class PassThroughView: UIView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard let hit = super.hitTest(point, with: event), !(hit is PassThroughView) else { return nil }
        return hit.convert(hit.bounds, to: self).height < bounds.height / 2 ? hit : nil
    }
}
