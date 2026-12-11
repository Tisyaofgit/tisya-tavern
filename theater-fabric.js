export function registerTheaterFabric(win) {
  if (!win?.customElements || !win.ResizeObserver || !win.matchMedia || !win.requestAnimationFrame || win.customElements.get("tisya-theater-fabric")) return;
  const velvet = new win.Image();
  velvet.src = new URL("./assets/journey-theater/garnet-velvet.webp", import.meta.url).href;
  const limit = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);

  class TheaterFabric extends win.HTMLElement {
    static observedAttributes = ["open"];

    constructor() {
      super();
      this.canvas = win.document.createElement("canvas");
      this.context = this.canvas.getContext("2d");
      this.clock = 0;
      this.motion = win.matchMedia("(prefers-reduced-motion: reduce)");
      this.queue = this.queue.bind(this);
      this.frame = this.frame.bind(this);
      this.observer = new win.ResizeObserver(this.queue);
    }

    connectedCallback() {
      this.append(this.canvas);
      this.observer.observe(this);
      this.motion.addEventListener("change", this.queue);
      velvet.addEventListener("load", this.queue);
      this.queue();
    }

    disconnectedCallback() {
      this.observer.disconnect();
      this.motion.removeEventListener("change", this.queue);
      velvet.removeEventListener("load", this.queue);
      win.cancelAnimationFrame(this.request);
      this.request = 0;
      this.previous = null;
    }

    attributeChangedCallback() { this.queue(); }

    queue() {
      if (this.isConnected && !this.request) this.request = win.requestAnimationFrame(this.frame);
    }

    frame(now) {
      this.request = 0;
      if (!this.context || !velvet.naturalWidth) return;
      const goal = this.hasAttribute("open") ? 1 : 0;
      if (!this.hasAttribute("ready") || this.motion.matches) this.clock = goal;
      else {
        const elapsed = this.previous == null ? 0 : now - this.previous;
        this.clock += Math.sign(goal - this.clock) * Math.min(Math.abs(goal - this.clock), elapsed / 1260);
      }
      this.paint();
      this.setAttribute("ready", "");
      this.previous = this.clock === goal ? null : now;
      if (this.clock !== goal) this.queue();
    }

    paint() {
      const width = this.clientWidth;
      const height = this.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(win.devicePixelRatio || 1, 2);
      const verticalRatio = Math.min(ratio, 2048 / height);
      const headerHeight = parseFloat(win.getComputedStyle(this.parentElement).minHeight);
      const canvas = this.canvas;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * verticalRatio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * verticalRatio);

      }
      canvas.style.height = height + "px";
      const ctx = this.context;
      ctx.setTransform(ratio, 0, 0, verticalRatio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      this.drawPanel(ctx, width, height, headerHeight, false);
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      this.drawPanel(ctx, width, height, headerHeight, true);
      ctx.restore();
    }

    drawPanel(ctx, width, height, headerHeight, right) {
      const half = width * .503;
      const time = this.clock;
      const pull = ease(limit((time - .10) / .72));
      const settle = limit((time - .72) / .28);
      const swing = Math.sin(settle * Math.PI * 2) * (1 - settle);
      const skim = Math.sin(pull * Math.PI);
      const knotY = headerHeight * (right ? .59 : .61);
      const waist = Math.min(width * .042, 27);
      const flare = Math.min(width * .034, 25);
      const rowHeight = Math.max(1.5, height / 800);

      // The head stays on the rail. The center hem travels first, then the cloth
      // gathers against a fixed side cord. The reading area grows independently.
      const edgeAt = y => {
        const above = Math.max(0, 1 - y / knotY);
        const below = limit((y - knotY) / (height - knotY));
        const resting = waist + (half - waist) * above ** 2.15 + flare * below ** 1.25;
        const lead = skim * (.14 * y / height + .055 * below);
        return Math.max(1, half + (resting - half) * (pull + lead) + swing * below * 3);
      };

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let y = 0; y < height; y += rowHeight) ctx.lineTo(edgeAt(y), y);
      ctx.lineTo(edgeAt(height), height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.clip();

      for (let y = 0; y < height; y += rowHeight) {
        const edge = Math.max(edgeAt(y), edgeAt(y + rowHeight)) + 1;
        // Keep the woven hem at the lower frame even on long entries.
        const hemStart = height - 7;
        const materialY = pixel => pixel < hemStart
          ? .93 * pixel / hemStart
          : .93 + .07 * limit((pixel - hemStart) / 7);
        const from = materialY(y) * velvet.height;
        const srcH = materialY(Math.min(height, y + rowHeight)) * velvet.height - from;
        // Part of the panel runs out of sight. The visible pleats retain their volume.
        const clothWidth = edge + (half - edge) * .20;
        ctx.drawImage(velvet, 0, from, velvet.width, srcH, edge - clothWidth, y, clothWidth, rowHeight + .5);
      }
      ctx.restore();
      this.drawRope(ctx, waist, knotY, headerHeight, pull, swing, time);
    }

    drawRope(ctx, waist, y, height, pull, swing, time) {
      const hookX = 5;
      const hookY = y - height * .17;
      const tension = ease(limit(time / .21));
      const knotX = waist * (.55 + .45 * pull);
      const knotY = y + (1 - tension) * 4;
      const tipX = knotX + 2 + swing * 4;
      const tipY = knotY + height * .17;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // Brass wall eyelet, loop around the gathered fabric, and the hanging end.
      ctx.fillStyle = "#47301f";
      ctx.strokeStyle = "#d0aa68";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(hookX, hookY, 2.6, 3.5, -.2, 0, 2 * Math.PI);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hookX, hookY + 1);
      ctx.quadraticCurveTo(1 + 2 * tension, knotY + 7 - tension * 5, knotX, knotY);
      ctx.quadraticCurveTo(knotX * .57, knotY + 9, -2, knotY + 3);
      ctx.moveTo(knotX, knotY);
      ctx.quadraticCurveTo(knotX + 6, knotY + 8, tipX, tipY);
      ctx.lineWidth = 3.8; ctx.strokeStyle = "#502f22"; ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = "#ba8646"; ctx.stroke();
      ctx.setLineDash([1, 2.7]);
      ctx.lineWidth = 1.5; ctx.strokeStyle = "#ffe1a0"; ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#b58042";
      ctx.beginPath();
      ctx.ellipse(knotX, knotY, 2.5, 3.2, -.35, 0, 2 * Math.PI);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, 2.4, 3, 0, 0, 2 * Math.PI);
      ctx.fill();
      for (let thread = -2; thread <= 2; thread++) {
        ctx.beginPath();
        ctx.moveTo(tipX + thread * .52, tipY + 2);
        ctx.quadraticCurveTo(tipX + thread * .6, tipY + 6, tipX + thread * 1.5 + swing, tipY + 10 - Math.abs(thread) * .6);
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = thread % 2 ? "#e9bd78" : "#97652f";
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  win.customElements.define("tisya-theater-fabric", TheaterFabric);
}
