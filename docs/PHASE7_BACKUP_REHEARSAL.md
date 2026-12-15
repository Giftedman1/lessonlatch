# LessonLatch backup and restore rehearsal

## Custody and verified private Storage recovery

The founder authorized a read-only export from `lessonlatch-demo` into `C:\Users\USER\AppData\Local\LessonLatch\EncryptedBackups` using Windows DPAPI CurrentUser. Sensitive contents and object names are sealed in the encrypted payloads and manifest. Backup commands operate under the founder's Windows profile. Keep the encrypted directories and the founder profile recovery material separate.

| Check | Result |
| --- | --- |
| Supabase source | `lessonlatch-demo` only. Full hostname and CA verification with an explicitly read-only database probe passed. |
| Source baseline | 11 orders, 10 receipts, 25 entitlements, six Auth users and six Auth identities. The 11 reservation rows are historical ledger rows and do not represent 11 positive holds. |
| Private Storage | All 59 objects were downloaded read-only and sealed. Where present, hosted metadata size matched the download. The encrypted manifest records the object key, MIME type, byte count and both plaintext and encrypted SHA-256. |
| Asset restore | Recovered all 59 private file payloads in a disposable Docker container with network disabled and RAM-backed storage. Every restored byte count and SHA-256 matched the encrypted manifest. The container was then removed. This verifies file recovery. A complete Supabase Storage service and policy restore remains a separate check. |
| Native application archive | One complete application archive was sealed and passed DPAPI read-back. Authorization and connectivity to the database were verified. The subsequent Auth archive connection dropped during catalog discovery. The first native export has no completion manifest. The application archive was successfully replayed alongside the independently encrypted Auth snapshot. |

Verified private asset backup directory:

`C:\Users\USER\AppData\Local\LessonLatch\EncryptedBackups\ll-market-backup-69b92e4d-a2e`

Verified native application archive directory:

`C:\Users\USER\AppData\Local\LessonLatch\EncryptedBackups\ll-market-backup-7f93ac15-3ee`

## Additional encrypted snapshots

All directories below are under the same approved DPAPI root. Each has its own encrypted manifest.

| Snapshot | Directory name | Verification |
| --- | --- | --- |
| Auth users and identities | `ll-market-backup-52327033-6a9` | Two exact row payloads restored and hashed in disconnected PostgreSQL. No network or Auth server was running in the recovery container. |
| Storage database metadata | `ll-market-backup-fc534027-f24` | The two bucket and object relations restored as exact row payloads. Counts and SHA-256 matched. |
| Public and application routines | `ll-market-backup-7378dc9b-867` | All 53 definitions and ACL inventory recovered as a structured payload. Count and SHA-256 matched. |

These snapshots capture data and definitions. The checks above do not exercise application roles, function execution, Storage policies, or a production-ready Auth service.

## Recovery procedure and cutover gate

For the verified asset recovery, use the same Windows profile and run `node scripts/rehearse-market-backup.mjs --restore-assets ll-market-backup-69b92e4d-a2e` from the local LessonLatch checkout with Docker Desktop available. The script decrypts in memory, restores into a disposable RAM-backed container without network access, verifies the encrypted manifest and restored file hashes, and stops the container. No endpoints or files are published.

The native application schema, application data and database constraints replayed in RAM-backed PostgreSQL. The restore loaded the six Auth users and six identities after stopping the isolated GoTrue service. The final database counts matched 11 orders, ten receipts, 25 entitlements and 11 reservation rows. Hosted-only numeric `pg_attver` column annotations were filtered from the local schema replay after PostgreSQL rejected them. The original encrypted archive remained unchanged.

To repeat that rehearsal, run `node scripts/rehearse-market-backup.mjs --restore-application ll-market-backup-7f93ac15-3ee ll-market-backup-52327033-6a9` with the same Windows user and Docker Desktop. Verify the encrypted application archive against the SHA-256 below before running it.

DPAPI CurrentUser requires the original Windows user profile and access to its DPAPI master keys. Moving the encrypted files to another account or replacing Windows without recovering that profile may make them unusable. Keep the original profile, ensure a founder-controlled Windows recovery path is available, and record the SHA-256 values separately. No portable encryption key was produced.

Before production cutover, verify the public routine grants and Storage configuration together with the restored application and Auth data. The isolated row-payload and byte checks did not exercise hosted policies or provider-managed configuration. Restore to an isolated compatible local Supabase stack. Keep Auth disabled before loading original identity rows. Verify schema permissions, role grants, bucket policies, integrity and financial fingerprints. Apply proposed production migrations only to the isolated clone first. Keep expired sessions and original application tokens out of the clone and keep it disconnected from external services. No hosted Auth configuration, Storage or database writes were used in this work. [Supabase database backups](https://supabase.com/docs/guides/platform/backups) · [Supabase migration and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## Encrypted-file SHA-256

```text
3dd37e4786a9c581966dcf24bbb85736cc3b3d0238d08c7eda74c509685343bb  ll-market-backup-7f93ac15-3ee/application.dpapi
34f5a1540110df33ce40d9db9addadf13b2c8edf1b863d57762041045d539839  ll-market-backup-52327033-6a9/manifest.dpapi
5f5648222dd7c2955741df47b45df84c0d44031bcbe8fb10939d0cb17cbd8410  ll-market-backup-69b92e4d-a2e/manifest.dpapi
1a1cc6fe2a3616a00d0c6ab57bf90c735bf6c3bf6a3a12d8b7a379bcfb7f2c9e  ll-market-backup-fc534027-f24/manifest.dpapi
ddcaf3aecbef54ff03dba553dd6bb46efff54142347d86206f264a4d79b36ebf  ll-market-backup-7378dc9b-867/manifest.dpapi
```
