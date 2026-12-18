import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { cx } from './cx';

type ControlA11yProps = {
  id?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
  'aria-describedby'?: string;
};

/**
 * Campo do protótipo: rótulo 14px 500, "(opcional)" 400 cinza, controle, ajuda e erro 13px
 * (#9E2B24) com 6px entre eles (NewReservation.dc.html). Liga o rótulo ao controle e, com erro,
 * marca `aria-invalid` e junta erro e ajuda em `aria-describedby`.
 */
export function Field({
  label,
  error,
  hint,
  optional = false,
  className,
  children,
}: {
  label: ReactNode;
  error?: ReactNode;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactElement<ControlA11yProps>;
}) {
  const autoId = useId();
  const controlId = (isValidElement(children) && children.props.id) || `${autoId}-control`;
  const hintId = hint ? `${autoId}-hint` : undefined;
  const errorId = error ? `${autoId}-error` : undefined;
  const describedBy =
    [children.props['aria-describedby'], errorId, hintId].filter(Boolean).join(' ') || undefined;

  const control = cloneElement(children, {
    id: controlId,
    'aria-invalid': error ? true : children.props['aria-invalid'],
    'aria-describedby': describedBy,
  });

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={controlId} className="text-sm/[normal] font-medium text-ink">
        {label}
        {optional && (
          <>
            {' '}
            <span className="font-normal text-ink-secondary">(opcional)</span>
          </>
        )}
      </label>
      {control}
      {error && (
        <span id={errorId} className="text-[13px] text-error">
          {error}
        </span>
      )}
      {hint && (
        <span id={hintId} className="text-[13px] text-ink-secondary">
          {hint}
        </span>
      )}
    </div>
  );
}
