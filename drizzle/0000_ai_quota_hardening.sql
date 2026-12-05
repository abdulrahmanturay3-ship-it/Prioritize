-- Additive migration for Prioritize 2.0 AI quota, token reservation, and live-session tables.
-- Safe to run against an existing production database that already contains the baseline tables (including "users").
-- Does NOT recreate, drop, or truncate any pre-existing tables or application data.

CREATE TABLE IF NOT EXISTS "ai_usage_daily" (
	"owner_uid" text NOT NULL,
	"usage_date" text NOT NULL,
	"feature" text NOT NULL,
	"request_count" integer DEFAULT 0 NOT NULL,
	"token_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_daily_owner_uid_usage_date_feature_pk" PRIMARY KEY("owner_uid","usage_date","feature")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_live_sessions" (
	"session_id" text PRIMARY KEY NOT NULL,
	"owner_uid" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_token_reservations" (
	"reservation_id" text PRIMARY KEY NOT NULL,
	"owner_uid" text NOT NULL,
	"usage_date" text NOT NULL,
	"feature" text NOT NULL,
	"reserved_tokens" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_daily_owner_uid_users_uid_fk'
	) THEN
		ALTER TABLE "ai_usage_daily"
			ADD CONSTRAINT "ai_usage_daily_owner_uid_users_uid_fk"
			FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;
	END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ai_live_sessions_owner_uid_users_uid_fk'
	) THEN
		ALTER TABLE "ai_live_sessions"
			ADD CONSTRAINT "ai_live_sessions_owner_uid_users_uid_fk"
			FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;
	END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ai_token_reservations_owner_uid_users_uid_fk'
	) THEN
		ALTER TABLE "ai_token_reservations"
			ADD CONSTRAINT "ai_token_reservations_owner_uid_users_uid_fk"
			FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("uid") ON DELETE cascade ON UPDATE no action;
	END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_daily_request_count_nonneg'
	) THEN
		ALTER TABLE "ai_usage_daily"
			ADD CONSTRAINT "ai_usage_daily_request_count_nonneg" CHECK ("request_count" >= 0);
	END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_daily_token_count_nonneg'
	) THEN
		ALTER TABLE "ai_usage_daily"
			ADD CONSTRAINT "ai_usage_daily_token_count_nonneg" CHECK ("token_count" >= 0);
	END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ai_token_reservations_reserved_tokens_nonneg'
	) THEN
		ALTER TABLE "ai_token_reservations"
			ADD CONSTRAINT "ai_token_reservations_reserved_tokens_nonneg" CHECK ("reserved_tokens" >= 0);
	END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_daily_usage_date_idx" ON "ai_usage_daily" USING btree ("usage_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_live_sessions_owner_expires_idx" ON "ai_live_sessions" USING btree ("owner_uid","expires_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_live_sessions_expires_at_idx" ON "ai_live_sessions" USING btree ("expires_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_token_reservations_owner_date_expires_idx" ON "ai_token_reservations" USING btree ("owner_uid","usage_date","expires_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_token_reservations_expires_at_idx" ON "ai_token_reservations" USING btree ("expires_at");
