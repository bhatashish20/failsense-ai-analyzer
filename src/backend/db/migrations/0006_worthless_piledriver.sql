CREATE TABLE "ui_tests"."scheduled_runs" (
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"name" varchar(200) NOT NULL,
	"cron_expression" varchar(100) NOT NULL,
	"environment" varchar(50) NOT NULL,
	"type_of_run" varchar(50) NOT NULL,
	"branch" varchar(200) NOT NULL,
	"test_uids" jsonb,
	"enabled" boolean DEFAULT true NOT NULL,
	"locked_by" varchar(200),
	"locked_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"next_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "scheduled_runs_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE INDEX "scheduled_runs_enabled_idx" ON "ui_tests"."scheduled_runs" USING btree ("enabled" bool_ops);--> statement-breakpoint
CREATE INDEX "scheduled_runs_next_run_at_idx" ON "ui_tests"."scheduled_runs" USING btree ("next_run_at" timestamptz_ops);