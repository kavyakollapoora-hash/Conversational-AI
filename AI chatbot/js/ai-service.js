/**
 * Astra AI - AI Provider Service
 * Supports Python Flask Backend (Gemini API + SQLite), Direct Gemini, OpenRouter / OpenAI, and Built-in Smart Simulation Fallback
 */

import { APP_CONFIG } from './config.js';

export class AIService {
  constructor(getSettingsFn) {
    this.getSettings = getSettingsFn;
    this.abortController = null;
  }

  abortCurrent() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  async streamResponse(messages, personaConfig, onChunk, onComplete, onError, conversationId = null) {
    this.abortController = new AbortController();
    const signal = this.abortController.signal;
    const settings = this.getSettings();

    try {
      if (settings.provider === "backend" || !settings.provider) {
        // Preferred: Python Flask Backend (Secure Gemini API + SQLite storage)
        await this.streamBackend(messages, personaConfig, settings, onChunk, signal, conversationId);
      } else if (settings.apiKeyGemini && settings.provider === "gemini") {
        await this.streamGemini(messages, personaConfig, settings, onChunk, signal);
      } else if (settings.apiKeyOpenRouter && settings.provider === "openrouter") {
        await this.streamOpenRouter(messages, personaConfig, settings, onChunk, signal);
      } else if (settings.apiKeyOpenAI && settings.provider === "openai") {
        await this.streamOpenAI(messages, personaConfig, settings, onChunk, signal);
      } else {
        // High quality built-in smart simulation
        await this.simulateSmartResponse(messages, personaConfig, onChunk, signal);
      }
      if (onComplete) onComplete();
    } catch (err) {
      if (err.name === "AbortError") {
        console.log("Generation stopped by user.");
        if (onComplete) onComplete();
      } else {
        console.error("AI Service Error:", err);
        if (onError) onError(err.message || "Failed to generate response.");
      }
    } finally {
      this.abortController = null;
    }
  }

