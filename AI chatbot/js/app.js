/**
 * Astra AI - Main Application Coordinator
 * "Your Intelligent Workspace"
 */

import { APP_CONFIG } from './config.js';
import { BackgroundFX } from './background-fx.js';
import { ChatManager } from './chat-manager.js';
import { AIService } from './ai-service.js';
import { UIRenderer } from './ui-renderer.js';
import { SpeechEngine } from './speech.js';
import { SettingsManager } from './settings.js';

class AstraApp {
  constructor() {
    this.isGenerating = false;
    this.currentStreamingText = "";

    this.init();
  }

  init() {
    // 1. Initialize Modules
    this.bgFX = new BackgroundFX("bg-canvas");
    this.chatManager = new ChatManager();
    this.speechEngine = new SpeechEngine();
    
    this.settingsManager = new SettingsManager(
      (isDark) => this.bgFX.setTheme(isDark),
      (settings) => this.onSettingsUpdated(settings)
    );

    this.aiService = new AIService(() => this.settingsManager.settings);

    this.uiRenderer = new UIRenderer(
      (prompt) => this.handlePromptCardClick(prompt),
      (action, content, btn) => this.handleMessageAction(action, content, btn)
    );

    // Set initial background canvas theme
    this.bgFX.setTheme(this.settingsManager.theme === "dark");

    // 2. Cache DOM Elements
    this.cacheElements();

    // 3. Bind UI Events
    this.bindEvents();

    // 4. Initial Render
    this.renderSidebarHistory();
    this.renderCurrentSession();
    this.updateModelBadge();
  }

  cacheElements() {
    this.dom = {
      sidebar: document.getElementById("sidebar"),
      sidebarOverlay: document.getElementById("sidebar-overlay"),
      sidebarToggleBtn: document.getElementById("btn-toggle-sidebar"),
      btnNewChat: document.getElementById("btn-new-chat"),
      searchHistoryInput: document.getElementById("search-history-input"),
      historyContainer: document.getElementById("sidebar-history-list"),
      chatContainer: document.getElementById("chat-container"),
      chatTextarea: document.getElementById("chat-textarea"),
      btnSend: document.getElementById("btn-send"),
      btnStop: document.getElementById("btn-stop"),
      btnMic: document.getElementById("btn-mic"),
      btnThemeToggle: document.getElementById("btn-theme-toggle"),
      btnOpenSettings: document.getElementById("btn-open-settings"),
      btnModelBadge: document.getElementById("model-badge-trigger"),
      modelBadgeName: document.getElementById("model-badge-name"),
      
      // Settings Modal Elements
      settingsModal: document.getElementById("settings-modal"),
      btnCloseSettings: document.getElementById("btn-close-settings"),
      btnSaveSettings: document.getElementById("btn-save-settings"),
      btnClearAllChats: document.getElementById("btn-clear-all-chats"),
      settingProvider: document.getElementById("setting-provider"),
      settingApiKeyGemini: document.getElementById("setting-api-key-gemini"),
      settingApiKeyOpenAI: document.getElementById("setting-api-key-openai"),
      settingApiKeyOpenRouter: document.getElementById("setting-api-key-openrouter"),
      settingModel: document.getElementById("setting-model"),
      settingPersona: document.getElementById("setting-persona"),
      settingTemp: document.getElementById("setting-temperature"),
      settingTempVal: document.getElementById("setting-temperature-val")
    };
  }

