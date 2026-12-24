import { BrowserWindow, screen } from 'electron';
import path from 'path';
import { AppSettings, PetPosition } from '../../shared/types';
import { PlatformAdapter } from '../platform/platform-adapter';

export class PetWindow {
  private window: BrowserWindow | null = null;
  private currentPosition: PetPosition;
  private petSize: number;
  private isChatExpanded: boolean = false;
  private chatShift: PetPosition = { x: 0, y: 0 };

  constructor(initialPosition: PetPosition, settings: AppSettings) {
    this.currentPosition = initialPosition;
    this.petSize = settings.petSize || 115;
  }

  public create(preloadPath: string, isDev: boolean, devUrl: string): BrowserWindow {
    const primaryDisplay = screen.getPrimaryDisplay();
    const bounds = primaryDisplay.workArea;

    // Boundary check initial position
    let x = this.currentPosition.x;
    let y = this.currentPosition.y;

    if (x < bounds.x || x > bounds.x + bounds.width - this.petSize) {
      x = bounds.x + bounds.width - this.petSize - 50;
    }
    if (y < bounds.y || y > bounds.y + bounds.height - this.petSize) {
      y = bounds.y + bounds.height - this.petSize - 50;
    }
    this.currentPosition = { x, y };

    const { width: windowW, height: windowH } = this.sizeFor(false);

    const iconPath = path.join(__dirname, '../assets/trayIcon.png');

    this.window = new BrowserWindow({
      title: '',
      width: windowW,
      height: windowH,
      x,
      y,
      transparent: true,
      frame: false,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      thickFrame: false,
      roundedCorners: false,
      icon: iconPath,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: true,
        backgroundThrottling: false, // keep pet smooth
      },
    });

    PlatformAdapter.configureWindowForPlatform(this.window, true);
    PlatformAdapter.applySecurityRestrictions(this.window, isDev, devUrl);

    if (PlatformAdapter.isMac()) {
      this.window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      this.window.setAlwaysOnTop(true, 'floating');
    }

    if (isDev) {
      this.window.loadURL(`${devUrl}#pet`);
    } else {
      const prodPath = path.join(__dirname, '../renderer/index.html');
      this.window.loadFile(prodPath, { hash: 'pet' });
    }

    this.window.on('closed', () => {
      this.window = null;
    });

    return this.window;
  }

  public getWindow(): BrowserWindow | null {
    return this.window;
  }

  public getPosition(): PetPosition {
    if (this.window && !this.window.isDestroyed()) {
      const [x, y] = this.window.getPosition();
      this.currentPosition = { x, y };
    }
    return this.currentPosition;
  }

  public setPosition(pos: PetPosition): void {
    if (this.window && !this.window.isDestroyed()) {
      this.currentPosition = pos;
      this.window.setPosition(Math.round(pos.x), Math.round(pos.y));
    }
  }

  public moveBy(deltaX: number, deltaY: number): void {
    if (this.window && !this.window.isDestroyed()) {
      const [x, y] = this.window.getPosition();
      const newX = Math.round(x + deltaX);
      const newY = Math.round(y + deltaY);
      this.chatShift = { x: 0, y: 0 }; // dragged somewhere new: stay there when the chat closes
      this.window.setPosition(newX, newY);
      this.currentPosition = { x: newX, y: newY };
    }
  }

  /** Screen position of the middle of the orb, which sits in the window's bottom-right corner. */
  public getOrbCenter(): PetPosition {
    if (!this.window || this.window.isDestroyed()) return this.currentPosition;
    const { x, y, width, height } = this.window.getBounds();
    return { x: x + width - 24 - this.petSize / 2, y: y + height - 14 - this.petSize / 2 };
  }

  /** Where the window sits with the chat closed; this is what gets saved between launches. */
  public getRestingPosition(): PetPosition {
    const pos = this.getPosition();
    if (!this.isChatExpanded || !this.window || this.window.isDestroyed()) return pos;
    const [width, height] = this.window.getSize();
    const resting = this.sizeFor(false);
    return { x: pos.x + width - resting.width, y: pos.y + height - resting.height };
  }

  private sizeFor(expanded: boolean): { width: number; height: number } {
    // The chat is 300px wide and grows within the resting height, so only the width changes.
    return {
      width: expanded ? this.petSize + 356 : Math.max(340, this.petSize + 160),
      height: Math.max(220, this.petSize + 90),
    };
  }

  /** Resizes around the bottom-right corner so the mascot stays put on the desktop. */
  private applySize(): void {
    if (!this.window || this.window.isDestroyed()) return;
    const { width, height } = this.sizeFor(this.isChatExpanded);
    const current = this.window.getBounds();
    let x = current.x + current.width - width;
    let y = current.y + current.height - height;

    if (this.isChatExpanded) {
      // The chat opens up and to the left; slide it back on screen if there is no room there.
      const area = screen.getDisplayMatching(current).workArea;
      const shifted = { x: Math.max(area.x, x), y: Math.max(area.y, y) };
      this.chatShift = { x: shifted.x - x, y: shifted.y - y };
      ({ x, y } = shifted);
    } else {
      x -= this.chatShift.x;
      y -= this.chatShift.y;
      this.chatShift = { x: 0, y: 0 };
    }

    this.window.setBounds({ x: Math.round(x), y: Math.round(y), width, height });
    this.currentPosition = { x: Math.round(x), y: Math.round(y) };
  }

  public resize(size: number): void {
    this.petSize = size;
    this.applySize();
  }

  public setChatExpanded(expanded: boolean): void {
    if (this.isChatExpanded === expanded) return;
    this.isChatExpanded = expanded;
    this.applySize();
  }

  public setAlwaysOnTop(val: boolean): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.setAlwaysOnTop(val, val ? 'floating' : 'normal');
    }
  }

  public isVisible(): boolean {
    return !!(this.window && !this.window.isDestroyed() && this.window.isVisible());
  }

  public hide(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.hide();
    }
  }

  public show(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.show();
    }
  }

  public toggle(): boolean {
    if (this.isVisible()) {
      this.hide();
      return false;
    } else {
      this.show();
      return true;
    }
  }
}
