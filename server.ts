import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const geminiKey = process.env.GEMINI_API_KEY || process.env['CentralTOK-key'] || process.env.CENTRALTOK_KEY;
  if (!aiClient && geminiKey) {
    aiClient = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;
  
  app.use(express.json());

  // Universal CORS and OPTIONS handler so preflight or relative requests never fail with 405
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  const OWNER_NAME = "Darden Network";

  const handleGoogleSpaceStatus = (_req: express.Request, res: express.Response) => {
    const publicConfigured = Boolean((process.env.GOOGLE_CHAT_PUBLIC_WEBHOOK_URL || "").trim());
    const devConfigured = Boolean((process.env.GOOGLE_CHAT_DEV_WEBHOOK_URL || process.env.GOOGLE_CHAT_WEBHOOK_URL || "").trim());
    const discordConfigured = Boolean((process.env.DISCORD_SITE_UPDATES_WEBHOOK_URL || "").trim());
    res.json({
      owner: OWNER_NAME,
      publicConfigured,
      devConfigured,
      discordConfigured,
      publicSpaceName: "GalaxyTok Updates",
      devSpaceName: "GalaxyTok Dev - Updates",
      discordChannelName: "[🚀]│site-updates",
    });
  };

  app.get("/api/google-space-webhook/status", handleGoogleSpaceStatus);
  app.get("*/api/google-space-webhook/status", handleGoogleSpaceStatus);

  const handleGoogleSpaceWebhook = async (req: express.Request, res: express.Response) => {
    try {
      const {
        title = "GalaxyTok Site Updated",
        summary = "Site update pushed cleanly.",
        updatedBy = OWNER_NAME,
        pageUrl = "https://windows11-unblocked.pages.dev/#/",
        category = "Update Log",
        action,
        targetId,
        changes = [],
        audience = "dev",
        publicTitle,
        publicSummary,
        publicItems = [],
        threadKey,
        silent = false
      } = req.body || {};

      const resolvedAudience: "dev" | "public" | "discord" | "both" =
        audience === "public" || audience === "discord" || audience === "both" ? audience : "dev";

      const devWebhookUrl = (
        process.env.GOOGLE_CHAT_DEV_WEBHOOK_URL ||
        process.env.GOOGLE_CHAT_WEBHOOK_URL ||
        ""
      ).trim();
      const publicWebhookUrl = (process.env.GOOGLE_CHAT_PUBLIC_WEBHOOK_URL || "").trim();
      const discordWebhookUrl = (process.env.DISCORD_SITE_UPDATES_WEBHOOK_URL || "").trim();

      const wantDev = resolvedAudience === "dev" || resolvedAudience === "both";
      const wantPublic = resolvedAudience === "public" || resolvedAudience === "both";
      const wantDiscord = resolvedAudience === "discord" || resolvedAudience === "public" || resolvedAudience === "both";

      const targetHooks: Array<{ kind: "dev" | "public" | "discord"; url: string; spaceName: string }> = [];
      if (wantDev && devWebhookUrl) {
        targetHooks.push({ kind: "dev", url: devWebhookUrl, spaceName: "GalaxyTok Dev - Updates" });
      }
      if (wantPublic && publicWebhookUrl) {
        targetHooks.push({ kind: "public", url: publicWebhookUrl, spaceName: "GalaxyTok Updates" });
      }
      if (wantDiscord && discordWebhookUrl) {
        targetHooks.push({ kind: "discord", url: discordWebhookUrl, spaceName: "Discord (#site-updates)" });
      }

      if (targetHooks.length === 0) {
        if (silent) {
          return res.status(200).json({ ok: false, skipped: true });
        }
        return res.status(503).json({
          error: resolvedAudience === "discord"
            ? "DISCORD_SITE_UPDATES_WEBHOOK_URL is not configured in server secrets or GitHub Actions secrets."
            : wantPublic && !publicWebhookUrl && !wantDev && !discordWebhookUrl
            ? "GOOGLE_CHAT_PUBLIC_WEBHOOK_URL / DISCORD_SITE_UPDATES_WEBHOOK_URL is not configured in server secrets or GitHub Actions secrets."
            : "Webhook URLs are not configured in server secrets or GitHub Actions secrets."
        });
      }

      for (const target of targetHooks) {
        const parsed = new URL(target.url);
        if (target.kind === "discord") {
          const validDiscordHost =
            parsed.hostname === "discord.com" ||
            parsed.hostname === "discordapp.com" ||
            parsed.hostname === "ptb.discord.com" ||
            parsed.hostname === "canary.discord.com";
          if (parsed.protocol !== "https:" || !validDiscordHost || !parsed.pathname.startsWith("/api/webhooks/")) {
            return res.status(400).json({ error: `Invalid Discord webhook URL configured for ${target.spaceName}.` });
          }
        } else if (parsed.protocol !== "https:" || parsed.hostname !== "chat.googleapis.com") {
          return res.status(400).json({ error: `Invalid Google Chat webhook URL configured for ${target.spaceName}.` });
        }
      }

      const resolvedThreadKey = String(threadKey || `ct-update-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);

      const escapeHtml = (value: unknown) =>
        String(value ?? "")
          .slice(0, 1500)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");

      const safePageUrl = /^https?:\/\//i.test(String(pageUrl))
        ? String(pageUrl)
        : "https://windows11-unblocked.pages.dev/#/";

      const normalizedChanges: string[] = Array.isArray(changes)
        ? changes
            .map((entry: any) => {
              if (typeof entry === "string") return entry.trim();
              if (entry && typeof entry === "object") {
                const field = String(entry.field || "field");
                const beforeVal = entry.before !== undefined ? JSON.stringify(entry.before) : "(unset)";
                const afterVal = entry.after !== undefined ? JSON.stringify(entry.after) : "(removed)";
                return `• ${field}: ${beforeVal} → ${afterVal}`;
              }
              return "";
            })
            .filter(Boolean)
        : [];

      const sanitizeUserFacingText = (input: unknown): string => {
        let text = String(input ?? "").trim();
        if (!text) return "";
        // Strip file paths, extensions, commit hashes, raw IDs, and line +/- counters for non-admin clarity
        text = text
          .replace(/`[^`]+`/g, "")
          .replace(/\b(?:src|public|scripts|tests|\.github)\/[^\s),;]+/gi, "")
          .replace(/\b[\w.-]+\.(?:tsx?|jsx?|html|css|scss|json|ya?ml|mjs|cjs|md)\b/gi, "")
          .replace(/\(\s*[+-]\d+\s*\/\s*-\d+\s*(?:,?\s*[^)]*)?\)/g, "")
          .replace(/\b[0-9a-f]{7,40}\b/g, "")
          .replace(/\[(Added|Modified|Deleted|Renamed)\]\s*/gi, "")
          .replace(/^\s*(?:feat|fix|chore|refactor|style|docs|build|ci)(?:\([^)]*\))?:\s*/i, "")
          .replace(/\s{2,}/g, " ")
          .trim();
        return text;
      };

      const buildOrderedPublicList = (): string[] => {
        const rawList: string[] = Array.isArray(publicItems) && publicItems.length > 0
          ? publicItems.map((item: any) => sanitizeUserFacingText(item)).filter(Boolean)
          : [];

        if (rawList.length === 0 && publicSummary) {
          const splitLines = String(publicSummary)
            .split(/\n+/)
            .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, ""))
            .map(sanitizeUserFacingText)
            .filter(Boolean);
          rawList.push(...splitLines);
        }

        if (rawList.length === 0 && summary) {
          const splitLines = String(summary)
            .split(/\n+/)
            .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, ""))
            .map(sanitizeUserFacingText)
            .filter(Boolean);
          rawList.push(...splitLines);
        }

        if (rawList.length === 0) {
          const fallback = sanitizeUserFacingText(publicTitle || title) || "New updates and improvements are now live on GalaxyTok.";
          rawList.push(fallback);
        }

        return rawList.map((line, index) => {
          const clean = line.replace(/^\s*\d+[.)]\s*/, "").trim();
          return `${index + 1}. ${clean}`;
        });
      };

      const summaryStr = String(summary || "");
      const titleStr = String(title || "GalaxyTok Site Updated").slice(0, 120);
      const actorStr = String(updatedBy || OWNER_NAME).slice(0, 60);
      const categoryStr = String(category || "Update Log").slice(0, 60);
      const actionMeta = [action ? `Action: ${action}` : "", targetId ? `Target: ${targetId}` : ""].filter(Boolean).join(" • ");
      const deliverySpaces: string[] = [];

      const postToEndpoint = async (baseUrl: string, thread: string, bodyObj: any) => {
        const endpoint = new URL(baseUrl);
        endpoint.searchParams.set("messageReplyOption", "REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD");
        return fetch(endpoint.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=UTF-8" },
          body: JSON.stringify({ ...bodyObj, thread: { threadKey: thread } }),
        });
      };

      // 1. Developer Space (GalaxyTok Dev - Updates)
      const devTarget = targetHooks.find((t) => t.kind === "dev");
      if (devTarget) {
        const changesPreview = normalizedChanges.slice(0, 12).join("\n") +
          (normalizedChanges.length > 12 ? `\n...and ${normalizedChanges.length - 12} more change(s) below` : "");

        const devSections: any[] = [
          {
            header: "Update Summary",
            widgets: [
              {
                decoratedText: {
                  topLabel: "Owner",
                  text: OWNER_NAME
                }
              },
              {
                decoratedText: {
                  topLabel: "Category",
                  text: escapeHtml(categoryStr)
                }
              },
              {
                decoratedText: {
                  topLabel: "Changed By",
                  text: escapeHtml(actorStr)
                }
              },
              ...(actionMeta
                ? [
                    {
                      decoratedText: {
                        topLabel: "Event",
                        text: escapeHtml(actionMeta)
                      }
                    }
                  ]
                : []),
              {
                textParagraph: {
                  text: escapeHtml(summaryStr.slice(0, 1200)).replace(/\n/g, "<br>")
                }
              }
            ]
          }
        ];

        if (changesPreview) {
          devSections.push({
            header: `Changes (${normalizedChanges.length})`,
            widgets: [
              {
                textParagraph: {
                  text: `<code>${escapeHtml(changesPreview).replace(/\n/g, "<br>")}</code>`
                }
              }
            ]
          });
        }

        devSections.push({
          widgets: [
            {
              buttonList: {
                buttons: [
                  {
                    text: "Open Live Site",
                    onClick: { openLink: { url: safePageUrl } }
                  }
                ]
              }
            }
          ]
        });

        const devPrimaryPayload = {
          text: `📝 *${titleStr}* [${categoryStr}] | Owner: ${OWNER_NAME} — ${actorStr}\n${summaryStr.slice(0, 400)}${normalizedChanges.length ? `\nChanges: ${normalizedChanges.length}` : ""}`,
          cardsV2: [
            {
              cardId: `dev-space-update-${Date.now()}`,
              card: {
                header: {
                  title: titleStr,
                  subtitle: `GalaxyTok Dev - Updates • Owner: ${OWNER_NAME}`,
                  imageUrl: "https://github.githubassets.com/favicons/favicon.png",
                  imageType: "CIRCLE"
                },
                sections: devSections
              }
            }
          ]
        };

        const devUpstream = await postToEndpoint(devTarget.url, `${resolvedThreadKey}-dev`, devPrimaryPayload);
        if (!devUpstream.ok) {
          const errText = await devUpstream.text();
          return res.status(devUpstream.status).json({ error: errText || "GalaxyTok Dev - Updates webhook rejected payload." });
        }

        const fullChangesText = normalizedChanges.join("\n");
        const shouldSendDetailedThread = normalizedChanges.length > 12 || fullChangesText.length > 1000 || summaryStr.length > 1200;
        if (shouldSendDetailedThread) {
          const extraBody = [
            summaryStr.length > 1200 ? summaryStr : "",
            fullChangesText ? `All Changes (${normalizedChanges.length}):\n${fullChangesText}` : ""
          ]
            .filter(Boolean)
            .join("\n\n");

          const lines = extraBody.split("\n");
          const chunks: string[] = [];
          let cur: string[] = [];
          let curLen = 0;
          for (const rawLine of lines) {
            const line = rawLine.length > 3200 ? rawLine.slice(0, 3197) + "..." : rawLine;
            if (cur.length > 0 && curLen + line.length + 1 > 3300) {
              chunks.push(cur.join("\n"));
              cur = [line];
              curLen = line.length;
            } else {
              cur.push(line);
              curLen += line.length + 1;
            }
          }
          if (cur.length > 0) chunks.push(cur.join("\n"));

          for (let i = 0; i < chunks.length; i++) {
            const prefix = chunks.length > 1
              ? `📋 *Full Change Details (${i + 1}/${chunks.length})* | Owner: ${OWNER_NAME}:\n`
              : `📋 *Full Change Details* | Owner: ${OWNER_NAME}:\n`;
            await postToEndpoint(devTarget.url, `${resolvedThreadKey}-dev`, {
              text: `${prefix}${chunks[i]}`
            });
          }
        }
        deliverySpaces.push(devTarget.spaceName);
      }

      // 2. Public / Non-Admin Space (GalaxyTok Updates)
      const publicTarget = targetHooks.find((t) => t.kind === "public");
      if (publicTarget) {
        const cleanTitle = (sanitizeUserFacingText(publicTitle || titleStr) || "GalaxyTok Update").slice(0, 120);
        const orderedItems = buildOrderedPublicList();
        const orderedText = orderedItems.join("\n");
        const previewItems = orderedItems.slice(0, 12).join("\n") +
          (orderedItems.length > 12 ? `\n...plus ${orderedItems.length - 12} more update(s) below` : "");

        const publicPayload = {
          text: `📢 *${cleanTitle}*\nOwner: ${OWNER_NAME}\n\n${orderedItems.slice(0, 10).join("\n")}\n\nOpen site: ${safePageUrl}`,
          cardsV2: [
            {
              cardId: `public-space-update-${Date.now()}`,
              card: {
                header: {
                  title: cleanTitle,
                  subtitle: `GalaxyTok Updates • Owner: ${OWNER_NAME}`,
                  imageUrl: "https://github.githubassets.com/favicons/favicon.png",
                  imageType: "CIRCLE"
                },
                sections: [
                  {
                    header: "What Changed (In Order)",
                    widgets: [
                      {
                        decoratedText: {
                          topLabel: "Owner",
                          text: OWNER_NAME
                        }
                      },
                      {
                        textParagraph: {
                          text: escapeHtml(previewItems).replace(/\n/g, "<br>")
                        }
                      }
                    ]
                  },
                  {
                    widgets: [
                      {
                        buttonList: {
                          buttons: [
                            {
                              text: "Open GalaxyTok",
                              onClick: { openLink: { url: safePageUrl } }
                            }
                          ]
                        }
                      }
                    ]
                  }
                ]
              }
            }
          ]
        };

        const publicUpstream = await postToEndpoint(publicTarget.url, `${resolvedThreadKey}-public`, publicPayload);
        if (!publicUpstream.ok) {
          const errText = await publicUpstream.text();
          return res.status(publicUpstream.status).json({ error: errText || "GalaxyTok Updates webhook rejected payload." });
        }

        if (orderedItems.length > 12 || orderedText.length > 1200) {
          const lines = orderedItems;
          const chunks: string[] = [];
          let cur: string[] = [];
          let curLen = 0;
          for (const itemLine of lines) {
            if (cur.length > 0 && curLen + itemLine.length + 1 > 3200) {
              chunks.push(cur.join("\n"));
              cur = [itemLine];
              curLen = itemLine.length;
            } else {
              cur.push(itemLine);
              curLen += itemLine.length + 1;
            }
          }
          if (cur.length > 0) chunks.push(cur.join("\n"));

          for (let i = 0; i < chunks.length; i++) {
            const prefix = chunks.length > 1
              ? `📢 *Full Update List (${i + 1}/${chunks.length})* | Owner: ${OWNER_NAME}:\n`
              : `📢 *Full Update List* | Owner: ${OWNER_NAME}:\n`;
            await postToEndpoint(publicTarget.url, `${resolvedThreadKey}-public`, {
              text: `${prefix}${chunks[i]}`
            });
          }
        }
        deliverySpaces.push(publicTarget.spaceName);
      }

      // 3. Discord #site-updates Webhook (Non-Admin Friendly Ordered Notes)
      const discordTarget = targetHooks.find((t) => t.kind === "discord");
      if (discordTarget) {
        const cleanTitle = (sanitizeUserFacingText(publicTitle || titleStr) || "GalaxyTok Just Got Updated!").slice(0, 120);
        const orderedItems = buildOrderedPublicList();
        const discordDescription = orderedItems.join("\n");

        const chunks: string[] = [];
        let cur: string[] = [];
        let curLen = 0;
        for (const itemLine of orderedItems) {
          const safeLine = itemLine.length > 3500 ? itemLine.slice(0, 3497) + "..." : itemLine;
          if (cur.length > 0 && curLen + safeLine.length + 1 > 3800) {
            chunks.push(cur.join("\n"));
            cur = [safeLine];
            curLen = safeLine.length;
          } else {
            cur.push(safeLine);
            curLen += safeLine.length + 1;
          }
        }
        if (cur.length > 0) chunks.push(cur.join("\n"));

        const primaryDiscordPayload = {
          username: "GalaxyTok Updates",
          content: `📢 **${cleanTitle}** • Owner: **${OWNER_NAME}**\n🔗 ${safePageUrl}`,
          embeds: [
            {
              title: cleanTitle,
              url: safePageUrl,
              description: (chunks[0] || discordDescription).slice(0, 4000),
              color: 0xa855f7,
              author: {
                name: `GalaxyTok Updates • Owner: ${OWNER_NAME}`,
              },
              fields: [
                {
                  name: "Owner",
                  value: OWNER_NAME,
                  inline: true,
                },
                {
                  name: "Live Site",
                  value: safePageUrl,
                  inline: true,
                },
              ],
              footer: {
                text: `Owner: ${OWNER_NAME} • #site-updates`,
              },
              timestamp: new Date().toISOString(),
            },
          ],
        };

        const discordRes = await fetch(discordTarget.url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(primaryDiscordPayload),
        });
        if (!discordRes.ok) {
          const errText = await discordRes.text();
          return res.status(discordRes.status).json({ error: errText || "Discord #site-updates webhook rejected payload." });
        }

        for (let i = 1; i < chunks.length; i++) {
          await fetch(discordTarget.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              username: "GalaxyTok Updates",
              embeds: [
                {
                  title: `${cleanTitle} (Continued ${i + 1}/${chunks.length})`,
                  description: chunks[i].slice(0, 4000),
                  color: 0xa855f7,
                  footer: { text: `Owner: ${OWNER_NAME} • #site-updates` },
                },
              ],
            }),
          });
        }
        deliverySpaces.push(discordTarget.spaceName);
      }

      res.json({
        ok: true,
        owner: OWNER_NAME,
        spaces: deliverySpaces,
        changesSent: normalizedChanges.length,
      });
    } catch (error: any) {
      console.error("Google Space webhook error:", error);
      res.status(500).json({ error: error?.message || "Failed to send Google Space webhook." });
    }
  };

  app.post("/api/google-space-webhook", handleGoogleSpaceWebhook);
  app.post("*/api/google-space-webhook", handleGoogleSpaceWebhook);

  const handleChat = async (req: express.Request, res: express.Response) => {
    if (req.method === 'GET') {
      return res.json({ status: "ok", message: "AI chat service is active" });
    }

    try {
      const { history = [], prompt, videoContext = {} } = req.body || {};
      
      const systemInstruction = `You are a helpful, friendly, and witty AI video assistant inside GalaxyTok.
You watched the video clip with the user.
Video Context:
- Description / Title: "${videoContext.description || 'Unknown'}"
- Creator: @${videoContext.creator || 'unknown'}
- Tags: ${videoContext.tags && videoContext.tags.length ? videoContext.tags.join(', ') : 'None'}

Answer any questions the user has about this video, explain what is happening in the clip, or chat about off-topic subjects if requested. Keep your responses concise, conversational, and engaging.`;

      const ai = getAiClient();
      if (ai) {
        // Construct contents array from history and new prompt
        const formattedHistory = Array.isArray(history) 
          ? history.map((m: any) => ({
              role: m.role === 'model' ? 'model' : 'user',
              parts: Array.isArray(m.parts) ? m.parts : [{ text: String(m.text || m.parts || '') }]
            }))
          : [];
        
        formattedHistory.push({ role: 'user', parts: [{ text: prompt || 'Can you tell me about this video?' }] });

        const candidateModels = ["gemini-3.6-flash", "gemini-2.0-flash", "gemini-flash-latest"];
        let generatedText = '';
        
        for (const modelName of candidateModels) {
          try {
            const response = await ai.models.generateContent({
              model: modelName,
              contents: formattedHistory,
              config: {
                systemInstruction,
              },
            });
            if (response && response.text) {
              generatedText = response.text;
              break;
            }
          } catch (modelErr) {
            console.warn(`Model ${modelName} attempt failed:`, modelErr);
          }
        }

        if (generatedText) {
          return res.json({ response: generatedText });
        }
      }

      // Intelligent local fallback if GEMINI_API_KEY is not yet supplied in settings
      const p = (prompt || '').toLowerCase();
      let fallbackText = `I watched "${videoContext.description || 'this video'}" by @${videoContext.creator || 'the creator'}. `;
      if (p.includes('summary') || p.includes('what happened') || p.includes('explain') || p.includes('initial impression')) {
        fallbackText += `In this video, the creator focuses on entertaining short-form content featuring ${videoContext.tags?.join(', ') || 'trending themes'}. It's captivating, fun, and quick-paced!`;
      } else if (p.includes('who') || p.includes('creator')) {
        fallbackText += `This video was published by @${videoContext.creator || 'the user'}.`;
      } else if (p.includes('joke')) {
        fallbackText = `Why did the video go viral? Because it couldn't stop buffering up laughs! What else can I help you with?`;
      } else {
        fallbackText += `Regarding "${prompt}": It's an interesting question! Whether you want to talk about details in the clip or discuss something off-topic, I'm all ears.`;
      }
      res.json({ response: fallbackText });
    } catch (error: any) {
      console.error('Chat API Error:', error);
      res.json({ 
        response: `I've watched the video! It's titled "${req.body?.videoContext?.description || 'Video'}" by @${req.body?.videoContext?.creator || 'creator'}. Ask me any detail about what happened or any general question!`
      });
    }
  };

  async function getGlobalSettings() {
    try {
      const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "gen-lang-client-0065963524";
      const databaseId = "ai-studio-centraltok-20b3b741-dd0c-4874-8036-490f35162ac6";
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/app_settings/global`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const fields = data.fields || {};
        return {
          youtubeApiKeyIndex: parseInt(fields.youtubeApiKeyIndex?.integerValue || '0'),
          useCache: fields.useCache?.booleanValue ?? true,
          serverCrashed: fields.serverCrashed?.booleanValue ?? false,
        };
      }
    } catch (err) {
      console.warn("Settings fetch failed, using defaults", err);
    }
    return { youtubeApiKeyIndex: 0, useCache: true, serverCrashed: false };
  }

  // Support both /api/chat and wildcard paths to avoid 405
  app.all("/api/chat", handleChat);
  app.all("*/api/chat", handleChat);

  app.get("/api/ai-search", async (req, res) => {
    try {
      const q = req.query.q as string || 'trending';
      const ai = getAiClient();
      if (!ai) return res.status(503).json({ error: "AI Service Unavailable" });

      const prompt = `You are a search engine for "GalaxyTok", a short-form video app like TikTok.
User is searching for: "${q}"
Generate 6 diverse and highly relevant video search results. 
Each result must be a JSON object with:
- id: a unique string starting with "ai_"
- description: a catchy video description
- username: a creative username for the creator
- handle: a creative handle (no spaces)
- tags: array of 3-5 relevant hashtags
- views: a realistic view count (number)
- duration: length in seconds (15-60)

Return ONLY a valid JSON array of these objects. No markdown formatting, no extra text.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
        }
      });

      const text = response.text || '[]';
      const aiResults = JSON.parse(text);
      
      res.json(aiResults);
    } catch (error) {
      console.error('AI Search Error:', error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  app.get("/api/youtube-shorts", async (req, res) => {
    try {
      const settings = await getGlobalSettings();
      if (settings.serverCrashed) {
        return res.status(503).json({ error: "Servers has crashed" });
      }

      const apiKeys = Array.from({length: 20}, (_, index) => process.env[`YOUTUBE_API_KEY_${index + 1}`]).filter(Boolean) as string[];
      if (process.env.YOUTUBE_API_KEY && !apiKeys.includes(process.env.YOUTUBE_API_KEY)) {
        apiKeys.unshift(process.env.YOUTUBE_API_KEY);
      }

      if (apiKeys.length === 0) {
        return res.status(500).json({ error: "YouTube API Key is required. Please set YOUTUBE_API_KEY in secrets." });
      }

      const pageToken = req.query.pageToken as string || '';
      const fallbackQueries = [
        'clever everyday life hacks shorts',
        'useful DIY room and desk life hacks',
        'smart phone and tech life hacks tips',
        'genius school and study life hacks',
        'simple kitchen and home life hacks',
        'mind blowing science and DIY tricks'
      ];
      const randomFallback = fallbackQueries[Math.floor(Math.random() * fallbackQueries.length)];
      const searchQuery = req.query.q as string || randomFallback;
      const maxResults = req.query.maxResults as string || '8';
      
      // Select keys based on strategy
      let keysToTry = apiKeys;
      if (settings.youtubeApiKeyIndex > 0 && settings.youtubeApiKeyIndex <= apiKeys.length) {
        keysToTry = [apiKeys[settings.youtubeApiKeyIndex - 1]];
      }

      for (const apiKey of keysToTry) {
        const queryParams = new URLSearchParams({
          part: 'snippet', 
          maxResults, 
          q: searchQuery, 
          type: 'video', 
          videoDuration: 'short',
          videoEmbeddable: 'true',
          videoSyndicated: 'true',
          relevanceLanguage: 'en',
          key: apiKey
        });
        if (pageToken) queryParams.append('pageToken', pageToken);
        const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${queryParams.toString()}`);
        if (response.ok) {
          const data = await response.json();
          // Filter items to ensure English only titles (Latin alphabet dominance)
          if (data.items) {
            data.items = data.items.filter((item: any) => {
              const title = item.snippet?.title || '';
              // Check if title has reasonable ASCII/Latin character ratio
              const asciiCount = (title.match(/[a-zA-Z0-9\s.,!?#@]/g) || []).length;
              return asciiCount / (title.length || 1) > 0.4;
            });
          }
          return res.json(data);
        }
      }
      res.status(503).json({
        error: 'The Servers are Overloaded, This will be fixed shortly',
        details: 'All configured API keys failed to return a valid response. Please check your YouTube API keys and quotas in Google Cloud Console.'
      });
    } catch (error) {
      console.error('YouTube API Error:', error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  let vite: Awaited<ReturnType<typeof createViteServer>> | null = null;

  // Vite middleware for development
  if (process.env['NODE_ENV'] !== "production") {
    vite = await createViteServer({
      server: { 
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });

  let listenRetries = 0;
  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE' && listenRetries < 10) {
      listenRetries++;
      console.warn(`Port ${PORT} in use, retrying (${listenRetries}/10)...`);
      setTimeout(() => {
        try {
          server.close();
        } catch {}
        server.listen(PORT, "0.0.0.0");
      }, 500);
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });

  const shutdown = async () => {
    const forceTimer = setTimeout(() => process.exit(0), 500);
    forceTimer.unref();
    try {
      await vite?.close();
    } catch {}
    try {
      server.closeAllConnections?.();
    } catch {}
    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
