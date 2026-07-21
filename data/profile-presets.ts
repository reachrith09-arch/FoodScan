/**
 * Common profile presets for Essentials dropdowns.
 * Values are stored as-is on the health profile (matched case-insensitively in scoring).
 */

export const ALLERGY_PRESETS = [
  "Nuts",
  "Peanuts",
  "Dairy",
  "Eggs",
  "Soy",
  "Wheat / gluten",
  "Sesame",
  "Shellfish",
  "Fish",
  "Tree nuts",
] as const;

export const CONDITION_PRESETS = [
  "Diabetes",
  "IBS",
  "GERD / acid reflux",
  "Gout",
  "PCOS",
  "Celiac disease",
  "High blood pressure",
  "High cholesterol",
  "Kidney disease",
  "Heart disease",
  "Lactose intolerance",
  "Thyroid disorder",
  "Asthma",
  "Migraine",
] as const;

export const DIETARY_PRESETS = [
  "Vegan",
  "Vegetarian",
  "Pescatarian",
  "Keto",
  "Paleo",
  "Halal",
  "Kosher",
  "Gluten-free",
  "Dairy-free",
  "Low FODMAP",
  "Low sodium",
  "Low sugar",
] as const;

export const GOAL_PRESETS = [
  "Weight loss",
  "Heart health",
  "Gut health",
  "Anti-inflammatory",
  "Blood sugar control",
  "Muscle gain",
  "More energy",
  "Lower cholesterol",
  "Lower blood pressure",
  "Cleaner ingredients",
] as const;
