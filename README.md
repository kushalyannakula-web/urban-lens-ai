# UrbanLens AI

UrbanLens is a photo-assisted urban-street audit and redesign prototype. It includes five environmental lenses, a visual survey, a rule-checked redesign sketch, before/after comparison, a small example dataset and downloadable/local report workflows.

## AI architecture

The browser calls `/api/analyze`. Cloudflare Pages Functions forwards the request to Cloudflare Workers AI using the `AI` binding and the `@cf/meta/llama-3.2-11b-vision-instruct` vision model. No provider API key is placed in client-side code. The Worker validates request size and image type before calling the model.

The first use of this model requires accepting Meta's model licence and acceptable-use policy in Cloudflare. See the official [model page](https://developers.cloudflare.com/workers-ai/models/llama-3.2-11b-vision-instruct/).

## Deploy to Cloudflare Pages

1. Create a GitHub repository and upload the contents of this folder (not the ZIP itself).
2. In Cloudflare, create a Pages project connected to that repository.
3. Use the repository root as the project root. No build command is required; the site is static HTML/CSS/JS and the `functions/` folder supplies the API route.
4. In the Pages project settings, add a Workers AI binding named **AI**. For local Wrangler configuration, `wrangler.toml` already declares the binding.
5. Deploy the project. The site should load at the Pages URL and the AI endpoint should respond at `/api/analyze`.
6. On first use, accept the model licence in the Cloudflare Workers AI interface / model flow if Cloudflare prompts you.

If using Wrangler locally, install Node.js and run `npx wrangler pages dev .`. Deploy with `npx wrangler pages deploy .` after authenticating with your own Cloudflare account.

## What works and what does not

- The five-lens audit, street redesign planning, physical placement checks, sketch overlay, and before/after comparison use the AI endpoint.
- Test results and the latest five-lens run are stored in the current browser's local storage. They are not synced between devices or users.
- The project does not include accounts, a hosted database, or cross-device synchronization.
- Live web search for air-quality station readings and automatic evidence searching are not connected. Air pollution scores must not be inferred from a photo; add measured station data only when a verified source is available.
- The AI can estimate visible features from a photo, but those estimates are not engineering measurements. Photo-based results are uncertain and should be checked with field surveys and sensors before making planning decisions.
- The redesign's predicted scores are model projections, not guaranteed outcomes.

## Scientific interpretation

A street photo can support observations about visible vegetation, shade, road layout, footpaths, crossings, surface types and street furniture. It cannot directly measure air pollutant concentrations, ambient temperature, noise levels, or biodiversity. Those require appropriate instruments, ecological surveys or verified external datasets. Treat the app's visual survey as preliminary screening, record uncertainty, and validate any important result on site.

## Local checks

- Open `index.html` through a local web server (not `file://`) so the browser can load JSON and image assets.
- Confirm `/api/analyze` is available after deploying with the AI binding.
- Test with one small street photo before running the multi-pair benchmark; each analysis uses model inference.
- Keep original image credits and verify image reuse permissions before publishing.

## Included folders

- `index.html`: main application and UI
- `js/lenses.js`: five-lens calculations, geometry, placement validation and sketch rendering
- `functions/api/analyze.js`: server-side Cloudflare AI endpoint
- `data/`: sample survey, example pairs and project images
