import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { safeAuthRedirect } from "@/lib/auth-contract";
import { sendAuthRequest } from "./auth-request";
import { AuthNotice, authLinkClass, SubmitButton, TextField } from "./form-controls";
import { PasswordField } from "./password-field";
import { loginSchema, registerSchema } from "./schemas";

export function LoginForm({
  redirectTo,
  notice,
}: {
  redirectTo?: string;
  notice?: "password-changed";
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [navigating, setNavigating] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    setError(undefined);
    const result = await sendAuthRequest("login", values);
    if (!result.success) {
      setError(result.message);
      return;
    }

    setNavigating(true);
    reset();
    router.replace(safeAuthRedirect(redirectTo));
    router.refresh();
  });

  return (
    <>
      <form method="post" className="space-y-4" onSubmit={submit} noValidate aria-busy={isSubmitting || navigating}>
        {notice === "password-changed" && <AuthNotice kind="success">Your password has been changed. Sign in with your new password.</AuthNotice>}
        {error && <AuthNotice kind="error">{error}</AuthNotice>}
        <TextField
          label="Email address"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          registration={register("email")}
          error={errors.email?.message}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          registration={register("password")}
          error={errors.password?.message}
        />
        <div className="text-right text-sm">
          <Link href="/forgot-password" className={authLinkClass}>Forgot password?</Link>
        </div>
        <SubmitButton busy={isSubmitting || navigating} busyLabel="Signing in…">Sign in</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm leading-6 text-muted-foreground">
        New to SkyReserve? <Link href="/register" className={authLinkClass}>Create an account</Link>
      </p>
    </>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [navigating, setNavigating] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { firstName: "", lastName: "", email: "", password: "", confirmPassword: "" },
  });

  const submit = handleSubmit(async ({ firstName, lastName, email, password }) => {
    setError(undefined);
    const result = await sendAuthRequest("register", { firstName, lastName, email, password });
    if (!result.success) {
      setError(result.message);
      return;
    }

    setNavigating(true);
    reset();
    const query = new URLSearchParams({ registered: "1" });
    if (result.verificationEmailSent === false) query.set("delivery", "failed");
    router.replace(`/verify-email?${query}`);
  });

  return (
    <>
      <form method="post" className="space-y-4" onSubmit={submit} noValidate aria-busy={isSubmitting || navigating}>
        {error && <AuthNotice kind="error">{error}</AuthNotice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="First name"
            autoComplete="given-name"
            registration={register("firstName")}
            error={errors.firstName?.message}
          />
          <TextField
            label="Last name"
            autoComplete="family-name"
            registration={register("lastName")}
            error={errors.lastName?.message}
          />
        </div>
        <TextField
          label="Email address"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          registration={register("email")}
          error={errors.email?.message}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          registration={register("password")}
          help="Use at least 15 characters."
          error={errors.password?.message}
        />
        <PasswordField
          label="Confirm password"
          autoComplete="new-password"
          registration={register("confirmPassword")}
          error={errors.confirmPassword?.message}
        />
        <SubmitButton busy={isSubmitting || navigating} busyLabel="Creating your account…">Create account</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm leading-6 text-muted-foreground">
        Already have an account? <Link href="/login" className={authLinkClass}>Sign in</Link>
      </p>
    </>
  );
}
