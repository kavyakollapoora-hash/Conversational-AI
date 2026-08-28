/**
 * Astra AI - UI Renderer & Markdown Engine
 */

import { APP_CONFIG } from './config.js';

export class UIRenderer {
  constructor(onCardClick, onActionClick) {
    this.onCardClick = onCardClick;
    this.onActionClick = onActionClick;
  }

  renderEmptyState(container) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="hero-glow-icon animate-pulse-glow">
          <img src="assets/logo.svg" alt="Astra AI Neural Spark" />
        </div>
        <h1 class="empty-heading">What would you like to create today?</h1>
        <p class="empty-subtext">Explore ideas, build solutions, and get intelligent assistance in seconds.</p>

        <div class="feature-cards-grid">
          ${APP_CONFIG.featureCards.map(card => `
            <div class="feature-card" data-card-id="${card.id}">
              <div class="feature-card-header">
                <div class="feature-card-icon">
                  ${card.icon}
                </div>
                <div class="feature-card-arrow">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                </div>
              </div>
              <h3 class="feature-card-title">${card.title}</h3>
              <p class="feature-card-desc">${card.description}</p>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    // Bind card click events
    container.querySelectorAll('.feature-card').forEach(el => {
      el.addEventListener('click', () => {
        const cardId = el.getAttribute('data-card-id');
        const card = APP_CONFIG.featureCards.find(c => c.id === cardId);
        if (card && this.onCardClick) {
          this.onCardClick(card.prompt);
        }
      });
    });
  }

  renderMessages(container, messages, isStreaming = false) {
    if (!messages.length) {
      this.renderEmptyState(container);
      return;
    }

    container.innerHTML = `
      <div class="messages-list" id="messages-list">
        ${messages.map((msg, idx) => this.createMessageHtml(msg, idx === messages.length - 1 && isStreaming)).join('')}
      </div>
    `;

    this.bindMessageActions(container);
    this.scrollToBottom(container);
  }

  createMessageHtml(msg, isCurrentStreaming = false) {
    const isUser = msg.role === 'user';
    const parsedContent = isUser ? this.escapeHtml(msg.content) : this.parseMarkdown(msg.content);
    
    return `
      <div class="message-row ${isUser ? 'user-row' : 'assistant-row'} message-appear" data-msg-id="${msg.id || ''}">
        <div class="message-avatar ${isUser ? 'user-avatar' : 'assistant-avatar'}">
          ${isUser ? `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          ` : `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"/></svg>
          `}
        </div>
        <div class="message-bubble-wrapper">
          <div class="message-bubble">
            ${parsedContent}
            ${isCurrentStreaming ? `<span class="streaming-cursor"></span>` : ''}
          </div>
          ${!isUser && !isCurrentStreaming ? `
            <div class="message-actions-bar">
              <button class="msg-action-btn copy-btn" title="Copy response" data-content="${encodeURIComponent(msg.content)}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                Copy
              </button>
              <button class="msg-action-btn speak-btn" title="Read aloud" data-content="${encodeURIComponent(msg.content)}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                Listen
              </button>
              <button class="msg-action-btn thumb-up-btn" title="Good response">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>
              </button>
              <button class="msg-action-btn thumb-down-btn" title="Poor response">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"></path></svg>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  bindMessageActions(container) {
    // Copy button for whole message
    container.querySelectorAll('.copy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = decodeURIComponent(btn.getAttribute('data-content'));
        navigator.clipboard.writeText(text);
        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
        setTimeout(() => {
          btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;
        }, 2000);
      });
    });

    // Code block copy buttons
    container.querySelectorAll('.code-copy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = decodeURIComponent(btn.getAttribute('data-code'));
        navigator.clipboard.writeText(code);
        btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!`;
        setTimeout(() => {
          btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy`;
        }, 2000);
      });
    });

    // Speak button
    container.querySelectorAll('.speak-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = decodeURIComponent(btn.getAttribute('data-content'));
        if (this.onActionClick) {
          this.onActionClick('speak', text, btn);
        }
      });
    });

    // Thumbs Up / Down
    container.querySelectorAll('.thumb-up-btn, .thumb-down-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.classList.toggle('active-thumb');
      });
    });
  }

  scrollToBottom(container) {
    container.scrollTop = container.scrollHeight;
  }

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  parseMarkdown(text) {
    if (!text) return '';

    let html = text;

    // Code blocks with syntax badge & copy button
    html = html.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (match, lang, code) => {
      const language = lang || 'code';
      const cleanCode = code.trim();
      const escaped = this.escapeHtml(cleanCode);
      return `
        <pre><div class="code-header"><span>${language}</span><button class="code-copy-btn" data-code="${encodeURIComponent(cleanCode)}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copy</button></div><code class="code-content">${escaped}</code></pre>
      `;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, (match, code) => {
      return `<code>${this.escapeHtml(code)}</code>`;
    });

    // Tables
    html = html.replace(/\|(.+)\|\n\|[-:| ]+\|\n((?:\|.+\|\n?)+)/g, (match, header, body) => {
      const headers = header.split('|').map(h => h.trim()).filter(Boolean);
      const rows = body.trim().split('\n').map(row => 
        row.split('|').map(c => c.trim()).filter(Boolean)
      );

      let tableHtml = '<div style="overflow-x:auto; margin: 12px 0;"><table style="width:100%; border-collapse: collapse; font-size:13px;">';
      tableHtml += '<thead><tr style="border-bottom: 2px solid var(--border-glass);">';
      headers.forEach(h => {
        tableHtml += `<th style="text-align:left; padding:8px 12px; font-weight:600; color:var(--cyan-400);">${h}</th>`;
      });
      tableHtml += '</tr></thead><tbody>';
      rows.forEach(r => {
        tableHtml += '<tr style="border-bottom: 1px solid var(--border-subtle);">';
        r.forEach(cell => {
          tableHtml += `<td style="padding:8px 12px; color:var(--text-primary);">${cell}</td>`;
        });
        tableHtml += '</tr>';
      });
      tableHtml += '</tbody></table></div>';
      return tableHtml;
    });

    // Headings
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Blockquotes
    html = html.replace(/^\> (.*$)/gim, '<blockquote style="border-left: 3px solid var(--cyan-400); padding-left: 12px; margin: 8px 0; color: var(--text-secondary); font-style: italic;">$1</blockquote>');

    // Bold & Italic
    html = html.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // Unordered lists
    html = html.replace(/^\s*[-*+]\s+(.*)$/gim, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>)/gim, '<ul>$1</ul>');
    html = html.replace(/<\/ul>\s*<ul>/gim, '');

    // Numbered lists
    html = html.replace(/^\s*\d+\.\s+(.*)$/gim, '<li>$1</li>');

    // Paragraphs for standard lines
    const lines = html.split('\n\n');
    html = lines.map(line => {
      line = line.trim();
      if (!line) return '';
      if (line.startsWith('<h') || line.startsWith('<pre') || line.startsWith('<ul') || line.startsWith('<div') || line.startsWith('<table') || line.startsWith('<blockquote')) {
        return line;
      }
      return `<p>${line.replace(/\n/g, '<br/>')}</p>`;
    }).join('');

    return html;
  }
}
