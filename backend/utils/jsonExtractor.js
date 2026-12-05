function extractJSON(text) {
  if (!text || typeof text !== "string") {
    throw new Error("LLM response is not a string");
  }

  // Strip optional markdown code fences before scanning for JSON boundaries
  const cleaned = text
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  const startObj = cleaned.indexOf("{");
  const startArr = cleaned.indexOf("[");
  const endObj = cleaned.lastIndexOf("}");
  const endArr = cleaned.lastIndexOf("]");

  let start = -1;
  let end = -1;

  if (startArr !== -1 && (startObj === -1 || startArr < startObj)) {
    start = startArr;
    end = endArr;
  } else if (startObj !== -1) {
    start = startObj;
    end = endObj;
  }

  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object or array found");
  }

  const jsonString = cleaned.slice(start, end + 1);

  try {
    return JSON.parse(jsonString);
  } catch (err) {
    console.error("❌ JSON PARSE FAILED");
    console.error("RAW JSON:\n", jsonString);
    throw err;
  }
}

module.exports = extractJSON;
