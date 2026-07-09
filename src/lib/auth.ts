import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
          const role =
            adminEmail && u.email.toLowerCase() === adminEmail
              ? "admin"
              : "user";
          return { data: { ...u, role } };
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
