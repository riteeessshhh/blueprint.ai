const MODELS = [
  "gemini-3.5-flash",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-flash-latest"
];

async function callLLM(prompt, modelIndex = 0) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const model = MODELS[modelIndex];
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  console.log(`Calling ${model}...`);

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "You are a JSON-only curriculum architect. Output strictly valid JSON (an object or array exactly as requested) with no markdown, no explanations, and no text outside the JSON. Every activity you write must be ultra-specific with a concrete deliverable — never generic."
          }]
        },
        contents: [{
          parts: [{
            text: prompt
          }]
        }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 8192,
          responseMimeType: "application/json"
        }
      })
    });
  } catch (networkError) {
    console.warn(`Network error while calling ${model}:`, networkError.message);
    if (modelIndex < MODELS.length - 1) {
      console.warn(`Instantly cascading to fallback model ${MODELS[modelIndex + 1]}...`);
      return callLLM(prompt, modelIndex + 1);
    }
    throw networkError;
  }

  // Immediate Fallback Cascade on any non-2xx status code (e.g. 404 deprecated, 429 rate limit, 500/503 server error)
  if (!response.ok) {
    const errorData = await response.text();
    console.warn(`Gemini API Error (${model} - HTTP ${response.status}):`, errorData);

    if (modelIndex < MODELS.length - 1) {
      console.warn(`Status ${response.status} received for ${model}. Instantly cascading to fallback model ${MODELS[modelIndex + 1]}...`);
      return callLLM(prompt, modelIndex + 1);
    }

    throw new Error(`Gemini API request failed with status ${response.status}: ${errorData}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    if (modelIndex < MODELS.length - 1) {
      console.warn(`Empty response from ${model}. Cascading to ${MODELS[modelIndex + 1]}...`);
      return callLLM(prompt, modelIndex + 1);
    }
    throw new Error("Gemini API returned an empty response");
  }
  console.log(`${model} responded successfully.`);
  return text;
}

module.exports = callLLM;