  bindEvents() {
    // New Chat
    this.dom.btnNewChat.addEventListener("click", () => {
      this.chatManager.createNewSession();
      this.renderSidebarHistory();
      this.renderCurrentSession();
      this.dom.chatTextarea.focus();
      this.closeMobileSidebar();
    });

    // Send Message
    this.dom.btnSend.addEventListener("click", () => this.handleSendMessage());

    // Stop Generation
    this.dom.btnStop.addEventListener("click", () => {
      this.aiService.abortCurrent();
    });

    // Textarea input & keyboard shortcuts
    this.dom.chatTextarea.addEventListener("input", () => {
      this.autoResizeTextarea();
      this.dom.btnSend.disabled = !this.dom.chatTextarea.value.trim();
    });

    this.dom.chatTextarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (!this.dom.btnSend.disabled && !this.isGenerating) {
          this.handleSendMessage();
        }
      }
    });

    // Global Shortcuts
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        this.dom.btnNewChat.click();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        this.dom.searchHistoryInput.focus();
      }
    });

    // Microphone Voice Input
    this.dom.btnMic.addEventListener("click", () => this.toggleVoiceInput());

    // Theme Toggle
    this.dom.btnThemeToggle.addEventListener("click", () => {
      const next = this.settingsManager.toggleTheme();
      this.settingsManager.showToast(`Switched to ${next === 'dark' ? 'Space Dark' : 'Clean Light'} theme`, next === 'dark' ? '🌌' : '☀️');
    });

    // Search History Filter
    this.dom.searchHistoryInput.addEventListener("input", (e) => {
      this.renderSidebarHistory(e.target.value);
    });

    // Mobile Sidebar Drawer
    this.dom.sidebarToggleBtn.addEventListener("click", () => {
      this.dom.sidebar.classList.toggle("open");
      this.dom.sidebarOverlay.classList.toggle("active");
    });
    this.dom.sidebarOverlay.addEventListener("click", () => this.closeMobileSidebar());

    // Settings Modal
    this.dom.btnOpenSettings.addEventListener("click", () => this.openSettingsModal());
    this.dom.btnModelBadge.addEventListener("click", () => this.openSettingsModal());
    this.dom.btnCloseSettings.addEventListener("click", () => this.closeSettingsModal());
    this.dom.btnSaveSettings.addEventListener("click", () => this.saveSettingsFromModal());
    this.dom.btnClearAllChats.addEventListener("click", () => {
      if (confirm("Are you sure you want to clear all chat conversations?")) {
        this.chatManager.clearAllSessions();
        this.renderSidebarHistory();
        this.renderCurrentSession();
        this.closeSettingsModal();
        this.settingsManager.showToast("All conversations cleared", "🗑️");
      }
    });

    this.dom.settingTemp.addEventListener("input", (e) => {
      this.dom.settingTempVal.textContent = e.target.value;
    });

    this.dom.settingProvider.addEventListener("change", (e) => {
      this.updateProviderModelOptions(e.target.value);
    });
  }

  closeMobileSidebar() {
    this.dom.sidebar.classList.remove("open");
    this.dom.sidebarOverlay.classList.remove("active");
  }

  autoResizeTextarea() {
    const el = this.dom.chatTextarea;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }

  updateModelBadge() {
    const settings = this.settingsManager.settings;
    const persona = APP_CONFIG.personas[settings.persona] || APP_CONFIG.personas.general;
    this.dom.modelBadgeName.textContent = `${persona.badge} • ${settings.model || "Gemini 3.5 Flash"}`;
  }

  renderSidebarHistory(query = "") {
    const grouped = this.chatManager.getGroupedSessions(query);
    const activeId = this.chatManager.activeSessionId;

    let html = "";
    const groupLabels = {
      today: "Today",
      yesterday: "Yesterday",
      previous7Days: "Previous 7 Days",
      older: "Older Conversations"
    };

    let hasAny = false;
    for (const [key, list] of Object.entries(grouped)) {
      if (list.length > 0) {
        hasAny = true;
        html += `
          <div>
            <div class="history-group-title">${groupLabels[key]}</div>
            <ul class="history-list">
              ${list.map(s => `
                <li class="history-item ${s.id === activeId ? 'active' : ''}" data-session-id="${s.id}">
                  <span class="history-item-title">${this.uiRenderer.escapeHtml(s.title)}</span>
                  <div class="history-actions">
                    <button class="history-action-btn export-btn" title="Export Markdown" data-id="${s.id}">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    </button>
                    <button class="history-action-btn delete" title="Delete conversation" data-id="${s.id}">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                  </div>
                </li>
              `).join('')}
            </ul>
          </div>
        `;
      }
    }

    if (!hasAny) {
      html = `<div style="padding: 16px; text-align: center; color: var(--text-muted); font-size: 13px;">No conversations found</div>`;
    }

    this.dom.historyContainer.innerHTML = html;

    // Bind sidebar item events
    this.dom.historyContainer.querySelectorAll('.history-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.history-actions')) return;
        const id = item.getAttribute('data-session-id');
        this.chatManager.setActiveSessionId(id);
        this.renderSidebarHistory();
        this.renderCurrentSession();
        this.closeMobileSidebar();
      });
    });

    // Delete session
    this.dom.historyContainer.querySelectorAll('.history-action-btn.delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        this.chatManager.deleteSession(id);
        this.renderSidebarHistory();
        this.renderCurrentSession();
        this.settingsManager.showToast("Conversation deleted", "🗑️");
      });
    });

    // Export session
    this.dom.historyContainer.querySelectorAll('.history-action-btn.export-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        this.chatManager.exportSession(id, "markdown");
        this.settingsManager.showToast("Exported to Markdown", "📥");
      });
    });
  }

  renderCurrentSession() {
    const session = this.chatManager.getActiveSession();
    if (!session || !session.messages.length) {
      this.uiRenderer.renderEmptyState(this.dom.chatContainer);
    } else {
      this.uiRenderer.renderMessages(this.dom.chatContainer, session.messages);
    }
  }

  handlePromptCardClick(prompt) {
    this.dom.chatTextarea.value = prompt;
    this.autoResizeTextarea();
    this.dom.btnSend.disabled = false;
    this.handleSendMessage();
  }

  async handleSendMessage() {
    const text = this.dom.chatTextarea.value.trim();
    if (!text || this.isGenerating) return;

    // 1. Add User message
    const activeSession = this.chatManager.getActiveSession();
    this.chatManager.addMessage(activeSession.id, { role: "user", content: text });

    // Reset input
    this.dom.chatTextarea.value = "";
    this.autoResizeTextarea();
    this.dom.btnSend.disabled = true;

    // Update UI
    this.renderSidebarHistory();
    this.renderCurrentSession();

    // 2. Prepare Assistant Message Placeholder
    this.isGenerating = true;
    this.toggleGeneratingUI(true);

    const personaConfig = APP_CONFIG.personas[this.settingsManager.settings.persona] || APP_CONFIG.personas.general;
    this.currentStreamingText = "";

    // Add empty assistant message to session
    const assistantMsg = this.chatManager.addMessage(activeSession.id, { role: "assistant", content: "" });
    this.uiRenderer.renderMessages(this.dom.chatContainer, activeSession.messages, true);

    const historyForAi = activeSession.messages.slice(0, -1);

    // 3. Stream Response
    await this.aiService.streamResponse(
      historyForAi,
      personaConfig,
      (chunk) => {
        this.currentStreamingText += chunk;
        this.chatManager.updateLastMessage(activeSession.id, this.currentStreamingText);
        this.uiRenderer.renderMessages(this.dom.chatContainer, activeSession.messages, true);
      },
      () => {
        // Completed
        this.isGenerating = false;
        this.toggleGeneratingUI(false);
        this.chatManager.updateLastMessage(activeSession.id, this.currentStreamingText);
        this.uiRenderer.renderMessages(this.dom.chatContainer, activeSession.messages, false);
        this.renderSidebarHistory();
      },
      (errorMsg) => {
        // Error
        this.isGenerating = false;
        this.toggleGeneratingUI(false);
        this.chatManager.updateLastMessage(activeSession.id, `⚠️ **Error:** ${errorMsg}`);
        this.uiRenderer.renderMessages(this.dom.chatContainer, activeSession.messages, false);
        this.settingsManager.showToast(errorMsg, "⚠️");
      },
      activeSession.id
    );
  }

  toggleGeneratingUI(isGen) {
    if (isGen) {
      this.dom.btnSend.style.display = "none";
      this.dom.btnStop.style.display = "flex";
    } else {
      this.dom.btnSend.style.display = "flex";
      this.dom.btnStop.style.display = "none";
    }
  }

  toggleVoiceInput() {
    if (this.speechEngine.isListening) {
      this.speechEngine.stopListening();
      this.dom.btnMic.classList.remove("listening");
      this.settingsManager.showToast("Voice input stopped", "🎙️");
    } else {
      this.dom.btnMic.classList.add("listening");
      this.settingsManager.showToast("Listening... Speak now", "🎙️");
      
      this.speechEngine.startListening(
        (transcript, isFinal) => {
          this.dom.chatTextarea.value = transcript;
          this.autoResizeTextarea();
          this.dom.btnSend.disabled = !transcript.trim();
        },
        () => {
          this.dom.btnMic.classList.remove("listening");
        },
        (err) => {
          this.dom.btnMic.classList.remove("listening");
          this.settingsManager.showToast(`Microphone error: ${err}`, "⚠️");
        }
      );
    }
  }

  handleMessageAction(action, content, btn) {
    if (action === "speak") {
      this.speechEngine.speak(content, () => {
        btn.classList.add("active");
        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg> Stop`;
      }, () => {
        btn.classList.remove("active");
        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg> Listen`;
      });
    }
  }

  // Settings Modal Handlers
  openSettingsModal() {
    const s = this.settingsManager.settings;
    this.dom.settingProvider.value = s.provider || "backend";
    this.dom.settingApiKeyGemini.value = s.apiKeyGemini || "";
    this.dom.settingApiKeyOpenAI.value = s.apiKeyOpenAI || "";
    this.dom.settingApiKeyOpenRouter.value = s.apiKeyOpenRouter || "";
    this.dom.settingPersona.value = s.persona || "general";
    this.dom.settingTemp.value = s.temperature || 0.7;
    this.dom.settingTempVal.textContent = s.temperature || 0.7;

    this.updateProviderModelOptions(s.provider || "backend");
    this.dom.settingModel.value = s.model || "gemini-3.5-flash";

    this.dom.settingsModal.classList.add("open");
  }

  closeSettingsModal() {
    this.dom.settingsModal.classList.remove("open");
  }

  updateProviderModelOptions(provider) {
    let options = "";
    if (provider === "backend") {
      options = `
        <option value="gemini-3.5-flash">Gemini 3.5 Flash (Primary Default)</option>
        <option value="gemini-2.0-flash">Gemini 2.0 Flash (Next-Gen)</option>
        <option value="gemini-1.5-pro">Gemini 1.5 Pro (Deep Reasoning)</option>
      `;
    } else if (provider === "gemini") {
      options = `
        <option value="gemini-3.5-flash">Gemini 3.5 Flash (Primary & Fastest)</option>
        <option value="gemini-2.0-flash">Gemini 2.0 Flash (Next-Gen)</option>
        <option value="gemini-1.5-pro">Gemini 1.5 Pro (Deep Reasoning)</option>
      `;
    } else if (provider === "openrouter") {
      options = `
        <option value="anthropic/claude-3.5-sonnet">Claude 3.5 Sonnet</option>
        <option value="openai/gpt-4o">GPT-4o</option>
        <option value="meta-llama/llama-3.1-70b-instruct">Llama 3.1 70B</option>
      `;
    } else if (provider === "openai") {
      options = `
        <option value="gpt-4o">GPT-4o</option>
        <option value="gpt-4o-mini">GPT-4o Mini</option>
      `;
    } else {
      options = `
        <option value="astra-sim-fast">Astra Intelligent Neural Simulator</option>
      `;
    }
    this.dom.settingModel.innerHTML = options;
  }

  saveSettingsFromModal() {
    const newSettings = {
      provider: this.dom.settingProvider.value,
      model: this.dom.settingModel.value,
      apiKeyGemini: this.dom.settingApiKeyGemini.value.trim(),
      apiKeyOpenAI: this.dom.settingApiKeyOpenAI.value.trim(),
      apiKeyOpenRouter: this.dom.settingApiKeyOpenRouter.value.trim(),
      persona: this.dom.settingPersona.value,
      temperature: parseFloat(this.dom.settingTemp.value)
    };

    this.settingsManager.saveSettings(newSettings);
    this.updateModelBadge();
    this.closeSettingsModal();
    this.settingsManager.showToast("Settings successfully saved!", "⚙️");
  }

  onSettingsUpdated(settings) {
    this.updateModelBadge();
  }
}

// Initialize on DOM load
document.addEventListener("DOMContentLoaded", () => {
  window.astraApp = new AstraApp();
});
