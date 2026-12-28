import { Copy, Pencil, Trash2 } from 'lucide-react';
import type { Point } from './project';
import styles from './QuickActions.module.css';

export type QuickActions = { copy: () => void; remove: () => void; edit?: () => void };

export function FloatingActions({ actions, box }: { actions: QuickActions; box: Point }) {
  return (
    <div
      className={styles.actions}
      role="group"
      aria-label="Snabbval för markeringen"
      style={{ left: box.x, top: box.y }}
    >
      {actions.edit && (
        <button title="Redigera" aria-label="Redigera markeringen" onClick={actions.edit}>
          <Pencil size={17} />
        </button>
      )}
      <button title="Duplicera" aria-label="Duplicera markeringen" onClick={actions.copy}>
        <Copy size={17} />
      </button>
      <button title="Ta bort" aria-label="Ta bort markeringen" onClick={actions.remove}>
        <Trash2 size={17} />
      </button>
    </div>
  );
}
