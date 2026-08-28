/**
 * Astra AI - Settings & Theme Manager
 */

import { APP_CONFIG } from './config.js';

export class SettingsManager {
  constructor(onThemeChange, onSettingsChange) {
    this.storageKey = APP_CONFIG.storageKeys.settings;
    this.themeKey = APP_CONFIG.storageKeys.theme;
    this.onThemeChange = onThemeChange;
    this.onSettingsChange = onSettingsChange;
    this.settings = this.loadSettings();
    this.theme = this.loadTheme();

    this.applyTheme(this.theme);
  }

  loadSettings() {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? { ...APP_CONFIG.defaultSettings, ...JSON.parse(data) } : { ...APP_CONFIG.defaultSettings };
    } catch (e) {
      console.error("Failed to load settings:", e);
      return { ...APP_CONFIG.defaultSettings };
    }
  }

  saveSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
      if (this.onSettingsChange) this.onSettingsChange(this.settings);
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
  }

  loadTheme() {
    return localStorage.getItem(this.themeKey) || "dark";
  }

  toggleTheme() {
    const nextTheme = this.theme === "dark" ? "light" : "dark";
    this.setTheme(nextTheme);
    return nextTheme;
  }

  setTheme(theme) {
    this.theme = theme;
    localStorage.setItem(this.themeKey, theme);
    this.applyTheme(theme);
    if (this.onThemeChange) this.onThemeChange(theme === "dark");
  }

  applyTheme(theme) {
    if (theme === "light") {
      document.documentElement.setAttribute("data-theme", "light");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }

  showToast(message, icon = "✨") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(10px)";
      setTimeout(() => toast.remove(), 300);
    }, 2800);
  }
}
