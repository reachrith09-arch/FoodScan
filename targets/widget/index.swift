import WidgetKit
import SwiftUI

private let appGroupId = "group.com.foodscan.app"

/// Must match `WIDGET_KIND` in `lib/widget-data.ts`
private let widgetKind = "FoodScanWidget"

// FoodScan brand greens (match lib/theme.ts)
private let fsPrimary = Color(red: 0.082, green: 0.502, blue: 0.239) // #15803d
private let fsPrimaryBright = Color(red: 0.133, green: 0.773, blue: 0.369) // #22c55e
private let fsPrimaryDark = Color(red: 0.086, green: 0.396, blue: 0.204) // #166534
private let fsForest = Color(red: 0.078, green: 0.325, blue: 0.176) // #14532d

private var foodScanGreen: LinearGradient {
  LinearGradient(
    colors: [fsPrimaryBright.opacity(0.95), fsPrimary, fsPrimaryDark],
    startPoint: .topLeading,
    endPoint: .bottomTrailing
  )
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
  /// Small: score glance + scan
  case score
  /// Medium: on-track goals
  case goals
  /// Large: next action / coach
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

private func pctBar(label: String, pct: Int) -> some View {
  VStack(alignment: .leading, spacing: 3) {
    HStack {
      Text(label)
        .font(.caption2.weight(.semibold))
        .foregroundStyle(.white.opacity(0.9))
      Spacer()
      Text("\(min(100, max(0, pct)))%")
        .font(.caption2.weight(.bold))
        .foregroundStyle(.white)
    }
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule().fill(Color.white.opacity(0.18))
        Capsule()
          .fill(Color.white)
          .frame(width: geo.size.width * CGFloat(min(100, max(0, pct))) / 100)
      }
    }
    .frame(height: 7)
  }
}

private var scanPill: some View {
  HStack(spacing: 6) {
    Image(systemName: "camera.fill")
      .font(.caption.weight(.semibold))
    Text("Scan meal")
      .font(.caption.weight(.bold))
  }
  .foregroundStyle(fsForest)
  .padding(.horizontal, 12)
  .padding(.vertical, 8)
  .background(Capsule().fill(Color.white.opacity(0.95)))
}

// MARK: - SMALL — score + scan

private struct ScoreSizeView: View {
  var entry: FoodScanEntry
  var accessory: Bool

  var body: some View {
    if accessory {
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: 0) {
          Text(entry.nutritionScore == "–" ? "–" : entry.nutritionScore)
            .font(.system(size: 20, weight: .bold, design: .rounded))
          Text("score")
            .font(.system(size: 9, weight: .semibold))
        }
      }
    } else {
      VStack(alignment: .leading, spacing: 4) {
        Text("TODAY")
          .font(.system(size: 10, weight: .bold))
          .foregroundStyle(.white.opacity(0.7))
          .tracking(1.1)

        Text(entry.nutritionScore == "–" ? "–" : entry.nutritionScore)
          .font(.system(size: 40, weight: .bold, design: .rounded))
          .foregroundStyle(.white)
          .minimumScaleFactor(0.6)

        Text(entry.label)
          .font(.caption2.weight(.medium))
          .foregroundStyle(.white.opacity(0.88))
          .lineLimit(1)

        Spacer(minLength: 0)

        HStack(spacing: 6) {
          Image(systemName: "camera.fill")
            .font(.system(size: 11, weight: .semibold))
          Text("Scan")
            .font(.caption.weight(.bold))
        }
        .foregroundStyle(fsForest)
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Capsule().fill(Color.white.opacity(0.95)))
      }
      .padding(8)
    }
  }
}

// MARK: - MEDIUM — protein / fiber / veg + kcal

private struct GoalsSizeView: View {
  var entry: FoodScanEntry
  var accessory: Bool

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
      VStack(alignment: .leading, spacing: 8) {
        HStack(alignment: .firstTextBaseline) {
          Text("Today")
            .font(.subheadline.weight(.bold))
            .foregroundStyle(.white)
          Spacer()
          Text(summaryLine)
            .font(.caption2.weight(.medium))
            .foregroundStyle(.white.opacity(0.8))
            .lineLimit(1)
        }

        pctBar(label: "Protein", pct: entry.proteinPct)
        pctBar(label: "Fiber", pct: entry.fiberPct)
        pctBar(label: "Veggies", pct: entry.vegPct)
      }
      .padding(10)
    }
  }
}

// MARK: - LARGE — next action / coach

private struct CoachSizeView: View {
  var entry: FoodScanEntry
  var accessory: Bool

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
        VStack(alignment: .leading, spacing: 4) {
          Text("NEXT UP")
            .font(.system(size: 10, weight: .bold))
            .foregroundStyle(.white.opacity(0.65))
            .tracking(1.1)
          Text(entry.reminder)
            .font(.headline.weight(.bold))
            .foregroundStyle(.white)
            .lineLimit(2)
        }

        HStack(spacing: 8) {
          metaChip(
            title: "Score",
            value: entry.nutritionScore == "–" ? "–" : entry.nutritionScore
          )
          metaChip(title: "Scans", value: entry.scansToday)
          if !entry.lastScanName.isEmpty {
            metaChip(title: "Last", value: entry.lastScanName)
          }
        }

        Text(entry.suggestion)
          .font(.caption)
          .foregroundStyle(.white.opacity(0.92))
          .lineLimit(3)

        Spacer(minLength: 0)

        HStack(spacing: 6) {
          Image(systemName: "camera.fill")
            .font(.caption.weight(.semibold))
          Text("Scan your next meal")
            .font(.caption.weight(.bold))
        }
        .foregroundStyle(fsForest)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(Capsule().fill(Color.white.opacity(0.95)))
      }
      .padding(12)
    }
  }

  private func metaChip(title: String, value: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(title)
        .font(.system(size: 9, weight: .semibold))
        .foregroundStyle(.white.opacity(0.65))
      Text(value)
        .font(.caption.weight(.bold))
        .foregroundStyle(.white)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 8)
    .padding(.vertical, 7)
    .background(RoundedRectangle(cornerRadius: 10).fill(Color.white.opacity(0.12)))
  }
}

// MARK: - Root

struct FoodScanWidgetEntryView: View {
  var entry: FoodScanEntry
  @Environment(\.widgetFamily) var family

  private var feature: WidgetFeature { .forFamily(family) }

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
      ScoreSizeView(entry: entry, accessory: isAccessory)
    case .goals:
      GoalsSizeView(entry: entry, accessory: isAccessory)
    case .coach:
      CoachSizeView(entry: entry, accessory: isAccessory)
    }
  }

  var body: some View {
    Group {
      if #available(iOS 17.0, *) {
        content
          .containerBackground(for: .widget) {
            if isAccessory { Color.clear } else { foodScanGreen }
          }
      } else {
        ZStack {
          if !isAccessory { foodScanGreen }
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
