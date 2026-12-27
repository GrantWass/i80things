/**
 * Should a story get a Reel or a plain post?
 *
 * A Reel is worth the render only when there is something to *show*: a place
 * on the map and at least one good photo. Statewide explainers and
 * records-style stories read better as a still card with a caption.
 *
 *   reelVerdict(story) → { mode: "reel" | "post", score, reasons }
 *
 * The score is deliberately blunt and explainable. Tune the weights here,
 * not in the renderer, so `npm run reel -- --plan` and the daily run agree.
 */

export const REEL_MIN_SCORE = 4;

/** Image sources in the order the story presents them. */
export function storyImages(data) {
  const images = Array.isArray(data?.images) ? data.images : [];
  const srcs = images
    .map((image) => (typeof image?.src === "string" ? image.src.trim() : ""))
    .filter(Boolean);
  if (srcs.length) return srcs;
  return typeof data?.image === "string" && data.image.trim()
    ? [data.image.trim()]
    : [];
}

const PLACE_TOPICS = new Set(["travel", "community", "business"]);
const NEWS_TOPICS = new Set([
  "road-conditions",
  "weather",
  "crashes",
  "state-patrol",
]);

/**
 * @param {{ data?: Record<string, any> } | Record<string, any>} story
 * @returns {{ mode: "reel" | "post", score: number, reasons: string[] }}
 */
export function reelVerdict(story) {
  const data = story?.data ?? story ?? {};
  const reasons = [];
  let score = 0;
  const add = (points, reason) => {
    score += points;
    reasons.push(`${points > 0 ? "+" : ""}${points} ${reason}`);
  };

  const photos = storyImages(data);
  if (photos.length >= 2) add(2, `${photos.length} photos`);
  else if (photos.length === 1) add(0, "one photo");
  else add(-4, "no photo");

  const place = typeof data.city === "string" ? data.city : "";
  if (place && place !== "statewide") add(2, `one place: ${place}`);
  else add(-1, "statewide");

  const topics = Array.isArray(data.topics) ? data.topics.filter(Boolean) : [];
  if (topics.some((topic) => PLACE_TOPICS.has(topic))) {
    add(1, `place topic: ${topics.join(", ")}`);
  }
  if (topics.some((topic) => NEWS_TOPICS.has(topic))) {
    add(1, `timely topic: ${topics.join(", ")}`);
  }
  if (topics.includes("explainers")) add(-2, "explainer: reads better as a card");

  const summary = Array.isArray(data.summary) ? data.summary.filter(Boolean) : [];
  if (summary.length) add(1, `${summary.length} summary bullets`);

  const title = String(data.title || "");
  if (title.length <= 90) add(1, "short headline fits the frame");
  else add(-1, "long headline needs a smaller size");

  const hasMile =
    data.mileMarker ||
    /\b(?:mile|exit)\s+\d{1,3}\b/i.test(`${title} ${data.dek || ""}`);
  if (hasMile) add(1, "map has a mile to point at");

  return {
    mode: score >= REEL_MIN_SCORE ? "reel" : "post",
    score,
    reasons,
  };
}
