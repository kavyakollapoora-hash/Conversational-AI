/**
 * Astra AI - Configuration & Preset Data
 * "Your Intelligent Workspace"
 */

export const APP_CONFIG = {
  appName: "Astra AI",
  subtitle: "Your Intelligent Workspace",
  version: "2.4.0",
  apiBaseUrl: (typeof window !== "undefined" && window.location.protocol.startsWith("http"))
    ? `${window.location.origin}/api` 
    : "http://localhost:5000/api",
  endpoints: {
    health: "/health",
    chat: "/chat",
    chatStream: "/chat/stream",
    conversations: "/conversations",
    geminiVerify: "/gemini/verify",
    geminiModels: "/gemini/models"
  },
  storageKeys: {
    sessions: "astra_ai_sessions",
    currentSessionId: "astra_ai_active_session",
    settings: "astra_ai_settings",
    theme: "astra_ai_theme"
  },
  defaultSettings: {
    theme: "dark", // "dark" (Space Theme) or "light"
    provider: "backend", // "backend" (Flask SQLite + Gemini 3.5 Flash), "gemini", "openai", "openrouter", "simulator"
    model: "gemini-3.5-flash",
    apiKeyGemini: "",
    apiKeyOpenAI: "",
    apiKeyOpenRouter: "",
    temperature: 0.7,
    persona: "general",
    soundEffects: true,
    streamSpeed: 20 // ms per chunk
  },
  personas: {
    general: {
      name: "Astra Core",
      badge: "Gemini 3.5 Flash",
      systemPrompt: "You are Astra AI, an intelligent workspace AI assistant powered by Gemini 3.5 Flash, developed to provide clear, insightful, creative, and precision-driven solutions. Format code clearly in markdown codeblocks and present explanations concisely."
    },
    coder: {
      name: "Code Architect",
      badge: "Code Architect",
      systemPrompt: "You are Astra AI - Code Architect mode powered by Gemini 3.5 Flash. You specialize in clean, robust, modern programming with excellent practices, type safety, modular design, and descriptive comments."
    },
    writer: {
      name: "Creative Strategist",
      badge: "Creative Strategist",
      systemPrompt: "You are Astra AI - Creative Strategist mode powered by Gemini 3.5 Flash. You craft compelling, persuasive, eloquent, and engaging content with vibrant vocabulary and crisp flow."
    },
    analyst: {
      name: "Data & Systems Analyst",
      badge: "Systems Analyst",
      systemPrompt: "You are Astra AI - Data & Systems Analyst mode powered by Gemini 3.5 Flash. You break down complex data, system architectures, workflows, and logic with step-by-step clarity and structured tables."
    }
  },
  featureCards: [
    {
      id: "simplify",
      title: "Simplify Concepts",
      description: "Break down complex topics into intuitive analogies and clear mental models.",
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
      prompt: "Explain how large language models and neural networks work using an intuitive, real-world analogy."
    },
    {
      id: "code",
      title: "Generate Code",
      description: "Build clean, production-ready algorithms, UI components, and API handlers.",
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      prompt: "Create a modern, animated responsive card component in HTML and Vanilla CSS with glassmorphism and subtle hover glow effects."
    },
    {
      id: "ideas",
      title: "Spark Ideas",
      description: "Brainstorm high-impact creative directions, product features, and strategies.",
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`,
      prompt: "Brainstorm 5 innovative, killer feature ideas for a next-generation AI Workspace platform that solves real workflow friction."
    },
    {
      id: "refine",
      title: "Refine Content",
      description: "Elevate tone, structure, persuasiveness, and clarity of any draft.",
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
      prompt: "Here is a project proposal draft. Please review and refine it to sound executive, compelling, and actionable:\n\n'We want to build an AI platform that helps teams organize their thoughts and code faster without getting overwhelmed by context switching.'"
    }
  ]
};
