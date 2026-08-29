import WidgetKit
import SwiftUI

private let appGroupId = "group.com.atlosmedia.foodscan"

/// Must match `WIDGET_KIND` in `lib/widget-data.ts`
private let widgetKind = "FoodScanWidget"

// MARK: - Palette (match lib/theme.ts — restrained green on soft neutrals)

private enum FS {
  static let primary = Color(red: 0.082, green: 0.502, blue: 0.239) // #15803d
  static let primaryBright = Color(red: 0.086, green: 0.639, blue: 0.290) // #16a34a
  static let primarySoft = Color(red: 0.082, green: 0.502, blue: 0.239).opacity(0.12)
  static let ink = Color(red: 0.067, green: 0.067, blue: 0.067) // #111
  static let muted = Color(red: 0.557, green: 0.557, blue: 0.576) // #8e8e93
  static let hairline = Color(red: 0.922, green: 0.922, blue: 0.922) // #ebebeb
  static let canvasLight = Color(red: 0.969, green: 0.969, blue: 0.969) // #f7f7f7
  static let canvasDark = Color(red: 0.110, green: 0.110, blue: 0.118) // #1c1c1e
  static let cardDark = Color(red: 0.173, green: 0.173, blue: 0.180) // #2c2c2e
}

private struct WidgetChrome {
  let canvas: Color
  let card: Color
  let ink: Color
  let muted: Color
  let hairline: Color
  let primary: Color

  static func resolve(_ scheme: ColorScheme) -> WidgetChrome {
    if scheme == .dark {
      return WidgetChrome(
        canvas: FS.canvasDark,
        card: FS.cardDark,
        ink: .white,
        muted: Color.white.opacity(0.55),
        hairline: Color.white.opacity(0.12),
        primary: FS.primaryBright
      )
    }
    return WidgetChrome(
      canvas: FS.canvasLight,
      card: .white,
      ink: FS.ink,
      muted: FS.muted,
      hairline: FS.hairline,
      primary: FS.primary
    )
  }
}

private func sharedDefaults() -> UserDefaults {
  UserDefaults(suiteName: appGroupId) ?? .standard
}

private func str(_ key: String, _ fallback: String) -> String {
  sharedDefaults().string(forKey: key) ?? fallback
}

private func intStr(_ key: String, _ fallback: Int = 0) -> Int {
  Int(str(key, String(fallback))) ?? fallback
}

// MARK: - Entry

struct FoodScanEntry: TimelineEntry {
  let date: Date
  let nutritionScore: String
  let proteinPct: Int
  let fiberPct: Int
  let vegPct: Int
  let reminder: String
  let suggestion: String
  let label: String
  let scansToday: String
  let estKcal: String
  let lastScanName: String
}

struct FoodScanProvider: TimelineProvider {
  func placeholder(in context: Context) -> FoodScanEntry {
    FoodScanEntry(
      date: Date(),
      nutritionScore: "82",
      proteinPct: 70,
      fiberPct: 45,
      vegPct: 60,
      reminder: "Lunch check-in — scan what's on your plate",
      suggestion: "Add a veggie side — fiber is low today.",
      label: "2 scans today",
      scansToday: "2",
      estKcal: "1420",
      lastScanName: "Greek yogurt"
    )
  }

  func getSnapshot(in context: Context, completion: @escaping (FoodScanEntry) -> Void) {
    completion(loadEntry())
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<FoodScanEntry>) -> Void) {
    let entry = loadEntry()
    let next = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date()
    completion(Timeline(entries: [entry], policy: .after(next)))
  }

  private func loadEntry() -> FoodScanEntry {
    let score = str("widget.nutritionScore", str("widget.avgScore", "–"))
    return FoodScanEntry(
      date: Date(),
      nutritionScore: score,
      proteinPct: intStr("widget.proteinPct"),
      fiberPct: intStr("widget.fiberPct"),
      vegPct: intStr("widget.vegPct"),
      reminder: str("widget.reminder", "Open FoodScan to sync"),
      suggestion: str("widget.suggestion", "Scan a meal to get a tip."),
      label: str("widget.label", "No scans yet today"),
      scansToday: str("widget.scansToday", "0"),
      estKcal: str("widget.estKcalToday", "0"),
      lastScanName: str("widget.lastScanName", "")
    )
  }
}

// MARK: - Feature by size

private enum WidgetFeature {
  case score
  case goals
  case coach

  static func forFamily(_ family: WidgetFamily) -> WidgetFeature {
    switch family {
    case .systemSmall, .accessoryCircular:
      return .score
    case .systemMedium, .accessoryRectangular:
      return .goals
    case .systemLarge, .accessoryInline:
      return .coach
    default:
      return .goals
    }
  }

  var deepLink: URL {
    switch self {
    case .score, .coach:
      return URL(string: "foodscan://photo")!
    case .goals:
      return URL(string: "foodscan://today")!
    }
  }
}

// MARK: - Shared pieces

private func scoreNumber(_ raw: String) -> Int? {
  Int(raw.trimmingCharacters(in: .whitespaces))
}

