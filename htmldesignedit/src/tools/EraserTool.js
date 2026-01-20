export class EraserTool {
  constructor() {
    this.size = 20;
    this.hardness = 100;
    this.isErasing = false;
    this.lastPoint = null;
  }

  setSize(size) {
    this.size = Math.max(1, Math.min(500, size));
  }

  setHardness(hardness) {
    this.hardness = Math.max(0, Math.min(100, hardness));
  }

  startErase(x, y) {
    this.isErasing = true;
    this.lastPoint = { x, y };
    return { x, y };
  }

  erase(ctx, x, y) {
    if (!this.isErasing || !this.lastPoint) return;

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = this.size;

    if (this.hardness < 100) {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, this.size / 2);
      gradient.addColorStop(0, `rgba(0,0,0,1)`);
      gradient.addColorStop(this.hardness / 100, `rgba(0,0,0,1)`);
      gradient.addColorStop(1, `rgba(0,0,0,0)`);
      ctx.strokeStyle = gradient;
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    }

    ctx.beginPath();
    ctx.moveTo(this.lastPoint.x, this.lastPoint.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();

    this.lastPoint = { x, y };
  }

  endErase() {
    this.isErasing = false;
    this.lastPoint = null;
  }

  eraseAtPoint(ctx, x, y) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, this.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