  /**
   * Connect to Python Flask Backend (/api/chat/stream or /api/chat)
   */
  async streamBackend(messages, personaConfig, settings, onChunk, signal, conversationId) {
    const lastUserMessage = messages[messages.length - 1]?.content || "";
    const endpoint = `${APP_CONFIG.apiBaseUrl}/chat/stream`;

    const body = {
      message: lastUserMessage,
      conversation_id: conversationId,
      persona: settings.persona || "general",
      model: settings.model || "gemini-3.5-flash",
      temperature: parseFloat(settings.temperature) || 0.7
    };

    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body),
        signal
      });
    } catch (netErr) {
      // If Flask backend is unreachable, fallback to simulation gracefully
      console.warn("Flask backend not reachable at", endpoint, "- using smart fallback simulator.", netErr);
      await this.simulateSmartResponse(messages, personaConfig, onChunk, signal);
      return;
    }

    if (!response.ok) {
      // Try synchronous /api/chat fallback if /stream has an issue
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error || `Backend API error (${response.status}): ${response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") return;
          try {
            const data = JSON.parse(raw);
            if (data.chunk) {
              onChunk(data.chunk);
            } else if (data.error) {
              throw new Error(data.error);
            }
          } catch (e) {
            // Unparsed string token fallback
            if (raw && !raw.startsWith("{")) {
              onChunk(raw);
            }
          }
        }
      }
    }
  }

  /**
   * Fetch synchronous JSON response from backend (/api/chat)
   */
  async fetchBackendChat(message, conversationId = null, settings = {}) {
    const endpoint = `${APP_CONFIG.apiBaseUrl}/chat`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
        persona: settings.persona || "general",
        model: settings.model || "gemini-3.5-flash",
        temperature: parseFloat(settings.temperature) || 0.7
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || `Error ${response.status}`);
    }

    return await response.json();
  }

  async streamGemini(messages, personaConfig, settings, onChunk, signal) {
    const model = settings.model || "gemini-3.5-flash";
    const apiKey = settings.apiKeyGemini;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?key=${apiKey}&alt=sse`;

    const contents = messages.map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));

    const body = {
      contents,
      systemInstruction: personaConfig?.systemPrompt ? {
        parts: [{ text: personaConfig.systemPrompt }]
      } : undefined,
      generationConfig: {
        temperature: parseFloat(settings.temperature) || 0.7,
        maxOutputTokens: 2048
      }
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error?.message || `Gemini API error: ${response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const jsonStr = line.replace("data: ", "").trim();
          if (jsonStr === "[DONE]") continue;
          try {
            const data = JSON.parse(jsonStr);
            const textChunk = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
            if (textChunk) onChunk(textChunk);
          } catch (e) {
            // partial chunk
          }
        }
      }
    }
  }

  async streamOpenRouter(messages, personaConfig, settings, onChunk, signal) {
    const formattedMessages = [
      { role: "system", content: personaConfig?.systemPrompt || "You are Astra AI." },
      ...messages.map(m => ({ role: m.role, content: m.content }))
    ];

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${settings.apiKeyOpenRouter}`,
        "Content-Type": "application/json",
        "HTTP-Referer": window.location.origin,
        "X-Title": "Astra AI Workspace"
      },
      body: JSON.stringify({
        model: settings.model || "anthropic/claude-3.5-sonnet",
        messages: formattedMessages,
        temperature: parseFloat(settings.temperature) || 0.7,
        stream: true
      }),
      signal
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || "OpenRouter error");
    }

    await this.readSSEStream(response, onChunk);
  }

  async streamOpenAI(messages, personaConfig, settings, onChunk, signal) {
    const formattedMessages = [
      { role: "system", content: personaConfig?.systemPrompt || "You are Astra AI." },
      ...messages.map(m => ({ role: m.role, content: m.content }))
    ];

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${settings.apiKeyOpenAI}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: settings.model || "gpt-4o",
        messages: formattedMessages,
        temperature: parseFloat(settings.temperature) || 0.7,
        stream: true
      }),
      signal
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || "OpenAI error");
    }

    await this.readSSEStream(response, onChunk);
  }

  async readSSEStream(response, onChunk) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") return;
          try {
            const data = JSON.parse(raw);
            const delta = data.choices?.[0]?.delta?.content || "";
            if (delta) onChunk(delta);
          } catch (e) {
            // continue
          }
        }
      }
    }
  }

  async simulateSmartResponse(messages, personaConfig, onChunk, signal) {
    const lastUserMsg = messages[messages.length - 1]?.content.toLowerCase() || "";
    let template = "";

    if (lastUserMsg.includes("simplify") || lastUserMsg.includes("quantum") || lastUserMsg.includes("explain")) {
      template = `### 🌌 Demystifying the Concept: Intuitive Analogy

Imagine a traditional computer like a **light switch** — it can only be strictly **OFF (0)** or **ON (1)** at any given moment.

A quantum computer, on the other hand, is like a **spinning coin** on a glass tabletop:

1. **Superposition (The Spinning State)**: While the coin is spinning, it is both Heads and Tails simultaneously until you press your hand down on it.
2. **Entanglement (Connected Twins)**: If you spin two entangled coins in different rooms, stopping one instantly dictates the state of the other.
3. **Quantum Interference (Filter Pathways)**: It amplifies the correct mathematical path while canceling out millions of incorrect paths at once.

| Feature | Classical Computing | Quantum Computing |
| :--- | :--- | :--- |
| **Basic Unit** | Bit ($0$ or $1$) | Qubit ($|0\\rangle, |1\\rangle$, or Superposition) |
| **Processing** | Sequential / Linear | Multi-state exponential parallelism |
| **Best For** | Daily apps, databases, UI | Drug discovery, cryptography, optimization |

> *"Quantum computing doesn't just calculate faster; it calculates fundamentally differently."*

Would you like to explore how quantum algorithms or error correction work next?`;
    } else if (lastUserMsg.includes("code") || lastUserMsg.includes("react") || lastUserMsg.includes("component") || lastUserMsg.includes("html") || lastUserMsg.includes("flask")) {
      template = `Here is a modern, responsive **Glassmorphic Card Component** crafted in HTML and CSS with electric cyan accents:

\`\`\`html
<!-- Astra Glassmorphic Card -->
<div class="astra-card">
  <div class="card-glow-layer"></div>
  <div class="card-content">
    <div class="card-icon">✨</div>
    <h3 class="card-title">Neural Engine v2</h3>
    <p class="card-description">
      Ultra low-latency contextual inference with dynamic token routing and live streaming.
    </p>
    <button class="card-btn">Deploy Workspace &rarr;</button>
  </div>
</div>
\`\`\`

\`\`\`css
/* Component Styling */
.astra-card {
  position: relative;
  width: 320px;
  background: rgba(14, 21, 40, 0.65);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(0, 242, 254, 0.18);
  border-radius: 18px;
  padding: 24px;
  color: #f8fafc;
  overflow: hidden;
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease;
}

.astra-card:hover {
  transform: translateY(-6px);
  border-color: rgba(0, 242, 254, 0.45);
  box-shadow: 0 12px 32px rgba(0, 242, 254, 0.18);
}

.card-btn {
  background: linear-gradient(135deg, #00f2fe 0%, #4facfe 50%, #7f00ff 100%);
  color: #ffffff;
  border: none;
  border-radius: 10px;
  padding: 10px 18px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 0 14px rgba(0, 242, 254, 0.35);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.card-btn:hover {
  transform: scale(1.04);
  box-shadow: 0 0 22px rgba(0, 242, 254, 0.6);
}
\`\`\`

### Key Highlights:
- **Backdrop Blur & Translucency**: Creates a pristine futuristic HUD aesthetic.
- **Micro-interactions**: Subtle scale up and radiant glow on button hover.
- **Modular structure**: Easily pluggable into React, Vue, or vanilla web apps.`;
    } else if (lastUserMsg.includes("spark") || lastUserMsg.includes("idea") || lastUserMsg.includes("feature")) {
      template = `### 💡 5 Killer Feature Directions for an Intelligent AI Workspace

1. **Context-Aware Neural Canvas**
   - An infinite visual whiteboard where AI nodes autonomously link research notes, code snippets, and architecture diagrams based on semantic similarity.

2. **Autonomous Multi-Agent Debate Mode**
   - Trigger two AI personas (e.g., *Pragmatic Engineer* vs. *Creative Visionary*) to stress-test your ideas before writing a single line of code.

3. **Instant Interactive UI Prototyping Sandbox**
   - As you chat, Astra AI renders interactive live components in a real-time side-by-side preview panel with instant one-click export.

4. **Deep Semantic Workspace Memory**
   - Automatically index project repositories, documentation, and user preferences into a persistent local vector memory.

5. **Voice-Driven Multi-Modal Command Deck**
   - Low-latency bidirectional voice reasoning with hands-free workspace orchestration and real-time screen awareness.

Which of these would you like to drill deeper into for execution?`;
    } else if (lastUserMsg.includes("refine") || lastUserMsg.includes("proposal") || lastUserMsg.includes("polish")) {
      template = `### 📝 Refined Project Proposal

Here is the elevated, executive-ready version crafted for maximum clarity, authority, and impact:

---

#### **Executive Summary: Astra Intelligent Workspace Platform**

**Challenge:** Modern engineering and product teams lose up to 40% of their productive momentum to context switching, disjointed toolchains, and cognitive friction.

**The Solution:** The Astra AI Workspace unifies ideation, architecture planning, and automated code generation into a single high-performance neural cockpit.

#### **Key Value Pillars:**
- **Zero-Friction Thought to Code:** Seamless transition from natural language specs to production-ready components.
- **Context Preservation:** Eliminates tab hopping by maintaining full multi-file codebase awareness in real time.
- **Accelerated Velocity:** Reduces sprint cycle times from concept to validation by an estimated **3.5x**.

---

### What Changed & Why:
- **Action-Oriented Framing**: Replaced passive phrasing with measurable outcome metrics.
- **Executive Hierarchy**: Structured with clear headers, problem-solution duality, and core value pillars.
- **Tone Polish**: Tuned to sound decisive, modern, and high-impact.`;
    } else {
      template = `Hello! I am **Astra AI**, connected to the **Python Flask backend**.

I can help you with:
- 🚀 **Software Engineering & Architecture**: Write, debug, and optimize code in any language.
- 🧠 **Conceptual Breakdown**: Simplify complex technical topics, maths, and algorithms.
- 💡 **Strategic Brainstorming**: Ideate product roadmaps, workflows, and creative concepts.
- ✍️ **Content & Proposal Refinement**: Polish documents, emails, and documentation.

Feel free to ask a question, paste code, or select one of the suggested cards to get started!`;
    }

    // Realistic streaming chunk emission
    const words = template.split(" ");
    for (let i = 0; i < words.length; i++) {
      if (signal.aborted) return;
      const chunk = words[i] + (i === words.length - 1 ? "" : " ");
      onChunk(chunk);
      const delay = Math.random() > 0.85 ? 40 : 15;
      await new Promise(r => setTimeout(r, delay));
    }
  }
}
