/**
 * Astra AI - Interactive Space Constellation & Particle Background
 */

export class BackgroundFX {
  constructor(canvasId = "bg-canvas") {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext("2d");
    this.particles = [];
    this.stars = [];
    this.mouse = { x: null, y: null, radius: 140 };
    this.animId = null;
    this.isDark = true;

    this.init();
  }

  init() {
    this.resize();
    this.createParticles();
    this.bindEvents();
    this.animate();
  }

  setTheme(isDark) {
    this.isDark = isDark;
  }

  resize() {
    this.width = this.canvas.width = window.innerWidth;
    this.height = this.canvas.height = window.innerHeight;
  }

  createParticles() {
    this.particles = [];
    this.stars = [];
    
    // Constellation nodes count based on screen area
    const count = Math.min(Math.floor((this.width * this.height) / 18000), 75);
    
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 2 + 1,
        color: Math.random() > 0.4 ? "#00f2fe" : "#9b51e0",
        alpha: Math.random() * 0.5 + 0.3
      });
    }

    // Distant background twinkling stars
    const starCount = Math.min(Math.floor((this.width * this.height) / 8000), 120);
    for (let i = 0; i < starCount; i++) {
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        radius: Math.random() * 1.2 + 0.3,
        alpha: Math.random() * 0.8 + 0.2,
        twinkleSpeed: Math.random() * 0.02 + 0.005,
        twinkleDir: Math.random() > 0.5 ? 1 : -1
      });
    }
  }

  bindEvents() {
    window.addEventListener("resize", () => {
      this.resize();
      this.createParticles();
    });

    window.addEventListener("mousemove", (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });

    window.addEventListener("mouseleave", () => {
      this.mouse.x = null;
      this.mouse.y = null;
    });
  }

  animate() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Draw distant twinkling stars
    for (const star of this.stars) {
      star.alpha += star.twinkleSpeed * star.twinkleDir;
      if (star.alpha >= 0.9) star.twinkleDir = -1;
      if (star.alpha <= 0.15) star.twinkleDir = 1;

      this.ctx.fillStyle = this.isDark 
        ? `rgba(255, 255, 255, ${star.alpha * 0.7})` 
        : `rgba(59, 130, 246, ${star.alpha * 0.25})`;
      this.ctx.beginPath();
      this.ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // Connect constellation particles
    for (let i = 0; i < this.particles.length; i++) {
      const p1 = this.particles[i];
      p1.x += p1.vx;
      p1.y += p1.vy;

      if (p1.x < 0 || p1.x > this.width) p1.vx *= -1;
      if (p1.y < 0 || p1.y > this.height) p1.vy *= -1;

      // Mouse interactivity
      if (this.mouse.x !== null && this.mouse.y !== null) {
        const dx = this.mouse.x - p1.x;
        const dy = this.mouse.y - p1.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < this.mouse.radius) {
          const angle = Math.atan2(dy, dx);
          const force = (this.mouse.radius - dist) / this.mouse.radius;
          p1.x -= Math.cos(angle) * force * 1.5;
          p1.y -= Math.sin(angle) * force * 1.5;
        }
      }

      // Draw particle node
      this.ctx.fillStyle = this.isDark 
        ? p1.color 
        : (p1.color === "#00f2fe" ? "#0284c7" : "#6366f1");
      this.ctx.globalAlpha = this.isDark ? p1.alpha : p1.alpha * 0.4;
      this.ctx.beginPath();
      this.ctx.arc(p1.x, p1.y, p1.radius, 0, Math.PI * 2);
      this.ctx.fill();

      // Connect lines
      for (let j = i + 1; j < this.particles.length; j++) {
        const p2 = this.particles[j];
        const dx = p1.x - p2.x;
        const dy = p1.y - p2.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 120) {
          const lineAlpha = (1 - dist / 120) * (this.isDark ? 0.22 : 0.08);
          this.ctx.strokeStyle = p1.color === "#00f2fe" ? "#00f2fe" : "#7f00ff";
          this.ctx.globalAlpha = lineAlpha;
          this.ctx.lineWidth = 0.8;
          this.ctx.beginPath();
          this.ctx.moveTo(p1.x, p1.y);
          this.ctx.lineTo(p2.x, p2.y);
          this.ctx.stroke();
        }
      }
    }

    this.ctx.globalAlpha = 1.0;
    this.animId = requestAnimationFrame(() => this.animate());
  }
}
