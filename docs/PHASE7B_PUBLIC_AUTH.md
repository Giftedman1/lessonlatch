# Phase 7B public authentication

> Superseded for the initial MVP on 15 December 2026. Immediate signup is now the default public Auth mode. Email confirmation, email recovery, Gmail SMTP and the external mail rehearsal below are retained for a later phase. See [Phase 7C–7D](PHASE7CD_MARKETPLACE.md) for the active setup.

The implementation is opt-in and bound to a distinct Auth project. Both accepted Supabase references are explicitly rejected, as are sandbox mode, hosted read-only mode and an attached commerce database connection in this rehearsal. Neither accepted hosted project can be enabled by setting the public-auth flag.

## Founder actions for external mail verification

1. Approve the owner and environment for a separate free Supabase project. Supabase Free allows two active projects per owner or administrator across organizations. LessonLatch already uses both accepted projects. A trusted authorized collaborator with an available Free slot and authority to configure Auth can prepare the isolated project. Preserve both accepted projects. Do not pause either project, subscribe or transfer data as part of this runbook.
2. In the dedicated Gmail mailbox, enable 2-Step Verification and create a revocable App Password. In the approved Auth project's SMTP settings, enter host `smtp.gmail.com`, port `587`, the full Gmail address as username and From address, the App Password, and sender name LessonLatch. Do not place the password in the application environment or any evidence. No custom domain is needed for a limited pilot.
3. In the isolated project, configure the exact verified application Site URL, enable email confirmation, disable anonymous sign-in, set minimum password length to 12, and allow-list only the exact rehearsal origin where callbacks need one. Keep signup closed outside the isolated acceptance window. Start with the custom SMTP default of 30 emails per hour per project, the 60-second resend cooldown per user, and the documented IP-rate limits for signup, recovery and verification. Keep tokens one-time and preserve the default token endpoint limits. Server-originated requests share the Netlify egress IP bucket unless an approved provider forwarding configuration is used. The app does not accept a forwarded IP or store an elevated Auth key. Test confirmation and recovery throttling directly against the Supabase Auth API, which also serves browser clients. These provider-side controls are required for public registration and no hosted quota settings have been changed.
4. Install these templates in the isolated project's Auth settings. The browser sends the token in the form body only after the user explicitly clicks. The browser does not send URL fragments to the server. Do not enable link tracking or request-body capture.

```html
<!-- Confirm signup -->
<a href="{{ .SiteURL }}/auth/confirm#token={{ .TokenHash }}">Confirm your email</a>

<!-- Reset password -->
<a href="{{ .SiteURL }}/auth/reset#token={{ .TokenHash }}">Choose a new password</a>
```

5. After separate migration approval, review and apply `supabase/proposed/202612120016_public_identity.sql` only to the approved project. Configure the rehearsal app with `LESSONLATCH_PUBLIC_AUTH=1`, `LESSONLATCH_PUBLIC_AUTH_PROJECT`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. For a local Supabase stack, the project value is `local` and the URL is `http://127.0.0.1:54321`. Public identity provisioning grants no commerce role.
6. Verify with external inboxes before public enablement. Register an unknown account, ensure no login or learner profile before confirmation, confirm the email, verify exactly one learner profile, onboard as an educator in the same session, then verify the account can read only its own profile and earnings. Test password recovery, refusal of expired and reused links, generic signup and recovery responses, persistence after fresh sign-in, no admin or sponsored enrolment, and denied attempts to write another user's profile.

## Migration and preservation

The Auth trigger provisions one learner profile on verified, non-anonymous users. The authenticated educator RPC derives ownership from `auth.uid()` and checks verified, active Auth state. Calls are idempotent and cannot rename or reassign an existing educator. Learner profiles have owner-only reads and no direct write grant. There is no historical backfill, finance mutation or role grant. Freeze new signup and Web opt-in first if a rehearsal fails. Preserve any created users and audit evidence for review before changing schema.

[Supabase Auth email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) · [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Google app passwords](https://support.google.com/accounts/answer/185833) · [Supabase Free project limit](https://supabase.com/docs/guides/platform/billing-faq)
