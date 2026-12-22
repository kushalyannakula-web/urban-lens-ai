const MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const MAX_BODY = 5 * 1024 * 1024;
const MAX_IMAGE = 3 * 1024 * 1024;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" } });
}

export async function onRequestPost({ request, env }) {
  if (!env.AI) return json({ error: "Workers AI is not enabled. Add the AI binding in your Cloudflare Pages project settings." }, 503);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY) return json({ error: "Request is too large. Try a smaller photo." }, 413);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Request body must be valid JSON." }, 400); }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const images = Array.isArray(body.images) ? body.images : [];
  if (!prompt || prompt.length > 20000) return json({ error: "A prompt is required (maximum 20,000 characters)." }, 400);
  if (!images.length || images.length > 1) return json({ error: "Provide one combined image per request." }, 400);
  const image = images[0];
  if (typeof image !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(image) || image.length > MAX_IMAGE * 1.4) {
    return json({ error: "Image must be a JPEG, PNG or WebP under 3 MB." }, 400);
  }

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        { role: "system", content: "You are UrbanLens, a careful urban-environment analysis assistant. Follow the user's requested output format. Never claim a photograph measures temperature or pollutant concentrations; describe visible indicators and uncertainty." },
        { role: "user", content: prompt },
      ],
      image,
      max_tokens: Math.min(3000, Math.max(300, Number(body.maxTokens) || 1800)),
      temperature: 0.2,
    });
    const response = result?.response || result?.result || "";
    if (!response) return json({ error: "The AI model returned an empty response. Please try again." }, 502);
    return json({ response });
  } catch (error) {
    return json({ error: "Workers AI could not complete this analysis. Check that you accepted the model licence and that Workers AI is enabled." }, 502);
  }
}