private struct ScoreRing: View {
  let scoreText: String
  let chrome: WidgetChrome
  var size: CGFloat = 72
  var line: CGFloat = 7

  private var score: Int? { scoreNumber(scoreText) }

  private var progress: CGFloat {
    guard let n = score else { return 0 }
    return CGFloat(min(100, max(0, n))) / 100
  }

  var body: some View {
    ZStack {
      Circle()
        .stroke(chrome.primary.opacity(0.14), lineWidth: line)
      Circle()
        .trim(from: 0, to: progress)
        .stroke(
          chrome.primary,
          style: StrokeStyle(lineWidth: line, lineCap: .round)
        )
        .rotationEffect(.degrees(-90))

      if let n = score {
        VStack(spacing: 0) {
          Text("\(n)")
            .font(.system(size: size * 0.36, weight: .bold, design: .rounded))
            .foregroundStyle(chrome.ink)
            .minimumScaleFactor(0.7)
          Text("score")
            .font(.system(size: max(8, size * 0.12), weight: .semibold))
            .foregroundStyle(chrome.muted)
        }
      } else {
        Image(systemName: "viewfinder")
          .font(.system(size: size * 0.34, weight: .semibold))
          .foregroundStyle(chrome.primary)
      }
    }
    .frame(width: size, height: size)
  }
}

private struct SoftProgressRow: View {
  let label: String
  let pct: Int
  let chrome: WidgetChrome

  private var clamped: Int { min(100, max(0, pct)) }

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      HStack(alignment: .firstTextBaseline) {
        Text(label)
          .font(.caption.weight(.semibold))
          .foregroundStyle(chrome.ink)
        Spacer()
        Text("\(clamped)%")
          .font(.caption.weight(.bold).monospacedDigit())
          .foregroundStyle(chrome.muted)
      }
      GeometryReader { geo in
        ZStack(alignment: .leading) {
          Capsule()
            .fill(chrome.primary.opacity(0.12))
          Capsule()
            .fill(chrome.primary)
            .frame(width: max(4, geo.size.width * CGFloat(clamped) / 100))
        }
      }
      .frame(height: 6)
    }
  }
}

// MARK: - SMALL — glanceable score (whole widget opens Scan)

private struct ScoreSizeView: View {
  var entry: FoodScanEntry
  var accessory: Bool
  var chrome: WidgetChrome

  private var hasScore: Bool { scoreNumber(entry.nutritionScore) != nil }

