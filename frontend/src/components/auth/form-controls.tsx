import { LoaderCircle } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const authInputClass =
  "block h-11 w-full rounded-lg border border-[#c5d3e6] bg-white px-3.5 text-base text-foreground shadow-sm outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-red-400 sm:text-sm";

export const authLinkClass =
  "rounded-sm font-extrabold text-[#164ca9] underline-offset-4 hover:underline";

export function Field({
  label,
  help,
  error,
  children,
}: {
  label: string;
  help?: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid": boolean;
  }) => ReactNode;
}) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-bold text-foreground" htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": Boolean(error) })}
      {help && <p id={helpId} className="text-xs leading-5 text-muted-foreground">{help}</p>}
      {error && <p id={errorId} className="text-sm font-semibold leading-5 text-red-700">{error}</p>}
    </div>
  );
}

export function TextField({
  label,
  registration,
  error,
  ...inputProps
}: Pick<ComponentProps<"input">, "type" | "autoComplete" | "autoCapitalize"> & {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string;
}) {
  return (
    <Field label={label} error={error}>
      {(accessibleProps) => (
        <input {...inputProps} {...registration} {...accessibleProps} className={authInputClass} />
      )}
    </Field>
  );
}

export function AuthNotice({
  kind,
  children,
}: {
  kind: "error" | "success" | "info";
  children: ReactNode;
}) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3.5 py-3 text-sm font-semibold leading-6",
        kind === "error" && "border-red-200 bg-red-50 text-red-800",
        kind === "success" && "border-emerald-200 bg-emerald-50 text-emerald-900",
        kind === "info" && "border-[#d5e4fb] bg-[#eef5ff] text-[#244777]",
      )}
    >
      {children}
    </p>
  );
}

export function SubmitButton({
  busy,
  busyLabel,
  children,
}: {
  busy: boolean;
  busyLabel: string;
  children: ReactNode;
}) {
  return (
    <Button type="submit" size="lg" disabled={busy} className="w-full">
      {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
      {busy ? busyLabel : children}
    </Button>
  );
}
