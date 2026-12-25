/// <reference types="astro/client" />

import type { AuthRecord, AuthUser } from "@/lib/auth/user";
import type { PendingLogin } from "@/lib/auth/session";

declare global {
  namespace App {
    interface Locals {
      user: AuthUser | null;
    }

    interface SessionData {
      pendingLogin?: PendingLogin;
      auth?: AuthRecord;
    }
  }
}

export {};
