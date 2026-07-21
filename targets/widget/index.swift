import WidgetKit
import SwiftUI

private let appGroupId = "group.com.foodscan.app"
/// Must match `WIDGET_KIND` in `lib/widget-data.ts`
private let widgetKind = "FoodScanWidget"

private func sharedDefaults() -> UserDefaults {
  UserDefaults(suiteName: appGroupId) ?? .standard
}

private func str(_ key: String, _ fallback: String) -> String {
  sharedDefaults().string(forKey: key) ?? fallback
}

struct FoodScanEntry: TimelineEntry {
  let date: Date
  let nutritionScore: String
  let proteinPct: String
  let proteinLine: String
  let vegLine: String
  let fiberLine: String
  let waterLine: String
  let reminder: String
  let suggestion: String
  let label: String
  let scansToday: String
}

struct FoodScanProvider: TimelineProvider {
  func placeholder(in context: Context) -> FoodScanEntry {
    FoodScanEntry(
      date: Date(),
      nutritionScore: "82",
      proteinPct: "70",
      proteinLine: "Protein 70% complete",
      vegLine: "Vegetables 3/5 servings",
      fiberLine: "Fiber 12g/28g",
      waterLine: "Water 3/8 glasses",
      reminder: "Lunch check-in — scan what's on your plate",
      suggestion: "AI tip: add a veggie side — fiber is low today.",
      label: "2 scans today",
      scansToday: "2"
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
    let proteinG = str("widget.proteinG", "0")
    let proteinGoal = str("widget.proteinGoalG", "50")
    let fiberG = str("widget.fiberG", "0")
    let fiberGoal = str("widget.fiberGoalG", "28")
    let veg = str("widget.vegServings", "0")
    let vegGoal = str("widget.vegGoal", "5")
    let water = str("widget.waterGlasses", "0")
    let waterGoal = str("widget.waterGoal", "8")
    let proteinPct = str("widget.proteinPct", "0")
    let score = str("widget.nutritionScore", str("widget.avgScore", "–"))

    return FoodScanEntry(
      date: Date(),
      nutritionScore: score,
      proteinPct: proteinPct,
      proteinLine: "Protein \(proteinPct)% complete",
      vegLine: "Vegetables \(veg)/\(vegGoal) servings",
      fiberLine: "Fiber \(fiberG)g/\(fiberGoal)g",
      waterLine: "Water \(water)/\(waterGoal) glasses",
      reminder: str("widget.reminder", "Open FoodScan to sync"),
      suggestion: str("widget.suggestion", "Scan a meal to get AI tips."),
      label: str("widget.label", "Open FoodScan to sync"),
      scansToday: str("widget.scansToday", "0")
    )
  }
}

struct FoodScanWidgetEntryView: View {
  var entry: FoodScanEntry
  @Environment(\.widgetFamily) var family

  private var background: some View {
    LinearGradient(
      colors: [
        Color(red: 0.09, green: 0.50, blue: 0.24),
        Color(red: 0.05, green: 0.28, blue: 0.14),
      ],
      startPoint: .topLeading,
      endPoint: .bottomTrailing
    )
  }

  private var scoreText: String {
    entry.nutritionScore == "–" ? "–" : "\(entry.nutritionScore)%"
  }

  private var isAccessory: Bool {
    switch family {
    case .accessoryCircular, .accessoryRectangular, .accessoryInline:
      return true
    default:
      return false
    }
  }

