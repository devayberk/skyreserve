import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { authInputClass, Field } from "./form-controls";

export function PasswordField({
  label,
  autoComplete,
  registration,
  help,
  error,
}: {
  label: string;
  autoComplete: "current-password" | "new-password";
  registration: UseFormRegisterReturn;
  help?: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const actionLabel = `${visible ? "Hide" : "Show"} ${label.toLowerCase()}`;

  return (
    <Field label={label} help={help} error={error}>
      {(accessibleProps) => (
        <div className="relative">
          <input
            {...registration}
            {...accessibleProps}
            type={visible ? "text" : "password"}
            autoComplete={autoComplete}
            autoCapitalize="none"
            spellCheck={false}
            className={cn(authInputClass, "pr-12")}
          />
          <Button
            aria-controls={accessibleProps.id}
            aria-label={actionLabel}
            variant="ghost"
            type="button"
            onClick={() => setVisible((current) => !current)}
            className="absolute inset-y-0 right-0 h-full w-11 text-muted-foreground"
          >
            {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
      )}
    </Field>
  );
}
