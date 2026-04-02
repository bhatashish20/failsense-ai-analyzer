CREATE SCHEMA "api_tests";
--> statement-breakpoint
CREATE SCHEMA "ui_tests_legacy";
--> statement-breakpoint
CREATE TABLE "api_tests"."scheduled_runs" (
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"name" varchar(200) NOT NULL,
	"cron_expression" varchar(100) NOT NULL,
	"environment" varchar(50) NOT NULL,
	"track" varchar(50) NOT NULL,
	"type_of_run" varchar(50) NOT NULL,
	"branch" varchar(200) DEFAULT 'main' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"locked_by" varchar(200),
	"locked_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"next_run_at" timestamp with time zone,
	"paused_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "api_scheduled_runs_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "ui_tests_legacy"."scheduled_runs" (
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"name" varchar(200) NOT NULL,
	"cron_expression" varchar(100) NOT NULL,
	"post_to_slack" boolean DEFAULT true NOT NULL,
	"entrypoint" varchar(200) NOT NULL,
	"mvn_command" varchar(500) NOT NULL,
	"branch" varchar(200) DEFAULT 'main' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"locked_by" varchar(200),
	"locked_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"next_run_at" timestamp with time zone,
	"paused_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "legacy_scheduled_runs_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE INDEX "api_scheduled_runs_enabled_idx" ON "api_tests"."scheduled_runs" USING btree ("enabled" bool_ops);--> statement-breakpoint
CREATE INDEX "api_scheduled_runs_next_run_at_idx" ON "api_tests"."scheduled_runs" USING btree ("next_run_at" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "legacy_scheduled_runs_enabled_idx" ON "ui_tests_legacy"."scheduled_runs" USING btree ("enabled" bool_ops);--> statement-breakpoint
CREATE INDEX "legacy_scheduled_runs_next_run_at_idx" ON "ui_tests_legacy"."scheduled_runs" USING btree ("next_run_at" timestamptz_ops);