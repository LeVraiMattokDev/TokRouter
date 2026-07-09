import { betterAuth, APIError } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { and, eq, gt, sql } from "drizzle-orm";
import { headers } from "next/headers";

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
      signupIp: {
        type: "string",
        input: false,
        required: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          // Get registration client IP address
          const reqHeaders = await headers();
          const forwardedFor = reqHeaders.get("x-forwarded-for");
          const ip = forwardedFor
            ? forwardedFor.split(",")[0].trim()
            : (reqHeaders.get("x-real-ip") || "127.0.0.1");

          // Registration rate limiting: max 3 accounts per 15 minutes per IP
          const fifteenMinutesAgo = new Date();
          fifteenMinutesAgo.setMinutes(fifteenMinutesAgo.getMinutes() - 15);

          const [row] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(schema.user)
            .where(
              and(
                eq(schema.user.signupIp, ip),
                gt(schema.user.createdAt, fifteenMinutesAgo)
              )
            );

          if (row && row.count >= 3) {
            throw new APIError("BAD_REQUEST", {
              message: "Too many accounts created from this IP address. Please wait 15 minutes.",
            });
          }

          const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
          const role =
            adminEmail && u.email.toLowerCase() === adminEmail
              ? "admin"
              : "user";
          return {
            data: {
              ...u,
              role,
              signupIp: ip,
            },
          };
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