  @ViewBuilder
  private var homeSmall: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Nutrition")
        .font(.caption2.weight(.semibold))
        .foregroundStyle(.white.opacity(0.75))
      Text(scoreText)
        .font(.system(size: 34, weight: .bold, design: .rounded))
        .foregroundStyle(.white)
        .minimumScaleFactor(0.7)
      Text("today's score")
        .font(.caption2)
        .foregroundStyle(.white.opacity(0.8))
      Spacer(minLength: 0)
      scanChip
    }
    .padding(4)
  }

  @ViewBuilder
  private var homeMedium: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .firstTextBaseline) {
        Text("Today's Nutrition Score")
          .font(.caption.weight(.semibold))
          .foregroundStyle(.white.opacity(0.85))
        Spacer(minLength: 4)
        Text(scoreText)
          .font(.title2.weight(.bold))
          .foregroundStyle(.white)
      }

      VStack(alignment: .leading, spacing: 3) {
        progressLine(entry.proteinLine)
        progressLine(entry.vegLine)
        progressLine(entry.fiberLine)
        progressLine(entry.waterLine)
      }

      Spacer(minLength: 2)

      Text(entry.suggestion)
        .font(.caption2)
        .foregroundStyle(.white.opacity(0.85))
        .lineLimit(2)

      scanChip
    }
    .padding(4)
  }

  @ViewBuilder
  private var homeLarge: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text("FoodScan")
            .font(.caption.weight(.bold))
            .foregroundStyle(.white.opacity(0.8))
          Text("Nutrition at a Glance")
            .font(.headline.weight(.bold))
            .foregroundStyle(.white)
        }
        Spacer()
        Text(scoreText)
          .font(.system(size: 36, weight: .bold, design: .rounded))
          .foregroundStyle(.white)
      }

      VStack(alignment: .leading, spacing: 5) {
        progressLine(entry.proteinLine)
        progressLine(entry.vegLine)
        progressLine(entry.fiberLine)
        progressLine(entry.waterLine)
      }

      VStack(alignment: .leading, spacing: 4) {
        Label(entry.reminder, systemImage: "bell.fill")
          .font(.caption)
          .foregroundStyle(.white.opacity(0.9))
          .lineLimit(2)
        Label(entry.suggestion, systemImage: "sparkles")
          .font(.caption)
          .foregroundStyle(.white.opacity(0.85))
          .lineLimit(3)
      }

      Spacer(minLength: 0)
      scanChip
    }
    .padding(6)
  }

  private var scanChip: some View {
    HStack(spacing: 6) {
      Image(systemName: "camera.fill")
        .font(.caption.weight(.semibold))
      Text("Scan your next meal")
        .font(.caption.weight(.bold))
    }
    .foregroundStyle(Color(red: 0.06, green: 0.3, blue: 0.15))
    .padding(.horizontal, 10)
    .padding(.vertical, 7)
    .background(Capsule().fill(Color.white.opacity(0.95)))
  }

  private func progressLine(_ text: String) -> some View {
    Text(text)
      .font(.caption)
      .foregroundStyle(.white.opacity(0.92))
      .lineLimit(1)
      .minimumScaleFactor(0.85)
  }

  @ViewBuilder
  private var lockCircular: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 0) {
        Text(entry.nutritionScore == "–" ? "–" : entry.nutritionScore)
          .font(.system(size: 20, weight: .bold, design: .rounded))
        Text("score")
          .font(.system(size: 9, weight: .semibold))
      }
    }
  }

  @ViewBuilder
  private var lockRectangular: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text("Score \(scoreText)")
        .font(.headline.weight(.bold))
      Text(entry.proteinLine)
        .font(.caption2)
        .lineLimit(1)
      Text(entry.reminder)
        .font(.caption2)
        .foregroundStyle(.secondary)
        .lineLimit(1)
    }
  }

  @ViewBuilder
  private var lockInline: some View {
    Text("FoodScan \(scoreText) · Scan meal")
  }

  @ViewBuilder
  private var content: some View {
    switch family {
    case .systemSmall:
      homeSmall
    case .systemMedium:
      homeMedium
    case .systemLarge:
      homeLarge
    case .accessoryCircular:
      lockCircular
    case .accessoryRectangular:
      lockRectangular
    case .accessoryInline:
      lockInline
    default:
      homeMedium
    }
  }

  var body: some View {
    Group {
      if #available(iOS 17.0, *) {
        content
          .containerBackground(for: .widget) {
            if isAccessory {
              Color.clear
            } else {
              background
            }
          }
      } else {
        ZStack {
          if !isAccessory { background }
          content
        }
      }
    }
    .widgetURL(URL(string: "foodscan://photo"))
  }
}

struct FoodScanNutritionWidget: Widget {
  let kind: String = widgetKind

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FoodScanProvider()) { entry in
      FoodScanWidgetEntryView(entry: entry)
    }
    .configurationDisplayName("Nutrition at a Glance")
    .description(
      "Daily nutrition score, protein/fiber/veg progress, meal reminders, and one-tap meal scan."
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

/// Entry point required by WidgetKit (matches @bacons/apple-targets template).
@main
struct FoodScanWidgets: WidgetBundle {
  var body: some Widget {
    FoodScanNutritionWidget()
  }
}
