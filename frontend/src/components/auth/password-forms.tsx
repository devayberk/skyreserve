import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, type FieldError, type UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { sendAuthRequest } from "./auth-request";
import { AuthNotice, authLinkClass, SubmitButton, TextField } from "./form-controls";
import { PasswordField } from "./password-field";
import { changePasswordSchema, forgotPasswordSchema, resetPasswordSchema } from "./schemas";

function NewPasswordFields({
  password,
  confirmation,
  passwordError,
  confirmationError,
}: {
  password: UseFormRegisterReturn;
  confirmation: UseFormRegisterReturn;
  passwordError?: FieldError;
  confirmationError?: FieldError;
}) {
  return (
    <>
      <PasswordField
        label="New password"
        autoComplete="new-password"
        registration={password}
        help="Use at least 15 characters."
        error={passwordError?.message}
      />
      <PasswordField
        label="Confirm password"
        autoComplete="new-password"
        registration={confirmation}
        error={confirmationError?.message}
      />
    </>
  );
}

export function ForgotPasswordForm() {
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const submit = handleSubmit(async (values) => {
    setError(undefined);
    const result = await sendAuthRequest("forgot-password", values);
    if (!result.success) {
      setError(result.message);
      return;
    }

    reset();
    setSent(true);
  });

  return (
    <>
      {sent ? (
        <div className="space-y-4">
          <AuthNotice kind="success">If an account exists for that email, you’ll receive a link to reset your password.</AuthNotice>
          <Button variant="outline" type="button" onClick={() => setSent(false)}>Use another email address</Button>
        </div>
      ) : (
        <form method="post" className="space-y-4" onSubmit={submit} noValidate aria-busy={isSubmitting}>
          {error && <AuthNotice kind="error">{error}</AuthNotice>}
          <TextField
            label="Email address"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            registration={register("email")}
            error={errors.email?.message}
          />
          <SubmitButton busy={isSubmitting} busyLabel="Sending reset link…">Send reset link</SubmitButton>
        </form>
      )}
      <p className="mt-5 text-center text-sm leading-6">
        <Link href="/login" className={authLinkClass}>Back to sign in</Link>
      </p>
    </>
  );
}

export function ResetPasswordForm({ flow }: { flow?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [complete, setComplete] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const submit = handleSubmit(async ({ newPassword }) => {
    if (!flow) return;

    setError(undefined);
    const result = await sendAuthRequest("reset-password", { flow, newPassword });
    if (!result.success) {
      setError(result.message);
      return;
    }

    reset();
    setComplete(true);
    router.refresh();
  });

  if (complete) {
    return (
      <div className="space-y-4">
        <AuthNotice kind="success">Your password has been reset. Sign in with your new password.</AuthNotice>
        <Button asChild size="lg" className="w-full"><Link href="/login">Sign in</Link></Button>
      </div>
    );
  }

  if (!flow) {
    return (
      <div className="space-y-4">
        <AuthNotice kind="error">This reset link is missing, invalid, or has expired.</AuthNotice>
        <Button asChild size="lg" className="w-full"><Link href="/forgot-password">Request a new link</Link></Button>
      </div>
    );
  }

  return (
    <form method="post" className="space-y-4" onSubmit={submit} noValidate aria-busy={isSubmitting}>
      {error && (
        <>
          <AuthNotice kind="error">{error}</AuthNotice>
          <p className="text-sm"><Link href="/forgot-password" className={authLinkClass}>Request a new link</Link></p>
        </>
      )}
      <NewPasswordFields
        password={register("newPassword")}
        confirmation={register("confirmPassword")}
        passwordError={errors.newPassword}
        confirmationError={errors.confirmPassword}
      />
      <SubmitButton busy={isSubmitting} busyLabel="Updating your password…">Set new password</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [navigating, setNavigating] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const submit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(undefined);
    const result = await sendAuthRequest("change-password", { currentPassword, newPassword });
    if (!result.success) {
      if (result.code === "SESSION_REQUIRED") {
        router.replace("/login?next=%2Fprofile%2Fchange-password");
        return;
      }

      setError(result.message);
      return;
    }

    setNavigating(true);
    reset();
    router.replace("/login?notice=password-changed");
    router.refresh();
  });

  return (
    <>
      <form method="post" className="space-y-4" onSubmit={submit} noValidate aria-busy={isSubmitting || navigating}>
        {error && <AuthNotice kind="error">{error}</AuthNotice>}
        <PasswordField
          label="Current password"
          autoComplete="current-password"
          registration={register("currentPassword")}
          error={errors.currentPassword?.message}
        />
        <NewPasswordFields
          password={register("newPassword")}
          confirmation={register("confirmPassword")}
          passwordError={errors.newPassword}
          confirmationError={errors.confirmPassword}
        />
        <SubmitButton busy={isSubmitting || navigating} busyLabel="Changing your password…">Change password</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm leading-6">
        <Link href="/profile" className={authLinkClass}>Back to profile</Link>
      </p>
    </>
  );
}