  var body: some View {
    if accessory {
      ZStack {
        AccessoryWidgetBackground()
        Gauge(value: Double(scoreNumber(entry.nutritionScore) ?? 0), in: 0...100) {
          Text("Score")
        } currentValueLabel: {
          Text(hasScore ? entry.nutritionScore : "–")
            .font(.system(size: 16, weight: .bold, design: .rounded))
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .tint(FS.primaryBright)
      }
    } else {
      // Keep content short — small widgets clip easily with header + CTA stacks.
      VStack(spacing: 6) {
        Spacer(minLength: 0)

        ScoreRing(
          scoreText: entry.nutritionScore,
          chrome: chrome,
          size: 68,
          line: 6
        )

        Text(hasScore ? entry.label : "Tap to scan")
          .font(.system(size: 12, weight: hasScore ? .medium : .semibold))
          .foregroundStyle(hasScore ? chrome.muted : chrome.ink)
          .lineLimit(1)
          .minimumScaleFactor(0.85)
          .multilineTextAlignment(.center)

        if hasScore {
          Text("Tap to scan")
            .font(.system(size: 10, weight: .semibold))
            .foregroundStyle(chrome.primary)
        }

        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .padding(.horizontal, 10)
      .padding(.vertical, 8)
    }
  }
}

// MARK: - MEDIUM — goals

private struct GoalsSizeView: View {
  var entry: FoodScanEntry
  var accessory: Bool
  var chrome: WidgetChrome

  private var summaryLine: String {
    let kcal = entry.estKcal
    let scans = entry.scansToday
    let scanWord = scans == "1" ? "scan" : "scans"
    if kcal == "0" || kcal.isEmpty {
      return "\(scans) \(scanWord) today"
    }
    return "\(kcal) kcal · \(scans) \(scanWord)"
  }

  var body: some View {
    if accessory {
      VStack(alignment: .leading, spacing: 2) {
        Text("Today")
          .font(.caption2.weight(.semibold))
        Text("P \(entry.proteinPct)% · F \(entry.fiberPct)% · V \(entry.vegPct)%")
          .font(.headline.weight(.bold))
          .lineLimit(1)
          .minimumScaleFactor(0.75)
        Text(summaryLine)
          .font(.caption2)
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    } else {
      HStack(alignment: .center, spacing: 12) {
        VStack(spacing: 5) {
          ScoreRing(scoreText: entry.nutritionScore, chrome: chrome, size: 58, line: 5.5)
          Text(summaryLine)
            .font(.system(size: 10, weight: .medium))
            .foregroundStyle(chrome.muted)
            .lineLimit(2)
            .multilineTextAlignment(.center)
            .frame(maxWidth: 76)
        }

        VStack(alignment: .leading, spacing: 8) {
          Text("Today")
            .font(.subheadline.weight(.bold))
            .foregroundStyle(chrome.ink)

          SoftProgressRow(label: "Protein", pct: entry.proteinPct, chrome: chrome)
          SoftProgressRow(label: "Fiber", pct: entry.fiberPct, chrome: chrome)
          SoftProgressRow(label: "Veggies", pct: entry.vegPct, chrome: chrome)
        }
      }
      .padding(12)
    }
  }
}

// MARK: - LARGE — coach

private struct CoachSizeView: View {
  var entry: FoodScanEntry
  var accessory: Bool
  var chrome: WidgetChrome

  private var inlineText: String {
    let short = entry.reminder
      .replacingOccurrences(of: " — ", with: " · ")
      .replacingOccurrences(of: " - ", with: " · ")
    return "FoodScan · \(short)"
  }

  var body: some View {
    if accessory {
      Text(inlineText)
    } else {
      VStack(alignment: .leading, spacing: 10) {
        HStack(alignment: .center, spacing: 10) {
          VStack(alignment: .leading, spacing: 4) {
            Text("Next up")
              .font(.caption.weight(.semibold))
              .foregroundStyle(chrome.primary)
            Text(entry.reminder)
              .font(.subheadline.weight(.bold))
              .foregroundStyle(chrome.ink)
              .lineLimit(2)
          }
          Spacer(minLength: 4)
          ScoreRing(scoreText: entry.nutritionScore, chrome: chrome, size: 52, line: 5)
        }

        HStack(spacing: 8) {
          metaChip(title: "Scans", value: entry.scansToday)
          if entry.estKcal != "0" && !entry.estKcal.isEmpty {
            metaChip(title: "kcal", value: entry.estKcal)
          }
          if !entry.lastScanName.isEmpty {
            metaChip(title: "Last", value: entry.lastScanName)
          }
        }

        VStack(alignment: .leading, spacing: 5) {
          Text(entry.suggestion)
            .font(.caption)
            .foregroundStyle(chrome.ink.opacity(0.9))
            .lineLimit(3)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
          RoundedRectangle(cornerRadius: 14, style: .continuous)
            .fill(chrome.primary.opacity(0.08))
        )

        Spacer(minLength: 0)

        HStack(spacing: 6) {
          Image(systemName: "viewfinder")
            .font(.caption.weight(.semibold))
          Text("Tap to scan")
            .font(.caption.weight(.bold))
        }
        .foregroundStyle(chrome.primary)
        .frame(maxWidth: .infinity)
      }
      .padding(14)
    }
  }

  private func metaChip(title: String, value: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(title)
        .font(.system(size: 10, weight: .semibold))
        .foregroundStyle(chrome.muted)
      Text(value)
        .font(.caption.weight(.bold))
        .foregroundStyle(chrome.ink)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 10)
    .padding(.vertical, 8)
    .background(
      RoundedRectangle(cornerRadius: 12, style: .continuous)
        .fill(chrome.card)
        .overlay(
          RoundedRectangle(cornerRadius: 12, style: .continuous)
            .stroke(chrome.hairline, lineWidth: 1)
        )
    )
  }
}

// MARK: - Root

struct FoodScanWidgetEntryView: View {
  var entry: FoodScanEntry
  @Environment(\.widgetFamily) var family
  @Environment(\.colorScheme) var colorScheme

  private var feature: WidgetFeature { .forFamily(family) }
  private var chrome: WidgetChrome { .resolve(colorScheme) }

  private var isAccessory: Bool {
    switch family {
    case .accessoryCircular, .accessoryRectangular, .accessoryInline:
      return true
    default:
      return false
    }
  }

  @ViewBuilder
  private var content: some View {
    switch feature {
    case .score:
      ScoreSizeView(entry: entry, accessory: isAccessory, chrome: chrome)
    case .goals:
      GoalsSizeView(entry: entry, accessory: isAccessory, chrome: chrome)
    case .coach:
      CoachSizeView(entry: entry, accessory: isAccessory, chrome: chrome)
    }
  }

  var body: some View {
    Group {
      if #available(iOS 17.0, *) {
        content
          .containerBackground(for: .widget) {
            if isAccessory { Color.clear } else { chrome.canvas }
          }
      } else {
        ZStack {
          if !isAccessory { chrome.canvas }
          content
        }
      }
    }
    .widgetURL(feature.deepLink)
  }
}

struct FoodScanHomeWidget: Widget {
  let kind: String = widgetKind

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FoodScanProvider()) { entry in
      FoodScanWidgetEntryView(entry: entry)
    }
    .configurationDisplayName("FoodScan")
    .description(
      "Small: score + scan · Medium: today's goals · Large: next meal tip. Resize to switch."
    )
    .supportedFamilies([
      .systemSmall,
      .systemMedium,
      .systemLarge,
      .accessoryCircular,
      .accessoryRectangular,
      .accessoryInline,
    ])
  }
}

@main
struct FoodScanWidgets: WidgetBundle {
  var body: some Widget {
    FoodScanHomeWidget()
  }
}
