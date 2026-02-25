import type { CameraIntrinsics, CameraExtrinsics, Mat3, Mat3x4 } from '../types';
import { buildK } from '../math/intrinsics';
import { buildRt } from '../math/extrinsics';
import { buildProjectionMatrix } from '../math/projection';

/**
 * Live matrix display that shows K, [R|t], and P matrices
 * with color-coded cells and causal highlighting.
 */
export class MatrixDisplay {
  private container: HTMLElement;
  private kContainer: HTMLElement;
  private rtContainer: HTMLElement;
  private pContainer: HTMLElement;
  private equationRow: HTMLElement;
  private highlightedParam: string | null = null;

  constructor() {
    this.container = document.createElement('div');
    this.container.className = 'panel matrix-panel';
    this.container.style.top = '50px';
    this.container.style.left = '12px';
    this.container.style.minWidth = '280px';

    const title = document.createElement('div');
    title.className = 'panel-title';
    title.textContent = 'Camera Matrices';
    this.container.appendChild(title);

    // Equation label: P = K [R|t]
    this.equationRow = document.createElement('div');
    this.equationRow.className = 'matrix-equation';
    this.equationRow.innerHTML = `
      <span class="eq-p">P</span>
      <span class="eq-equals">=</span>
      <span class="eq-k">K</span>
      <span class="eq-dot">&middot;</span>
      <span class="eq-rt">[R|t]</span>
    `;
    this.container.appendChild(this.equationRow);

    this.kContainer = this.createMatrixSection('K', 'Intrinsic', 3, 3, 'intrinsic');
    this.rtContainer = this.createMatrixSection('[R|t]', 'Extrinsic', 3, 4, 'extrinsic');
    this.pContainer = this.createMatrixSection('P', 'Projection (3x4)', 3, 4, 'projection');

    this.container.appendChild(this.kContainer);
    this.container.appendChild(this.rtContainer);
    this.container.appendChild(this.pContainer);
  }

  getElement(): HTMLElement {
    return this.container;
  }

  private createMatrixSection(
    symbol: string,
    subtitle: string,
    rows: number,
    cols: number,
    cssClass: string,
  ): HTMLElement {
    const section = document.createElement('div');
    section.className = `matrix-container matrix-${cssClass}`;

    const header = document.createElement('div');
    header.className = 'matrix-header';
    header.innerHTML = `<span class="matrix-symbol">${symbol}</span><span class="matrix-subtitle">${subtitle}</span>`;
    section.appendChild(header);

    const wrapper = document.createElement('div');
    wrapper.className = 'matrix-bracket-wrapper';

    // Left bracket
    const leftBracket = document.createElement('div');
    leftBracket.className = 'matrix-bracket matrix-bracket-left';
    wrapper.appendChild(leftBracket);

    const grid = document.createElement('div');
    grid.className = 'matrix-grid';
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

    for (let i = 0; i < rows * cols; i++) {
      const cell = document.createElement('div');
      cell.className = 'matrix-cell';
      cell.textContent = '0';
      grid.appendChild(cell);
    }

    wrapper.appendChild(grid);

    // Right bracket
    const rightBracket = document.createElement('div');
    rightBracket.className = 'matrix-bracket matrix-bracket-right';
    wrapper.appendChild(rightBracket);

    section.appendChild(wrapper);
    return section;
  }

  update(intrinsics: CameraIntrinsics, extrinsics: CameraExtrinsics): void {
    const K = buildK(intrinsics);
    const Rt = buildRt(extrinsics);
    const P = buildProjectionMatrix(intrinsics, extrinsics);

    this.updateMatrixCells(this.kContainer, K, this.getKCellColors());
    this.updateMatrixCells(this.rtContainer, Rt, this.getRtCellColors());
    this.updateMatrixCells(this.pContainer, P, null);
  }

  private updateMatrixCells(
    section: HTMLElement,
    values: Mat3 | Mat3x4,
    cellColors: Map<number, string> | null,
  ): void {
    const grid = section.querySelector('.matrix-grid');
    if (!grid) return;
    const cells = grid.querySelectorAll('.matrix-cell');

    for (let i = 0; i < cells.length && i < values.length; i++) {
      const cell = cells[i] as HTMLElement;
      const val = values[i];
      cell.textContent = formatNumber(val);

      // Reset styles
      cell.classList.remove('highlight', 'dimmed');
      cell.style.color = '';

      // Apply semantic coloring
      if (cellColors) {
        const color = cellColors.get(i);
        if (color) {
          cell.style.color = color;
        }
      }

      // Apply active highlighting when a slider is being dragged
      if (this.highlightedParam) {
        const kHighlight = this.getKHighlightIndices();
        const rtHighlight = this.getRtHighlightIndices();

        if (section === this.kContainer && kHighlight.has(i)) {
          cell.classList.add('highlight');
        } else if (section === this.rtContainer && rtHighlight.has(i)) {
          cell.classList.add('highlight');
        } else if (section === this.kContainer || section === this.rtContainer) {
          cell.classList.add('dimmed');
        }
      }
    }
  }

  /** Semantic colors for K matrix cells */
  private getKCellColors(): Map<number, string> {
    const map = new Map<number, string>();
    // [0:fx, 1:s, 2:cx, 3:0, 4:fy, 5:cy, 6:0, 7:0, 8:1]
    map.set(0, 'var(--accent-blue)');    // fx
    map.set(4, 'var(--accent-blue)');    // fy
    map.set(2, 'var(--accent-green)');   // cx
    map.set(5, 'var(--accent-green)');   // cy
    map.set(1, 'var(--accent-orange)');  // skew
    return map;
  }

  /** Semantic colors for [R|t] matrix cells */
  private getRtCellColors(): Map<number, string> {
    const map = new Map<number, string>();
    // Rotation entries in red
    for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) {
      map.set(i, 'var(--accent-red)');
    }
    // Translation entries in purple
    map.set(3, 'var(--accent-purple)');
    map.set(7, 'var(--accent-purple)');
    map.set(11, 'var(--accent-purple)');
    return map;
  }

  private getKHighlightIndices(): Set<number> {
    const p = this.highlightedParam;
    const map: Record<string, number[]> = {
      fx: [0], fy: [4], cx: [2], cy: [5], skew: [1],
    };
    return new Set(map[p ?? ''] ?? []);
  }

  private getRtHighlightIndices(): Set<number> {
    const p = this.highlightedParam;
    const map: Record<string, number[]> = {
      pitch: [0, 1, 2, 4, 5, 6, 8, 9, 10],
      yaw: [0, 1, 2, 4, 5, 6, 8, 9, 10],
      roll: [0, 1, 2, 4, 5, 6, 8, 9, 10],
      tx: [3], ty: [7], tz: [11],
    };
    return new Set(map[p ?? ''] ?? []);
  }

  highlightParam(paramName: string | null): void {
    this.highlightedParam = paramName;
  }

  setVisibility(options: { showK: boolean; showRt: boolean; showP: boolean }): void {
    this.kContainer.style.display = options.showK ? '' : 'none';
    this.rtContainer.style.display = options.showRt ? '' : 'none';
    this.pContainer.style.display = options.showP ? '' : 'none';
  }
}

function formatNumber(val: number): string {
  if (Math.abs(val) < 0.0001 && val !== 0) {
    return val.toExponential(1);
  }
  if (Number.isInteger(val) && Math.abs(val) < 10000) {
    return String(val);
  }
  return val.toFixed(2);
}
