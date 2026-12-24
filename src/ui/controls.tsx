import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { useStudio } from '../app/state';
import { formatLength, parseLength } from '../rooms/units';
import { Icon, type IconName } from './icons';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: 'solid' | 'line' | 'quiet';
  icon?: IconName;
};

export function Button({ look = 'line', icon, className = '', children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`button button-${look} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  pressed,
  className = '',
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  icon: IconName;
  label: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${className}`}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy: note ? `${id}-note` : undefined })}
      {note && (
        <p
          id={`${id}-note`}
          className={error ? 'field-error' : 'field-hint'}
          role={error ? 'alert' : undefined}
        >
          {note}
        </p>
      )}
    </div>
  );
}

/** A text box that keeps what was typed until it is a valid value, and explains why it is not. */
function DraftField({
  label,
  shown,
  read,
  hint,
}: {
  label: string;
  shown: string;
  /** Applies the text, or returns what is wrong with it. */
  read: (text: string) => string | null;
  hint?: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const problem = draft === shown ? null : read(draft);
    setError(problem);
    if (!problem) setDraft(null);
  };
  return (
    <Field label={label} error={error} hint={hint}>
      {({ id, describedBy }) => (
        <input
          id={id}
          type="text"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          value={draft ?? shown}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onFocus={(event) => {
            event.target.select();
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit();
            if (event.key === 'Escape') {
              setDraft(null);
              setError(null);
            }
          }}
        />
      )}
    </Field>
  );
}

export function LengthField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (metres: number) => void;
}) {
  const { units } = useStudio();
  return (
    <DraftField
      label={label}
      shown={formatLength(value, units)}
      read={(text) => {
        const metres = parseLength(text, units);
        if (metres === null) {
          return units === 'metric'
            ? 'Try a length like 2.5 or 250 cm.'
            : 'Try a length like 8′ 6″ or 8.5.';
        }
        if (metres < min - 0.007 || metres > max + 0.007) {
          return `Use ${formatLength(min, units)} to ${formatLength(max, units)}.`;
        }
        onChange(Math.max(min, Math.min(max, metres)));
        return null;
      }}
    />
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  suffix = '',
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  hint?: ReactNode;
  onChange: (value: number) => void;
}) {
  return (
    <DraftField
      label={label}
      shown={`${Number(value.toFixed(4))}${suffix}`}
      hint={hint}
      read={(text) => {
        const typed = text.replace(suffix, '').replace(',', '.').trim();
        const next = Number(typed);
        if (!typed || !Number.isFinite(next)) return 'Enter a number.';
        if (next < min || next > max) return `Use ${min} to ${max}.`;
        onChange(next);
        return null;
      }}
    />
  );
}

export function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <DraftField
      label={label}
      shown={value}
      read={(text) => {
        if (!text.trim()) return 'Enter a name.';
        onChange(text.trim().slice(0, 60));
        return null;
      }}
    />
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  hint,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  hint?: ReactNode;
  onChange: (value: T) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      {({ id, describedBy }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          value={value}
          onChange={(event) => {
            const next = options.find((option) => option.value === event.target.value);
            if (next) onChange(next.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="segmented">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => {
              onChange(option.value);
            }}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span>{label}</span>
    </label>
  );
}

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        <header>
          <h2 id={titleId}>{title}</h2>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Shown while a calculation takes long enough to notice, or when it ended without a result. */
export function TaskStatus({
  state,
  what,
}: {
  state: {
    running: boolean;
    progress: number;
    error: string | null;
    cancelled: boolean;
    cancel: () => void;
    retry: () => void;
  };
  what: string;
}) {
  if (state.error !== null || state.cancelled) {
    return (
      <div className="status" role="status">
        <span>{state.cancelled ? `Stopped ${what}.` : `Something went wrong while ${what}.`}</span>
        <Button look="line" onClick={state.retry}>
          Try again
        </Button>
      </div>
    );
  }
  // Appears after a moment, by CSS, so that quick calculations do not flicker.
  if (!state.running) return null;
  return (
    <div className="status status-late" role="status">
      <span>{what.charAt(0).toUpperCase() + what.slice(1)}</span>
      <progress max={1} value={state.progress} aria-label="Progress" />
      <Button look="line" onClick={state.cancel}>
        Cancel
      </Button>
    </div>
  );
}
