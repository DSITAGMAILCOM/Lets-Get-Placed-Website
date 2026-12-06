/**
 * Safely parse an API fetch response as JSON, surfacing an actionable error
 * if an upstream proxy or sleeping backend returns HTML instead of JSON.
 */
export async function parseJsonResponse(response) {
  const rawText = await response.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText);
  } catch {
    throw new Error(
      response.ok
        ? 'Unexpected non-JSON response from API server.'
        : `Backend API returned HTTP ${response.status}. Verify Netlify /api proxy points to your Render URL.`
    );
  }
}
