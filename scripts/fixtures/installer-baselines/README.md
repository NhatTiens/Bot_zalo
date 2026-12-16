# Frozen installer baselines

Each copy is LF-normalized and matches its independently pinned installer anchor/base SHA-256. Tests never use mutable active runtime files. Do not update the hashes to make tests pass. Git attributes pin LF in future checkouts; test readers canonicalize CRLF to LF before validating the same independently pinned digest, matching the installer baseline normalization. Historical payload digests remain byte-exact.

| Stage | Path | SHA-256 | Provenance |
|---|---|---|---|
| g13b2 | `infrastructure/admin-g13b/provision.sql` | `0298be23f67a786bc9d108d0dc6162b0f1592c0a05efbeba71b2462487c9a2b4` | `updates/g13b/files/infrastructure/admin-g13b/provision.sql` |
| g13b2 | `infrastructure/admin-g13/provision.sql` | `ce2924b769b7ef35bdda176438799f083c4051457a30961c93fe7b5ef742deb8` | `updates/g13/files/infrastructure/admin-g13/provision.sql` |
| g13b2 | `apps/admin-web/server.mjs` | `887dde6ebf8ae7519a4bf5fc6b418adbd9172b3f05c6c99626d560c90676e079` | `updates/g13/files/apps/admin-web/server.mjs` |
| g13b2 | `apps/api/prisma/migrations/20261210120000_intermediary_worker_data/migration.sql` | `bcbcb49efb963506df3a826d788fe5674135ed2aa82d76a8875033fdf2818970` | `updates/g121b/files/apps/api/prisma/migrations/20261210120000_intermediary_worker_data/migration.sql` |
| g13b2 | `apps/api/src/database/prisma.service.ts` | `6d6bae90ee70567913a25e3a947de92a7e29cd5652d98caa0f9f2543396573a0` | `updates/g121b/files/apps/api/src/database/prisma.service.ts` |
| g13b2 | `apps/api/src/worker/worker.service.ts` | `407fbca2be8ad2a2fdf5d7112475fd508403549ae17d93a5c68e0cf5a961039a` | `updates/g103/files/apps/api/src/worker/worker.service.ts` |
| g13b2 | `apps/api/src/worker-main.ts` | `2273be94d169efa12a69c9faf1e56c4decfe7e117c083ad9d0b283f37c6d59a2` | `updates/g103/files/apps/api/src/worker-main.ts` |
| g13b2 | `apps/api/src/bot/bot.service.ts` | `7840ddadccdf54c8651c724a37d02e45c0858dcff49cc49064b58010d4a5984d` | `updates/g13b2/files/apps/api/src/bot/bot.service.ts (reversed two G13B2 gate additions, exact original hash verified)` |
| g13b2 | `apps/api/src/intermediary/intermediary.service.ts` | `0ed1b6f6fd11159aa9e32628f6f964318703044d3424bf0fde42454aff0748e9` | `updates/g121b/files/apps/api/src/intermediary/intermediary.service.ts` |
| g13b2 | `apps/api/test/worker.test.cjs` | `db48629e46302b61b2cefb8dbd2eb66a9569cbbfb82e73d843332e747e804806` | `updates/g103/files/apps/api/test/worker.test.cjs` |
| g13b2 | `apps/api/test/intermediary.test.cjs` | `1d16b902ac3c51ea551b40bdf5e52a0055c4c7f5d5ae87308a0a537396cf24ea` | `updates/g121b/files/apps/api/test/intermediary.test.cjs` |
| g13b2 | `apps/api/test/integration-g103.test.cjs` | `ff32604d39e0c8ee9e618386f569c9e595eef83810f5640e6d5dbf5304145082` | `updates/g103/files/apps/api/test/integration-g103.test.cjs` |
| g13b2 | `apps/admin-control/server.mjs` | `8951003724340c45533c448c28f1d76eabece12b7c4091b299ccfec92c45accc` | `updates/g13b/files/apps/admin-control/server.mjs` |
| g13b2 | `apps/admin-control/public/index.html` | `f10d8254b611e083f02dd3536f1b9f7e4c857bc4b04d0b4311d4768287292e31` | `updates/g13b/files/apps/admin-control/public/index.html` |
| g13b2 | `apps/admin-control/public/app.js` | `a2c648295f659239eb17e0e68c59fa97020ed28bb8a737760dd177ea1b160729` | `updates/g13b/files/apps/admin-control/public/app.js` |
| g13b2 | `scripts/test-g13b.ps1` | `c0782e401dc9f3587827f6de27bf7e60422973d7ff85bc0823ac3aa1a4e46e6b` | `updates/g13b/files/scripts/test-g13b.ps1` |
| g13b2 | `scripts/test-g13.ps1` | `5e814ed8e3c207055e596e8aacfc5b605856635e7386057d8a22b1b1b059653d` | `updates/g13/files/scripts/test-g13.ps1` |
| g13b2 | `scripts/test-g121-upgrade.ps1` | `3f1ec909bda435601456516bc6f8a845059626e84dd837a55778183842c6cfcc` | `updates/g121b/files/scripts/test-g121-upgrade.ps1` |
| g14a | `apps/api/prisma/migrations/20261210130000_global_worker_gate/migration.sql` | `4229400f1ae805d1c0746a94652d49eeb52949a0331066c4383d90f13958a9bd` | `updates/g13b2/files/apps/api/prisma/migrations/20261210130000_global_worker_gate/migration.sql` |
| g14a | `apps/api/src/database/worker-gate.ts` | `d8977ee20435cb1b9ac776c6eaf22012fd09aebdb0f9e4f009d952c7a327e0f2` | `updates/g13b2/files/apps/api/src/database/worker-gate.ts` |
| g14a | `infrastructure/admin-g13b2/provision.sql` | `7a8981ae67dae215f27fb5c6bf8afe3ad0515407a8ea6662cf41bc28f644cc85` | `updates/g13b2/files/infrastructure/admin-g13b2/provision.sql` |
| g14a | `apps/api/src/app.module.ts` | `2167917b1a97dc1fa90ec01e2d9195200e0afe8632ae74752a9de20f87fc3378` | `updates/g12/files/apps/api/src/app.module.ts` |
| g14a | `apps/api/src/bot/bot.service.ts` | `7313f634f4f6c6b3c2f5e009e3111f0cecd2fca44b67c1e4969eda59c5ded7b9` | `updates/g13b2/files/apps/api/src/bot/bot.service.ts` |
| g14a | `apps/api/src/worker/worker.service.ts` | `9083d242bc0fddc2155c2c9379c4401b7bad5258e1ced402974836797d4481ac` | `updates/g13b2/files/apps/api/src/worker/worker.service.ts` |
| g14a | `apps/api/src/intermediary/intermediary.service.ts` | `1134a5e989fdb838d38634b0489858945d966f989ccbe8a5ec7dbd77ef55f653` | `updates/g13b2/files/apps/api/src/intermediary/intermediary.service.ts` |
| g14a | `apps/api/src/database/prisma.service.ts` | `a2d5429ff4442eb7e5937fc450fe0766c9aab13b6bf8b45d2f637ac4851e684d` | `updates/g13b2/files/apps/api/src/database/prisma.service.ts` |
