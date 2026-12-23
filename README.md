# GhostGPT

GhostGPT is a self-hostable AI chat app for asking questions and talking through ideas. It streams replies from Google Gemini and can search the public web through Brave Search when the feature is configured.

[Open GhostGPT](https://ai.thebrandadmon.xyz/ghostgpt/)

## What it does

- Streams replies as they are generated.
- Looks up current or unfamiliar information and displays clickable sources when web search is available.
- Lets you edit and resend prompts, retry replies, and copy answers with their sources.
- Keeps each conversation in the browser tab until you refresh or start a new chat. No account is required.

GhostGPT sends the conversation context to Google Gemini to generate replies. When it uses web search, it sends search terms to Brave Search. See the [Privacy Policy](https://ai.thebrandadmon.xyz/ghostgpt/privacy) and [Terms of Use](https://ai.thebrandadmon.xyz/ghostgpt/terms).

## Local development

You'll need Node.js 22.12 or newer, Python 3.13 or newer, [uv](https://docs.astral.sh/uv/), and a Gemini API key. A Brave Search API key is optional. [Vite 8 requirements](https://vite.dev/blog/announcing-vite8#node-js-support)

Clone the repository.

```sh
git clone https://github.com/Cyber-Admon/ghostGPT.git
cd ghostGPT
```

In the repository root, create a local `.env` next to `wrangler.jsonc`. Git ignores this file. [Cloudflare local secrets](https://developers.cloudflare.com/workers/configuration/secrets/#local-development-with-secrets)

```dotenv
GEMINI_API_KEY=your_gemini_api_key
# BRAVE_SEARCH_API_KEY=your_brave_search_api_key
# GEMINI_MODEL=your_gemini_model_id
```

`GEMINI_MODEL` overrides the model selected by the Worker. Setting `BRAVE_SEARCH_API_KEY` enables web search.

In one terminal, start the Python Worker from the repository root. [Cloudflare Python Workers](https://developers.cloudflare.com/workers/languages/python/how-python-workers-work/)

```sh
uv run pywrangler dev --port 8787
```

In a second terminal, install the frontend dependencies and start Vite.

```sh
cd web
npm ci
npm run dev
```

Open [http://localhost:5173/ghostgpt/](http://localhost:5173/ghostgpt/). Vite proxies requests under `/ghostgpt/api` to the local Worker on port `8787`.

## Build and deployment

From the repository root, install the frontend dependencies and build the app.

```sh
npm --prefix web ci
npm --prefix web run build
```

The build runs TypeScript checks and writes the production frontend to `public/ghostgpt/`. Cloudflare serves that output under `/ghostgpt/`. The Worker handles `POST /ghostgpt/api/chat` and streams the response as server-sent events.

For a manual deployment, set `GEMINI_API_KEY` and, if using web search, `BRAVE_SEARCH_API_KEY` as secrets on the target Cloudflare Worker. Configure the route in `wrangler.jsonc` for a zone you control, then run `uv run pywrangler deploy` from the repository root. [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/#secrets-on-deployed-workers)

## Project layout

| Path | Purpose |
| --- | --- |
| [web/src/](web/src/) | React interface, chat state, and legal pages |
| [src/main.py](src/main.py) | FastAPI Worker entry point, rate limiting, and provider requests |
| [src/chat_service.py](src/chat_service.py) | Chat streaming, web search, and source handling |
| [public/ghostgpt/](public/ghostgpt/) | Built frontend and static assets served by Cloudflare |
| [wrangler.jsonc](wrangler.jsonc) | Cloudflare Worker entry point, routes, assets, and bindings |

## Contributing

Open an issue for a bug or feature idea. For a change, work on a feature branch and open a pull request against main. Run the frontend build for UI changes. For chat API changes, check that replies stream in local development. For search changes, check that cited sources appear.

## License

GhostGPT's source code is available under the [MIT License](LICENSE). Third-party dependencies, media, and services are subject to their respective licenses and terms.

## Creator

GhostGPT was created by [Abdulmalik Adebayo Omoniyi](https://thebrandadmon.xyz).
