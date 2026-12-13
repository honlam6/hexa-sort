// Lightweight Undo Manager (up to 5 snapshots per level)

export class UndoManager {
  constructor(maxSteps = 5) {
    this.maxSteps = maxSteps;
    this.stack = [];
  }

  clear() {
    this.stack = [];
  }

  size() {
    return this.stack.length;
  }

  canUndo() {
    return this.stack.length > 0;
  }

  push(state) {
    const cellsSnap = [];
    for (const cell of state.cells.values()) {
      cellsSnap.push([cell.key, cell.stack.slice(), cell.unlockGoal]);
    }
    const traySnap = state.tray.map(slot => (slot ? slot.stack.slice() : null));
    this.stack.push({
      score: state.score,
      cells: cellsSnap,
      tray: traySnap
    });
    if (this.stack.length > this.maxSteps) {
      this.stack.shift();
    }
  }

  pop() {
    if (!this.stack.length) return null;
    return this.stack.pop();
  }
}
