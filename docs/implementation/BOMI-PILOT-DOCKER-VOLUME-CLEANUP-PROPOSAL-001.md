# Docker volume cleanup proposal (read-only inspection)

**Inspected:** 18 December 2026  
**Not authorized:** No volumes were pruned or deleted.

**Superseded for owner deletion review:** Full ranked shortlist with per-volume commands — `BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md` (264 volumes; regenerate via `node scripts/database/docker-volume-deletion-shortlist.mjs`). This file retains the original 80-row sample only.

## Summary

| Metric | Value |
|--------|--------|
| Total Docker volumes | **263** |
| Detailed rows in this file | **80** (first 80 by inspect order) |
| Active containers (`docker ps -a`) | **3** exited Postgres probes (`bomi-inv-ops-probe`, `bomi-sc-pay-r1-ownership`, `bomi-commerce-schema`) |
| Postgres `initdb` failure | `pg_wal` **No space left on device** inside Docker VM |
| Host disk (`df`) | ~68% used — **not** the limiting factor |

**Recommended owner action (after review):** Approve pruning **unused** volumes only (`docker volume prune` or selective removal of rows marked **LOW** with `(none)` container refs). Reject bulk delete of volumes marked **MEDIUM/HIGH** until disposable test names are confirmed idle.

**Purpose legend:** Anonymous hash volume names are Docker-managed Postgres/data directories from past `docker run` disposable tests (core-api isolation, inv-ops pilot, sc-pay, commerce schema). None are production hosted databases.

