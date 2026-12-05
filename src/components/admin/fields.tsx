import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const controlClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

export function TextField({
  name,
  label,
  hint,
  className,
  ...props
}: { name: string; label: string; hint?: string } & React.ComponentProps<"input">) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={`f-${name}`}>{label}</FieldLabel>
      <Input id={`f-${name}`} name={name} className="h-11" {...props} />
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );
}

/** Decimal input that accepts "12,5" (pt-BR) on every keyboard. */
export function NumberField(props: { name: string; label: string; hint?: string } & React.ComponentProps<"input">) {
  return <TextField inputMode="decimal" autoComplete="off" {...props} />;
}

export function SelectField({
  name,
  label,
  options,
  hint,
  className,
  ...props
}: {
  name: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  hint?: string;
} & React.ComponentProps<"select">) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={`f-${name}`}>{label}</FieldLabel>
      <select id={`f-${name}`} name={name} className={cn(controlClass, "appearance-auto")} {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );
}

export function TextAreaField({ name, label, ...props }: { name: string; label: string } & React.ComponentProps<"textarea">) {
  return (
    <Field>
      <FieldLabel htmlFor={`f-${name}`}>{label}</FieldLabel>
      <textarea id={`f-${name}`} name={name} rows={3} className={cn(controlClass, "h-auto py-2")} {...props} />
    </Field>
  );
}

export function FieldRow({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}
