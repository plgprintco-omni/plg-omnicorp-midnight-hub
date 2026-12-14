# Security & Zero-Exposure Key Vault Policy — PLG OMNIcorp Inc.

## 1. API Key & Secret Isolation (`.env` & AES-256-GCM Vault)
- **Zero Client Plaintext Storage:** Tenant Midnight City Observer API keys and personal AI keys are **never** stored in `localStorage`, `sessionStorage`, client cookies, or public Firestore collections.
- **Server-Only AES-256-GCM Encryption:** Keys submitted via the authenticated SaaS Onboarding Vault (`POST /api/saas/vault/save-keys`) are encrypted in memory using `AES-256-GCM` with a unique 96-bit IV and 128-bit authentication tag derived from `OMNI_VAULT_MASTER_SECRET` (stored strictly in server-side Cloud Functions `.env` / Secret Manager).
- **Client Deny-All Vault Rules:** `firestore.rules` explicitly denies all direct browser reads and writes (`allow read, write: if false;`) on `omniUserKeyVault/{uid}` and `omniAdminAuditLog/{id}`. Only Firebase Admin SDK inside Cloud Functions can decrypt a tenant's key on behalf of that authenticated `uid`.
- **Masked Fingerprints Only:** API responses only return masked key tails (e.g., `••••9c4f`) and boolean connection status.

## 2. Super-Admin & Multi-Tenant Co-Op Boundary
- Super-Admin authority is strictly bound to verified Google Firebase Auth token email `plgprintco@gmail.com` (`email_verified == true`).
- Non-admin tenants can never fall back to founder `.env` agent credentials; each co-op operative runs strictly against their own encrypted key vault entry.

## 3. Repository Access
- Repository is proprietary to **PLG OMNIcorp Inc.** and restricted to the founder and explicitly invited Trusted Peer Reviewers under `LICENSE`.