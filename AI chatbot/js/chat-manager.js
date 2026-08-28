/**
 * Astra AI - Session & History Manager
 * Syncs seamlessly with the Python Flask SQLite Backend (/api/conversations) with LocalStorage fallback.
 */

import { APP_CONFIG } from './config.js';

export class ChatManager {
  constructor() {
    this.storageKey = APP_CONFIG.storageKeys.sessions;
    this.activeSessionKey = APP_CONFIG.storageKeys.currentSessionId;
    this.sessions = this.loadSessions();
    this.activeSessionId = this.loadActiveSessionId();

    if (!this.sessions.length) {
      this.createNewSession();
    }

    // Attempt background sync with Flask SQLite backend
    this.syncWithBackend();
  }

  loadSessions() {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error("Failed to load sessions from storage:", e);
      return [];
    }
  }

  saveSessions() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.sessions));
    } catch (e) {
      console.error("Failed to save sessions to storage:", e);
    }
  }

  loadActiveSessionId() {
    const id = localStorage.getItem(this.activeSessionKey);
    const exists = this.sessions.some(s => s.id === id);
    if (exists) return id;
    return this.sessions.length ? this.sessions[0].id : null;
  }

  setActiveSessionId(id) {
    this.activeSessionId = id;
    localStorage.setItem(this.activeSessionKey, id);
  }

  getActiveSession() {
    return this.sessions.find(s => s.id === this.activeSessionId) || null;
  }

  async syncWithBackend() {
    try {
      const resp = await fetch(`${APP_CONFIG.apiBaseUrl}/conversations?include_messages=true`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.success && Array.isArray(data.conversations) && data.conversations.length > 0) {
          this.sessions = data.conversations;
          if (!this.sessions.some(s => s.id === this.activeSessionId)) {
            this.setActiveSessionId(this.sessions[0].id);
          }
          this.saveSessions();
          if (window.astraApp) {
            window.astraApp.renderSidebarHistory();
            window.astraApp.renderCurrentSession();
          }
        }
      }
    } catch (err) {
      // Backend not running yet or unreachable, rely on local cache
      console.debug("Backend sync offline, using local cache.", err.message);
    }
  }

  createNewSession(title = "New Conversation") {
    const newSession = {
      id: "session_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      title: title,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    this.sessions.unshift(newSession);
    this.setActiveSessionId(newSession.id);
    this.saveSessions();

    // Async sync create to backend
    fetch(`${APP_CONFIG.apiBaseUrl}/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: newSession.id, title: newSession.title })
    }).catch(() => {});

    return newSession;
  }

  addMessage(sessionId, message) {
    const session = this.sessions.find(s => s.id === sessionId);
    if (!session) return;

    const msgObj = {
      id: message.id || ("msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5)),
      timestamp: message.timestamp || Date.now(),
      ...message
    };

    session.messages.push(msgObj);
    session.updatedAt = Date.now();

    // Auto-generate title on first message
    if (session.messages.length === 1 && message.role === "user") {
      let preview = message.content.trim().slice(0, 32);
      if (message.content.length > 32) preview += "...";
      session.title = preview;

      // Update backend title
      fetch(`${APP_CONFIG.apiBaseUrl}/conversations/${sessionId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: session.title })
      }).catch(() => {});
    }

    this.saveSessions();
    return msgObj;
  }

  updateLastMessage(sessionId, content) {
    const session = this.sessions.find(s => s.id === sessionId);
    if (!session || !session.messages.length) return;
    const lastMsg = session.messages[session.messages.length - 1];
    lastMsg.content = content;
    session.updatedAt = Date.now();
    this.saveSessions();
  }

  deleteSession(sessionId) {
    this.sessions = this.sessions.filter(s => s.id !== sessionId);
    if (this.activeSessionId === sessionId) {
      if (this.sessions.length > 0) {
        this.setActiveSessionId(this.sessions[0].id);
      } else {
        this.createNewSession();
      }
    }
    this.saveSessions();

    // Async sync delete to backend
    fetch(`${APP_CONFIG.apiBaseUrl}/conversations/${sessionId}`, {
      method: "DELETE"
    }).catch(() => {});
  }

  renameSession(sessionId, newTitle) {
    const session = this.sessions.find(s => s.id === sessionId);
    if (session) {
      session.title = newTitle.trim() || "Untitled Chat";
      this.saveSessions();

      fetch(`${APP_CONFIG.apiBaseUrl}/conversations/${sessionId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: session.title })
      }).catch(() => {});
    }
  }

  clearAllSessions() {
    this.sessions = [];
    this.createNewSession();

    fetch(`${APP_CONFIG.apiBaseUrl}/conversations`, {
      method: "DELETE"
    }).catch(() => {});
  }

  getGroupedSessions(searchQuery = "") {
    const query = searchQuery.toLowerCase().trim();
    const filtered = this.sessions.filter(s => {
      if (!query) return true;
      const titleMatch = s.title.toLowerCase().includes(query);
      const msgMatch = (s.messages || []).some(m => m.content.toLowerCase().includes(query));
      return titleMatch || msgMatch;
    });

    const now = new Date();
    const oneDayMs = 24 * 60 * 60 * 1000;
    
    const groups = {
      today: [],
      yesterday: [],
      previous7Days: [],
      older: []
    };

    filtered.forEach(session => {
      const updatedAt = session.updatedAt || session.createdAt || Date.now();
      const diffDays = Math.floor((now.getTime() - updatedAt) / oneDayMs);
      if (diffDays === 0) {
        groups.today.push(session);
      } else if (diffDays === 1) {
        groups.yesterday.push(session);
      } else if (diffDays < 7) {
        groups.previous7Days.push(session);
      } else {
        groups.older.push(session);
      }
    });

    return groups;
  }

  exportSession(sessionId, format = "json") {
    const session = this.sessions.find(s => s.id === sessionId);
    if (!session) return;

    let blob, filename;
    if (format === "json") {
      blob = new Blob([JSON.stringify(session, null, 2)], { type: "application/json" });
      filename = `${session.title.replace(/[^a-z0-9]/gi, '_')}.json`;
    } else {
      let md = `# ${session.title}\n\n*Created on: ${new Date(session.createdAt || Date.now()).toLocaleString()}*\n\n---\n\n`;
      (session.messages || []).forEach(m => {
        const sender = m.role === "user" ? "**User**" : "**Astra AI**";
        md += `### ${sender} (${new Date(m.timestamp || Date.now()).toLocaleTimeString()})\n\n${m.content}\n\n---\n\n`;
      });
      blob = new Blob([md], { type: "text/markdown" });
      filename = `${session.title.replace(/[^a-z0-9]/gi, '_')}.md`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
