"use client";

import { adminClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// No baseURL: the client talks to whatever origin served the page
// (localhost in dev, the .ts.net address in production).
export const authClient = createAuthClient({
  plugins: [adminClient()],
});
