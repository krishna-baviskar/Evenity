import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';

import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { Button } from './forms.tsx';

interface DialogProps {
  title: string;
  description: ReactNode;
  children: ReactNode;
  busy: boolean;
  dismiss(): void;
  fallbackFocus?: RefObject<HTMLElement | null>;
}

export function Dialog({
  title,
  description,
  children,
  busy,
  dismiss,
  fallbackFocus,
}: DialogProps) {
  const element = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = element.current!;
    const previous = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => {
      dialog.close();
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        !previous.matches(':disabled')
      ) {
        previous.focus();
      } else {
        fallbackFocus?.current?.focus();
      }
    };
  }, [fallbackFocus]);

  return (
    <dialog
      ref={element}
      className="dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) dismiss();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <div id={descriptionId} className="dialog-description">
        {description}
      </div>
      {children}
    </dialog>
  );
}

interface ConfirmationDialogProps extends Omit<DialogProps, 'children'> {
  dismissLabel: string;
  confirmLabel: string;
  busyLabel: string;
  confirm(): void;
}

export function ConfirmationDialog({
  dismissLabel,
  confirmLabel,
  busyLabel,
  confirm,
  ...dialog
}: ConfirmationDialogProps) {
  return (
    <Dialog {...dialog}>
      <form
        className="actions"
        onSubmit={(event) => {
          event.preventDefault();
          if (!dialog.busy) confirm();
        }}
      >
        <Button
          className="button-secondary"
          data-initial-focus
          disabled={dialog.busy}
          onClick={dialog.dismiss}
        >
          {dismissLabel}
        </Button>
        <Button className="button-danger" type="submit" disabled={dialog.busy}>
          {dialog.busy ? busyLabel : confirmLabel}
        </Button>
      </form>
      {dialog.busy && (
        <p role="status">
          <BrandLoadingIndicator message={busyLabel} />
        </p>
      )}
    </Dialog>
  );
}