| Volume | Created | Container refs | Deletion risk |
|--------|---------|----------------|---------------|
| 0a1b12331de9e2ddbd452f8745487f88fd78f56f5cbd88b7fa54e68b210d24a8 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0be0dd4a93ce0c41d16070b22772a69449f968062f18e362fd5944f95cb52443 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0c4a30544e0de4bcfd22bd2223bbb52a68afcd88e1a9cb427e5392174f278146 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0d9179db61c5421bb85837fb25d48344750060ab3313ee0b9b15d67ba2052e7d | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0e0a9ebf907af07a3be7028a5a863543df8b109c8f97762b32f1b317cc2dc9ae | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0e023e1383985edb14bd6fb35c15a231a17c917966883eb56b063a0704ab3f5e | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0f89237b5862db41c59d993477c6a2e6cdfb5583bad09ff7a9a78255fb95544b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 0fd7428832a6b33b1b4cf58d19e1e03a2a8fa5482f9db95a5de71c11e2548b5d | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1a48a3c3370b639b6b6779505c35e9fc29688397ca40e9af6f955fe33dcf69bc | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1b020da3448d3970f8dc4583b629044f19a33dfa3ac14789185c87760d028eb8 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1c2c352cf0451fb919351c1603e3ae3f5cf376580568015f1110d72263f88e89 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1cdbc6b3db8b6fce5d2d169599772540f6f9d511a0e0026e46bc5b86b371d8c4 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1d4a31885ac12b084831d41a8926d895c5eeb936f1e88741f3a0c5b11df571f2 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1d48c4ee773feb85d3f5125e0edc8c9ba0058a66be78edcdc993790ea7792b1b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1df28c410a19ef6ea746d2ba64419152421a40539e08d227b095479fb39e954b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1e3e3e53932f077bb4f3a6163b88bf5a39fa972ed6442d762167ea39dac1b4a6 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1e95d0be15c07913522f99e62fb374adaac72cfcda3376d27ea4a0de0a3fe428 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 1f1869f23737dad78e32aa124c04163076497315860677d9790e2fadb7f3d844 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 2be1364ce14dca5a0c00c2e40c02d7506aa2b3c6473ad29fe61b1b47f518f588 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 2c041eda75dd757d0dd4b324fbd96de788018f9a148fcf3103b866c4ee8649ea | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 2ca43962f7d0afdf89a431ebb7bbacdec3663ba0eb2cfc9a64c32f979332431a | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 2dbd5d8ed6adf88ad000b068a96076e0091278a317d717e6703e0ad6b427fc83 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 2dd08d1aec25820a493715791caf5b8fb36051fbad54fb4a9a688c3a808d9963 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 02abfdd6a7377929a0e095547da33ed246ca819b9c8a1c4de2faea2bd80e7909 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 3b9a00dab982e66cfd7683460b7170611d6944b46fcf1f9650574da13ee6c67e | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 3c19675b4340cf276a7aa7d8bd0ff14a5ff542b3d1148d296305b025c18a488c | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 3d20d6dce96fb367d9b28d27bb6f199fccb994e602fb178bca82b4e43b868b7a | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 3dc431be3fb0c3cfb94ea9e185d11d175da7a07cb6204175b17deeed7b17519d | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 3e0dcfb5eb760903d6a935e3d8ff7eadc1366c8d5d1ab3d1ee27ff7a40f9b9aa | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 3fdd3df5ab6d007cca0e7f71ec7636a7df030c2b0b56ce6111c55b546b47804c | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4a3cf5faeaa44c6a65f65cea3c7fe57870b09872127081d57daa057184bcf789 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4ae079040d0726cce19cccb6c742696fc43f5789627e6d0eb8beeef32e1f5cd2 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4af3c455962ea7d9541504e2fe140822a2b7a1c9dfbe2f2dec7b915f0b5a9160 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4c12dccc5f2e84e5b39596d1addc87b72c8df25641f3ed2a46185a0b9f13199b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4ccacae3dd74ab8342ecc311ee2097a30ee848ef3e75b713365b1708c1e7e30a | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4d59c3933be616fc062ff0c6d62a89a8821e22c86c1e4eb05f33f8e2c0c805ba | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4dbc93700aef2add1571a32106e27b8deb81fc08e5712fb5a509fe3b94553226 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4e6eacd6e5ad59a3ac1d937fb1c80a248fc00ae4f0fb88f26bdb2477b7908643 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 4f19b34440456714beebae2d702fc9590f65da6ba3b2221295dc5ab4965acbc9 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 5befa09b318ce1196b85e60f6c232dddc0b58949aa281add9167b43d61694e91 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 5cd5d0f40936637992a02acaad9ff4e665ccbf147ed4279e4d7ddfb151a85159 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 5e0e054a6a2ec9279f0c05ed4cc9ba0015cab459e649868027aa74c8b8a0c8f5 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 5f0aaac84027d0bb7930c824a08d0f8564e314304a764d49d772a548c60a682c | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 05d0a5ecbb55eab8e19d91ba594b9e33efacb575a234532274c0cb6b60a8f7e8 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 6a996c3adf1c81c48cff8786c250bd1fd23a15f916a2b497e2844c9a75edf7d6 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 6d4aabdec87ec7d8497c3b342c4808b873bae1a39f5e23332c3d827e485f72b2 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 6dc7d65c433f9c04cb1cd81d8bb2009716d805d7d8d60fe365cffe0e2f3af10a | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 6f252bcca1e876e9e3c6f378ade54a6021b1e1654017fa1ccacd75b307a87628 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 6fffdb2a03cd8855937d4d3f813e9a12e8f8f32222b94557fd1efcce0ce4a744 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7a491d30b9dc21df12ed06ca7539133f03be0cd379414c19d83d34968107d42e | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7b8366f08e8dbcef946e81ef9d06c844f8cda7628089a18615f3449a998d9e98 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7ca9f29ba47c60d397919e67035dc1913e3dd0771f8ca14045656d01afc5ab53 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7ca80f72bfbcf4a390a63eba64ca256cd3c4caa493fd7c945a1cb66d29da21f7 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7ceac51360f4166be0987703d8f9b6b04d53df2dd3194b21348a332c55318402 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7d9b0dcd97f64c6225b1aba8b92371e73349a687d793ae5bca10310ff8b98c14 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7da56e233d1e186ca988c0d8adc4f7dae8194288bcdd8faf87d5e988508afd27 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7dac34e36ccdb316df9b3e7d113a6b26707cbb06bbc4976610cc121e027844a1 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7dfa5d07094633470a305f9d94af852440d058979a30551d74b67f08deaf34f2 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7f204d1f386408ac32c1036af4180a6595f039169fd6126b49c2c487097c7137 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 7fbfd5e43be8862a9e5713e02f4f1281d8a001427dfd13f45bad014dedd22490 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 8a819ab6fadcdfc180c5de8ce867f7ddf26c47473c55addf266d12cab4588200 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 8b8be49e8a669c413572359cd50002492a094d0f144cdbbdfd1486f41c08e8fc | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 8b256168a511ebe46716562cde257ab6e9ea93985859b51bc2829d8fcb08435d | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 8bdfa794fe5e53dc7cd338b21b00bf90a42bf5fc799f95f60da46948a49ac1f0 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 8ef25f2e3200c08eb433e553bf033a7400f5c60a1b48258fb9d59713e95d72fc | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 8f1c26dacb0e014023b5100c0e915e0764f8d29412efd695c2b2f64b8cdea86f | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 08b63fd73f8d2d69e0abf6a469142d80583202ca3362a1bba891935823fec43b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 08c6c28294771530d061769de423d63b4cb5339ee035f5dbc96e203ec471074d | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 9bfef0733f60a11c762fa882c528b51d30c8f5072d108af6bd58e9509798bd0e | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 9c0a1efa4fb99932a0d36eef195637bb677c3a51b37d6e97894aebea1e0deb36 | 2026-12-17 | (none) | LOW — no running/stopped container references this volume |
| 9d2d60b2942bd190ccad0e47bb7469431eafa760f268d3f1501f9cdb112bfadf | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 9d75d7a86fd14288ebeeddf288f1eb3acc790987e8cb6340da8986cc626e9418 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 9db35fdee49e7ef84270d741f0c439138e07ff5df40df95b0d2096d522730b77 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 09aba4d90344affea03e8f35d04b3ff3275d2d0f6c9e1e0f90dd2805fc66b14a | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 09c06d368fe225e30d5a39a7bde380f81f95a843a48f02c114a55273d571ed2e | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 09cf7be83ad523ef6f3c0b8b67a52be6e4dc8a6b94298fd3da95553eb650f20b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 14f180ed603532579d10297eee17dc990588cfd29c95fc2741c8a09ad2ff7071 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 015a751bd6a99a3e265c4b1c03c5dc5ea03f535b09d45d7d3e392e54a2e47dcc | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 16afd4a5c75a3d1afe2b12dd96233dc6a8a4b2f8c84d7eb4d83e3fd125e2785b | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |
| 16b6a2557013fc8ec62469c216659d29ac12c3322000fd8f522692b870a7da71 | 2026-12-18 | (none) | LOW — no running/stopped container references this volume |

_Note: listed first 80 of 263 volumes._