# @oknod/drizzle

Drizzle storage for [@oknod/server](../server/README.md). Requires `drizzle-orm` >= 0.36.

```sh
bun add @oknod/drizzle
```

Import the table for your dialect, add it to your Drizzle schema and migrations, and pass it to `drizzleStorage`:

```ts
import { drizzleStorage } from "@oknod/drizzle";
import { oknodProofs } from "@oknod/drizzle/pg"; // or /mysql, /sqlite

const storage = drizzleStorage(db, oknodProofs);
```

- MySQL needs the `mysql2` driver. Dates are stored as UTC strings.
- No update or delete is exposed: proofs are append-only.

See the [root README](../../README.md).
