# Doorstep production identity

## Current configuration

- Product: Doorstep. Company: Doorstep Technologies. Initial market: Malawi.
- Vercel project: `doorstep`. The verified project domain is `doorsteptech.vercel.app`. Older project aliases were removed.
- Supabase project: `zqsbbghwyuunsflirzpo`. The Site URL is `https://doorsteptech.vercel.app` and the redirect allowlist includes `https://doorsteptech.vercel.app/auth/callback`. Google and Facebook OAuth start endpoints were verified.
- Google Cloud project: `doorstep-mw`. Its display name can be changed to Doorstep Production. The project ID cannot be renamed.

## Changes requiring production approval

1. In Vercel, keep `doorsteptech.vercel.app` attached to the existing `doorstep` project. Verify the address serves the intended production deployment.
2. In Google Cloud, rename the display name to Doorstep Production. In Google Auth Platform set the app name to Doorstep and audience to External. Set a monitored support email and developer contact. Review the publishing status and test-user restrictions before launch.
3. Use the existing Web application OAuth client. Authorized JavaScript origin: `https://doorsteptech.vercel.app`. Authorized redirect URI: `https://zqsbbghwyuunsflirzpo.supabase.co/auth/v1/callback`. Keep the client secret private.
4. In Supabase Authentication → URL Configuration, retain the production Site URL and exact application callback above. Keep nonce checks enabled for Google.
5. Test email signup, confirmation, password sign-in, Google and Facebook sign-in, session persistence, sign-out and return URLs on the production domain.

## Email and administration

Create `doorsteptechnologies@gmail.com` manually at https://accounts.google.com/ using Create account → Business. Google will indicate whether the username is available. If it is taken, choose a different available address. Enable two-step verification and recovery options.

Once created, grant the business account appropriate access to the Google Cloud project and select it for developer contact and OAuth support where eligible. In Supabase, invite it to the organization with the least access needed. Update billing and administration contacts in the relevant account settings. Use the business address for customer support only after confirming it is monitored.

Supabase Authentication → Emails controls hosted confirmation and recovery templates. Suggested subject for confirmation is “Confirm your Doorstep account”. Use Doorstep as the product name and Doorstep Technologies as the company name. Preserve Supabase’s confirmation link variables and test delivery before publishing. Configure a production SMTP provider and verify sender identity for reliable delivery.

## Launch checks

- Confirm domain availability and HTTPS routing without removing existing aliases.
- Verify OAuth consent screen audience and publication status, then test with an allowed Google account.
- Test real email confirmation and recovery delivery with the configured SMTP service.
- Review Supabase security policies, production backups, monitoring and payment integration readiness.
- Deploy the locally tested branding changes only after approval.
