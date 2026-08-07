/**
 * Turn recipe / free-text lines into clear “what to buy” shopping-list names.
 * Strips instructional prefixes (e.g. "To serve pretzels" → "Pretzels").
 */
export function normalizeShoppingListName(name: string): string {
  let s = name.trim().replace(/\s+/g, " ");
  if (!s) return "";

  // Drop leading section labels: "For the topping: pretzels"
  s = s.replace(/^for the [^:]{1,48}:\s*/i, "");

  // Drop common recipe instruction prefixes that aren't the product.
  s = s.replace(
    /^(?:to serve|for serving|serve with|serving suggestion|to garnish|for garnish|garnish(?:ed)? with|optional(?:ly)?|as needed|to taste|for garnish)\s*[:\-–,]?\s*/i,
    "",
  );

  // "salt and pepper to taste" → keep the buyable part
  s = s.replace(/\s+to taste\s*$/i, "");
  s = s.replace(/\s+\(optional\)\s*$/i, "");
  s = s.replace(/\s+,?\s*optional\s*$/i, "");

  s = s.trim().replace(/\s+/g, " ");
  if (!s) return "";

  // Nothing buyable left
  if (
    /^(?:to serve|for serving|serve|garnish|optional|to taste|as needed|n\/a|none)$/i.test(
      s,
    )
  ) {
    return "";
  }

  // Prefer title case for a short product name; leave mixed case alone if long.
  if (s === s.toLowerCase() && s.length <= 48) {
    s = s.replace(/\b\w/g, (ch) => ch.toUpperCase());
  } else if (s[0] && s[0] === s[0].toLowerCase()) {
    s = s[0].toUpperCase() + s.slice(1);
  }

  return s;
}

export function shoppingListDedupeKey(name: string): string {
  return normalizeShoppingListName(name).toLocaleLowerCase();
}

/** Build a clear shopping-list label from a structured recipe ingredient. */
export function shoppingListLabelFromRecipeIngredient(ingredient: {
  name: string;
  original: string;
  amount?: number | null;
  unit?: string | null;
}): string {
  // Prefer structured product name over full recipe line ("To serve pretzels").
  const product =
    normalizeShoppingListName(ingredient.name) ||
    normalizeShoppingListName(ingredient.original);
  if (!product) return "";

  const amount = ingredient.amount;
  const unit = (ingredient.unit ?? "").trim();
  if (amount != null && Number.isFinite(amount) && amount > 0) {
    const qty =
      Number.isInteger(amount) || Math.abs(amount - Math.round(amount)) < 1e-6
        ? String(Math.round(amount))
        : String(Math.round(amount * 100) / 100);
    return unit ? `${qty} ${unit} ${product}` : `${qty} × ${product}`;
  }

  return product;
}
