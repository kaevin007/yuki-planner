# How accounts work in Yuki Craft (a plain-language guide)

This is the part most people find mysterious, so here is the whole thing, step by step.

## The three ideas everything is built on

1. **A database that remembers people.** We use Upstash Redis, a simple "key -> value" store. Each user is one small
   record; each person's tasks are another record under their own random id. Nobody can read anybody else's tasks because
   the server always looks them up using the id from *your* signed-in cookie, never one sent by the browser.
2. **Proof of who you are.** Either you know the password, or you proved you own an email address (a code we mailed
   you), or Google vouched for you.
3. **A session cookie.** After you prove who you are, the server hands your browser a signed cookie. Every later request
   carries it, so you do not log in again for 30 days. "Signed" means the server stamps it with a secret
   (`SESSION_SECRET`); if anyone edits the cookie the stamp no longer matches and it is thrown away.

## What is stored (and what is not)

```
yuki:u:<id>        { id, email, username, pass: "scrypt$salt$hash" | null, google: <google id> | null, sv: 1, created }
yuki:ue:<email>    -> <id>     (so we can find a user by email)
yuki:un:<username> -> <id>     (by username; also guarantees usernames are unique)
yuki:ug:<googleId> -> <id>     (by Google account)
yuki:data:<id>     { rev, data: { tasks, log, ach } }     <- that person's calendar
yuki:pend:<email>  sign-up waiting for its code (expires on its own after ~16 minutes)
yuki:reset:<email> password reset waiting for its code (same)
```

* **Passwords are never stored.** Only `scrypt(password + a random salt)`. scrypt is deliberately slow, so even
  someone who stole the database could only guess passwords very slowly. Two users with the same password get
  different hashes because each has their own salt.
* **Email codes are never stored either**, only an HMAC of them, so a database leak does not reveal a live code.
* The "index" keys (`ue`, `un`, `ug`) are claimed with Redis `SET ... NX` ("set only if nobody has it"), which is
  atomic. That is what stops two people registering the same email or username at the same instant.

## Creating an account with email

1. You send email + username + password. The server checks them, **hashes the password immediately**, and stores
   *only a pending record* with a 6-digit code (hashed) and a 15-minute expiry. **No account exists yet.**
2. We email you the code. (The email address is not trusted until you prove you can read that inbox.)
3. You send the code. We compare it in constant time. 5 wrong guesses burn the code.
4. Only now is the real user created, and you get a session cookie.

Because nothing is created until step 4, nobody can sign up with someone else's email address.

**No account enumeration.** If you try to register an email that already has an account, you see exactly the same
"we sent you a code" screen, and the real owner gets an email saying someone tried. Likewise "Forgot password" answers
the same for unknown emails. That way the forms cannot be used to find out who has an account.

## Signing in

You can use your email or username. The server finds the user, runs the (slow) password check *even when the user does
not exist*, so response time does not give anything away, and answers with one generic message for any failure.
Too many failures lock that account name for 15 minutes (and each internet address has its own limit), and a correct
login resets the count.

## Forgot password / recovery

1. Enter your email. If an account exists we email a 6-digit code (valid 15 minutes, 5 tries). Either way you see the same page.
2. Enter the code and a new password. We save the new hash and **raise the account's session version `sv`**.
3. Every cookie contains the `sv` it was created with. Raising `sv` instantly invalidates every other signed-in
   device, so if someone stole your session, resetting the password kicks them out.

Signed up with Google and want a password too? The same flow works: it simply *adds* a password to the account.
Signed up with a password and later press "Continue with Google" using the same email? They are linked to the same
account (Google had to confirm that email, and we had already confirmed it ourselves).

## "Continue with Google" (OAuth 2.0, the "authorization code" flow)

1. You click the button. We send your browser to Google with our **client id**, the address Google should come back
   to, and a random **state** value, which we also store in a short-lived cookie.
2. You pick your Google account on Google's page. We never see your Google password.
3. Google sends your browser back to `/api/auth/google-callback?code=...&state=...`.
4. We check `state` equals the cookie (this stops a stranger tricking your browser into logging into *their* account).
5. Our **server** (not the browser) swaps the one-time `code` for an ID token, using our **client secret**, over HTTPS
   directly with Google. We check the token is for our app, is not expired, and that `email_verified` is true.
6. We find or create the user and set our own session cookie. From here it is identical to every other login.

## Sessions, in one paragraph

The cookie is `HttpOnly` (JavaScript on the page cannot read it, so a script injection cannot steal it), `Secure`
(only sent over HTTPS), and `SameSite=Lax` (not sent on cross-site POSTs). Every state-changing request must also
carry a custom `x-app: 1` header, which a malicious website cannot add to a cross-site form post.

## Who can see what

* You (the owner of the deployment) can see the database in the Upstash console: emails, usernames, password
  *hashes*, and everyone's tasks. Treat it as personal data. Do not share the Upstash tokens.
* Other users can see nothing of yours.

## What is not built yet (honest list)

* **Changing your email address**, changing your username, and 2-step verification (authenticator app / passkeys).
* **A sign-up allow-list or invite codes** (anyone with the link can register).
* **An admin panel.** Deleting a user by hand means deleting their keys in Upstash (the "Delete account" button in
  the app does this properly for the user).
* **Email deliverability extras** (SPF/DKIM/DMARC) come from your email provider once you verify a domain.
* **Backups.** Upstash keeps your data, but it is worth exporting it now and then.
* **A privacy policy and terms** page. If real strangers will use this, you should have them.

## Two-step sign-in (optional, per person)

Turn it on in Account (you confirm with a code first). From then on, a correct password is not enough: the server
holds the sign-in "pending", emails a 6-digit code to the account's address, and only creates the session cookie after
you enter it. Codes last 10 minutes, work once, and 5 wrong tries cancel that sign-in. "Sign in with Google" skips this
step because Google has its own checks. Turning it off needs a code too, so someone sitting at your unlocked laptop
cannot quietly switch it off.

## Changing your email

You enter the new address (plus your password), and the code goes to the **new** address, so you prove you can read it
before anything changes. The old address is told about the change afterwards, which is how a hijacked account gets noticed.
The old address becomes free for anyone to use again.

## The human check

Cloudflare Turnstile is a small widget on the sign-up and forgot-password forms. The page gets a one-time token from
Cloudflare; our server sends it to Cloudflare to confirm it is genuine before doing anything (and refuses if Cloudflare
cannot be reached). Without it, a script could ask for thousands of sign-up emails and burn your daily email allowance.

## What we keep for the legal side

When an account is created we store which version of the Terms and Privacy Policy was accepted, and when. If you change
the policies in a way people should re-accept, raise `TERMS_V` in `lib/policy.js`.

## Status of the plan

| Phase | What | State |
|---|---|---|
| 1 | Sign up with an email code, sign in, forgot password, Google sign-in, sessions, rate limits, delete account, your old login carried over | built and tested |
| 2 | Change / add email | built and tested |
| 3 | Two-step sign-in by emailed code, security emails, download my data | built and tested |
| 4 | Bot protection, Terms and Privacy pages, installable app | built (Turnstile needs your keys) |
| 5 | A list of your signed-in devices with "sign this one out", passkeys, an owner dashboard | later |

## What is still not built (honest list)

* A device list (you can sign out of **all** devices, not one at a time).
* Passkeys (sign in with a fingerprint) and authenticator-app codes.
* Invite-only sign-up and an admin panel (to remove a user by hand, delete their keys in Upstash).
* Email deliverability extras (SPF/DKIM/DMARC), which come with a custom domain and Resend.
* Backups beyond "Download my data" and what Upstash keeps.
