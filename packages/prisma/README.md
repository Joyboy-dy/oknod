> AI agents: read `node_modules/@oknod/core/integrate.md`

# @oknod/prisma

Prisma storage for [@oknod/server](../server/README.md).

```sh
bun add @oknod/prisma
```

1. Copy the model from `node_modules/@oknod/prisma/schema.prisma` into your `schema.prisma`. The model name must stay `OknodProof` (the client must expose `prisma.oknodProof`).
2. Run your migration and `prisma generate`.

```ts
import { prismaStorage } from "@oknod/prisma";
import { prisma } from "./prisma";

const storage = prismaStorage(prisma);
```

- MySQL: `String` is VARCHAR(191), add `@db.Text` to `userAgent` and `signature`.
- SQLite: the `Json` field needs Prisma 6.2 or later.

See the [root README](../../README.md).
