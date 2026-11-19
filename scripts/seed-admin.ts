// Creates the admin account. Usage:
//   pnpm seed:admin --email <e> --password <p> --name <n>
import { parseArgs } from "node:util";
import { createUserWithRole } from "../src/lib/auth/users";
import { pool } from "../src/lib/db/client";

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      password: { type: "string" },
      name: { type: "string" },
    },
  });

  if (!values.email || !values.password || !values.name) {
    console.error("usage: seed:admin --email <e> --password <p> --name <n>");
    process.exitCode = 2;
    return;
  }

  const { id } = await createUserWithRole({
    email: values.email,
    password: values.password,
    name: values.name,
    role: "admin",
  });
  console.log(`admin created: ${values.email} (id ${id})`);
}

main()
  .catch((error) => {
    console.error("could not create admin:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
